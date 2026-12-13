import type { AdminModel, ModelInfo, ProviderStatus } from '../types';

const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/+$/, '') || '';
export class ApiError extends Error { constructor(msg: string, public code?: string, public status?: number) { super(msg); } }

const auth = (t?: string) => ({ 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) });

async function call<T>(path: string, token?: string, body?: unknown): Promise<T> {
  let res: Response;
  try { res = await fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: auth(token), body: body ? JSON.stringify(body) : undefined }); }
  catch { throw new ApiError('Cannot reach the server. Check your connection.', 'network'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data?.error?.message || `HTTP ${res.status}`, data?.error?.code, res.status);
  return data as T;
}

export const getHealth = () => call<{ ok: boolean; free_only: boolean; auth_required: boolean; providers_configured: number }>('/api/health');
export const getModels = (t?: string) => call<{ free_only: boolean; models: ModelInfo[] }>('/api/models', t);
export const getProviders = (t?: string) => call<{ providers: ProviderStatus[] }>('/api/providers', t);
export const admin = {
  list: (t: string) => call<{ models: AdminModel[]; providers: ProviderStatus[] }>('/api/admin/models', t),
  refresh: (t: string, provider_id?: string) => call('/api/admin/refresh', t, { provider_id }),
  approve: (t: string, m: AdminModel, approved: boolean) => call('/api/admin/model/approve', t, { provider_id: m.provider_id, model_id: m.model_id, approved }),
  test: (t: string, m: AdminModel) => call('/api/admin/model/test', t, { provider_id: m.provider_id, model_id: m.model_id }),
  pricing: (t: string, m: AdminModel, status: string | null, note?: string) => call('/api/admin/model/pricing', t, { provider_id: m.provider_id, model_id: m.model_id, status, note }),
  approveFree: (t: string, provider_id?: string) => call<{ processed: number }>('/api/admin/approve-free', t, { provider_id, limit: 10 }),
};

export interface ChatBody { provider_id: string; model_id: string; messages: { role: string; content: string }[]; temperature: number; max_tokens: number; system: string }

export async function streamChat(body: ChatBody, token: string | undefined, signal: AbortSignal, onDelta: (t: string) => void) {
  let res: Response;
  try { res = await fetch(BASE + '/api/chat', { method: 'POST', headers: auth(token), body: JSON.stringify(body), signal }); }
  catch (e) { if (signal.aborted) return; throw new ApiError('Cannot reach the server. Check your connection.', 'network'); }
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
        const d = line.slice(5).trim(); if (d === '[DONE]') return;
        let j: any; try { j = JSON.parse(d); } catch { continue; }
        if (j.error) throw new ApiError(j.error.message, j.error.code);
        const t = j.choices?.[0]?.delta?.content; if (t) onDelta(t);
      }
    }
  } catch (e) { if (signal.aborted) return; throw e; }
}
