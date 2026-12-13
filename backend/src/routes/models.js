import { configuredProviders, getProviders } from '../config/providers.js';
import { config } from '../config/index.js';
import * as registry from '../services/registry.js';

const hint = (k) => (k ? `••••${k.slice(-4)}` : null);
const names = () => Object.fromEntries(getProviders().map((p) => [p.id, p.name]));

export function publicModels(kind = 'chat') {
  const n = names();
  return registry.all().filter((r) => r.kind === kind && registry.servable(r).ok).map((r) => ({
    provider_id: r.provider_id, provider_name: n[r.provider_id] || r.provider_id, model_id: r.model_id,
    display_name: r.display_name, description: r.description, capabilities: r.capabilities,
    context_length: r.context_length, input_price: r.input_price, output_price: r.output_price,
    free_tier_status: r.free_tier_status, last_verified: r.last_verified,
    streaming_support: r.streaming_support, vision_support: r.vision_support, tool_call_support: r.tool_call_support,
  })).sort((a, b) => a.provider_name.localeCompare(b.provider_name) || a.display_name.localeCompare(b.display_name));
}

export function health() {
  return { ok: true, free_only: config.freeOnly, auth_required: !!config.accessToken, admin_configured: !!config.adminToken, providers_configured: configuredProviders().length };
}

export function providerStatus(admin = false) {
  const st = registry.providerState();
  return getProviders().map((p) => ({
    id: p.id, name: p.name, configured: !!p.key, host: new URL(p.baseUrl).host,
    pricing_verifiable: p.exposesPricing, key_hint: admin ? hint(p.key) : undefined,
    last_discovery: st[p.id]?.last_discovery || null,
  }));
}

export function adminModels() {
  return registry.all().map((r) => ({ ...r })).sort((a, b) => a.provider_id.localeCompare(b.provider_id) || a.display_name.localeCompare(b.display_name))
    .map((r) => ({ ...r, servable: registry.servable(r) }));
}
