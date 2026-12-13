import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Eye, Search, ShieldCheck, Wrench, X } from 'lucide-react';
import type { ModelInfo } from '../types';
import { ctx } from '../utils/format';

interface Props { models: ModelInfo[]; value: ModelInfo | null; onChange: (m: ModelInfo) => void; freeOnly: boolean; loading: boolean; onOpenAdmin: () => void }

export default function ModelPicker({ models, value, onChange, freeOnly, loading, onOpenAdmin }: Props) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const f = models.filter((m) => `${m.display_name} ${m.model_id} ${m.provider_name}`.toLowerCase().includes(q.toLowerCase()));
    const g = new Map<string, ModelInfo[]>();
    f.forEach((m) => g.set(m.provider_name, [...(g.get(m.provider_name) || []), m]));
    return [...g.entries()];
  }, [models, q]);

  return (
    <>
      <button onClick={() => setOpen(true)} className="glass flex max-w-[60vw] items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold md:max-w-xs">
        <span className="truncate">{value ? value.display_name : loading ? 'Đang tải…' : 'Chọn model'}</span>
        <ChevronDown size={16} className="shrink-0 text-muted" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 flex items-end bg-black/60 md:items-start md:justify-center md:pt-16" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div onClick={(e) => e.stopPropagation()} className="glass flex max-h-[78dvh] w-full flex-col rounded-t-3xl p-4 md:w-[30rem] md:rounded-3xl" style={{ background: 'color-mix(in srgb, var(--bg) 88%, transparent)' }} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ type: 'tween', duration: 0.2 }}>
              <div className="mb-3 flex items-center gap-2">
                <h2 className="text-base font-bold">Chọn model</h2>
                <button className="ml-auto p-1 text-muted" onClick={() => setOpen(false)} aria-label="Đóng"><X size={20} /></button>
              </div>
              <label className="glass focus-glass mb-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm">
                <Search size={16} className="text-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm model hoặc nhà cung cấp" className="w-full bg-transparent outline-none placeholder:text-muted" />
              </label>
              <div className="scroll -mx-1 flex-1 px-1 pb-2">
                {!models.length && (
                  <div className="py-8 text-center text-sm text-muted">
                    <p>Chưa có model nào được duyệt và kiểm thử.</p>
                    <button className="btn-brand mt-3 rounded-xl px-4 py-2 font-semibold" onClick={() => { setOpen(false); onOpenAdmin(); }}>Mở Model registry</button>
                  </div>
                )}
                {models.length > 0 && !groups.length && <p className="py-8 text-center text-sm text-muted">Không có model khớp “{q}”.</p>}
                {groups.map(([name, list]) => (
                  <div key={name} className="mb-3">
                    <div className="px-2 pb-1 text-xs font-semibold text-muted">{name}</div>
                    {list.map((m) => {
                      const sel = value?.provider_id === m.provider_id && value.model_id === m.model_id;
                      return (
                        <button key={m.model_id} onClick={() => { onChange(m); setOpen(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${sel ? 'glass' : 'hover:bg-white/5'}`}>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-semibold">{m.display_name}</span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                              <span>{ctx(m.context_length)} ngữ cảnh</span>
                              {m.vision_support && <Eye size={12} aria-label="Hình ảnh" />}
                              {m.tool_call_support && <Wrench size={12} aria-label="Công cụ" />}
                            </div>
                          </div>
                          {sel && <Check size={18} className="shrink-0 text-brand2" />}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
