import type { Conv } from '../types';

// Storage adapter. Swap LocalStore for a Supabase implementation later; the app only uses this interface.
export interface ConversationStore { load(): Promise<Conv[]>; save(all: Conv[]): Promise<void> }

const KEY = 'duyanhgpt.conversations.v1';
export const localStore: ConversationStore = {
  async load() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } },
  async save(all) { try { localStorage.setItem(KEY, JSON.stringify(all.slice(0, 200).map((c) => ({ ...c, messages: c.messages.map(({ image, audio, files, ...rest }) => { const m = files ? { ...rest, files: files.map(({ image: _, ...f }) => f) } : rest; return image ? { ...m, content: `${m.content}\n\n_(Ảnh không được lưu sau khi tải lại.)_` } : m; }) })))); } catch { /* quota */ } },
};

export const kv = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('duyanhgpt.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('duyanhgpt.' + k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k: string) { localStorage.removeItem('duyanhgpt.' + k); },
};
