import { config } from '../config/index.js';
import { getProvider } from '../config/providers.js';
import { fetchT, headers } from '../providers/openaiCompatible.js';
import * as registry from '../services/registry.js';
import { HttpError, json, redact, sleep } from '../util.js';

const ROLES = new Set(['user', 'assistant', 'system']);

function validate(b) {
  if (!b || typeof b !== 'object') throw new HttpError(400, 'bad_request', 'Invalid body');
  const { provider_id, model_id, messages } = b;
  if (typeof provider_id !== 'string' || typeof model_id !== 'string') throw new HttpError(400, 'bad_request', 'provider_id and model_id are required');
  if (!Array.isArray(messages) || !messages.length || messages.length > 60) throw new HttpError(400, 'bad_request', 'messages must contain 1-60 items');
  let total = 0;
  const msgs = messages.map((m) => {
    if (!m || !ROLES.has(m.role) || typeof m.content !== 'string' || m.content.length > 400_000) throw new HttpError(400, 'bad_request', 'Invalid message');
    total += m.content.length;
    const role = m.role === 'system' ? 'user' : m.role;
    if (m.images === undefined) return { role, content: m.content };
    if (role !== 'user' || !Array.isArray(m.images) || m.images.length > 4 || !m.images.every((u) => typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u))) throw new HttpError(400, 'bad_request', 'Invalid image attachment');
    return { role, content: [{ type: 'text', text: m.content }, ...m.images.map((url) => ({ type: 'image_url', image_url: { url } }))] };
  });
  if (total > 120_000) throw new HttpError(413, 'context_too_large', 'Conversation is too long');
  const t = b.temperature === undefined ? 0.7 : Number(b.temperature);
  const mt = b.max_tokens === undefined ? 2048 : Number(b.max_tokens);
  if (!(t >= 0 && t <= 2)) throw new HttpError(400, 'bad_request', 'temperature must be 0-2');
  if (!(mt >= 1 && mt <= config.maxTokensCap)) throw new HttpError(400, 'bad_request', `max_tokens must be 1-${config.maxTokensCap}`);
  const system = typeof b.system === 'string' ? b.system.slice(0, 4000) : '';
  return { provider_id, model_id, msgs, t, mt, system };
}

export async function chat(req, res, body) {
  const v = validate(body);
  const rec = registry.get(v.provider_id, v.model_id);
  const gate = registry.servable(rec); // re-checked on EVERY request, uses current FREE_ONLY
  if (!gate.ok) throw new HttpError(403, 'model_not_available', gate.reason);
  const p = getProvider(v.provider_id);
  if (!p?.key) throw new HttpError(503, 'provider_not_configured', 'Provider has no API key on the server');

  let payload = JSON.stringify({
    model: rec.model_id, stream: true, temperature: v.t, max_tokens: v.mt,
    messages: v.system ? [{ role: 'system', content: v.system }, ...v.msgs] : v.msgs,
  });

  const ac = new AbortController();
  res.on('close', () => ac.abort());
  let up;
  const hasImages = v.msgs.some((m) => Array.isArray(m.content));
  let dropped = false;
  for (let i = 0; i <= config.retries; i++) {
    try {
      up = await fetchT(`${p.baseUrl}/chat/completions`, { method: 'POST', headers: headers(p), body: payload }, config.timeoutMs, ac.signal);
    } catch (e) {
      if (ac.signal.aborted) return;
      if (i < config.retries) { await sleep(500 * 2 ** i); continue; }
      throw new HttpError(504, 'provider_timeout', 'The AI provider did not respond in time');
    }
    if (up.ok) break;
    // Many models allow fewer output tokens than requested: step the limit down and retry.
    const sent = JSON.parse(payload);
    if ([400, 413, 422].includes(up.status) && sent.max_tokens > 4096) {
      await up.body?.cancel().catch(() => {});
      payload = JSON.stringify({ ...sent, max_tokens: sent.max_tokens > 8192 ? 8192 : 4096 }); i--; continue;
    }
    if ([400, 415, 422].includes(up.status) && hasImages && !dropped) {
      await up.body?.cancel().catch(() => {});
      if (Array.isArray(v.msgs[v.msgs.length - 1].content)) throw new HttpError(400, 'no_vision', 'Model này không đọc được ảnh. Hãy chọn model đọc được ảnh (ví dụ Gemini Flash) rồi bấm Thử lại.');
      // An older picture must not block later text questions: resend the text only.
      const body = JSON.parse(payload);
      body.messages = body.messages.map((m) => (Array.isArray(m.content) ? { ...m, content: m.content[0].text } : m));
      payload = JSON.stringify(body); dropped = true; i--; continue;
    }
    const retryable = [429, 500, 502, 503, 504].includes(up.status);
    if (retryable && i < config.retries) {
      const ra = Math.min(Number(up.headers.get('retry-after')) || 0, 3);
      await up.body?.cancel().catch(() => {});
      await sleep(ra ? ra * 1000 : 500 * 2 ** i); continue;
    }
    await up.body?.cancel().catch(() => {});
    if (up.status === 404) registry.markUnavailable(rec, 'http_404');
    if (up.status === 429) throw new HttpError(429, 'provider_rate_limited', 'The AI provider rate limit was reached. Try again shortly.');
    if (up.status === 401 || up.status === 403) throw new HttpError(502, 'provider_auth', 'The server\'s provider credentials were rejected');
    if (up.status === 404) throw new HttpError(502, 'model_gone', 'This model is no longer available');
    throw new HttpError(502, 'provider_error', `The AI provider returned HTTP ${up.status}`);
  }

  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
  try {
    for await (const chunk of up.body) res.write(chunk);
  } catch (e) {
    if (!ac.signal.aborted) res.write(`data: ${JSON.stringify({ error: { code: 'stream_interrupted', message: redact('Connection to the AI provider was interrupted') } })}\n\n`);
  }
  res.end();
}


// Web-standard streaming response used by Netlify Functions.
export async function chatResponse(body, requestSignal) {
  const v = validate(body);
  const rec = registry.get(v.provider_id, v.model_id);
  const gate = registry.servable(rec);
  if (!gate.ok) throw new HttpError(403, 'model_not_available', gate.reason);
  const p = getProvider(v.provider_id);
  if (!p?.key) throw new HttpError(503, 'provider_not_configured', 'Provider has no API key on the server');
  let payload = JSON.stringify({
    model: rec.model_id, stream: true, temperature: v.t, max_tokens: v.mt,
    messages: v.system ? [{ role: 'system', content: v.system }, ...v.msgs] : v.msgs,
  });
  const ac = new AbortController();
  if (requestSignal?.aborted) ac.abort();
  else requestSignal?.addEventListener('abort', () => ac.abort(), { once: true });
  let up;
  for (let i = 0; i <= config.retries; i++) {
    try {
      up = await fetchT(`${p.baseUrl}/chat/completions`, { method: 'POST', headers: headers(p), body: payload }, config.timeoutMs, ac.signal);
    } catch (e) {
      if (ac.signal.aborted) throw new HttpError(499, 'request_aborted', 'Request cancelled');
      if (i < config.retries) { await sleep(500 * 2 ** i); continue; }
      throw new HttpError(504, 'provider_timeout', 'The AI provider did not respond in time');
    }
    if (up.ok) break;
    // Many models allow fewer output tokens than requested: step the limit down and retry.
    const sent = JSON.parse(payload);
    if ([400, 413, 422].includes(up.status) && sent.max_tokens > 4096) {
      await up.body?.cancel().catch(() => {});
      payload = JSON.stringify({ ...sent, max_tokens: sent.max_tokens > 8192 ? 8192 : 4096 }); i--; continue;
    }
    const retryable = [429, 500, 502, 503, 504].includes(up.status);
    if (retryable && i < config.retries) {
      const ra = Math.min(Number(up.headers.get('retry-after')) || 0, 3);
      await up.body?.cancel().catch(() => {});
      await sleep(ra ? ra * 1000 : 500 * 2 ** i); continue;
    }
    await up.body?.cancel().catch(() => {});
    if (up.status === 404) registry.markUnavailable(rec, 'http_404');
    if (up.status === 429) throw new HttpError(429, 'provider_rate_limited', 'The AI provider rate limit was reached. Try again shortly.');
    if (up.status === 401 || up.status === 403) throw new HttpError(502, 'provider_auth', 'The server\'s provider credentials were rejected');
    if (up.status === 404) throw new HttpError(502, 'model_gone', 'This model is no longer available');
    throw new HttpError(502, 'provider_error', `The AI provider returned HTTP ${up.status}`);
  }
  const reader = up.body.getReader();
  const stream = new ReadableStream({
    async pull(controller) {
      try { const { done, value } = await reader.read(); if (done) controller.close(); else controller.enqueue(value); }
      catch { controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ error: { code: 'stream_interrupted', message: redact('Connection to the AI provider was interrupted') } })}\n\n`)); controller.close(); }
    },
    async cancel() { ac.abort(); try { await reader.cancel(); } catch {} },
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' } });
}
