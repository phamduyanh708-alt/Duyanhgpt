import { config } from '../config/index.js';
import { HttpError, safeEqual } from '../util.js';
import { hasSession } from '../auth.js';

const buckets = new Map();
setInterval(() => { const now = Date.now(); for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k); }, 60_000).unref();

export function clientIp(req) {
  if (config.trustProxy) {
    const h = req.headers['cf-connecting-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (h) return h;
  }
  return req.socket.remoteAddress || 'unknown';
}

export function rateLimit(req, scope, limit = config.rateLimitPerMin) {
  const k = `${scope}:${clientIp(req)}`;
  const now = Date.now();
  let b = buckets.get(k);
  if (!b || b.reset < now) { b = { n: 0, reset: now + 60_000 }; buckets.set(k, b); }
  if (++b.n > limit) throw new HttpError(429, 'rate_limited', 'Too many requests. Please wait a minute.');
}

export const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '');

export function requireAccess(req) {
  if (!config.accessToken) return;
  if (!safeEqual(bearer(req), config.accessToken)) throw new HttpError(401, 'unauthorized', 'Access code required or incorrect');
}

export function requireAdmin(req) {
  if (!config.adminToken) throw new HttpError(503, 'admin_token_missing', 'Set ADMIN_TOKEN on the server to enable the admin dashboard');
  rateLimit(req, 'admin', 60);
  const given = bearer(req).trim();
  if (given) {
    if (!safeEqual(given, config.adminToken)) throw new HttpError(401, 'invalid_token', 'Invalid admin token');
  } else if (!hasSession(req)) throw new HttpError(401, 'unauthorized', 'Admin login required');
}
