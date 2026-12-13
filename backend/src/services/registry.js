import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config/index.js';

// Storage adapter: JSON file today. Swap load()/persist() for Supabase later.
const FILE = () => path.join(config.dataDir, 'registry.json');
let state = { models: {}, providers: {} };

export function load() {
  try { state = JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { state = { models: {}, providers: {} }; }
  state.models ||= {}; state.providers ||= {};
}

// Snapshot adapter used by serverless deployments with shared persistent storage.
export function importState(snapshot) {
  state = snapshot && typeof snapshot === 'object' ? snapshot : { models: {}, providers: {} };
  state.models ||= {}; state.providers ||= {};
}
export function exportState() { return JSON.parse(JSON.stringify(state)); }
let fileStorage = true;
// Serverless filesystems are read-only; the adapter persists exportState() itself.
export function disableFileStorage() { fileStorage = false; }
function persist() {
  if (!fileStorage) return;
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = FILE() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 1));
  fs.renameSync(tmp, FILE());
}

const k = (p, m) => `${p}::${m}`;
export const get = (p, m) => state.models[k(p, m)];
export const all = () => Object.values(state.models);
export const providerState = () => state.providers;
export const setProviderState = (id, patch) => { state.providers[id] = { ...(state.providers[id] || {}), ...patch }; persist(); };

/** Derive public fields from api metadata + admin override + test result. */
export function derive(r) {
  const o = r.override;
  r.pricing_source = o ? 'admin' : r.pricing_api.status !== 'UNKNOWN' ? 'api' : 'none';
  r.free_tier_status = o ? o.status : r.pricing_api.status;
  r.input_price = o ? o.input_price ?? null : r.pricing_api.input;
  r.output_price = o ? o.output_price ?? null : r.pricing_api.output;
  r.streaming_support = r.test?.status === 'pass' ? r.test.streaming : null;
  const caps = ['chat'];
  if (r.vision_support) caps.push('vision');
  if (r.tool_call_support) caps.push('tools');
  if (r.streaming_support) caps.push('streaming');
  r.capabilities = caps;
  return r;
}

/** Single gate used by BOTH the public model list and the chat proxy. */
export function servable(r, freeOnly = config.freeOnly) {
  if (!r) return { ok: false, reason: 'Model is not in the registry' };
  if (!r.approved) return { ok: false, reason: 'Not approved by an administrator' };
  if (r.test?.status !== 'pass') return { ok: false, reason: 'Has not passed a live test' };
  if (r.availability !== 'available') return { ok: false, reason: `Model is ${r.availability}` };
  if (freeOnly && r.free_tier_status !== 'FREE') return { ok: false, reason: `FREE-ONLY mode: pricing is ${r.free_tier_status}` };
  return { ok: true };
}

export function applyDiscovery(providerId, list, ok, error) {
  const now = new Date().toISOString();
  if (ok) {
    const seen = new Set();
    for (const n of list) {
      seen.add(n.model_id);
      const key = k(providerId, n.model_id);
      const r = state.models[key] || { provider_id: providerId, model_id: n.model_id, approved: false, override: null, test: null, misses: 0, first_seen: now };
      Object.assign(r, {
        display_name: n.display_name, description: n.description, context_length: n.context_length,
        pricing_api: n.pricing_api, vision_support: n.vision_support, tool_call_support: n.tool_call_support,
        misses: 0, last_seen: now, last_verified: now,
      });
      r.availability = n.expires && Date.parse(n.expires) < Date.now() ? 'deprecated' : r.test?.status === 'fail' ? 'unavailable' : 'available';
      state.models[key] = derive(r);
    }
    for (const r of all()) {
      if (r.provider_id !== providerId || seen.has(r.model_id)) continue;
      r.misses = (r.misses || 0) + 1;
      r.availability = r.misses >= config.deprecateAfterMisses ? 'deprecated' : 'unavailable';
    }
  }
  state.providers[providerId] = { ...(state.providers[providerId] || {}), last_discovery: { at: now, ok, error: error || null, count: ok ? list.length : undefined } };
  persist();
}

export function update(r, patch) { Object.assign(r, patch); derive(r); persist(); return r; }

export function recordTest(r, test, rate) {
  r.test = test;
  if (rate && Object.keys(rate).length) r.rate_limits = { ...rate, at: test.at };
  if (test.status === 'fail') r.availability = test.http === 404 ? 'unavailable' : r.availability === 'available' ? 'unavailable' : r.availability;
  else if (r.availability === 'unavailable' && r.misses === 0) r.availability = 'available';
  r.last_verified = test.at;
  derive(r); persist(); return r;
}

export function markUnavailable(r, why) {
  r.availability = 'unavailable';
  r.test = { ...(r.test || {}), status: 'fail', at: new Date().toISOString(), error: why };
  derive(r); persist();
}
