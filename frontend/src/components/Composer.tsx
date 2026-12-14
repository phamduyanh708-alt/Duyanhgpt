import { readAttachment } from '../utils/attach';
import type { Attachment } from '../types';
import type { ModelInfo } from '../types';
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Music, FileText, Film, Image as ImageIcon, ImagePlus, Loader2, Mic, Plus, Square, X } from 'lucide-react';

interface Props { imageModels: ModelInfo[]; imageId: string; onImageModel: (id: string) => void; onSend: (t: string, image: boolean, files: Attachment[], video: boolean, think: boolean, music: boolean) => void; onStop: () => void; streaming: boolean; disabled: boolean; hint?: string; prefill: string; onPrefillUsed: () => void }

export default function Composer({ imageModels, imageId, onImageModel, onSend, onStop, streaming, disabled, hint, prefill, onPrefillUsed }: Props) {
  const [think, setThink] = useState(false); const [music, setMusic] = useState(false); const [video, setVideo] = useState(false); const [v, setV] = useState(''); const [image, setImage] = useState(false);
  const [files, setFiles] = useState<Attachment[]>([]); const [menu, setMenu] = useState(false);
  const [reading, setReading] = useState(false); const [listening, setListening] = useState(false); const [warn, setWarn] = useState('');
  const rec = useRef<any>(null);
  const photo = useRef<HTMLInputElement>(null); const docs = useRef<HTMLInputElement>(null);
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []); e.target.value = ''; setMenu(false); setWarn(''); setReading(true);
    try { for (const f of list.slice(0, 4)) { const a = await readAttachment(f); setFiles((x) => [...x, a].slice(0, 4)); } }
    catch (x) { setWarn(x instanceof Error ? x.message : 'Không đọc được tệp'); }
    finally { setReading(false); }
  };
  const voice = () => {
    if (listening) { rec.current?.stop(); return; }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setWarn('Trình duyệt này không hỗ trợ nhập bằng giọng nói'); return; }
    const r = new SR(); const base = v ? v + ' ' : '';
    r.lang = 'vi-VN'; r.interimResults = true; r.continuous = true;
    r.onresult = (e: any) => setV(base + Array.from(e.results as ArrayLike<any>).map((x) => x[0].transcript).join(''));
    r.onerror = (e: any) => setWarn(e.error === 'not-allowed' ? 'Hãy cho phép web dùng micro' : 'Không nghe được, thử lại');
    r.onend = () => setListening(false);
    rec.current = r; setWarn(''); setListening(true); r.start();
  };
  const blocked = video || music ? false : image ? !imageModels.length && !files.some((f) => f.image) : disabled;
  const ready = (!!v.trim() || (!image && !video && !music && files.length > 0)) && !blocked && !reading; const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (prefill) { setV(prefill); onPrefillUsed(); ref.current?.focus(); } }, [prefill, onPrefillUsed]);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 200) + 'px'; } }, [v]);
  const submit = () => { if (!ready || streaming) return; rec.current?.abort(); onSend(v.trim(), image, files, video, think, music); setV(''); setFiles([]); };
  return (
    <div className="mx-auto w-full max-w-3xl px-3 safe-b composer-dock">
      {image && (imageModels.length
        ? <select value={imageId} onChange={(e) => onImageModel(e.target.value)} className="glass mb-2 w-full rounded-xl bg-[var(--bg)] px-3 py-2 text-sm">{imageModels.map((m) => <option key={m.provider_id + m.model_id} value={`${m.provider_id}|${m.model_id}`}>{m.provider_name} · {m.display_name}</option>)}</select>
        : <p className="mb-2 text-center text-xs text-muted">Chưa duyệt model tạo ảnh nào (Model registry → Tạo ảnh)</p>)}
      {warn && <p className="mb-2 text-center text-xs text-brand">{warn}</p>}
      {(files.length > 0 || reading) && (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {files.map((f, i) => (
            <span key={i} className="glass flex max-w-[11rem] items-center gap-2 rounded-xl p-1.5 text-xs">
              {f.image ? <img src={f.image} alt="" className="h-9 w-9 rounded-lg object-cover" /> : <FileText size={18} />}
              <span className="truncate">{f.name}</span>
              <button aria-label="Bỏ tệp" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}><X size={14} /></button>
            </span>
          ))}
          {reading && <Loader2 size={18} className="animate-spin" />}
        </div>
      )}
      {menu && (
        <div className="glass mb-2 w-52 overflow-hidden rounded-2xl text-sm">
          <button className="flex w-full items-center gap-3 px-4 py-3" onClick={() => { photo.current?.click(); }}><ImageIcon size={18} /> Gửi ảnh</button>
          <button className="flex w-full items-center gap-3 px-4 py-3" onClick={() => { setImage(false); setVideo(false); docs.current?.click(); }}><FileText size={18} /> Gửi tài liệu</button>
          <button className="flex w-full items-center gap-3 px-4 py-3" onClick={() => { setImage((x) => !x); setVideo(false); setMusic(false); setMenu(false); }}><ImagePlus size={18} /> {image ? 'Tắt tạo ảnh' : 'Tạo ảnh'}</button>
          <button className="flex w-full items-center gap-3 px-4 py-3" onClick={() => { setVideo((x) => !x); setImage(false); setMusic(false); setMenu(false); }}><Film size={18} /> {video ? 'Tắt tạo video' : 'Tạo video (free)'}</button>
          <button className="flex w-full items-center gap-3 px-4 py-3" onClick={() => { setMusic((x) => !x); setImage(false); setVideo(false); setMenu(false); }}><Music size={18} /> {music ? 'Tắt tạo nhạc' : 'Tạo nhạc, hát'}</button>
        </div>
      )}
      <button type="button" onClick={() => setThink((x) => !x)} aria-pressed={think} className={`glass mb-2 rounded-full px-3 py-1 text-xs font-semibold ${think ? 'text-brand2 ring-1 ring-brand' : 'text-muted'}`}>🧠 DeepThink{think ? ' · bật' : ''}</button>
      <input ref={photo} type="file" accept="image/*" multiple hidden onChange={pick} />
      <input ref={docs} type="file" accept=".zip,.pdf,.docx,.txt,.md,.csv,.json,.log,.js,.ts,.tsx,.jsx,.py,.java,.go,.rs,.c,.cpp,.html,.css,.xml,.yml,.yaml,.sh,text/*" multiple hidden onChange={pick} />
      <div className="composer-box glass focus-glass flex items-end gap-1 rounded-3xl p-2 transition-shadow">
        <button type="button" onClick={() => setMenu((x) => !x)} aria-label="Thêm" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${image || video || music ? 'bg-brand/25 text-brand2' : 'text-muted'}`}><Plus size={22} /></button>
        <textarea
          ref={ref} rows={1} value={v} onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
          placeholder={music ? 'Mô tả bài hát hoặc dán lời…' : video ? 'Mô tả video cần tạo…' : image ? 'Mô tả ảnh cần tạo…' : disabled ? (hint || 'Chọn một model để bắt đầu') : 'Nhập tin nhắn…'}
          className="max-h-[200px] min-w-0 flex-1 resize-none bg-transparent py-2 text-[15px] outline-none placeholder:text-muted"
        />
        <button type="button" onClick={voice} aria-pressed={listening} aria-label="Nhập bằng giọng nói" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${listening ? 'animate-pulse bg-brand/25 text-brand2' : 'text-muted'}`}><Mic size={20} /></button>
        {streaming && image ? null : streaming
          ? <button onClick={onStop} aria-label="Dừng" className="btn-brand grid h-10 w-10 shrink-0 place-items-center rounded-full"><Square size={16} fill="currentColor" /></button>
          : <button onClick={submit} disabled={!ready} aria-label="Gửi" className="btn-brand grid h-10 w-10 shrink-0 place-items-center rounded-full"><ArrowUp size={20} /></button>}
      </div>
    </div>
  );
}
