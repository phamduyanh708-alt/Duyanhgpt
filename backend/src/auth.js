import crypto from 'node:crypto';
import { config } from './config/index.js';
import { HttpError, safeEqual } from './util.js';
import { bearer, rateLimit } from './middleware/index.js';

const COOKIE = 'dag_admin';
const TTL = 12 * 3600;
const mac = (exp) => crypto.createHmac('sha256', config.adminToken).update(`duyanh-admin:${exp}`).digest('base64url');
const cookie = (value, age, secure) => `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${age}${secure ? '; Secure' : ''}`;

export function hasSession(req) {
  if (!config.adminToken) return false;
  const raw = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  const [exp, sig] = (raw?.slice(COOKIE.length + 1) || '').split('.');
  return !!sig && Number(exp) > Date.now() / 1000 && safeEqual(sig, mac(exp));
}

/** Handles POST /api/admin/login and /api/admin/logout. */
export function session(route, req, body, secure) {
  if (route === 'POST /api/admin/logout') return { cookie: cookie('', 0, secure), body: { ok: true } };
  if (!config.adminToken) throw new HttpError(503, 'admin_token_missing', 'Set ADMIN_TOKEN on the server to enable the admin dashboard');
  rateLimit(req, 'login', 10);
  const given = String(body?.token || bearer(req)).trim();
  if (!given) throw new HttpError(401, 'unauthorized', 'Admin login required');
  if (!safeEqual(given, config.adminToken)) throw new HttpError(401, 'invalid_token', 'Invalid admin token');
  const exp = Math.floor(Date.now() / 1000) + TTL;
  return { cookie: cookie(`${exp}.${mac(exp)}`, TTL, secure), body: { ok: true } };
}

export const isSessionRoute = (route) => route === 'POST /api/admin/login' || route === 'POST /api/admin/logout';
