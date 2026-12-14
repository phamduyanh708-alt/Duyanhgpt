import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Loader2, RefreshCw, Search, XCircle } from 'lucide-react';
import { admin, ApiError } from '../services/api';
import type { AdminModel, ProviderStatus } from '../types';
import TryBox from '../components/TryBox';
import { ago, ctx, price } from '../utils/format';

const sel = 'glass rounded-xl bg-transparent px-2 py-2 text-sm outline-none';
const Badge = ({ children, tone = 'mute' }: { children: React.ReactNode; tone?: 'brand' | 'mute' | 'warn' }) => (
  <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${tone === 'brand' ? 'bg-brand/20 text-brand2' : tone === 'warn' ? 'bg-yellow-500/15 text-yellow-400' : 'bg-white/10 text-muted'}`}>{children}</span>
);

export default function AdminPage() {
  const [kind, setKind] = useState<'chat' | 'image'>('chat'); const [note, setNote] = useState('');
  const [env, setEnv] = useState('');
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [draft, setDraft] = useState('');
  const [models, setModels] = useState<AdminModel[]>([]); const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState<string | null>(null); 
  const [q, setQ] = useState(''); const [fp, setFp] = useState(''); const [ff, setFf] = useState(''); const [fa, setFa] = useState(''); const [fv, setFv] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({}); const [exp, setExp] = useState<string | null>(null);

  const fail = (e: unknown) => {
    const code = e instanceof ApiError ? e.code : '';
    if (code === 'admin_token_missing') { setAuthed(false); setErr('Máy chủ chưa đọc được ADMIN_TOKEN. Trên Netlify, kiểm tra biến có scope Functions, có giá trị cho Production, rồi deploy lại.'); }
    else if (code === 'invalid_token') { setAuthed(false); setErr('ADMIN_TOKEN không đúng.'); }
    else if (code === 'unauthorized') { setAuthed(false); setErr('Chưa đăng nhập hoặc phiên đã hết hạn.'); }
    else setErr(e instanceof Error ? e.message : 'Error');
  };
  const load = useCallback(async () => {
    const r = await admin.list(); setModels(r.models); setProviders(r.providers); setErr(''); setAuthed(true);
  }, []);
  useEffect(() => {
    sessionStorage.removeItem('duyanhgpt.admin'); // drop the raw token stored by older versions
    load().catch((e) => { setAuthed(false); if (!(e instanceof ApiError && e.code === 'unauthorized')) fail(e); });
  }, [load]);
  const login = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy('login');
    try { await admin.login(draft.trim()); setDraft(''); await load(); } catch (x) { fail(x); } finally { setBusy(null); }
  };

  const act = async (id: string, f: () => Promise<unknown>) => {
    setBusy(id); setErr('');
    try { await f(); await load(); } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const shown = useMemo(() => models.filter((m) => m.kind === kind &&
    (!q || `${m.display_name} ${m.model_id}`.toLowerCase().includes(q.toLowerCase())) && (!fp || m.provider_id === fp) &&
    (!ff || m.free_tier_status === ff) && (!fa || m.availability === fa) && (!fv || (fv === 'approved' ? m.approved : !m.approved))), [models, kind, q, fp, ff, fa, fv]);
  const groups = useMemo(() => { const g = new Map<string, AdminModel[]>(); shown.forEach((m) => g.set(m.provider_id, [...(g.get(m.provider_id) || []), m])); return [...g.entries()]; }, [shown]);

  if (authed === null) return <div className="grid h-full place-items-center"><Loader2 className="animate-spin" /></div>;
  if (!authed) {
    return (
      <div className="grid h-full place-items-center p-4">
        <form className="glass w-full max-w-sm space-y-3 rounded-2xl p-5" onSubmit={login}>
          <h1 className="text-lg font-bold">Model registry</h1>
          <p className="text-sm text-muted">Nhập ADMIN_TOKEN của máy chủ để quản lý model.</p>
          <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Admin token" className="glass focus-glass w-full rounded-xl bg-transparent px-3 py-2 outline-none" />
          {err && <p className="text-sm text-brand">{err}</p>}
          <button className="btn-brand w-full rounded-xl py-2.5 font-semibold" disabled={!draft.trim() || !!busy}>Vào dashboard</button>
        </form>
      </div>
    );
  }

  const approve = (m: AdminModel) => act(m.provider_id + m.model_id, async () => {
    setNote('');
    let r = await admin.approve(m, !m.approved);
    if (m.approved) return;
    if (r.test?.skipped && r.model.free_tier_status === 'UNKNOWN' && window.confirm(`${m.model_id} chưa rõ giá. Bạn xác nhận key của bạn dùng model này miễn phí?`)) {
      await admin.pricing(m, 'FREE', 'Verified by admin');
      r = await admin.test(m);
    }
    setNote(r.model.servable.ok ? `✅ ${m.model_id} đã hiển thị trong chat` : `⚠️ ${m.model_id} chưa hiển thị: ${r.test?.test?.error || r.test?.reason || r.model.servable.reason}`);
  });

  const count = (f: (m: AdminModel) => boolean) => models.filter(f).length;
  const setPricing = (m: AdminModel, v: string) => {
    if (!v) return;
    if (v === 'FREE' && !window.confirm('Chỉ xác nhận mức giá 0₫ khi có thông tin chính thức từ nhà cung cấp. Tiếp tục?')) return;
    act(m.provider_id + m.model_id, () => admin.pricing(m, v === '__clear' ? null : v, v === '__clear' ? undefined : 'Verified by admin'));
  };

  return (
    <div className="scroll badge-pad h-full">
      <div className="mx-auto max-w-4xl space-y-4 p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[['Models', models.length], ['Model catalog', models.length], ['Approved', count((m) => m.approved)], ['Serving now', count((m) => m.servable.ok)]].map(([l, n]) => (
            <div key={l as string} className="glass rounded-2xl p-3"><div className="text-2xl font-bold">{n}</div><div className="text-xs text-muted">{l}</div></div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-brand flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold" disabled={!!busy} onClick={() => act('refresh', () => admin.refresh())}>{busy === 'refresh' ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Discover & refresh</button>
          <button className="glass flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold" disabled={!!busy} onClick={() => act('bulk', () => admin.approveFree(fp || undefined))}>{busy === 'bulk' ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Approve & test 10 models đã xác minh</button>
          <button className="glass rounded-xl px-3 py-2 text-sm" onClick={() => { admin.logout().finally(() => setAuthed(false)); }}>Đăng xuất</button>
        </div>
        {err && <p className="glass rounded-xl px-3 py-2 text-sm text-brand">{err}</p>}
        {note && <p className="glass break-words rounded-xl px-3 py-2 text-sm">{note}</p>}
        {providers.filter((p) => !p.configured || p.last_discovery?.ok === false).map((p) => <p key={p.id} className="text-xs text-muted">{p.name}: {p.configured ? `quét lỗi (${p.last_discovery?.error})` : 'chưa có API key'}</p>)}
        <details className="glass rounded-xl px-3 py-2">
          <summary className="text-sm font-semibold">🔑 Nhập API key</summary>
          <textarea value={env} onChange={(e) => setEnv(e.target.value)} rows={5} spellCheck={false} autoComplete="off" placeholder={'GEMINI_API_KEY=...\nGROQ_API_KEY=...'} className="glass mt-2 w-full rounded-lg p-2 font-mono text-xs" />
          <button disabled={!env.trim() || !!busy} className="btn-brand mt-2 w-full rounded-lg py-2 text-sm font-semibold" onClick={() => act('keys', async () => { const r = await admin.saveKeys(env); setEnv(''); await admin.refresh(); setNote(`✅ Đã lưu ${r.saved.length} dòng và quét model`); })}>{busy === 'keys' ? 'Đang lưu và quét…' : 'Lưu & quét model'}</button>
        </details>
        <div className="grid grid-cols-2 gap-2">
          {(['chat', 'image'] as const).map((k) => <button key={k} onClick={() => setKind(k)} className={`rounded-xl py-2 text-sm font-semibold ${kind === k ? 'btn-brand' : 'glass'}`}>{k === 'chat' ? 'Model chat' : 'Model tạo ảnh'} ({count((m) => m.kind === k)})</button>)}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <label className="glass focus-glass col-span-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm sm:col-span-1"><Search size={15} className="text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="w-full bg-transparent outline-none" /></label>
          <select className={sel} value={fp} onChange={(e) => setFp(e.target.value)}><option value="">All providers</option>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          
          <select className={sel} value={fa} onChange={(e) => setFa(e.target.value)}><option value="">Any availability</option><option value="available">available</option><option value="unavailable">unavailable</option><option value="deprecated">deprecated</option></select>
          <select className={sel} value={fv} onChange={(e) => setFv(e.target.value)}><option value="">Any approval</option><option value="approved">approved</option><option value="pending">pending</option></select>
        </div>

        {!models.length && <p className="glass rounded-2xl p-6 text-center text-sm text-muted">The registry is empty. Add a provider API key to the server environment, restart, then press “Discover & refresh”.</p>}
        {groups.map(([pid, list]) => {
          const p = providers.find((x) => x.id === pid); const closed = open[pid] === false;
          return (
            <section key={pid} className="glass overflow-hidden rounded-2xl">
              <button className="flex w-full items-center gap-2 px-4 py-3 text-left" onClick={() => setOpen({ ...open, [pid]: closed })}>
                {closed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                <b>{p?.name || pid}</b><span className="text-xs text-muted">{list.length} shown</span>
                <span className="ml-auto text-xs text-muted">{p?.pricing_verifiable ? 'provider metadata' : 'metadata unavailable'} · scanned {ago(p?.last_discovery?.at ?? null)}{p?.last_discovery && !p.last_discovery.ok ? ' · failed' : ''}</span>
              </button>
              {!closed && list.map((m) => {
                const id = m.provider_id + m.model_id; const spin = busy === id;
                return (
                  <div key={id} className="border-t border-[var(--border)] px-4 py-3">
                    <div className="flex items-start gap-2">
                      <button className="min-w-0 flex-1 text-left" onClick={() => setExp(exp === id ? null : id)}>
                        <div className="truncate text-sm font-semibold">{m.display_name}</div>
                        <div className="truncate font-mono text-xs text-muted">{m.model_id}</div>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          <Badge tone={m.availability === 'available' ? 'mute' : 'warn'}>{m.availability}</Badge>
                          <Badge tone={m.test?.status === 'pass' ? 'brand' : m.test ? 'warn' : 'mute'}>{m.test ? `test ${m.test.status}` : 'untested'}</Badge>
                          <Badge tone={m.free_tier_status === 'FREE' ? 'brand' : 'warn'}>{m.free_tier_status}</Badge>
                          {m.approved && <Badge tone="brand">approved</Badge>}
                          {m.servable.ok && <Badge tone="brand">serving</Badge>}
                        </div>
                      </button>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <button disabled={!!busy} onClick={() => approve(m)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${m.approved ? 'glass' : 'btn-brand'}`}>{spin ? <Loader2 size={14} className="animate-spin" /> : m.approved ? 'Revoke' : 'Approve + test'}</button>
                        <button disabled={!!busy} onClick={() => act(id, () => admin.test(m))} className="glass rounded-lg px-3 py-1.5 text-xs">Test</button>
                      </div>
                    </div>
                    <TryBox m={m} />
                    {exp === id && (
                      <div className="mt-3 space-y-2 text-xs text-muted">
                        {m.description && <p className="line-clamp-4">{m.description}</p>}
                        <p>Context {ctx(m.context_length)} · in {price(m.input_price)} · out {price(m.output_price)} · stream {String(m.streaming_support)} · vision {String(m.vision_support)} · tools {String(m.tool_call_support)}</p>
                        <p>Verified {ago(m.last_verified)}{m.test?.latency_ms ? ` · last test ${m.test.latency_ms} ms` : ''}{m.test?.error ? ` · ${m.test.error}` : ''}</p>
                        {!m.servable.ok && <p className="flex items-center gap-1"><XCircle size={13} /> Not served: {m.servable.reason}</p>}
                        {m.rate_limits && <p className="break-all font-mono">{Object.entries(m.rate_limits).filter(([k]) => k !== 'at').map(([k, v]) => `${k}=${v}`).join('  ')}</p>}
                          <select className={sel} value="" onChange={(e) => setPricing(m, e.target.value)}><option value="">Set manually…</option><option value="FREE">Đã xác minh 0₫</option><option value="PAID">PAID</option><option value="UNKNOWN">UNKNOWN</option>{m.override && <option value="__clear">Clear manual override</option>}</select>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
