import crypto from 'node:crypto';

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export const json = (res, status, obj, extra = {}) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra });
  res.end(JSON.stringify(obj));
};

export async function readBody(req, max) {
  let size = 0; const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > max) throw new HttpError(413, 'request_too_large', 'Request body is too large');
    chunks.push(c);
  }
  if (!size) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new HttpError(400, 'invalid_json', 'Request body is not valid JSON'); }
}

export function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Last line of defense: strip anything shaped like a credential from messages we log or return.
export const redact = (s) =>
  String(s ?? '').replace(/(sk-[A-Za-z0-9_-]{6}|AIza[A-Za-z0-9_-]{6}|gsk_[A-Za-z0-9]{6}|Bearer\s+[A-Za-z0-9._-]{6})[A-Za-z0-9._-]*/g, '$1***');
