import { config } from '../config/index.js';
import { getProvider } from '../config/providers.js';
import { HttpError, redact } from '../util.js';
import { generate } from './image.js';

/** Admin playground: one real call, returning the reply, the image or the provider's error. */
export async function tryModel(r, prompt) {
  if (config.freeOnly && r.free_tier_status === 'PAID') throw new HttpError(403, 'paid_model', 'Model trả phí, FREE_ONLY đang bật');
  const started = Date.now();
  const done = (x) => ({ ...x, ms: Date.now() - started });
  try {
    if (r.kind === 'image') return done(await generate(r, prompt));
    const p = getProvider(r.provider_id);
    if (!p?.key) return done({ error: 'Chưa có API key của nhà cung cấp này' });
    const res = await fetch(`${p.baseUrl}/chat/completions`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
      body: JSON.stringify({ model: r.model_id, messages: [{ role: 'user', content: prompt }], max_tokens: 800 }),
      signal: AbortSignal.timeout(45_000),
    });
    const body = await res.text();
    if (!res.ok) return done({ error: `HTTP ${res.status}: ${redact(body.split(p.key).join('***')).slice(0, 300)}` });
    return done({ text: JSON.parse(body).choices?.[0]?.message?.content || '(model trả về rỗng)' });
  } catch (e) { return done({ error: e instanceof HttpError ? e.message : 'Không gọi được nhà cung cấp' }); }
}
