import { getStore } from '@netlify/blobs';
import { config } from '../../backend/src/config/index.js';
import { HttpError, redact } from '../../backend/src/util.js';
import { rateLimit, requireAccess, requireAdmin } from '../../backend/src/middleware/index.js';
import { session, isSessionRoute } from '../../backend/src/auth.js';
import { imageRoute } from '../../backend/src/routes/image.js';
import { seedCatalog } from '../../backend/src/services/catalog.js';
import { videoRoute } from '../../backend/src/routes/video.js';
import { musicRoute } from '../../backend/src/routes/music.js';
import * as keys from '../../backend/src/services/keys.js';
import * as registry from '../../backend/src/services/registry.js';
import { chatResponse } from '../../backend/src/routes/chat.js';
import { adminRoutes } from '../../backend/src/routes/admin.js';
import { health, providerStatus, publicModels } from '../../backend/src/routes/models.js';

registry.disableFileStorage();
const json = (status, value, extra = {}) => new Response(JSON.stringify(value), {
  status, headers: { ...extra, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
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

    if (route === 'GET /api/health') return json(200, health());
    // Reference pictures must be publicly fetchable by the video provider; ids are unguessable.
    const ref = route.match(/^GET \/api\/ref\/([0-9a-f-]{36})$/);
    if (ref) {
      const data = await getStore('duyanhgpt-refs').get(ref[1], { type: 'arrayBuffer' });
      if (!data) return json(404, {});
      return new Response(data, { headers: { 'content-type': 'image/jpeg' } });
    }
    if (isSessionRoute(route)) {
      const s = session(route, req, await readJson(request), true);
      return json(200, s.body, { 'set-cookie': s.cookie });
    }
    // Authenticate before touching storage.
    const isAdmin = routePath.startsWith('/api/admin/');
    if (isAdmin) requireAdmin(req);
    else { rateLimit(req, 'api'); requireAccess(req); }

    // Restore shared state for each isolated serverless invocation.
    let blobs, snapshot;
    try {
      blobs = getStore({ name: 'duyanhgpt-registry', consistency: 'strong' });
      snapshot = await blobs.get('state', { type: 'json' });
      keys.importKeys(await blobs.get('keys'));
    } catch (e) {
      console.error('Blobs read failed:', redact(e?.message));
      throw new HttpError(500, 'storage_error', 'Netlify Blobs is unavailable');
    }
    registry.importState(snapshot);
    const before = JSON.stringify(registry.exportState());
    seedCatalog();
    const save = async () => {
      const after = JSON.stringify(registry.exportState());
      if (after !== before) await blobs.set('state', after);
    };

    if (isAdmin) {
      const handler = adminRoutes[route];
      if (!handler) throw new HttpError(404, 'not_found', 'Unknown endpoint');
      const result = await handler(request.method === 'POST' ? await readJson(request) : {});
      await save();
      if (route === 'POST /api/admin/keys') await blobs.set('keys', keys.exportKeys());
      return json(200, result);
    }
    if (route === 'POST /api/video') return json(200, await videoRoute(req, await readJson(request), async (bytes) => {
      const id = crypto.randomUUID();
      await getStore({ name: 'duyanhgpt-refs', consistency: 'strong' }).set(id, new Blob([bytes]));
      return `${new URL(request.url).origin}/api/ref/${id}`;
    }));
    if (route === 'POST /api/music') return json(200, await musicRoute(req, await readJson(request)));
    if (route === 'POST /api/image') return json(200, await imageRoute(req, await readJson(request)));
    if (route === 'GET /api/models') return json(200, { free_only: config.freeOnly, models: publicModels(), image_models: publicModels('image') });
    if (route === 'GET /api/providers') return json(200, { providers: providerStatus(false) });
    if (route === 'POST /api/chat') {
      try { return await chatResponse(await readJson(request), request.signal); }
      finally { await save(); }
    }
    throw new HttpError(404, 'not_found', 'Unknown endpoint');
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    if (!(error instanceof HttpError)) console.error('Netlify API error:', redact(error?.stack || error));
    return json(status, { error: { code: error.code || 'internal_error', message: error instanceof HttpError ? error.message : 'Netlify Function failure' } });
  }
};

async function readJson(request) {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > config.maxBodyBytes) throw new HttpError(413, 'request_too_large', 'Request body is too large');
  if (!text) return {};
  try { return JSON.parse(text); }
  catch { throw new HttpError(400, 'invalid_json', 'Request body is not valid JSON'); }
}
