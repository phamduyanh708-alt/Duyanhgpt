// Text-to-video with Agnes Video 2.5 Flash (free for a limited time). Async: create a task, then poll it.
import { overrides } from '../services/keys.js';
import { rateLimit, requireAccess } from '../middleware/index.js';
import { HttpError } from '../util.js';

const BASE = 'https://apihub.agnes-ai.com';
const MODEL = 'agnes-video-2.5-flash';

async function agnes(path, body) {
  const key = overrides.AGNES_API_KEY || process.env.AGNES_API_KEY;
  if (!key) throw new HttpError(503, 'provider_not_configured', 'Chưa có AGNES_API_KEY (nhập ở Model registry → API key)');
  let res;
  try {
    res = await fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(25_000) });
  } catch { throw new HttpError(504, 'provider_timeout', 'Agnes không phản hồi kịp'); }
  const data = await res.json().catch(() => null);
  if (res.status === 503) throw new HttpError(503, 'queue_full', 'Hàng đợi tạo video miễn phí đang đầy, thử lại sau vài phút');
  if (!res.ok || !data) throw new HttpError(res.status === 429 ? 429 : 502, 'provider_error', `Agnes: HTTP ${res.status} ${String(data?.error?.message || data?.message || '').split(key).join('***').slice(0, 200)}`);
  return data;
}

export async function videoRoute(req, body) {
  requireAccess(req);
  if (body?.id !== undefined) {
    if (!/^[\w.:=-]{1,600}$/.test(String(body.id))) throw new HttpError(400, 'bad_request', 'Invalid task id');
    rateLimit(req, 'video-status', 60);
    const d = await agnes(`/agnesapi?video_id=${encodeURIComponent(body.id)}&model_name=${MODEL}`);
    const url = [d.url, d.video_url, d.remixed_from_video_id].find((u) => typeof u === 'string' && u.startsWith('https://')) || null;
    return { status: d.status === 'completed' ? 'SUCCESS' : d.status === 'failed' ? 'FAIL' : 'PROCESSING', url };
  }
  rateLimit(req, 'video', 2);
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 500) throw new HttpError(400, 'bad_request', 'Mô tả video phải từ 1 đến 500 ký tự');
  const d = await agnes('/v1/videos', { model: MODEL, prompt, mode: 'text', seconds: '5', size: '720P', aspect_ratio: '9:16' });
  return { id: d.video_id };
}
