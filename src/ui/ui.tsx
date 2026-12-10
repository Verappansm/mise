import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Stroke } from '../core/types';
import { PEOPLE } from '../core/seed';

// ---------- icons: 20px grid, 1.5px line ----------
const PATHS: Record<string, string> = {
  book: 'M3 5.5c2.5-1 5-1 7 .5v10c-2-1.5-4.5-1.5-7-.5zM17 5.5c-2.5-1-5-1-7 .5v10c2-1.5 4.5-1.5 7-.5z',
  doc: 'M5 2.5h7l3.5 3.5v11.5H5zM12 2.5V6h3.5M7.5 10h5M7.5 13h5',
  grid: 'M3.5 3.5h5v5h-5zM11.5 3.5h5v5h-5zM3.5 11.5h5v5h-5zM11.5 11.5h5v5h-5z',
  camera: 'M2.5 6h10v8h-10zM12.5 9l5-3v8l-5-3',
  palette: 'M10 2.5a7.5 7.5 0 1 0 0 15c1.2 0 1.6-.9 1.2-1.8-.5-1 .2-2.2 1.4-2.2h1.6c1.8 0 3.3-1.5 3.3-3.3C17.5 5.8 14.2 2.5 10 2.5zM6 9.5h.01M8 6h.01M12 6h.01M14.5 9h.01',
  film: 'M3.5 2.5h13v15h-13zM6.5 2.5v15M13.5 2.5v15M3.5 6.5h3M3.5 10h3M3.5 13.5h3M13.5 6.5h3M13.5 10h3M13.5 13.5h3',
  comment: 'M3 4h14v9.5H8l-4 3v-3H3z',
  pencil: 'M13 3.5l3.5 3.5L7 16.5H3.5V13zM11 5.5l3.5 3.5',
  brush: 'M16.5 3.5L9 11M9 11c-2-.5-4 1-4 3s-1 2.5-2.5 2.5c3 1 7 .5 7.5-3 .2-1-.2-2-1-2.5z',
  eraser: 'M7 16.5h10M3.5 12.5l8-8 5 5-7 7H7z',
  figure: 'M10 3a1.8 1.8 0 1 0 0 3.6A1.8 1.8 0 0 0 10 3zM6.5 9l3.5-1.5L13.5 9M10 7.5v4.5M7.5 17.5l2.5-5.5 2.5 5.5',
  link: 'M8.5 11.5a3 3 0 0 0 4.2 0l3-3a3 3 0 0 0-4.2-4.2l-1 1M11.5 8.5a3 3 0 0 0-4.2 0l-3 3a3 3 0 0 0 4.2 4.2l1-1',
  flag: 'M5 17.5v-14M5 3.5h10l-2.5 3.5L15 10.5H5',
  lock: 'M5 9h10v8.5H5zM7 9V6.5a3 3 0 0 1 6 0V9',
  branch: 'M6 3.5v13M6 16.5a1.5 1.5 0 1 0 0-.01M14 6a1.5 1.5 0 1 0 0-.01M14 7.5c0 4-8 3-8 7',
  cloud: 'M6 15.5h8.5a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 5.3 9.6 3 3 0 0 0 6 15.5zM8 12l1.5 1.5L12.5 10.5',
  offline: 'M6 15.5h8.5a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 5.3 9.6 3 3 0 0 0 6 15.5zM4 4l12 12',
  clock: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM10 6v4.5l3 1.5',
  mic: 'M10 2.5a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0V5A2.5 2.5 0 0 0 10 2.5zM5 9.5a5 5 0 0 0 10 0M10 14.5v3',
  music: 'M7.5 15V4.5l9-2V13M7.5 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM16.5 13a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  globe: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM2.5 10h15M10 2.5c2 2 3 4.5 3 7.5s-1 5.5-3 7.5c-2-2-3-4.5-3-7.5s1-5.5 3-7.5z',
  search: 'M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM13 13l4 4',
  plus: 'M10 4v12M4 10h12',
  upload: 'M10 13V3.5M6 7l4-3.5L14 7M3.5 12.5v4h13v-4',
  download: 'M10 3.5V13M6 9.5l4 3.5 4-3.5M3.5 12.5v4h13v-4',
  share: 'M10 12.5V3M6.5 6.5L10 3l3.5 3.5M4 10v6.5h12V10',
  check: 'M4 10.5l4 4 8-9',
  x: 'M5 5l10 10M15 5L5 15',
  'chev-down': 'M5.5 8l4.5 4.5L14.5 8',
  'chev-right': 'M8 5.5l4.5 4.5L8 14.5',
  'chev-left': 'M12 5.5L7.5 10l4.5 4.5',
  'arrow-left': 'M16 10H4M8.5 5.5L4 10l4.5 4.5',
  play: 'M6.5 4.5v11l9-5.5z',
  pause: 'M6.5 4.5v11M13.5 4.5v11',
  eye: 'M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10zM10 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  more: 'M4.5 10h.01M10 10h.01M15.5 10h.01',
  home: 'M3.5 9L10 3.5 16.5 9v7.5h-13zM8 16.5v-5h4v5',
  users: 'M7.5 9a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM2.5 16.5c0-3 2.2-5 5-5s5 2 5 5M13 9a2.5 2.5 0 1 0 0-5M14.5 11.8c1.8.5 3 2.2 3 4.7',
  inbox: 'M3 11l2-7.5h10L17 11v5.5H3zM3 11h4l1 2h4l1-2h4',
  template: 'M3.5 3.5h13v13h-13zM3.5 8h13M8 8v8.5',
  trash: 'M3.5 5.5h13M8 5.5V3.5h4v2M5 5.5l1 11h8l1-11',
  folder: 'M3 5h5l1.5 2H17v9H3z',
  filter: 'M3 4h14l-5.5 6.5V16l-3 1.5v-7z',
  list: 'M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01',
  line: 'M4 16L16 4',
  square: 'M4 4h12v12H4z',
  text: 'M4 4.5h12M10 4.5v12',
  hand: 'M7 10V4.5a1.3 1.3 0 0 1 2.6 0V9M9.6 9V3.5a1.3 1.3 0 0 1 2.6 0V9M12.2 9V4.8a1.3 1.3 0 0 1 2.6 0V12c0 3-2 5.5-5 5.5-2.5 0-3.5-1-5-3.5L3.5 11a1.3 1.3 0 0 1 2.2-1.3L7 11.5',
  image: 'M3 4h14v12H3zM3 13l4-4 4 4 2-2 4 4M13 7.5h.01',
  expand: 'M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4',
  sun: 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1 1M14.7 14.7l1 1M4.3 15.7l1-1M14.7 5.3l1-1',
  moon: 'M16 12A6.5 6.5 0 0 1 8 4a6.5 6.5 0 1 0 8 8z',
  pin: 'M10 17.5s5.5-5 5.5-9a5.5 5.5 0 0 0-11 0c0 4 5.5 9 5.5 9zM10 6.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  night: 'M15.5 12.5A6 6 0 0 1 7.5 4.5a6 6 0 1 0 8 8z',
  undo: 'M7.5 4.5L4 8l3.5 3.5M4 8h8a4 4 0 0 1 0 8H9',
  redo: 'M12.5 4.5L16 8l-3.5 3.5M16 8H8a4 4 0 0 0 0 8h3',
  drag: 'M7.5 5h.01M12.5 5h.01M7.5 10h.01M12.5 10h.01M7.5 15h.01M12.5 15h.01',
  print: 'M5.5 7.5v-5h9v5M5.5 14.5h-2v-7h13v7h-2M5.5 11.5h9v6h-9z',
  sparkle: '',
};

export function Icon({ name, size = 18, style, className }: { name: string; size?: number; style?: CSSProperties; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none', ...style }} className={className} aria-hidden>
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

// ---------- brand ----------
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-label="Mise">
      <path d="M3 11V3h8M23 15v8h-8" fill="none" stroke="var(--ink)" strokeWidth="2.6" />
      <circle cx="13" cy="13" r="2.6" fill="var(--velvet)" />
    </svg>
  );
}
export function Wordmark({ size = 26 }: { size?: number }) {
  return (
    <span className="row" style={{ gap: 10 }}>
      <Mark size={size} />
      <span style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: size * 1.05, lineHeight: 1, letterSpacing: '-.01em' }}>mise</span>
    </span>
  );
}

// ---------- people ----------
export function Avatar({ id, size }: { id: string; size?: 'sm' }) {
  const p = PEOPLE[id];
  return <span className={`av ${size ?? ''}`} style={{ background: p?.color ?? '#6F695F' }} title={p?.name ?? id}>{id}</span>;
}
export function Avatars({ ids, size }: { ids: string[]; size?: 'sm' }) {
  return <span className="avs">{ids.map((i) => <Avatar key={i} id={i} size={size} />)}</span>;
}

// ---------- controls ----------
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`toggle ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />;
}

export function Seg<T extends string>({ value, options, onChange, size }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' }) {
  return (
    <div className={`seg ${size ?? ''}`} role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function RevSwatch({ color }: { color: string }) {
  return <span className="swatch-rev" style={{ background: `var(--rev-${color})` }} />;
}

/** Click-away menu anchored under its trigger. */
export function Dropdown({ trigger, children, align = 'left', width }: { trigger: (open: () => void) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; width?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      {trigger(() => setOpen((o) => !o))}
      {open && <div className="menu" style={{ top: 'calc(100% + 4px)', [align]: 0, width }}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

// ---------- toast ----------
let pushToast: (msg: string) => void = () => {};
export const toast = (msg: string) => pushToast(msg);
export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    pushToast = (m) => { setMsg(m); clearTimeout(t); t = setTimeout(() => setMsg(null), 2600); };
  }, []);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}

// ---------- sketch rendering ----------
function strokePath(s: Stroke): string {
  const pts = s.points;
  if (!pts.length) return '';
  if (s.kind === 'rect' && pts.length >= 2) {
    const [a, b] = [pts[0], pts[pts.length - 1]];
    return `M${a.x} ${a.y}H${b.x}V${b.y}H${a.x}Z`;
  }
  if (s.kind === 'ellipse' && pts.length >= 2) {
    const [a, b] = [pts[0], pts[pts.length - 1]];
    const rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
  }
  if (s.kind === 'line' || s.kind === 'arrow') {
    if (s.kind === 'arrow' && pts.length > 2) return 'M' + pts.map((p) => `${p.x} ${p.y}`).join('L');
    const [a, b] = [pts[0], pts[pts.length - 1]];
    return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  }
  // smooth freehand: quadratic through midpoints
  if (pts.length < 3) return 'M' + pts.map((p) => `${p.x} ${p.y}`).join('L');
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    d += `Q${pts[i].x} ${pts[i].y} ${mx} ${my}`;
  }
  const last = pts[pts.length - 1];
  return d + `L${last.x} ${last.y}`;
}

function arrowHead(s: Stroke): string | null {
  if (s.kind !== 'arrow' || s.points.length < 2) return null;
  const b = s.points[s.points.length - 1], a = s.points[s.points.length - 2];
  const ang = Math.atan2(b.y - a.y, b.x - a.x), L = 18;
  const p1 = [b.x - L * Math.cos(ang - 0.45), b.y - L * Math.sin(ang - 0.45)];
  const p2 = [b.x - L * Math.cos(ang + 0.45), b.y - L * Math.sin(ang + 0.45)];
  return `M${p1[0]} ${p1[1]}L${b.x} ${b.y}L${p2[0]} ${p2[1]}`;
}

let hatchSeq = 0;
export function Sketch({ strokes, aspect, hidden = [], guides, className, style }: { strokes: Stroke[]; aspect: number; hidden?: string[]; guides?: boolean; className?: string; style?: CSSProperties }) {
  const [pid] = useState(() => `hatch${++hatchSeq}`);
  const h = 1000 / aspect;
  return (
    <svg viewBox={`0 0 1000 ${h}`} className={className} style={style} preserveAspectRatio="xMidYMid meet">
      <defs>
        <pattern id={pid} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="14" stroke="#1C1A17" strokeWidth="1.6" opacity=".75" />
        </pattern>
      </defs>
      <rect width="1000" height={h} fill="var(--frame-paper)" />
      {strokes.filter((s) => !hidden.includes(s.layer)).map((s) => {
        const d = strokePath(s);
        const head = arrowHead(s);
        const pressure = s.kind === 'free' && s.points.length ? s.points.reduce((t, p) => t + p.p, 0) / s.points.length : 0.5;
        const w = s.kind === 'free' ? s.width * (0.6 + pressure * 0.8) : s.width;
        return (
          <g key={s.id} opacity={s.opacity}>
            <path d={d} fill={s.hatch ? `url(#${pid})` : 'none'} stroke={s.color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
            {head && <path d={head} fill="none" stroke={s.color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />}
          </g>
        );
      })}
      {guides && (
        <g fill="none" strokeWidth="1.5" strokeDasharray="8 7">
          <rect x="50" y={h * 0.05} width="900" height={h * 0.9} stroke="#7F8C99" opacity=".8" />
          <path d={`M333 0V${h}M667 0V${h}M0 ${h / 3}H1000M0 ${(2 * h) / 3}H1000`} stroke="#E06473" opacity=".7" />
        </g>
      )}
    </svg>
  );
}

// ---------- painted references (stand-ins for photos) ----------
export function Paint({ id, image, style, className }: { id: string; image?: string; style?: CSSProperties; className?: string }) {
  if (image) return <div className={className} style={{ background: `center/cover url(${image})`, ...style }} />;
  const base: CSSProperties = { position: 'relative', overflow: 'hidden', ...style };
  switch (id) {
    case 'city':
      return (
        <div className={className} style={{ ...base, background: 'linear-gradient(#0D1820 0 45%, #13232D 45% 52%, #0E1A22 52%)' }}>
          {[[10, 40, 12, '#C9852C'], [22, 36, 16, '#8FB6C2'], [30, 42, 10, '#E7B56A'], [42, 38, 14, '#7FA9B5'], [55, 41, 18, '#C9852C'], [68, 37, 12, '#8FB6C2'], [80, 43, 16, '#E7B56A'], [92, 39, 12, '#7FA9B5']].map(([x, y, r, c], i) => (
            <span key={i} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: r as number, height: r as number, borderRadius: '50%', background: c as string, filter: 'blur(1.5px)', opacity: 0.85 }} />
          ))}
          {[12, 24, 33, 45, 58, 70, 83].map((x) => <span key={x} style={{ position: 'absolute', left: `${x}%`, top: '55%', width: 2, height: '22%', background: 'linear-gradient(#C9852C66, transparent)' }} />)}
        </div>
      );
    case 'lamp':
      return (
        <div className={className} style={{ ...base, background: 'radial-gradient(circle at 75% 25%, #9A5A22 0%, #5A3214 28%, #1E120A 60%, #0E0A07 100%)' }}>
          <span style={{ position: 'absolute', left: '74%', top: '20%', width: 18, height: 18, marginLeft: -9, borderRadius: '50%', background: '#FFE9B8', boxShadow: '0 0 24px 10px #F6C27A88' }} />
          <span style={{ position: 'absolute', left: '74%', top: '22%', width: 3, height: '56%', background: '#0D0805' }} />
          <span style={{ position: 'absolute', left: '22%', top: '46%', width: 18, height: '30%', background: '#0B0705', borderRadius: '9px 9px 0 0' }} />
          <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '22%', background: 'linear-gradient(#2A1A10, #120B07)' }} />
          <span style={{ position: 'absolute', left: '40%', bottom: '8%', width: '50%', height: '8%', background: '#C9852C55', filter: 'blur(8px)' }} />
        </div>
      );
    case 'haze':
      return <div className={className} style={{ ...base, background: 'linear-gradient(#E3D6D3 0%, #D9CFCB 45%, #8E8A86 49%, #BDBAB6 51%, #CFCDCA 100%)' }}><span style={{ position: 'absolute', left: '55%', top: '60%', width: '18%', height: 3, background: '#6D6A66' }} /></div>;
    case 'wheelhouse':
      return (
        <div className={className} style={{ ...base, background: 'linear-gradient(#2A3D33 0 18%, #0F1512 18% 60%, #18211C 60%)' }}>
          <span style={{ position: 'absolute', left: 0, right: 0, top: '8%', height: 6, background: '#BFD8C4', boxShadow: '0 0 18px 6px #8FB89A88' }} />
          <span style={{ position: 'absolute', left: '40%', top: '62%', width: '40%', aspectRatio: '1', border: '6px solid #2E4A3B', borderRadius: '50%' }} />
        </div>
      );
    case 'bridge':
      return (
        <div className={className} style={{ ...base, background: 'linear-gradient(#5A6670 0 25%, #3B444B 25% 33%, #6E7A82 33% 70%, #2B3136 70%)' }}>
          {[5, 30, 58, 85].map((x) => <span key={x} style={{ position: 'absolute', left: `${x}%`, top: '33%', width: '4%', height: '37%', background: '#2B3136' }} />)}
          <span style={{ position: 'absolute', left: '42%', top: '64%', width: '16%', height: '7%', background: '#1A1E21', borderRadius: '0 0 30% 30%' }} />
        </div>
      );
    case 'rain':
      return (
        <div className={className} style={{ ...base, background: '#1A222A' }}>
          {Array.from({ length: 16 }, (_, i) => <span key={i} style={{ position: 'absolute', left: `${(i * 37) % 95}%`, top: `${(i * 53) % 90}%`, width: 26 + (i % 4) * 10, height: 26 + (i % 4) * 10, borderRadius: 4, background: i % 3 ? '#4E5A63' : '#8C7A5E', filter: 'blur(6px)', opacity: 0.7 }} />)}
          {Array.from({ length: 30 }, (_, i) => <span key={`d${i}`} style={{ position: 'absolute', left: `${(i * 29) % 98}%`, top: `${(i * 41) % 96}%`, width: 3, height: 5, borderRadius: 3, background: '#C4CCD2', opacity: 0.6 }} />)}
        </div>
      );
    case 'kitchen-dark':
      return (
        <div className={className} style={{ ...base, background: 'linear-gradient(#271D18 0 66%, #2F2420 66%)' }}>
          <div style={{ position: 'absolute', left: '58%', top: '10%', width: '28%', height: '42%', background: '#EFDDBD', display: 'grid', gridTemplate: '1fr 1fr / 1fr 1fr', gap: 3, padding: 0, border: '3px solid #271D18' }}>
            {[0, 1, 2, 3].map((i) => <span key={i} style={{ background: '#F1E0C2' }} />)}
          </div>
          <span style={{ position: 'absolute', left: '50%', top: '40%', width: '30%', height: '28%', background: 'linear-gradient(120deg, transparent, #8A6A4A55 40%, transparent 80%)', transform: 'skewX(-20deg)' }} />
          <span style={{ position: 'absolute', left: '28%', top: '45%', width: '9%', height: '21%', background: '#BBB0A6', borderRadius: '12px 12px 0 0' }} />
          <span style={{ position: 'absolute', left: '40%', top: '53%', width: '5%', height: '13%', background: '#D8CEC2', clipPath: 'polygon(10% 0, 90% 0, 100% 100%, 0 100%)' }} />
          <span style={{ position: 'absolute', left: '31%', top: '32%', width: 3, height: '10%', borderLeft: '2px solid #8E847A', borderRadius: 8, opacity: 0.7 }} />
        </div>
      );
    default:
      return <div className={className} style={{ ...base, background: 'var(--sunk)' }} />;
  }
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div style={{ padding: '60px 24px', textAlign: 'center', color: 'var(--muted)' }}>
      <div className="serif" style={{ fontSize: 24, color: 'var(--ink)', marginBottom: 8 }}>{title}</div>
      {children}
    </div>
  );
}
