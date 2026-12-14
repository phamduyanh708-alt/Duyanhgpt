import { config } from '../config/index.js';

const NON_CHAT = /(embed|whisper|tts|moderation|guard|rerank|dall-e|transcri|image-gen)/i;

export const headers = (p) => ({
  'content-type': 'application/json',
  ...(p.key ? { authorization: `Bearer ${p.key}` } : {}),
});

// Timeout covers the time until response headers arrive; the stream itself is not cut.
export async function fetchT(url, opts = {}, timeoutMs = config.timeoutMs, signal) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(new Error('timeout')), timeoutMs);
  try {
    const sig = signal ? AbortSignal.any([signal, ac.signal]) : ac.signal;
    return await fetch(url, { ...opts, signal: sig });
  } finally {
    clearTimeout(t);
  }
}

export async function listModels(p) {
  const res = await fetchT(`${p.baseUrl}/models`, { headers: headers(p) }, 20_000);
  if (!res.ok) throw new Error(`models endpoint returned HTTP ${res.status}`);
  const body = await res.json();
  return Array.isArray(body) ? body : body.data || body.models || [];
}

const usd = (v) => (v === undefined || v === null || v === '' ? NaN : Number(v));

/** Turn a raw /models entry into registry metadata. Unknown stays unknown (null / UNKNOWN). */
export function normalize(p, m) {
  const id = String(m.id || m.name || '').replace(/^models\//, '');
  if (!id || m.is_deprecated === true || m.deprecated === true) return null;
  // Some catalogs expose endpoint capabilities instead of OpenAI modalities.
  if (Array.isArray(m.endpoints) && m.endpoints.length && !m.endpoints.includes('chat')) return null;
  const arch = m.architecture || {};
  if (Array.isArray(arch.output_modalities) && !arch.output_modalities.includes('text')) return null;
  if (NON_CHAT.test(id)) return null;

  let status = 'UNKNOWN', input = null, output = null;
  const pr = m.pricing;
  if (p.exposesPricing && pr) {
    const a = usd(pr.prompt), b = usd(pr.completion), req = usd(pr.request ?? 0);
    if (Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b >= 0) {
      input = a * 1e6; output = b * 1e6; // USD per 1M tokens
      const extra = Number.isFinite(req) && req > 0;
      status = a === 0 && b === 0 && !extra ? 'FREE' : 'PAID';
    } // negative values (e.g. "-1" for routers) => stays UNKNOWN
  }

  // xKiro tags every model with the plan tier that may call it.
  if (p.id === 'xkiro' && m.access_tier) status = m.access_tier === 'free' ? 'FREE' : 'PAID';

  const mods = Array.isArray(arch.input_modalities) ? arch.input_modalities : null;
  const params = Array.isArray(m.supported_parameters) ? m.supported_parameters : null;
  return {
    model_id: id,
    display_name: m.display_name || m.name || id,
    description: (m.description || '').slice(0, 600),
    context_length: m.context_length ?? m.context_window ?? m.max_model_len ?? m.inputTokenLimit ?? m.contextLength ?? m.top_provider?.context_length ?? null,
    pricing_api: { status, input, output },
    vision_support: mods ? mods.includes('image') : null,
    tool_call_support: params ? params.includes('tools') : null,
    expires: m.expiration_date || null,
  };
}
