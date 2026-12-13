import { config } from '../config/index.js';
import { getProvider } from '../config/providers.js';
import { fetchT, headers } from '../providers/openaiCompatible.js';
import * as registry from './registry.js';
import { generate } from './image.js';

const rateHeaders = (res) => {
  const out = {};
  for (const [h, v] of res.headers) if (/ratelimit|retry-after/i.test(h)) out[h.toLowerCase()] = v;
  return out;
};

async function probeStream(p, r) {
  const res = await fetchT(`${p.baseUrl}/chat/completions`, {
    method: 'POST', headers: headers(p),
    body: JSON.stringify({ model: r.model_id, stream: true, max_tokens: 16, temperature: 0, messages: [{ role: 'user', content: 'Reply with the single word: ok' }] }),
  }, config.testTimeoutMs);
  const rate = rateHeaders(res);
  if (!res.ok) { await res.body?.cancel().catch(() => {}); return { ok: false, http: res.status, rate }; }
  const ctype = res.headers.get('content-type') || '';
  const text = await res.text();
  if (/text\/event-stream/.test(ctype) || text.startsWith('data:')) {
    const ok = text.split('\n').some((l) => { if (!l.startsWith('data:') || l.includes('[DONE]')) return false; try { return Array.isArray(JSON.parse(l.slice(5)).choices); } catch { return false; } });
    return { ok, http: res.status, streaming: ok, rate };
  }
  try { return { ok: Array.isArray(JSON.parse(text).choices), http: res.status, streaming: false, rate }; } catch { return { ok: false, http: res.status, rate }; }
}

async function probePlain(p, r) {
  const res = await fetchT(`${p.baseUrl}/chat/completions`, {
    method: 'POST', headers: headers(p),
    body: JSON.stringify({ model: r.model_id, max_tokens: 16, temperature: 0, messages: [{ role: 'user', content: 'Reply with the single word: ok' }] }),
  }, config.testTimeoutMs);
  const rate = rateHeaders(res);
  if (!res.ok) return { ok: false, http: res.status, rate };
  try { return { ok: Array.isArray((await res.json()).choices), http: res.status, streaming: false, rate }; } catch { return { ok: false, http: res.status, rate }; }
}

/** Live test. In FREE-ONLY mode only models verified FREE are ever contacted. */
export async function testModel(r) {
  if (config.freeOnly && r.free_tier_status !== 'FREE') {
    return { skipped: true, reason: `FREE-ONLY mode: not testing a model whose pricing is ${r.free_tier_status}. Verify pricing first (admin override) or turn off FREE_ONLY.` };
  }
  const p = getProvider(r.provider_id);
  if (!p?.key) return { skipped: true, reason: 'Provider has no API key configured' };
  const t0 = Date.now(); const at = new Date().toISOString();
  let out;
  try {
    out = r.kind === 'image'
      ? await generate(r, 'a small red dot').then(() => ({ ok: true, http: 200 }), (e) => ({ ok: false, http: e.upstream || 0, err: e.upstream ? '' : e.code }))
      : await probeStream(p, r);
    if (r.kind !== 'image' && !out.ok && [400, 404, 422].includes(out.http)) {
      const plain = await probePlain(p, r);
      if (plain.ok) out = plain;
    }
  } catch (e) {
    out = { ok: false, http: 0, err: e?.name === 'TimeoutError' || /timeout|abort/i.test(String(e)) ? 'timeout' : 'network_error', rate: {} };
  }
  // A rate limit says nothing about a model that already passed.
  if (out.http === 429 && r.test?.status === 'pass') return { skipped: false, test: r.test };
  const test = out.ok
    ? { status: 'pass', at, latency_ms: Date.now() - t0, streaming: !!out.streaming }
    : { status: 'fail', at, latency_ms: Date.now() - t0, http: out.http, error: out.err || (out.http ? `http_${out.http}` : 'no_valid_response') };
  registry.recordTest(r, test, out.rate);
  return { skipped: false, test };
}
