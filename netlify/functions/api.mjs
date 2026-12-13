import { getStore } from '@netlify/blobs';
import { config } from '../../backend/src/config/index.js';
import { HttpError, safeEqual, redact } from '../../backend/src/util.js';
import { rateLimit, requireAccess, requireAdmin } from '../../backend/src/middleware/index.js';
import * as registry from '../../backend/src/services/registry.js';
import { chatResponse } from '../../backend/src/routes/chat.js';
import { adminRoutes } from '../../backend/src/routes/admin.js';
import { health, providerStatus, publicModels } from '../../backend/src/routes/models.js';

const store = () => getStore('duyanhgpt-registry');
const json = (status, value) => new Response(JSON.stringify(value), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

export default async (request, context) => {
  const pathname = new URL(request.url).pathname;
  const suffix = pathname.replace(/^\/\.netlify\/functions\/api/, '') || '/';
  const routePath = suffix.startsWith('/api/') ? suffix : `/api${suffix.startsWith('/') ? suffix : `/${suffix}`}`;
  const route = `${request.method} ${routePath}`;
  const headers = Object.fromEntries(request.headers.entries());
  const req = { headers, socket: { remoteAddress: context.ip || 'unknown' } };
  try {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      'access-control-allow-origin': request.headers.get('origin') || '*',
      'access-control-allow-headers': 'content-type, authorization',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    }});
    if (!routePath.startsWith('/api/')) return json(404, { error: { code: 'not_found', message: 'Unknown endpoint' } });

    // Restore shared state for each isolated serverless invocation.
    const snapshot = await (await store()).get('state', { type: 'json' });
    if (snapshot) registry.importState(snapshot); else registry.load();

    if (route === 'GET /api/health') return json(200, health());
    if (routePath.startsWith('/api/admin/')) {
      requireAdmin(req);
      const handler = adminRoutes[route];
      if (!handler) throw new HttpError(404, 'not_found', 'Unknown endpoint');
      const body = request.method === 'POST' ? await readJson(request) : {};
      const result = await handler(body);
      await (await store()).set('state', JSON.stringify(registry.exportState()));
      return json(200, result);
    }
    rateLimit(req, 'api');
    requireAccess(req);
    if (route === 'GET /api/models') return json(200, { free_only: config.freeOnly, models: publicModels() });
    if (route === 'GET /api/providers') return json(200, { providers: providerStatus(false) });
    if (route === 'POST /api/chat') {
      const body = await readJson(request);
      const response = await chatResponse(body, request.signal);
      // Persist any registry state changes made during preflight (e.g. unavailable model).
      await (await store()).set('state', JSON.stringify(registry.exportState()));
      return response;
    }
    throw new HttpError(404, 'not_found', 'Unknown endpoint');
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    if (!(error instanceof HttpError)) console.error('Netlify API error:', redact(error?.stack || error));
    return json(status, { error: { code: error.code || 'internal_error', message: error instanceof HttpError ? error.message : 'Internal server error' } });
  }
};

async function readJson(request) {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > config.maxBodyBytes) throw new HttpError(413, 'request_too_large', 'Request body is too large');
  if (!text) return {};
  try { return JSON.parse(text); }
  catch { throw new HttpError(400, 'invalid_json', 'Request body is not valid JSON'); }
}
