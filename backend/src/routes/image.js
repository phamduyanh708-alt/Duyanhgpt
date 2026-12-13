import { config } from '../config/index.js';
import { getProvider } from '../config/providers.js';
import { hasSession } from '../auth.js';
import { rateLimit, requireAccess } from '../middleware/index.js';
import { HttpError } from '../util.js';

// Nano Banana is a paid model: public use needs IMAGE_GEN_ENABLED=true; a logged-in admin can always use it.
export async function imageRoute(req, body) {
  rateLimit(req, 'image', 5);
  if (!hasSession(req)) {
    requireAccess(req);
    if (config.freeOnly && process.env.IMAGE_GEN_ENABLED !== 'true') throw new HttpError(403, 'image_disabled', 'Tạo ảnh đang tắt. Đăng nhập Model registry hoặc đặt IMAGE_GEN_ENABLED=true trên máy chủ.');
  }
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 4000) throw new HttpError(400, 'bad_request', 'Mô tả ảnh phải từ 1 đến 4000 ký tự');
  const p = getProvider('gemini');
  if (!p?.key) throw new HttpError(503, 'provider_not_configured', 'Máy chủ chưa có GEMINI_API_KEY');
  const model = process.env.IMAGE_MODEL || 'gemini-nano-banana-3';
  let res;
  try {
    res = await fetch(`${p.baseUrl.replace(/\/openai$/, '')}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': p.key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }),
      signal: AbortSignal.timeout(55_000),
    });
  } catch { throw new HttpError(504, 'provider_timeout', 'Nano Banana không phản hồi kịp'); }
  if (res.status === 429) throw new HttpError(429, 'provider_rate_limited', 'Hết hạn mức tạo ảnh (model trả phí, cần bật billing)');
  if (!res.ok) throw new HttpError(502, 'provider_error', `Nano Banana trả về HTTP ${res.status}`);
  const parts = (await res.json()).candidates?.[0]?.content?.parts || [];
  const img = parts.filter((x) => x.inlineData && !x.thought).pop()?.inlineData;
  if (!img) throw new HttpError(502, 'no_image', 'Model không trả về ảnh, thử mô tả khác');
  if (img.data.length > 15_000_000) throw new HttpError(502, 'image_too_large', 'Ảnh quá lớn');
  return { image: `data:${img.mimeType};base64,${img.data}`, text: parts.filter((x) => x.text && !x.thought).map((x) => x.text).join('') };
}
