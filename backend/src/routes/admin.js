import { HttpError } from '../util.js';
import * as registry from '../services/registry.js';
import { refreshAll } from '../services/discovery.js';
import { mcp } from './mcp.js';
import { setFromText } from '../services/keys.js';
import { seedCatalog } from '../services/catalog.js';
import { tryModel } from '../services/try.js';
import { testModel } from '../services/tester.js';
import { adminModels, providerStatus } from './models.js';

const rec = (b) => {
  const r = registry.get(String(b.provider_id), String(b.model_id));
  if (!r) throw new HttpError(404, 'not_found', 'Model not in registry');
  return r;
};
const num = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : (() => { throw new HttpError(400, 'bad_request', 'Prices must be numbers >= 0'); })());

export const adminRoutes = {
  'GET /api/admin/models': () => ({ models: adminModels(), providers: providerStatus(true) }),

  'POST /api/admin/mcp': (b) => mcp(b),
  'POST /api/admin/keys': (b) => { const saved = setFromText(b.env); seedCatalog(); return { saved }; },
  'POST /api/admin/try': (b) => tryModel(rec(b), String(b.prompt || 'Xin chào').slice(0, 2000)),

  'POST /api/admin/refresh': async (b) => refreshAll({ providerId: b.provider_id, retest: b.retest }),

  // Approve (or revoke). Approval triggers a live test; it is only served if the test passes.
  'POST /api/admin/model/approve': async (b) => {
    const r = rec(b);
    registry.update(r, { approved: b.approved !== false });
    const t = r.approved ? await testModel(r) : null;
    return { model: { ...r, servable: registry.servable(r) }, test: t };
  },

  'POST /api/admin/model/test': async (b) => {
    const r = rec(b); const t = await testModel(r);
    return { model: { ...r, servable: registry.servable(r) }, test: t };
  },

  // Manual pricing verification (e.g. a provider's documented free tier). status=null clears it.
  'POST /api/admin/model/pricing': (b) => {
    const r = rec(b);
    if (b.status === null) { registry.update(r, { override: null }); }
    else {
      if (!['FREE', 'PAID', 'UNKNOWN'].includes(b.status)) throw new HttpError(400, 'bad_request', 'status must be FREE, PAID, UNKNOWN or null');
      registry.update(r, { override: { status: b.status, input_price: num(b.input_price), output_price: num(b.output_price), note: String(b.note || '').slice(0, 300), at: new Date().toISOString() } });
    }
    return { model: { ...r, servable: registry.servable(r) } };
  },

  // Bulk: approve + test models whose FREE status was verified from the provider API.
  'POST /api/admin/approve-free': async (b) => {
    const limit = Math.min(Math.max(Number(b.limit) || 10, 1), 25);
    const todo = registry.all().filter((r) => !r.approved && r.free_tier_status === 'FREE' && r.pricing_source === 'api' && r.availability === 'available' && (!b.provider_id || r.provider_id === b.provider_id)).filter((r) => r.kind === 'chat').slice(0, limit);
    const out = await Promise.all(todo.map(async (r) => { registry.update(r, { approved: true }); const t = await testModel(r); return { model_id: r.model_id, passed: t.test?.status === 'pass' }; }));
    return { processed: out.length, results: out };
  },
};
