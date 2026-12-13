import { getProvider } from '../config/providers.js';
import { HttpError } from '../util.js';

/** Returns { image: dataUrl, text }. */
export async function generate(rec, prompt) {
  const p = getProvider(rec.provider_id);
  if (!p?.key) throw new HttpError(503, 'provider_not_configured', 'Máy chủ chưa có API key của nhà cung cấp này');
  const cf = p.id === 'cloudflare';
  if (!cf && p.id !== 'gemini') throw new HttpError(400, 'unsupported', 'Chỉ hỗ trợ tạo ảnh với Gemini và Cloudflare');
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
