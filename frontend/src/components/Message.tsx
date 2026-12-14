import { memo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { AlertTriangle, Check, Copy, RefreshCw } from 'lucide-react';
import { Code, Steps, Zoom } from './Extras';
import type { Msg } from '../types';

interface Props { msg: Msg; isLast: boolean; streaming: boolean; onRegenerate: () => void; onContinue?: () => void }

function Message({ msg, isLast, streaming, onRegenerate, onContinue }: Props) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(msg.content); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ } };

  if (msg.role === 'user') {
    return <div className="flex justify-end"><div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md px-4 py-2.5 text-[15px] btn-brand">
      {msg.files?.map((f, i) => (f.image ? <img key={i} src={f.image} alt={f.name} className="mb-2 max-h-48 rounded-xl" /> : <div key={i} className="mb-1 text-xs font-semibold opacity-90">📎 {f.name}</div>))}
      {msg.content}</div></div>;
  }
  const busy = isLast && streaming;
  return (
    <div className="flex gap-3">
      <img src="/logo-head.webp" alt="DuyanhGPT" className="mt-1 h-9 w-9 shrink-0 rounded-full ring-1 ring-red-600/60" />
      <div className="min-w-0 flex-1">
        {msg.content ? (
          <div className="md break-words text-[15px]"><ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={{ pre: Code }}>{msg.content}</ReactMarkdown></div>
        ) : busy ? <div className="dots py-3" aria-label="Đang trả lời"><span /><span /><span /></div> : null}
        {busy && <Steps started={!!msg.content} />}
        {msg.image && (
          <div className="mt-2">
            <Zoom src={msg.image} />
            <a href={msg.image} download={`nano-banana-${msg.id}.${msg.image.includes('image/jpeg') ? 'jpg' : 'png'}`} className="mt-1 inline-block text-sm font-semibold text-brand2">Tải ảnh</a>
          </div>
        )}
        {msg.audio && (
          <div className="mt-2">
            <audio src={msg.audio} controls className="w-full" />
            <a href={msg.audio} download={`duyanhgpt-${msg.id}.mp3`} className="mt-1 inline-block text-sm font-semibold text-brand2">Tải bài hát</a>
          </div>
        )}
        {msg.video && (
          <div className="mt-2">
            <video src={msg.video} controls playsInline className="max-w-full rounded-2xl" />
            <a href={msg.video} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm font-semibold text-brand2">Mở / tải video</a>
            <button onClick={(e) => (e.currentTarget.parentElement?.querySelector('video') as HTMLVideoElement)?.requestFullscreen()} className="ml-4 text-sm font-semibold text-brand2">Phóng to</button>
          </div>
        )}
        {msg.error && (
          <div className="glass mt-2 flex items-start gap-2 rounded-xl px-3 py-2 text-sm">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-brand" />
            <div className="flex-1"><p>{msg.error}</p>
              {msg.kind !== 'image' && <button onClick={onRegenerate} className="mt-1 flex items-center gap-1 font-semibold text-brand2"><RefreshCw size={14} /> Thử lại</button>}
            </div>
          </div>
        )}
        {!busy && msg.content && (
          <div className="mt-1 flex items-center gap-1 text-muted">
            <button onClick={copy} className="flex items-center gap-1 rounded-lg p-1.5 text-xs hover:text-ink" aria-label="Sao chép">{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Đã chép' : ''}</button>
            {isLast && msg.kind !== 'image' && <button onClick={onRegenerate} className="rounded-lg p-1.5 hover:text-ink" aria-label="Tạo lại câu trả lời"><RefreshCw size={15} /></button>}
            {isLast && !msg.kind && onContinue && <button onClick={onContinue} className="rounded-lg px-1.5 text-xs font-semibold text-brand2">Viết tiếp</button>}
            {msg.model && <span className="ml-1 truncate text-xs">{msg.model}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
export default memo(Message);
