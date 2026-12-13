import { config } from '../config/index.js';
import { configuredProviders } from '../config/providers.js';
import { listModels, normalize } from '../providers/openaiCompatible.js';
import { redact, sleep } from '../util.js';
import * as registry from './registry.js';
import { testModel } from './tester.js';
import { seedCatalog } from './catalog.js';

let running = false;

// Google documents both models as available through the Gemini API and its
// OpenAI-compatible Chat Completions surface. Keep them in the admin catalog
// even if the provider's /models listing omits them during staged rollouts.
// Pricing deliberately remains UNKNOWN until verified for this API project.
const GEMINI_CURATED_MODELS = [
  {
    model_id: 'gemini-4-hydrogen',
    display_name: 'Gemini 4 Hydrogen',
    description: 'Fast everyday coding and agentic workflows. Google documents text, image, audio and video input, tool use, and a 1M-token context window.',
    context_length: 1_048_576,
    pricing_api: { status: 'UNKNOWN', input: null, output: null },
    vision_support: true,
    tool_call_support: true,
    expires: null,
  },
  {
    model_id: 'gemini-4-neon',
    display_name: 'Gemini 4 Neon',
    description: 'Advanced coding, analytical reasoning, and multimodal workflows. Google documents a 1M-token context window and tool use.',
    context_length: 1_048_576,
    pricing_api: { status: 'UNKNOWN', input: null, output: null },
    vision_support: true,
    tool_call_support: true,
    expires: null,
  },
];

export function addCuratedProviderModels(providerId, list) {
  if (providerId !== 'gemini') return list;
  const byId = new Map(list.map((m) => [m.model_id, m]));
  for (const model of GEMINI_CURATED_MODELS) {
    if (!byId.has(model.model_id)) byId.set(model.model_id, { ...model });
  }
  return [...byId.values()];
}

export async function refreshProvider(p) {
  try {
    const raw = await listModels(p);
    const list = addCuratedProviderModels(p.id, raw.map((m) => normalize(p, m)).filter(Boolean));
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
    results.push(...await Promise.all(providers.map(refreshProvider)));
    seedCatalog();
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
