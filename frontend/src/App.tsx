import type { Attachment } from './types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, SquarePen } from 'lucide-react';
import MusicPlayer from './components/MusicPlayer';
import Sidebar from './components/Sidebar';
import ModelPicker from './components/ModelPicker';
import Message from './components/Message';
import Composer from './components/Composer';
import Welcome from './components/Welcome';
import SettingsPage from './pages/Settings';
import AdminPage from './pages/Admin';
import { useChat } from './hooks/useChat';
import { ApiError, getHealth, getModels, getProviders } from './services/api';
import { kv, localStore } from './services/storage';
import type { Conv, ModelInfo, ModelRef, ProviderStatus, Settings } from './types';
import { uid } from './utils/format';

const DEFAULTS: Settings = { temperature: 0.7, maxTokens: 32768, systemPrompt: '', theme: 'dark', profileName: '' };
type View = 'chat' | 'settings' | 'admin';

function AccessGate({ onSubmit, error }: { onSubmit: (t: string) => void; error: string }) {
  const [v, setV] = useState('');
  return (
    <div className="screen grid place-items-center p-4">
      <form className="glass w-full max-w-sm space-y-3 rounded-2xl p-5" onSubmit={(e) => { e.preventDefault(); onSubmit(v); }}>
        <h1 className="text-lg font-bold">DuyAnhGPT</h1>
        <p className="text-sm text-muted">Nhập mã truy cập để sử dụng.</p>
        <input type="password" value={v} onChange={(e) => setV(e.target.value)} className="glass focus-glass w-full rounded-xl bg-transparent px-3 py-2 outline-none" placeholder="Mã truy cập" />
        {error && <p className="text-sm text-brand">{error}</p>}
        <button className="btn-brand w-full rounded-xl py-2.5 font-semibold" disabled={!v}>Vào</button>
      </form>
    </div>
  );
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => { const v = { ...DEFAULTS, ...kv.get('settings', {}) }; return [2048, 8192].includes(v.maxTokens) ? { ...v, maxTokens: 32768 } : v; });
  const [convs, setConvs] = useState<Conv[]>([]); const [loadedConvs, setLoadedConvs] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<View>('chat'); const [drawer, setDrawer] = useState(false);
  const [token, setToken] = useState<string>(() => kv.get('access', ''));
  const [gateErr, setGateErr] = useState('');
  const [health, setHealth] = useState<{ free_only: boolean; auth_required: boolean } | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]); const [loadingModels, setLoadingModels] = useState(true);
  const [imageModels, setImageModels] = useState<ModelInfo[]>([]); const [imageId, setImageId] = useState('');
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [modelRef, setModelRef] = useState<ModelRef | null>(() => kv.get('model', null));
  const [prefill, setPrefill] = useState(''); const [fatal, setFatal] = useState('');
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => { document.documentElement.dataset.theme = settings.theme; kv.set('settings', settings); }, [settings]);
  useEffect(() => { localStore.load().then((c) => { setConvs(c); setActiveId(c[0]?.id ?? null); setLoadedConvs(true); }); }, []);
  useEffect(() => { if (loadedConvs) localStore.save(convs); }, [convs, loadedConvs]);

  const needGate = !!health?.auth_required && !token;
  const loadServer = useCallback(async () => {
    try {
      const h = await getHealth(); setHealth(h); setFatal('');
      if (h.auth_required && !token) return;
      const [m, p] = await Promise.all([getModels(token), getProviders(token)]);
      setModels(m.models); setImageModels(m.image_models || []); setProviders(p.providers);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { kv.del('access'); setToken(''); setGateErr('Mã truy cập không đúng.'); }
      else setFatal(e instanceof Error ? e.message : 'Không kết nối được máy chủ');
    } finally { setLoadingModels(false); }
  }, [token]);
  useEffect(() => { loadServer(); }, [loadServer, view === 'chat']);

  const model = useMemo(() => models.find((m) => m.provider_id === modelRef?.provider_id && m.model_id === modelRef.model_id) ?? models[0] ?? null, [models, modelRef]);
  const conv = convs.find((c) => c.id === activeId) ?? null;

  const patch = useCallback((id: string, f: (c: Conv) => Conv) => setConvs((all) => all.map((c) => (c.id === id ? f(c) : c)).sort((a, b) => b.updatedAt - a.updatedAt)), []);
  const onAuthError = useCallback(() => { kv.del('access'); setToken(''); setGateErr('Mã truy cập không còn hợp lệ.'); }, []);
  const chat = useChat({ patch, model, settings, token: token || undefined, onAuthError });

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }); }, [conv?.messages, activeId]);

  const newConv = (): Conv => { const c: Conv = { id: uid(), title: 'Cuộc trò chuyện mới', messages: [], updatedAt: Date.now(), model: null }; setConvs((a) => [c, ...a]); setActiveId(c.id); return c; };
  const go = (v: View) => { setView(v); setDrawer(false); };
  const imageModel = imageModels.find((m) => `${m.provider_id}|${m.model_id}` === imageId) ?? imageModels[0];
  const sendText = (t: string, image: boolean, files: Attachment[] = [], vid = false, think = false, music = false) => { if (music) { chat.createMusic(conv ?? newConv(), t); return; } const ref = files.find((x) => x.image)?.image; if (vid) { chat.createVideo(conv ?? newConv(), t, ref); return; } if (image) { if (imageModel || ref) chat.createImage(conv ?? newConv(), t, imageModel, ref); } else chat.send(conv ?? newConv(), t, files, think); };

  if (needGate) return <AccessGate error={gateErr} onSubmit={(t) => { kv.set('access', t); setToken(t); setGateErr(''); }} />;

  return (
    <div className="screen flex overflow-hidden">
      <Sidebar
        convs={convs} activeId={activeId} view={view} profileName={settings.profileName} open={drawer} onClose={() => setDrawer(false)}
        onSelect={(id) => { setActiveId(id); go('chat'); }} onNew={() => { setActiveId(null); go('chat'); }}
        onDelete={(id) => { setConvs((a) => a.filter((c) => c.id !== id)); if (id === activeId) setActiveId(null); }}
        onRename={(id, title) => patch(id, (c) => ({ ...c, title }))} onNav={go}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 px-3 pb-2 safe-t">
          <button className="glass grid h-10 w-10 place-items-center rounded-xl md:hidden" onClick={() => setDrawer(true)} aria-label="Mở menu"><Menu size={20} /></button>
          <span className="hidden font-bold md:block">{view === 'settings' ? 'Cài đặt' : view === 'admin' ? 'Model registry' : 'DuyAnhGPT'}</span>
          <div className="ml-auto flex items-center gap-2">
            {view === 'chat' && <ModelPicker models={models} value={model} loading={loadingModels} freeOnly={!!health?.free_only} onChange={(m) => { setModelRef({ provider_id: m.provider_id, model_id: m.model_id }); kv.set('model', { provider_id: m.provider_id, model_id: m.model_id }); }} onOpenAdmin={() => go('admin')} />}
            {view === 'chat' && <><MusicPlayer /><button className="glass grid h-10 w-10 place-items-center rounded-xl" onClick={() => setActiveId(null)} aria-label="Cuộc trò chuyện mới"><SquarePen size={18} /></button></>}
          </div>
        </header>

        {fatal && view === 'chat' && <div className="glass mx-3 mb-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm"><span className="flex-1 text-brand">{fatal}</span><button className="font-semibold text-brand2" onClick={loadServer}>Thử lại</button></div>}

        {view === 'settings' && <SettingsPage settings={settings} onChange={setSettings} providers={providers} freeOnly={!!health?.free_only} authRequired={!!health?.auth_required} onClearHistory={() => { setConvs([]); setActiveId(null); }} onLogout={() => { kv.del('access'); setToken(''); }} />}
        {view === 'admin' && <AdminPage />}
        {view === 'chat' && (
          <>
            <div ref={scroller} className="scroll flex-1">
              {conv && conv.messages.length ? (
                <div className="mx-auto max-w-3xl space-y-6 px-4 py-4">
                  {conv.messages.map((m, i) => <Message key={m.id} msg={m} isLast={i === conv.messages.length - 1} streaming={chat.streaming} onRegenerate={() => chat.regenerate(conv)} onContinue={() => chat.send(conv, 'Viết tiếp chính xác từ chỗ đang dở, không lặp lại.')} />)}
                </div>
              ) : <Welcome onPick={setPrefill} />}
            </div>
            <Composer imageModels={imageModels} imageId={imageId} onImageModel={setImageId} onSend={sendText} onStop={chat.stop} streaming={chat.streaming} disabled={!model} hint={loadingModels ? 'Đang tải model…' : 'Chưa có model'} prefill={prefill} onPrefillUsed={() => setPrefill('')} />
          </>
        )}
      </main>
    </div>
  );
}
