import { useEffect, useRef, useState } from 'react';
import { Disc3, ListMusic, Music2, Pause, Play, SkipBack, SkipForward, VolumeX, X } from 'lucide-react';

const LOCAL = [
  { name: 'Trapqueen', file: 'Trapqueen.mp3' },
  { name: 'Starboy', file: 'Starboy.mp3' },
  { name: 'STRUCT', file: 'STRUCT.mp3' },
  { name: 'Destroy', file: 'Destroy.mp3' },
  { name: 'FL MIX', file: 'FL MIX.mp3' },
  { name: 'MIX', file: 'MIX.mp3' },
  { name: "I'll Do it", file: "I'll Do it.mp3" },
  { name: 'Once upon time', file: 'Once upon time.mp3' },
  { name: 'DTTG', file: 'DTTG.mp3' },
];

interface Item { name: string; src: string }
const TRACKS: Item[] = LOCAL.map((t) => ({ name: t.name, src: `/music/${encodeURIComponent(t.file)}` }));
const AUDIUS = 'https://api.audius.co/v1';

export default function MusicPlayer() {
  const [list, setList] = useState<Item[]>(TRACKS);
  const [q, setQ] = useState(''); const [found, setFound] = useState<(Item & { by: string })[]>([]); const [msg, setMsg] = useState('');
  const search = async () => {
    if (!q.trim()) return;
    setMsg('Đang tìm…'); setFound([]);
    try {
      const r = await fetch(`${AUDIUS}/tracks/search?query=${encodeURIComponent(q.trim())}&limit=12&app_name=DuyAnhGPT`);
      const d = (await r.json()).data || [];
      setFound(d.map((t: any) => ({ name: t.title, by: t.user?.name || '', src: `${AUDIUS}/tracks/${t.id}/stream?app_name=DuyAnhGPT` })));
      setMsg(d.length ? '' : 'Không tìm thấy bài nào');
    } catch { setMsg('Không tìm được nhạc, thử lại sau'); }
  };
  const playFound = (t: Item) => {
    const i = list.findIndex((x) => x.src === t.src);
    if (i >= 0) setIndex(i); else { setList((l) => [...l, { name: t.name, src: t.src }]); setIndex(list.length); }
    setPlaying(true);
  };
  const audio = useRef<HTMLAudioElement>(null);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);

  const track = list[index] ?? list[0];
  const next = () => setIndex((i) => (i + 1) % list.length);
  const previous = () => setIndex((i) => (i - 1 + list.length) % list.length);

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    el.src = track.src;
    el.load();
    if (playing) el.play().catch(() => setPlaying(false));
  }, [index]);

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    el.muted = muted;
    if (playing) el.play().catch(() => setPlaying(false));
    else el.pause();
  }, [playing, muted]);

  const stopMusic = () => {
    setPlaying(false);
    if (audio.current) {
      audio.current.pause();
      audio.current.currentTime = 0;
    }
  };

  return (
    <div className="relative">
      <audio ref={audio} preload="none" onEnded={next} />
      <button
        className="glass grid h-10 w-10 place-items-center rounded-xl"
        onClick={() => setOpen((v) => !v)}
        aria-label="Mở playlist nhạc"
        title="Playlist nhạc"
      >
        <Music2 size={19} />
      </button>

      {open && (
        <section className="music-panel glass absolute right-0 top-12 z-50 w-[min( min( calc(100vw - 24px), 340px), 340px)] rounded-2xl p-3">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold">
              <ListMusic size={17} className="text-brand2" /> Playlist
            </div>
            <button className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-white/10" onClick={() => setOpen(false)} aria-label="Đóng playlist"><X size={17} /></button>
          </div>

          <div className="mb-3 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-black/10 p-3">
            <div className={`music-disc grid h-14 w-14 shrink-0 place-items-center rounded-full ${playing ? 'is-playing' : ''}`}>
              <div className="grid h-8 w-8 place-items-center rounded-full border border-white/20 bg-[#21151b]">
                <Disc3 size={21} className="text-[#ff8299]" />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{track.name}</p>
              <p className="text-xs text-muted">{playing ? 'Đang phát' : 'Đã tạm dừng'} · {index + 1}/{list.length}</p>
            </div>
          </div>

          <div className="mb-3 flex items-center justify-center gap-3">
            <button className="music-control" onClick={previous} aria-label="Bài trước"><SkipBack size={18} /></button>
            <button className="btn-brand grid h-11 w-11 place-items-center rounded-full" onClick={() => setPlaying((v) => !v)} aria-label={playing ? 'Tạm dừng' : 'Phát nhạc'}>
              {playing ? <Pause size={19} /> : <Play size={19} className="translate-x-px" />}
            </button>
            <button className="music-control" onClick={next} aria-label="Bài tiếp"><SkipForward size={18} /></button>
            <button className="music-control" onClick={() => setMuted((v) => !v)} aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'} title={muted ? 'Bật tiếng' : 'Tắt tiếng'}>
              <VolumeX size={18} className={muted ? 'text-brand2' : ''} />
            </button>
          </div>
          <button onClick={stopMusic} className="mb-2 w-full rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold text-muted hover:bg-white/5">Tắt nhạc</button>

          <form onSubmit={(e) => { e.preventDefault(); search(); }} className="mb-2 flex gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm bài hát trên Audius…" className="glass min-w-0 flex-1 rounded-lg px-3 py-2 text-sm" />
            <button className="btn-brand rounded-lg px-3 text-sm font-semibold">Tìm</button>
          </form>
          {msg && <p className="mb-2 text-center text-xs text-muted">{msg}</p>}
          {found.length > 0 && (
            <div className="mb-2 max-h-44 space-y-1 overflow-y-auto">
              {found.map((t) => (
                <button key={t.src} onClick={() => playFound(t)} className="flex w-full flex-col rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5">
                  <span className="truncate">{t.name}</span><span className="truncate text-xs text-muted">{t.by}</span>
                </button>
              ))}
            </div>
          )}
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {list.map((item, i) => (
              <button key={item.src} onClick={() => { setIndex(i); setPlaying(true); }}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition ${i === index ? 'bg-brand/15 text-brand2' : 'hover:bg-white/5'}`}>
                <span className="w-5 text-center text-xs text-muted">{i === index && playing ? '♫' : String(i + 1).padStart(2, '0')}</span>
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                {i === index && <span className="text-xs text-brand2">{playing ? 'Đang phát' : 'Đang chọn'}</span>}
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-[10px] text-muted">Tự chuyển sang bài tiếp theo khi phát hết.</p>
        </section>
      )}
    </div>
  );
}
