import { useState } from 'react';
import { Moon, Sun, Trash2 } from 'lucide-react';
import type { ProviderStatus, Settings } from '../types';
import { ago } from '../utils/format';

interface Props { settings: Settings; onChange: (s: Settings) => void; providers: ProviderStatus[]; freeOnly: boolean; authRequired: boolean; onClearHistory: () => void; onLogout: () => void }

const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="glass rounded-2xl p-4"><h2 className="mb-3 text-sm font-bold">{title}</h2><div className="space-y-4">{children}</div></section>
);

export default function SettingsPage({ settings: s, onChange, providers, freeOnly, authRequired, onClearHistory, onLogout }: Props) {
  const [confirm, setConfirm] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...s, [k]: v });
  return (
    <div className="scroll badge-pad h-full">
      <div className="mx-auto max-w-2xl space-y-4 p-4">
        <Card title="Hồ sơ & giao diện">
          <label className="block text-sm">Tên hiển thị
            <input value={s.profileName} onChange={(e) => set('profileName', e.target.value)} maxLength={30} className="glass focus-glass mt-1 w-full rounded-xl bg-transparent px-3 py-2 outline-none" />
          </label>
          <div className="flex gap-2">
            {(['dark', 'light'] as const).map((t) => (
              <button key={t} onClick={() => set('theme', t)} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2 text-sm font-semibold ${s.theme === t ? 'btn-brand' : 'glass'}`}>
                {t === 'dark' ? <Moon size={16} /> : <Sun size={16} />}{t === 'dark' ? 'Tối' : 'Sáng'}
              </button>
            ))}
          </div>
        </Card>

        <Card title="Tham số hội thoại">
          <label className="block text-sm">Temperature: <b>{s.temperature.toFixed(1)}</b>
            <input type="range" min={0} max={2} step={0.1} value={s.temperature} onChange={(e) => set('temperature', +e.target.value)} className="mt-2 w-full accent-[#E85D70]" />
          </label>
          <label className="block text-sm">Max tokens
            <input type="number" min={1} max={8192} value={s.maxTokens} onChange={(e) => set('maxTokens', Math.min(8192, Math.max(1, +e.target.value || 1)))} className="glass focus-glass mt-1 w-full rounded-xl bg-transparent px-3 py-2 outline-none" />
          </label>
          <label className="block text-sm">System prompt
            <textarea value={s.systemPrompt} onChange={(e) => set('systemPrompt', e.target.value.slice(0, 4000))} rows={4} placeholder="Ví dụ: Bạn là trợ lý trả lời ngắn gọn bằng tiếng Việt." className="glass focus-glass mt-1 w-full resize-none rounded-xl bg-transparent px-3 py-2 outline-none placeholder:text-muted" />
          </label>
        </Card>

        <Card title="Nhà cung cấp AI">
          <p className="text-sm text-muted">Khóa API chỉ nằm trong biến môi trường của máy chủ nên không bao giờ xuất hiện trên trình duyệt. Chế độ model: <b className="text-ink">{freeOnly ? 'Chỉ model đã được xác minh' : 'Theo quyền truy cập tài khoản'}</b>.</p>
          <ul className="space-y-2">
            {providers.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 text-sm">
                <span><b>{p.name}</b> <span className="text-muted">{p.host}</span></span>
                <span className={p.configured ? 'text-brand2' : 'text-muted'}>{p.configured ? `Đã cấu hình · quét ${ago(p.last_discovery?.at ?? null)}` : 'Chưa có khóa'}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Dữ liệu">
          {confirm ? (
            <div className="flex items-center gap-2 text-sm">
              <span className="flex-1">Xóa toàn bộ lịch sử trên thiết bị này?</span>
              <button className="btn-brand rounded-xl px-3 py-2 font-semibold" onClick={() => { onClearHistory(); setConfirm(false); }}>Xóa hết</button>
              <button className="glass rounded-xl px-3 py-2" onClick={() => setConfirm(false)}>Hủy</button>
            </div>
          ) : <button onClick={() => setConfirm(true)} className="glass flex items-center gap-2 rounded-xl px-3 py-2 text-sm"><Trash2 size={16} /> Xóa lịch sử trò chuyện</button>}
          {authRequired && <button onClick={onLogout} className="glass rounded-xl px-3 py-2 text-sm">Đăng xuất mã truy cập</button>}
        </Card>
      </div>
    </div>
  );
}
