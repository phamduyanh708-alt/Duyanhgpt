import type { AdminModel, ModelInfo, ProviderStatus } from '../types';

const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/+$/, '') || '';
export class ApiError extends Error { constructor(msg: string, public code?: string, public status?: number) { super(msg); } }

const auth = (t?: string) => ({ 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) });

// Kept in memory only (for split-origin setups); same-origin sessions use an HttpOnly cookie.
let adminBearer: string | undefined;

async function call<T>(path: string, token?: string, body?: unknown): Promise<T> {
  let res: Response;
  try { res = await fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: auth(token), body: body ? JSON.stringify(body) : undefined }); }
  catch { throw new ApiError('Cannot reach the server. Check your connection.', 'network'); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(data?.error?.message || `Lỗi Netlify Function (HTTP ${res.status})`, data?.error?.code || 'function_failure', res.status);
  return data as T;
}

export const getHealth = () => call<{ ok: boolean; free_only: boolean; auth_required: boolean; providers_configured: number }>('/api/health');
export const getModels = (t?: string) => call<{ free_only: boolean; models: ModelInfo[]; image_models?: ModelInfo[] }>('/api/models', t);
export const getProviders = (t?: string) => call<{ providers: ProviderStatus[] }>('/api/providers', t);
type Result = { model: AdminModel; test: { skipped?: boolean; reason?: string; test?: { status: string; error?: string } } | null };
const adm = <T = Result>(path: string, body?: unknown) => call<T>('/api/admin/' + path, adminBearer, body);
export const admin = {
  login: async (token: string) => {
    await call('/api/admin/login', undefined, { token });
    adminBearer = /^[\x21-\x7e]+$/.test(token) ? token : undefined;
  },
  logout: async () => { adminBearer = undefined; await call('/api/admin/logout', undefined, {}); },
  mcp: (body: { url: string; token?: string; method: string; params?: unknown }) => adm<any>('mcp', body),
  saveKeys: (env: string) => adm<{ saved: string[] }>('keys', { env }),
  tryModel: (m: AdminModel, prompt: string) => adm<{ text?: string; image?: string; error?: string; ms: number }>('try', { provider_id: m.provider_id, model_id: m.model_id, prompt }),
  list: () => adm<{ models: AdminModel[]; providers: ProviderStatus[] }>('models'),
  refresh: (provider_id?: string) => adm('refresh', { provider_id, retest: false }),
  approve: (m: AdminModel, approved: boolean) => adm('model/approve', { provider_id: m.provider_id, model_id: m.model_id, approved }),
  test: (m: AdminModel) => adm('model/test', { provider_id: m.provider_id, model_id: m.model_id }),
  pricing: (m: AdminModel, status: string | null, note?: string) => adm('model/pricing', { provider_id: m.provider_id, model_id: m.model_id, status, note }),
  approveFree: (provider_id?: string) => adm<{ processed: number }>('approve-free', { provider_id, limit: 10 }),
};

export const video = (body: { prompt: string; image?: string } | { id: string }, token?: string) => call<{ id?: string; status?: string; url?: string | null }>('/api/video', token, body);
export const generateMusic = (prompt: string, token?: string) => call<{ audio: string; text: string }>('/api/music', token, { prompt });
export const generateImage = (prompt: string, m?: ModelInfo, token?: string, image?: string) => call<{ image: string; text: string }>('/api/image', token, { prompt, image, provider_id: m?.provider_id, model_id: m?.model_id });

export interface ChatBody { provider_id: string; model_id: string; messages: { role: string; content: string }[]; temperature: number; max_tokens: number; system: string }

export async function streamChat(body: ChatBody, token: string | undefined, signal: AbortSignal, onDelta: (t: string) => void): Promise<'done' | 'cut'> {
  let got = false; let finish = '';
  let res: Response;
  try { res = await fetch(BASE + '/api/chat', { method: 'POST', headers: auth(token), body: JSON.stringify(body), signal }); }
  catch (e) { if (signal.aborted) return 'done'; throw new ApiError('Cannot reach the server. Check your connection.', 'network'); }
  if (!res.ok) { const d = await res.json().catch(() => ({})); throw new ApiError(d?.error?.message || `HTTP ${res.status}`, d?.error?.code, res.status); }
  const reader = res.body!.getReader(); const dec = new TextDecoder(); let buf = '';
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        const d = line.slice(5).trim(); if (d === '[DONE]') return finish === 'length' ? 'cut' : 'done';
        let j: any; try { j = JSON.parse(d); } catch { continue; }
        if (j.error) throw new ApiError(j.error.message, j.error.code);
        const t = j.choices?.[0]?.delta?.content; if (t) { got = true; onDelta(t); }
        finish = j.choices?.[0]?.finish_reason || finish;
      }
    }
    return finish === 'stop' || !got ? 'done' : 'cut';
  } catch (e) { if (signal.aborted) return 'done'; if (got && !(e instanceof ApiError)) return 'cut'; throw e; }
}
