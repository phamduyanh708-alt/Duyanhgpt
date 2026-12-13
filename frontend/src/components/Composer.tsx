import type { ModelInfo } from '../types';
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ImagePlus, Square } from 'lucide-react';

interface Props { imageModels: ModelInfo[]; imageId: string; onImageModel: (id: string) => void; onSend: (t: string, image: boolean) => void; onStop: () => void; streaming: boolean; disabled: boolean; hint?: string; prefill: string; onPrefillUsed: () => void }

export default function Composer({ imageModels, imageId, onImageModel, onSend, onStop, streaming, disabled, hint, prefill, onPrefillUsed }: Props) {
  const [v, setV] = useState(''); const [image, setImage] = useState(false);
  const blocked = image ? !imageModels.length : disabled; const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (prefill) { setV(prefill); onPrefillUsed(); ref.current?.focus(); } }, [prefill, onPrefillUsed]);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 200) + 'px'; } }, [v]);
  const submit = () => { const t = v.trim(); if (!t || streaming || blocked) return; onSend(t, image); setV(''); };
  return (
    <div className="mx-auto w-full max-w-3xl px-3 safe-b composer-dock">
      {image && (imageModels.length
        ? <select value={imageId} onChange={(e) => onImageModel(e.target.value)} className="glass mb-2 w-full rounded-xl bg-[var(--bg)] px-3 py-2 text-sm">{imageModels.map((m) => <option key={m.provider_id + m.model_id} value={`${m.provider_id}|${m.model_id}`}>{m.provider_name} · {m.display_name}</option>)}</select>
        : <p className="mb-2 text-center text-xs text-muted">Chưa duyệt model tạo ảnh nào (Model registry → Tạo ảnh)</p>)}
      <div className="glass focus-glass flex items-end gap-2 rounded-3xl p-2 pl-4 transition-shadow">
        <textarea
          ref={ref} rows={1} value={v} onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
          placeholder={image ? 'Mô tả ảnh cần tạo…' : disabled ? (hint || 'Chọn một model để bắt đầu') : 'Nhập tin nhắn…'}
          className="max-h-[200px] flex-1 resize-none bg-transparent py-2 text-[15px] outline-none placeholder:text-muted"
        />
        <button type="button" onClick={() => setImage((x) => !x)} aria-pressed={image} aria-label="Tạo ảnh" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${image ? 'bg-brand/25 text-brand2' : 'text-muted'}`}><ImagePlus size={20} /></button>
        {streaming && image ? null : streaming
          ? <button onClick={onStop} aria-label="Dừng" className="btn-brand grid h-10 w-10 shrink-0 place-items-center rounded-full"><Square size={16} fill="currentColor" /></button>
          : <button onClick={submit} disabled={!v.trim() || blocked} aria-label="Gửi" className="btn-brand grid h-10 w-10 shrink-0 place-items-center rounded-full"><ArrowUp size={20} /></button>}
      </div>
    </div>
  );
}
