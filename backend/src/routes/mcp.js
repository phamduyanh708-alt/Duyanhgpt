// Minimal MCP (Streamable HTTP) client. Admin-only: it makes the server call a URL you provide.
import { HttpError } from '../util.js';

const PRIVATE = /^(localhost|.*\.local|.*\.internal|0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i;

export async function mcp({ url, token, method, params }) {
  let u;
  try { u = new URL(url); } catch { throw new HttpError(400, 'bad_request', 'URL MCP không hợp lệ'); }
  if (u.protocol !== 'https:' || PRIVATE.test(u.hostname)) throw new HttpError(400, 'bad_request', 'MCP phải là địa chỉ https công khai');
  if (!['tools/list', 'tools/call'].includes(method)) throw new HttpError(400, 'bad_request', 'Method không hỗ trợ');
  let session;
  const send = async (body) => {
    const res = await fetch(u, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20_000),
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(session ? { 'mcp-session-id': session } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', ...body }),
    });
    if (!res.ok) throw new HttpError(502, 'mcp_error', `MCP trả về HTTP ${res.status}`);
    session = res.headers.get('mcp-session-id') || session;
    if (body.id === undefined) return null;
    // SSE replies stay open on some servers: read only until our answer arrives.
    const reader = res.body.getReader(); const dec = new TextDecoder(); let text = '';
    const match = () => {
      for (const c of [text, ...text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5))]) {
        try { const j = JSON.parse(c); if (j.id === body.id) return j; } catch { /* partial */ }
      }
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (value) text += dec.decode(value, { stream: true });
      const found = match();
      if (found) { reader.cancel().catch(() => {}); if (found.error) throw new HttpError(502, 'mcp_error', String(found.error.message).slice(0, 200)); return found.result; }
      if (done || text.length > 500_000) throw new HttpError(502, 'mcp_error', 'MCP không trả lời hợp lệ');
    }
  };
  try {
    await send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'DuyAnhGPT', version: '1.0' } } });
    await send({ method: 'notifications/initialized' });
    return await send({ id: 2, method, params: params || {} });
  } catch (e) {
    throw e instanceof HttpError ? e : new HttpError(502, 'mcp_error', 'Không kết nối được máy chủ MCP');
  }
}
