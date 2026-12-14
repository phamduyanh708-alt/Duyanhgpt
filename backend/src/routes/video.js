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

const keyOf = (n) => overrides[n] || process.env[n];

// Magic Hour (free sign-up credits, limited): the fallback when Agnes is full or not configured.
async function magic(path, body) {
  const key = keyOf('MAGIC_HOUR_API_KEY');
  if (!key) throw new HttpError(503, 'provider_not_configured', 'Chưa có MAGIC_HOUR_API_KEY');
  let res;
  try {
    res = await fetch(`https://api.magichour.ai/v1${path}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(25_000) });
  } catch { throw new HttpError(504, 'provider_timeout', 'Magic Hour không phản hồi kịp'); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new HttpError(res.status === 429 ? 429 : 502, 'provider_error', `Magic Hour: HTTP ${res.status} ${String(data?.message || '').split(key).join('***').slice(0, 200)}`);
  return data;
}

async function magicCreate(prompt) {
  const d = await magic('/text-to-video', { end_seconds: 3, aspect_ratio: '9:16', resolution: '480p', model: 'ltx-2.5', audio: true, style: { prompt } });
  return { id: `mh:${d.id}` };
}

export async function videoRoute(req, body, publish) {
  requireAccess(req);
  if (body?.id !== undefined) {
    if (!/^[\w.:=-]{1,600}$/.test(String(body.id))) throw new HttpError(400, 'bad_request', 'Invalid task id');
    rateLimit(req, 'video-status', 60);
    if (String(body.id).startsWith('mh:')) {
      const m = await magic(`/video-projects/${encodeURIComponent(String(body.id).slice(3))}`);
      return { status: m.status === 'complete' ? 'SUCCESS' : ['error', 'canceled'].includes(m.status) ? 'FAIL' : 'PROCESSING', url: m.downloads?.[0]?.url || null };
    }
    const d = await agnes(`/agnesapi?video_id=${encodeURIComponent(body.id)}&model_name=${MODEL}`);
    const url = [d.url, d.video_url, d.remixed_from_video_id].find((u) => typeof u === 'string' && u.startsWith('https://')) || null;
    return { status: d.status === 'completed' ? 'SUCCESS' : d.status === 'failed' ? 'FAIL' : 'PROCESSING', url };
  }
  rateLimit(req, 'video', 2);
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 500) throw new HttpError(400, 'bad_request', 'Mô tả video phải từ 1 đến 500 ký tự');
  if (body.image !== undefined) {
    const m = String(body.image).match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
    if (!m || !publish) throw new HttpError(400, 'bad_request', 'Ảnh tham khảo chỉ dùng được trên web đã deploy');
    const d = await agnes('/v1/videos', { model: MODEL, prompt, mode: 'keyframe', first_frame: await publish(Buffer.from(m[1], 'base64')), seconds: '5', size: '720P', aspect_ratio: '9:16' });
    return { id: d.video_id };
  }
  if (!keyOf('AGNES_API_KEY') && keyOf('MAGIC_HOUR_API_KEY')) return magicCreate(prompt);
  try {
    const d = await agnes('/v1/videos', { model: MODEL, prompt, mode: 'text', seconds: '5', size: '720P', aspect_ratio: '9:16' });
    return { id: d.video_id };
  } catch (e) {
    if (['queue_full', 'provider_rate_limited', 'provider_error', 'provider_timeout'].includes(e.code) && keyOf('MAGIC_HOUR_API_KEY')) return magicCreate(prompt);
    throw e;
  }
}
