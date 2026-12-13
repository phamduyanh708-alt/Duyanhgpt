import { useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import { admin } from '../services/api';
import type { AdminModel } from '../types';

export default function TryBox({ m }: { m: AdminModel }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState(m.kind === 'image' ? 'Một chú mèo phi hành gia' : 'Xin chào, bạn là model nào?');
  const [out, setOut] = useState<Awaited<ReturnType<typeof admin.tryModel>> | null>(null);
  const run = async () => {
    setBusy(true); setOut(null);
    try { setOut(await admin.tryModel(m, prompt)); } catch (e) { setOut({ error: e instanceof Error ? e.message : 'Lỗi', ms: 0 }); } finally { setBusy(false); }
  };
  if (!open) return <button onClick={() => setOpen(true)} className="mt-2 flex items-center gap-1 text-xs font-semibold text-brand2"><Play size={13} /> Dùng thử</button>;
  return (
    <div className="mt-2 space-y-2">
      <div className="flex gap-2">
        <input value={prompt} onChange={(e) => setPrompt(e.target.value)} className="glass min-w-0 flex-1 rounded-lg px-3 py-2 text-sm" />
        <button disabled={busy || !prompt.trim()} onClick={run} className="btn-brand rounded-lg px-3 text-xs font-semibold">{busy ? <Loader2 size={14} className="animate-spin" /> : 'Gửi'}</button>
      </div>
      {out && (
        <div className="glass rounded-lg p-3 text-sm">
          {out.error && <p className="break-words text-brand">{out.error}</p>}
          {out.text && <p className="whitespace-pre-wrap break-words">{out.text}</p>}
          {out.image && <img src={out.image} alt="Ảnh thử" className="max-w-full rounded-lg" />}
          {!!out.ms && <p className="mt-1 text-xs text-muted">{(out.ms / 1000).toFixed(1)} giây</p>}
        </div>
      )}
    </div>
  );
}
