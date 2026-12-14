import { rateLimit, requireAccess } from '../middleware/index.js';
import { overrides } from '../services/keys.js';
import * as registry from '../services/registry.js';
import { generate } from '../services/image.js';
import { HttpError } from '../util.js';

async function edit(prompt, image) {
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) throw new HttpError(400, 'bad_request', 'Ảnh không hợp lệ');
  const key = overrides.AGNES_API_KEY || process.env.AGNES_API_KEY;
  if (!key) throw new HttpError(503, 'provider_not_configured', 'Sửa ảnh cần AGNES_API_KEY');
  let res;
  try {
    res = await fetch('https://apihub.agnes-ai.com/v1/images/generations', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ model: 'agnes-image-2.5-flash', prompt, size: '1K', extra_body: { image: [image], response_format: 'b64_json' } }), signal: AbortSignal.timeout(50_000) });
  } catch { throw new HttpError(504, 'provider_timeout', 'Sửa ảnh quá lâu, thử lại'); }
  const d = (await res.json().catch(() => null))?.data?.[0];
  if (!res.ok || !d) throw new HttpError(502, 'provider_error', `Agnes: HTTP ${res.status}`);
  return { image: d.b64_json ? `data:image/png;base64,${d.b64_json}` : d.url, text: '' };
}

export async function imageRoute(req, body) {
  rateLimit(req, 'image', 5);
  requireAccess(req);
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 4000) throw new HttpError(400, 'bad_request', 'Mô tả ảnh phải từ 1 đến 4000 ký tự');
  if (body.image !== undefined) return edit(prompt, String(body.image));
  const rec = registry.get(String(body.provider_id), String(body.model_id));
  const gate = registry.servable(rec);
  if (!gate.ok || rec.kind !== 'image') throw new HttpError(403, 'model_not_available', gate.reason || 'Không phải model tạo ảnh');
  return generate(rec, prompt);
}
