import Plugins from '../components/Plugins';
import { useState } from 'react';
import { ChevronRight, Cpu, Database, Moon, Palette, Plug, SlidersHorizontal, Sparkles, Sun, Trash2, type LucideIcon } from 'lucide-react';
import type { ProviderStatus, Settings } from '../types';
import { ago } from '../utils/format';

interface Props { settings: Settings; onChange: (s: Settings) => void; providers: ProviderStatus[]; freeOnly: boolean; authRequired: boolean; onClearHistory: () => void; onLogout: () => void }

// Grouped, tap-to-open rows.
const Group = ({ children }: { children: React.ReactNode }) => <div className="glass divide-y divide-[var(--border)] overflow-hidden rounded-2xl">{children}</div>;
const Card = ({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: React.ReactNode }) => (
  <details className="group">
    <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 text-[15px]"><Icon size={20} className="text-muted" /><span className="flex-1">{title}</span><ChevronRight size={18} className="text-muted transition-transform group-open:rotate-90" /></summary>
    <div className="space-y-4 px-4 pb-4">{children}</div>
  </details>
);

export default function SettingsPage({ settings: s, onChange, providers, freeOnly, authRequired, onClearHistory, onLogout }: Props) {
  const [confirm, setConfirm] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...s, [k]: v });
  return (
    <div className="scroll badge-pad h-full">
      <div className="mx-auto max-w-2xl space-y-5 p-4">
        <h1 className="text-center text-lg font-semibold">Cài đặt</h1>
        <div className="flex items-center gap-3 px-1">
          <span className="btn-brand grid h-12 w-12 place-items-center rounded-full text-lg font-bold">{(s.profileName.trim()[0] || 'D').toUpperCase()}</span>
          <b>{s.profileName || 'Bạn'}</b>
        </div>
        <Group>
        <Card title="Hồ sơ & giao diện" icon={Palette}>
          <label className="block text-sm">Tên hiển thị
            <input value={s.profileName} onChange={(e) => set('profileName', e.target.value)} maxLength={30} className="glass focus-glass mt-1 w-full rounded-xl bg-transparent px-3 py-2 outline-none" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(['dark', 'light', 'clay', 'onyx'] as const).map((t) => (
              <button key={t} onClick={() => set('theme', t)} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2 text-sm font-semibold ${s.theme === t ? 'btn-brand' : 'glass'}`}>
                {t === 'light' ? <Sun size={16} /> : <Moon size={16} />}{{ dark: 'Tối', light: 'Sáng', clay: 'Đất nặn tím', onyx: 'Đen tuyền' }[t]}
              </button>
            ))}
          </div>
        </Card>

        <Card title="Tham số model" icon={SlidersHorizontal}>
          <label className="block text-sm">Temperature: <b>{s.temperature.toFixed(1)}</b>
            <input type="range" min={0} max={2} step={0.1} value={s.temperature} onChange={(e) => set('temperature', +e.target.value)} className="mt-2 w-full accent-[#E85D70]" />
          </label>
          <label className="block text-sm">Max tokens
            <input type="number" min={1} max={65536} value={s.maxTokens} onChange={(e) => set('maxTokens', Math.min(65536, Math.max(1, +e.target.value || 1)))} className="glass focus-glass mt-1 w-full rounded-xl bg-transparent px-3 py-2 outline-none" />
          </label>
        </Card>

        <Card title="Cá nhân hoá" icon={Sparkles}>
          <label className="block text-sm">Hướng dẫn riêng cho AI
            <textarea value={s.systemPrompt} onChange={(e) => set('systemPrompt', e.target.value.slice(0, 4000))} rows={4} placeholder="Ví dụ: Bạn là trợ lý trả lời ngắn gọn bằng tiếng Việt." className="glass focus-glass mt-1 w-full resize-none rounded-xl bg-transparent px-3 py-2 outline-none placeholder:text-muted" />
          </label>
        </Card>
        </Group>

        <Group>
        <Card title="Plugins & MCP" icon={Plug}>
          <Plugins />
        </Card>
        <Card title="Nhà cung cấp AI" icon={Cpu}>
          <p className="text-sm text-muted">Khóa API chỉ nằm trên máy chủ nên không bao giờ xuất hiện trên trình duyệt. Chế độ model: <b className="text-ink">{freeOnly ? 'Chỉ model đã được xác minh' : 'Theo quyền truy cập tài khoản'}</b>.</p>
          <ul className="space-y-2">
            {providers.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 text-sm">
                <span><b>{p.name}</b> <span className="text-muted">{p.host}</span></span>
                <span className={p.configured ? 'text-brand2' : 'text-muted'}>{p.configured ? `Đã cấu hình · quét ${ago(p.last_discovery?.at ?? null)}` : 'Chưa có khóa'}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Dữ liệu & quyền riêng tư" icon={Database}>
          {confirm ? (
            <div className="flex items-center gap-2 text-sm">
              <span className="flex-1">Xóa toàn bộ lịch sử trên thiết bị này?</span>
              <button className="btn-brand rounded-xl px-3 py-2 font-semibold" onClick={() => { onClearHistory(); setConfirm(false); }}>Xóa hết</button>
              <button className="glass rounded-xl px-3 py-2" onClick={() => setConfirm(false)}>Hủy</button>
            </div>
          ) : <button onClick={() => setConfirm(true)} className="glass flex items-center gap-2 rounded-xl px-3 py-2 text-sm"><Trash2 size={16} /> Xóa lịch sử trò chuyện</button>}
          {authRequired && <button onClick={onLogout} className="glass rounded-xl px-3 py-2 text-sm">Đăng xuất mã truy cập</button>}
        </Card>
        </Group>
      </div>
    </div>
  );
}
