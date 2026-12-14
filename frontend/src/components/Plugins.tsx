import { useState } from 'react';
import { admin } from '../services/api';
import { kv } from '../services/storage';
import { getEnabled, getServers, PLUGINS } from '../utils/plugins';

export default function Plugins() {
  const [on, setOn] = useState(getEnabled); const [list, setList] = useState(getServers);
  const [url, setUrl] = useState(''); const [token, setToken] = useState(''); const [msg, setMsg] = useState('');
  const save = (x: typeof list) => { setList(x); kv.set('mcp', x); };
  const connect = async () => {
    setMsg('Đang kết nối…');
    try {
      const r = await admin.mcp({ url: url.trim(), token: token.trim() || undefined, method: 'tools/list' });
      save([...list.filter((s) => s.url !== url.trim()), { url: url.trim(), token: token.trim() || undefined, tools: r.tools || [] }]);
      setUrl(''); setToken(''); setMsg(`Đã kết nối, có ${r.tools?.length || 0} công cụ`);
    } catch (e: any) { setMsg(e.code === 'unauthorized' ? 'Hãy đăng nhập Model registry trước' : e.message); }
  };
  return (
    <div className="space-y-3 text-sm">
      {PLUGINS.map((p) => (
        <label key={p.id} className="flex items-center justify-between">{p.name}
          <input type="checkbox" className="h-5 w-5 accent-[#E85D70]" checked={on.includes(p.id)} onChange={(e) => { const x = e.target.checked ? [...on, p.id] : on.filter((i) => i !== p.id); setOn(x); kv.set('plugins', x); }} />
        </label>
      ))}
      <p className="pt-2 font-semibold">Máy chủ MCP</p>
      {list.map((s) => (
        <div key={s.url} className="glass rounded-xl p-2 text-xs"><p className="break-all">{s.url}</p><p className="text-muted">{s.tools.map((t) => t.name).join(', ')}</p>
          <button className="text-brand2" onClick={() => save(list.filter((x) => x !== s))}>Gỡ</button></div>
      ))}
      <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/mcp" className="glass w-full rounded-xl px-3 py-2" />
      <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Token (nếu có)" type="password" className="glass w-full rounded-xl px-3 py-2" />
      <button disabled={!url.trim()} onClick={connect} className="btn-brand w-full rounded-xl py-2 font-semibold">Kết nối</button>
      {msg && <p className="text-xs text-muted">{msg}</p>}
    </div>
  );
}
