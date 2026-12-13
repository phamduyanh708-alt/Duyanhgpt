import { rateLimit, requireAccess } from '../middleware/index.js';
import * as registry from '../services/registry.js';
import { generate } from '../services/image.js';
import { HttpError } from '../util.js';

export async function imageRoute(req, body) {
  rateLimit(req, 'image', 5);
  requireAccess(req);
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 4000) throw new HttpError(400, 'bad_request', 'Mô tả ảnh phải từ 1 đến 4000 ký tự');
  const rec = registry.get(String(body.provider_id), String(body.model_id));
  const gate = registry.servable(rec);
  if (!gate.ok || rec.kind !== 'image') throw new HttpError(403, 'model_not_available', gate.reason || 'Không phải model tạo ảnh');
  return generate(rec, prompt);
}
