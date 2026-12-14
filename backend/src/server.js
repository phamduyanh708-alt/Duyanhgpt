import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config/index.js';
import { HttpError, json, readBody, redact } from './util.js';
import { rateLimit, requireAccess, requireAdmin } from './middleware/index.js';
import * as registry from './services/registry.js';
import { startScheduler } from './services/discovery.js';
import { session, isSessionRoute } from './auth.js';
import { imageRoute } from './routes/image.js';
import { seedCatalog } from './services/catalog.js';
import { videoRoute } from './routes/video.js';
import { musicRoute } from './routes/music.js';
import * as keys from './services/keys.js';
import { chat } from './routes/chat.js';
import { adminRoutes } from './routes/admin.js';
import { health, providerStatus, publicModels } from './routes/models.js';

registry.load();
keys.loadFile();
seedCatalog();

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const root = path.resolve(config.frontendDir);

function cors(req, res) {
  const o = config.corsOrigin;
  if (!o) return;
  res.setHeader('access-control-allow-origin', o);
  res.setHeader('vary', 'origin');
  res.setHeader('access-control-allow-headers', 'content-type, authorization');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
}

function serveStatic(req, res) {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root)) return json(res, 403, { error: { code: 'forbidden', message: 'Forbidden' } });
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, 'index.html');
  if (!fs.existsSync(f)) return json(res, 404, { error: { code: 'not_found', message: 'Frontend not built. Run: npm run build' } });
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': f.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
  fs.createReadStream(f).pipe(res);
}

export const server = http.createServer(async (req, res) => {
  cors(req, res);
  res.setHeader('x-content-type-options', 'nosniff');
  const url = new URL(req.url, 'http://x');
  const route = `${req.method} ${url.pathname}`;
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res);

    if (route === 'GET /api/health') return json(res, 200, health());
    if (route === 'POST /api/video') return json(res, 200, await videoRoute(req, await readBody(req, config.maxBodyBytes)));
    if (route === 'POST /api/music') return json(res, 200, await musicRoute(req, await readBody(req, config.maxBodyBytes)));
    if (route === 'POST /api/image') return json(res, 200, await imageRoute(req, await readBody(req, config.maxBodyBytes)));
    if (isSessionRoute(route)) {
      const s = session(route, req, await readBody(req, config.maxBodyBytes), req.headers['x-forwarded-proto'] === 'https');
      return json(res, 200, s.body, { 'set-cookie': s.cookie });
    }
    if (url.pathname.startsWith('/api/admin/')) {
      requireAdmin(req);
      const h = adminRoutes[route];
      if (!h) throw new HttpError(404, 'not_found', 'Unknown endpoint');
      const body = req.method === 'POST' ? await readBody(req, config.maxBodyBytes) : {};
      const out = await h(body);
      if (route === 'POST /api/admin/keys') keys.saveFile();
      return json(res, 200, out);
    }
    rateLimit(req, 'api'); requireAccess(req);
    if (route === 'GET /api/models') return json(res, 200, { free_only: config.freeOnly, models: publicModels(), image_models: publicModels('image') });
    if (route === 'GET /api/providers') return json(res, 200, { providers: providerStatus(false) });
    if (route === 'POST /api/chat') return await chat(req, res, await readBody(req, config.maxBodyBytes));
    throw new HttpError(404, 'not_found', 'Unknown endpoint');
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (!(e instanceof HttpError)) console.error('internal error:', redact(e?.stack || e));
    if (res.headersSent) return res.end();
    json(res, status, { error: { code: e.code || 'internal_error', message: e instanceof HttpError ? e.message : 'Internal server error' } });
  }
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  server.listen(config.port, () => {
    console.log(`DuyAnhGPT backend on :${config.port} | FREE_ONLY=${config.freeOnly} | admin=${config.adminToken ? 'on' : 'OFF (set ADMIN_TOKEN)'}`);
    startScheduler();
  });
}
