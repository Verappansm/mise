import { useEffect, useRef, useState } from 'react';
import { fmtTimecode } from '../core/model';
import type { Frame } from '../core/types';
import { Icon, Sketch } from '../ui/ui';

export interface Clip { frame: Frame; duration: number }

/** Plays frames with their durations at 24 fps. Timecode is the source of truth for position. */
export function useAnimatic(clips: Clip[]) {
  const total = clips.reduce((t, c) => t + c.duration, 0);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const raf = useRef<number>(0);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      setT((x) => {
        const n = x + (now - last) / 1000;
        if (n >= total) { setPlaying(false); return total; }
        return n;
      });
      last = now;
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, total]);
  let acc = 0, index = 0;
  for (let i = 0; i < clips.length; i++) { if (t < acc + clips[i].duration) { index = i; break; } acc += clips[i].duration; index = i; }
  return {
    t, total, index, playing,
    toggle: () => { if (!playing && t >= total) setT(0); setPlaying((p) => !p); },
    seek: (s: number) => setT(Math.max(0, Math.min(total, s))),
  };
}

export function Timeline({ clips, aspect, a }: { clips: Clip[]; aspect: number; a: ReturnType<typeof useAnimatic> }) {
  const bar = useRef<HTMLDivElement>(null);
  const seekTo = (x: number) => { const r = bar.current!.getBoundingClientRect(); a.seek(((x - r.left) / r.width) * a.total); };
  return (
    <div ref={bar} style={{ position: 'relative', cursor: 'pointer', userSelect: 'none' }} onPointerDown={(e) => { seekTo(e.clientX); (e.target as HTMLElement).setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (e.buttons) seekTo(e.clientX); }}>
      <div style={{ display: 'flex', height: 72, gap: 2 }}>
        {clips.map((c) => (
          <div key={c.frame.id} className="frame" style={{ flex: c.duration, minWidth: 0, border: 0 }}>
            <Sketch strokes={c.frame.strokes} aspect={aspect} style={{ height: 72, width: '100%' }} />
          </div>
        ))}
      </div>
      <div aria-hidden style={{ height: 22, marginTop: 6, display: 'flex', alignItems: 'center', gap: 2, overflow: 'hidden' }}>
        {Array.from({ length: 160 }, (_, i) => <span key={i} style={{ flex: 1, height: `${20 + Math.abs(Math.sin(i * 1.7) * 60 + Math.sin(i * 0.31) * 20)}%`, background: 'var(--muted)', opacity: 0.6 }} />)}
      </div>
      <span style={{ position: 'absolute', top: -6, bottom: -4, width: 2, background: 'var(--velvet)', left: `${(a.t / (a.total || 1)) * 100}%` }} />
    </div>
  );
}

export function AnimaticPlayer({ clips, aspect, onClose, title }: { clips: Clip[]; aspect: number; onClose: () => void; title: string }) {
  const a = useAnimatic(clips);
  useEffect(() => {
    a.toggle();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === ' ') { e.preventDefault(); a.toggle(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const cur = clips[a.index];
  return (
    <div className="scrim" style={{ paddingTop: '6vh', background: 'rgba(8,7,6,.86)' }} onMouseDown={onClose}>
      <div onMouseDown={(e) => e.stopPropagation()} style={{ width: 'min(1100px, 92vw)', color: '#EDE8DF' }} role="dialog" aria-label="Animatic">
        <div className="row" style={{ marginBottom: 12 }}>
          <span className="serif grow" style={{ fontSize: 22 }}>{title}</span>
          <span className="tnum" style={{ fontSize: 15 }}>{fmtTimecode(a.t)} / {fmtTimecode(a.total)}</span>
          <button className="btn ghost icon" onClick={onClose} aria-label="Close" style={{ color: '#EDE8DF' }}><Icon name="x" /></button>
        </div>
        {cur && <div className="frame" style={{ border: 0 }}><Sketch strokes={cur.frame.strokes} aspect={aspect} /></div>}
        <div className="row" style={{ margin: '12px 0', gap: 14 }}>
          <button className="btn icon" onClick={a.toggle} aria-label={a.playing ? 'Pause' : 'Play'}><Icon name={a.playing ? 'pause' : 'play'} /></button>
          <span style={{ fontSize: 15 }}>{cur?.frame.code} · {cur?.frame.caption}</span>
          <span className="sp" />
          <span style={{ color: '#948C80', fontSize: 13 }}>24 fps · Space to play or pause</span>
        </div>
        <Timeline clips={clips} aspect={aspect} a={a} />
      </div>
    </div>
  );
}
