import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Play, X } from 'lucide-react';

export function Code({ children }: { children?: React.ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  const [done, setDone] = useState(false); const [preview, setPreview] = useState('');
  const text = () => ref.current?.textContent || '';
  const cls = String((children as any)?.props?.className || '');
  const save = () => {
    const lang = cls.match(/language-([\w+#-]+)/)?.[1] || 'txt';
    const ext = ({ javascript: 'js', typescript: 'ts', python: 'py', markdown: 'md', bash: 'sh', shell: 'sh', kotlin: 'kt', rust: 'rs' } as Record<string, string>)[lang] || lang;
    const name = window.prompt('Tên file', `file.${ext}`);
    if (!name) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text()], { type: 'text/plain;charset=utf-8' })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const web = /language-(html|svg)/.test(cls);
  return (
    <div className="my-2">
      <div className="flex justify-end gap-3 text-xs font-semibold text-brand2">
        {web && <button className="flex items-center gap-1" onClick={() => setPreview(text())}><Play size={13} /> Xem trước</button>}
        <button className="flex items-center gap-1" onClick={save}><Download size={13} /> Tải file</button>
        <button className="flex items-center gap-1" onClick={() => navigator.clipboard.writeText(text()).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>{done ? <Check size={13} /> : <Copy size={13} />} {done ? 'Đã chép' : 'Sao chép'}</button>
      </div>
      <pre ref={ref} className="overflow-x-auto">{children}</pre>
      {preview && <Overlay onClose={() => setPreview('')}><iframe title="Xem trước" sandbox="allow-scripts" srcDoc={preview} className="h-full w-full rounded-xl bg-white" /></Overlay>}
    </div>
  );
}

export function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col gap-2 bg-black/90 p-3 pb-20">
      <button aria-label="Đóng" onClick={onClose} className="self-end p-2 text-white"><X /></button>
      <div className="grid min-h-0 flex-1 place-items-center">{children}</div>
    </div>
  );
}

export function Zoom({ src }: { src: string }) {
  const [open, setOpen] = useState(false);
  return (<>
    <img src={src} alt="Ảnh" onClick={() => setOpen(true)} className="max-w-full cursor-zoom-in rounded-2xl" />
    {open && <Overlay onClose={() => setOpen(false)}><img src={src} alt="Ảnh phóng to" className="max-h-full max-w-full object-contain" /></Overlay>}
  </>);
}

/** Progress log shown while an answer is being produced. */
export function Steps({ started }: { started: boolean }) {
  const [s, setS] = useState(0);
  useEffect(() => { const t = setInterval(() => setS((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  return (
    <ul className="mt-2 space-y-0.5 text-xs text-muted">
      <li>✓ Đã gửi yêu cầu</li>
      <li>{started ? '✓ Model đã phản hồi' : '⏳ Đang chờ model…'}</li>
      <li>⏳ {started ? 'Đang xử lý' : 'Đã chờ'} · {s} giây</li>
    </ul>
  );
}
