import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Square } from 'lucide-react';

interface Props { onSend: (t: string) => void; onStop: () => void; streaming: boolean; disabled: boolean; hint?: string; prefill: string; onPrefillUsed: () => void }

export default function Composer({ onSend, onStop, streaming, disabled, hint, prefill, onPrefillUsed }: Props) {
  const [v, setV] = useState(''); const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (prefill) { setV(prefill); onPrefillUsed(); ref.current?.focus(); } }, [prefill, onPrefillUsed]);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 200) + 'px'; } }, [v]);
  const submit = () => { const t = v.trim(); if (!t || streaming || disabled) return; onSend(t); setV(''); };
  return (
    <div className="mx-auto w-full max-w-3xl px-3 safe-b">
      <div className="glass focus-glass flex items-end gap-2 rounded-3xl p-2 pl-4 transition-shadow">
        <textarea
          ref={ref} rows={1} value={v} onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
          placeholder={disabled ? (hint || 'Chọn một model để bắt đầu') : 'Nhập tin nhắn…'}
          className="max-h-[200px] flex-1 resize-none bg-transparent py-2 text-[15px] outline-none placeholder:text-muted"
        />
        {streaming
          ? <button onClick={onStop} aria-label="Dừng" className="btn-brand grid h-10 w-10 shrink-0 place-items-center rounded-full"><Square size={16} fill="currentColor" /></button>
          : <button onClick={submit} disabled={!v.trim() || disabled} aria-label="Gửi" className="btn-brand grid h-10 w-10 shrink-0 place-items-center rounded-full"><ArrowUp size={20} /></button>}
      </div>
    </div>
  );
}
