import { useEffect, useState } from 'react';
import '../styles/intro.css';

export default function Intro() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 3000);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="intro" aria-label="DuyanhGPT">
      <div className="intro-word" aria-hidden>
        {[...'DuyanhGPT'].map((c, i) => <span key={i} className={`${i ? 'fly' : 'drop'} ${i > 5 ? 'red' : ''}`} style={i ? { animationDelay: `${0.5 + i * 0.07}s` } : undefined}>{c}</span>)}
      </div>
      <div className="intro-logo" aria-hidden><img src="/logo.webp" alt="" className="soft" /><img src="/logo.webp" alt="" className="sharp" /></div>
    </div>
  );
}
