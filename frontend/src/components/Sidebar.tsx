import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, MessageSquare, Pencil, Plus, Search, Settings as Cog, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';
import type { Conv } from '../types';

interface Props {
  convs: Conv[]; activeId: string | null; view: string; profileName: string; open: boolean;
  onClose: () => void; onSelect: (id: string) => void; onNew: () => void; onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void; onNav: (v: 'settings' | 'admin') => void;
}

function Body(p: Props) {
  const [q, setQ] = useState(''); const [edit, setEdit] = useState<string | null>(null); const [val, setVal] = useState('');
  const list = p.convs.filter((c) => c.title.toLowerCase().includes(q.toLowerCase()));
  const commit = () => { if (edit && val.trim()) p.onRename(edit, val.trim()); setEdit(null); };
  return (
    <div className="flex h-full flex-col gap-3 p-3 safe-t">
      <div className="flex items-center gap-2 px-1 pt-1">
        <div className="grid h-9 w-9 place-items-center rounded-xl btn-brand"><Sparkles size={18} /></div>
        <span className="text-lg font-bold tracking-tight">DuyAnhGPT</span>
        <button className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-muted md:hidden" onClick={p.onClose} aria-label="Đóng menu"><X size={20} /></button>
      </div>
      <button onClick={p.onNew} className="btn-brand flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold"><Plus size={18} /> Cuộc trò chuyện mới</button>
      <label className="glass focus-glass flex items-center gap-2 rounded-xl px-3 py-2 text-sm">
        <Search size={16} className="text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm hội thoại" className="w-full bg-transparent outline-none placeholder:text-muted" />
      </label>
      <div className="scroll -mx-1 flex-1 space-y-1 px-1">
        {!list.length && <p className="px-2 py-6 text-center text-sm text-muted">{q ? 'Không tìm thấy hội thoại nào.' : 'Chưa có hội thoại. Hãy bắt đầu một cuộc trò chuyện mới.'}</p>}
        {list.map((c) => (
          <div key={c.id} className={`group flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm ${c.id === p.activeId && p.view === 'chat' ? 'glass' : 'hover:bg-white/5'}`}>
            <MessageSquare size={15} className="shrink-0 text-muted" />
            {edit === c.id ? (
              <input autoFocus value={val} onChange={(e) => setVal(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEdit(null); }} className="w-full bg-transparent outline-none" />
            ) : (
              <button className="min-w-0 flex-1 truncate text-left" onClick={() => p.onSelect(c.id)}>{c.title || 'Cuộc trò chuyện mới'}</button>
            )}
            {edit === c.id ? <Check size={15} className="text-brand2" /> : (
              <span className="flex shrink-0 gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100">
                <button aria-label="Đổi tên" className="p-1 text-muted hover:text-ink" onClick={() => { setEdit(c.id); setVal(c.title); }}><Pencil size={14} /></button>
                <button aria-label="Xóa" className="p-1 text-muted hover:text-brand" onClick={() => p.onDelete(c.id)}><Trash2 size={14} /></button>
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="space-y-1 border-t border-[var(--border)] pt-3">
        <button onClick={() => p.onNav('admin')} className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/5 ${p.view === 'admin' ? 'glass' : ''}`}><ShieldCheck size={16} className="text-muted" /> Model registry</button>
        <button onClick={() => p.onNav('settings')} className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/5 ${p.view === 'settings' ? 'glass' : ''}`}><Cog size={16} className="text-muted" /> Cài đặt</button>
        <div className="flex items-center gap-2 px-3 py-2 safe-b">
          <div className="grid h-8 w-8 place-items-center rounded-full btn-brand text-sm font-bold">{(p.profileName || 'B').slice(0, 1).toUpperCase()}</div>
          <span className="truncate text-sm">{p.profileName || 'Bạn'}</span>
        </div>
      </div>
    </div>
  );
}

export default function Sidebar(p: Props) {
  return (
    <>
      <aside className="glass hidden h-full w-72 shrink-0 border-y-0 border-l-0 md:block"><Body {...p} /></aside>
      <AnimatePresence>
        {p.open && (
          <div className="fixed inset-0 z-40 md:hidden">
            <motion.div className="absolute inset-0 bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={p.onClose} />
            <motion.aside className="glass absolute inset-y-0 left-0 w-[82%] max-w-sm" style={{ background: 'var(--bg)' }} initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'tween', duration: 0.22 }}>
              <Body {...p} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
