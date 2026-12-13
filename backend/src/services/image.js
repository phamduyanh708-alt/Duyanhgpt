import { getProvider } from '../config/providers.js';
import { HttpError } from '../util.js';

/** Returns { image: dataUrl, text }. */
export async function generate(rec, prompt) {
  const p = getProvider(rec.provider_id);
  if (!p?.key) throw new HttpError(503, 'provider_not_configured', 'Máy chủ chưa có API key của nhà cung cấp này');
  if (p.id === 'openai') return openai(p, rec.model_id, prompt);
  if (p.id === 'openrouter') return openrouter(p, rec.model_id, prompt);
  const cf = p.id === 'cloudflare';
  if (!cf && p.id !== 'gemini') throw new HttpError(400, 'unsupported', 'Chỉ hỗ trợ tạo ảnh với OpenAI, OpenRouter, Gemini và Cloudflare');
  let res;
  try {
    res = await fetch(cf ? `${p.baseUrl.replace(/\/v1$/, '')}/run/${rec.model_id}` : `${p.baseUrl.replace(/\/openai$/, '')}/models/${encodeURIComponent(rec.model_id)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cf ? { authorization: `Bearer ${p.key}` } : { 'x-goog-api-key': p.key }) },
      body: JSON.stringify(cf ? { prompt: prompt.slice(0, 2048) } : { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }),
      signal: AbortSignal.timeout(50_000),
    });
  } catch { throw new HttpError(504, 'provider_timeout', 'Model tạo ảnh không phản hồi kịp'); }
  if (!res.ok) throw Object.assign(new HttpError(res.status === 429 ? 429 : 502, 'provider_error', `Model tạo ảnh trả về HTTP ${res.status}`), { upstream: res.status });
  const data = await res.json();
  if (cf && data.result?.image) return { image: `data:image/jpeg;base64,${data.result.image}`, text: '' };
  const img = (data.candidates?.[0]?.content?.parts || []).filter((x) => x.inlineData && !x.thought).pop()?.inlineData;
  if (!img) throw new HttpError(502, 'no_image', 'Model không trả về ảnh');
  return { image: `data:${img.mimeType};base64,${img.data}`, text: '' };
}

async function post(p, path, body) {
  let res;
  try {
    res = await fetch(p.baseUrl + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(50_000) });
  } catch { throw new HttpError(504, 'provider_timeout', 'Model tạo ảnh không phản hồi kịp'); }
  if (!res.ok) {
    const why = (await res.json().catch(() => null))?.error?.message || '';
    throw Object.assign(new HttpError(res.status === 429 ? 429 : 502, 'provider_error', `HTTP ${res.status} ${why.split(p.key).join('***').slice(0, 200)}`), { upstream: res.status });
  }
  return res.json();
}

// Low quality JPEG keeps GPT images fast, cheap and within the function's limits.
async function openai(p, model, prompt) {
  const d = await post(p, '/images/generations', { model, prompt, size: '1024x1024', quality: 'low', output_format: 'jpeg' });
  const b64 = d.data?.[0]?.b64_json;
  if (!b64) throw new HttpError(502, 'no_image', 'Model không trả về ảnh');
  return { image: `data:image/jpeg;base64,${b64}`, text: '' };
}

async function openrouter(p, model, prompt) {
  const d = await post(p, '/chat/completions', { model, messages: [{ role: 'user', content: prompt }], modalities: ['image', 'text'] });
  const url = d.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!url?.startsWith('data:image/')) throw new HttpError(502, 'no_image', 'Model không trả về ảnh');
  return { image: url, text: '' };
}
