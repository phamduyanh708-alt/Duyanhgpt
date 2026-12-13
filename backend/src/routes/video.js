// Text-to-video with Zhipu CogVideoX-Flash (free). Async: create a task, then poll it.
import { overrides } from '../services/keys.js';
import { rateLimit, requireAccess } from '../middleware/index.js';
import { HttpError } from '../util.js';

const BASE = 'https://open.bigmodel.cn/api/paas/v4';

async function zhipu(path, body) {
  const key = overrides.ZHIPU_API_KEY || process.env.ZHIPU_API_KEY;
  if (!key) throw new HttpError(503, 'provider_not_configured', 'Chưa có ZHIPU_API_KEY (nhập ở Model registry → API key)');
  let res;
  try {
    res = await fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(25_000) });
  } catch { throw new HttpError(504, 'provider_timeout', 'Zhipu không phản hồi kịp'); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new HttpError(res.status === 429 ? 429 : 502, 'provider_error', `Zhipu: HTTP ${res.status} ${String(data?.error?.message || '').split(key).join('***').slice(0, 200)}`);
  return data;
}

export async function videoRoute(req, body) {
  requireAccess(req);
  if (body?.id !== undefined) {
    if (!/^[\w-]{1,100}$/.test(String(body.id))) throw new HttpError(400, 'bad_request', 'Invalid task id');
    rateLimit(req, 'video-status', 60);
    const d = await zhipu(`/async-result/${body.id}`);
    return { status: d.task_status, url: d.video_result?.[0]?.url || null };
  }
  rateLimit(req, 'video', 2);
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 500) throw new HttpError(400, 'bad_request', 'Mô tả video phải từ 1 đến 500 ký tự');
  const d = await zhipu('/videos/generations', { model: 'cogvideox-flash', prompt });
  return { id: d.id };
}
