import { config } from '../config/index.js';
import { configuredProviders } from '../config/providers.js';
import { listModels, normalize } from '../providers/openaiCompatible.js';
import { redact, sleep } from '../util.js';
import * as registry from './registry.js';
import { testModel } from './tester.js';

let running = false;

export async function refreshProvider(p) {
  try {
    const raw = await listModels(p);
    const list = raw.map((m) => normalize(p, m)).filter(Boolean);
    // Explicitly verified free-tier allowlist is an admin-owned policy, never inferred
    // from a provider name or from a model being open-weight.
    const allow = new Set((config.freeModelAllowlist.split(';').find((x) => x.split('=')[0] === p.id)?.split('=')[1] || '').split(',').map((x) => x.trim()).filter(Boolean));
    for (const model of list) {
      if (allow.has(model.model_id) && model.pricing_api.status === 'UNKNOWN') model.pricing_api.status = 'FREE';
    }
    registry.applyDiscovery(p.id, list, true);
    return { provider_id: p.id, ok: true, count: list.length };
  } catch (e) {
    // A failed fetch must NOT count as "model disappeared".
    registry.applyDiscovery(p.id, [], false, redact(e?.message || 'discovery failed'));
    return { provider_id: p.id, ok: false, error: redact(e?.message) };
  }
}

export async function refreshAll({ providerId, retest = config.retestOnRefresh } = {}) {
  if (running) return { busy: true };
  running = true;
  try {
    const providers = configuredProviders().filter((p) => !providerId || p.id === providerId);
    const results = [];
    for (const p of providers) results.push(await refreshProvider(p));
    if (retest) {
      for (const r of registry.all().filter((m) => m.approved && (!providerId || m.provider_id === providerId))) {
        await testModel(r); await sleep(300);
      }
    }
    return { busy: false, results };
  } finally { running = false; }
}

export function startScheduler() {
  const run = () => refreshAll().catch((e) => console.error('refresh failed:', redact(e?.message)));
  if (configuredProviders().length) setTimeout(run, 2000).unref();
  if (config.refreshHours > 0) setInterval(run, config.refreshHours * 3600_000).unref();
}
