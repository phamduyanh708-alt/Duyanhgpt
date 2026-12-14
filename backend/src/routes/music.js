// Songs with vocals. ACE-Step (free key from acemusic.ai); Gemini Lyria (paid) only when FREE_ONLY=false.
import { config } from '../config/index.js';
import { getProvider } from '../config/providers.js';
import { overrides } from '../services/keys.js';
import { rateLimit, requireAccess } from '../middleware/index.js';
import { HttpError } from '../util.js';

async function post(url, headers, body) {
  let res;
  try { res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(55_000) }); }
  catch { throw new HttpError(504, 'provider_timeout', 'Tạo nhạc quá lâu, thử lại'); }
  if (!res.ok) throw new HttpError(res.status === 429 ? 429 : 502, 'provider_error', res.status === 429 ? 'Máy chủ nhạc đang đầy hoặc hết hạn mức, thử lại sau' : `Máy chủ nhạc trả về HTTP ${res.status}`);
  return res.json();
}

export async function musicRoute(req, body) {
  requireAccess(req);
  rateLimit(req, 'music', 3);
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 3000) throw new HttpError(400, 'bad_request', 'Mô tả nhạc từ 1 đến 3000 ký tự');

  const key = overrides.ACEMUSIC_API_KEY || process.env.ACEMUSIC_API_KEY;
  if (key) {
    const hasLyrics = /\[(verse|chorus|bridge)/i.test(prompt);
    const d = await post('https://api.acemusic.ai/v1/chat/completions', { authorization: `Bearer ${key}` },
      { messages: [{ role: 'user', content: prompt }], sample_mode: !hasLyrics, audio_config: { vocal_language: 'vi', duration: 45, format: 'mp3' } });
    const m = d.choices?.[0]?.message;
    const audio = m?.audio?.[0]?.audio_url?.url;
    if (!audio) throw new HttpError(502, 'no_audio', 'Không nhận được bài hát');
    return { audio, text: String(m.content || '').slice(0, 4000) };
  }

  const g = getProvider('gemini');
  if (config.freeOnly || !g?.key) throw new HttpError(503, 'provider_not_configured', 'Chưa có ACEMUSIC_API_KEY (nhập ở Model registry → API key)');
  const d = await post(`${g.baseUrl.replace(/\/openai$/, '')}/models/lyria-3-clip-preview:generateContent`, { 'x-goog-api-key': g.key }, { contents: [{ parts: [{ text: prompt }] }] });
  const parts = d.candidates?.[0]?.content?.parts || [];
  const a = parts.find((p) => p.inlineData)?.inlineData;
  if (!a) throw new HttpError(502, 'no_audio', 'Không nhận được bài hát');
  return { audio: `data:${a.mimeType};base64,${a.data}`, text: parts.filter((p) => p.text).map((p) => p.text).join('\n') };
}
