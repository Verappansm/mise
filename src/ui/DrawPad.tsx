// A small drawing surface for set drawings and floor plans. Strokes live in a
// 1000-unit-wide space like board frames, so the same Sketch renderer draws them.
import { useRef, useState } from 'react';
import { uid } from '../core/model';
import { INK, MOVE_BLUE, MOVE_RED } from '../core/sketch';
import type { PlanLabel, Point, Stroke } from '../core/types';
import { Icon, Sketch } from './ui';

type Tool = 'pencil' | 'wall' | 'line' | 'rect' | 'ellipse' | 'arrow' | 'text' | 'eraser';
const TOOLS: { id: Tool; icon: string; label: string }[] = [
  { id: 'pencil', icon: 'pencil', label: 'Pencil' },
  { id: 'wall', icon: 'line', label: 'Wall (thick line)' },
  { id: 'line', icon: 'line', label: 'Line' },
  { id: 'rect', icon: 'square', label: 'Box' },
  { id: 'ellipse', icon: 'figure', label: 'Circle' },
  { id: 'arrow', icon: 'arrow-left', label: 'Movement arrow' },
  { id: 'text', icon: 'text', label: 'Label a room' },
  { id: 'eraser', icon: 'eraser', label: 'Eraser' },
];
const COLORS = [INK, '#7A746A', MOVE_RED, MOVE_BLUE];

function near(s: Stroke, pt: Point, r: number): boolean {
  const pts = s.points;
  if (s.kind === 'rect' || s.kind === 'ellipse') {
    const [a, b] = [pts[0], pts[pts.length - 1]];
    const inX = pt.x > Math.min(a.x, b.x) - r && pt.x < Math.max(a.x, b.x) + r;
    const inY = pt.y > Math.min(a.y, b.y) - r && pt.y < Math.max(a.y, b.y) + r;
    const inside = pt.x > Math.min(a.x, b.x) + r && pt.x < Math.max(a.x, b.x) - r && pt.y > Math.min(a.y, b.y) + r && pt.y < Math.max(a.y, b.y) - r;
    return inX && inY && !inside;
  }
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    const dx = q.x - p.x, dy = q.y - p.y;
    const t = Math.max(0, Math.min(1, ((pt.x - p.x) * dx + (pt.y - p.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(p.x + t * dx - pt.x, p.y + t * dy - pt.y) < r) return true;
  }
  return pts.length === 1 && Math.hypot(pts[0].x - pt.x, pts[0].y - pt.y) < r;
}

export function DrawPad({ strokes, onChange, labels = [], onLabels, aspect = 4 / 3, stamps, background, grid = true }: {
  strokes: Stroke[];
  onChange: (s: Stroke[]) => void;
  labels?: PlanLabel[];
  onLabels?: (l: PlanLabel[]) => void;
  aspect?: number;
  stamps?: Record<string, (cx: number, cy: number) => Stroke[]>;
  background?: string;
  grid?: boolean;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<Tool>('wall');
  const [color, setColor] = useState(INK);
  const [live, setLive] = useState<Stroke | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [stamp, setStamp] = useState<string | null>(null);
  const h = 1000 / aspect;

  const toPt = (e: React.PointerEvent): Point => {
    const m = svg.current!.getScreenCTM()!.inverse();
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    const snap = tool === 'wall' && grid ? 20 : 0.1;
    return { x: Math.round(pt.x / snap) * snap, y: Math.round(pt.y / snap) * snap, p: 0.5 };
  };
  const erase = (pt: Point) => {
    const hit = strokes.filter((s) => near(s, pt, 14));
    if (hit.length) onChange(strokes.filter((s) => !hit.includes(s)));
    const lh = labels.filter((l) => Math.abs(l.x - pt.x) < 60 && Math.abs(l.y - pt.y) < 20);
    if (lh.length && onLabels) onLabels(labels.filter((l) => !lh.includes(l)));
  };
  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    const pt = toPt(e);
    if (stamp && stamps?.[stamp]) {
      onChange([...strokes, ...stamps[stamp](pt.x, pt.y).map((s) => ({ ...s, id: uid('st') }))]);
      return;
    }
    if (tool === 'eraser') return erase(pt);
    if (tool === 'text' && onLabels) {
      const l = { id: uid('lb'), x: pt.x, y: pt.y, text: '' };
      onLabels([...labels, l]);
      setEditing(l.id);
      return;
    }
    const kind: Stroke['kind'] = tool === 'pencil' ? 'free' : tool === 'rect' ? 'rect' : tool === 'ellipse' ? 'ellipse' : tool === 'arrow' ? 'arrow' : 'line';
    setLive({ id: uid('st'), kind, layer: tool === 'arrow' ? 'camera' : 'line', color: tool === 'arrow' && color === INK ? MOVE_RED : color, width: tool === 'wall' ? 9 : tool === 'pencil' ? 2.5 : 3, opacity: 1, points: [pt, pt] });
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === 'eraser' && e.buttons && !stamp) return erase(toPt(e));
    if (!live) return;
    const pt = toPt(e);
    if (live.kind === 'free' || live.kind === 'arrow') {
      const last = live.points[live.points.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) < 3) return;
      setLive({ ...live, points: [...live.points, pt] });
    } else setLive({ ...live, points: [live.points[0], pt] });
  };
  const up = () => {
    if (live && (live.points.length > 2 || Math.hypot(live.points[0].x - live.points[1].x, live.points[0].y - live.points[1].y) > 4)) onChange([...strokes, live]);
    setLive(null);
  };
  const setLabel = (id: string, text: string) => onLabels?.(labels.map((l) => (l.id === id ? { ...l, text } : l)));

  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {TOOLS.filter((t) => t.id !== 'text' || onLabels).map((t) => (
          <button key={t.id} className={`btn sm ${tool === t.id && !stamp ? '' : 'ghost'}`} style={tool === t.id && !stamp ? { borderColor: 'var(--velvet)', color: 'var(--velvet)' } : undefined} onClick={() => { setTool(t.id); setStamp(null); }} title={t.label} aria-pressed={tool === t.id && !stamp}>
            <Icon name={t.icon} size={15} />{t.label.split(' (')[0]}
          </button>
        ))}
        <span className="sp" />
        {COLORS.map((c) => <button key={c} onClick={() => setColor(c)} aria-label={`Colour ${c}`} style={{ width: 24, height: 24, borderRadius: 2, background: c, border: c === color ? '2px solid var(--velvet)' : '1px solid var(--line)', cursor: 'pointer' }} />)}
        <button className="btn sm ghost" onClick={() => onChange(strokes.slice(0, -1))} disabled={!strokes.length} title="Remove the last stroke"><Icon name="undo" size={15} />Last</button>
      </div>
      {stamps && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span className="muted" style={{ fontSize: 13 }}>Place:</span>
          {Object.keys(stamps).map((n) => (
            <button key={n} className={`chip ${stamp === n ? 'dark' : ''}`} style={{ cursor: 'pointer' }} onClick={() => setStamp(stamp === n ? null : n)}>{n}</button>
          ))}
          {stamp && <span className="muted" style={{ fontSize: 13 }}>Click the plan to place a {stamp.toLowerCase()}. Click {stamp} again to stop.</span>}
        </div>
      )}
      <div style={{ position: 'relative', border: '1px solid var(--line)', background: 'var(--frame-paper)' }}>
        {background && <img src={background} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.35, pointerEvents: 'none' }} />}
        {grid && (
          <svg viewBox={`0 0 1000 ${h}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} aria-hidden>
            {Array.from({ length: Math.floor(1000 / 40) }, (_, i) => <line key={`v${i}`} x1={(i + 1) * 40} y1={0} x2={(i + 1) * 40} y2={h} stroke="#1C1A17" strokeOpacity=".06" />)}
            {Array.from({ length: Math.floor(h / 40) }, (_, i) => <line key={`h${i}`} x1={0} y1={(i + 1) * 40} x2={1000} y2={(i + 1) * 40} stroke="#1C1A17" strokeOpacity=".06" />)}
          </svg>
        )}
        <Sketch strokes={live ? [...strokes, live] : strokes} aspect={aspect} style={{ width: '100%', display: 'block', background: background || grid ? 'transparent' : undefined, mixBlendMode: background || grid ? 'multiply' : undefined }} />
        <svg ref={svg} viewBox={`0 0 1000 ${h}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: tool === 'eraser' && !stamp ? 'cell' : tool === 'text' && !stamp ? 'text' : 'crosshair' }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Drawing area">
          {labels.map((l) => editing === l.id ? null : (
            <text key={l.id} x={l.x} y={l.y} textAnchor="middle" dominantBaseline="middle" fontFamily="var(--sans)" fontSize="22" fontWeight="600" fill="#4A463F" letterSpacing=".06em"
              style={{ cursor: 'text', textTransform: 'uppercase' }} onPointerDown={(e) => { if (tool === 'text' || tool === 'pencil' || tool === 'wall') { e.stopPropagation(); setEditing(l.id); } }}>
              {l.text.toUpperCase() || '·'}
            </text>
          ))}
        </svg>
        {labels.filter((l) => l.id === editing).map((l) => (
          <input key={l.id} autoFocus className="input" value={l.text} placeholder="Room name"
            onChange={(e) => setLabel(l.id, e.target.value)}
            onBlur={() => { if (!l.text.trim()) onLabels?.(labels.filter((x) => x.id !== l.id)); setEditing(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }}
            style={{ position: 'absolute', left: `${(l.x / 1000) * 100}%`, top: `${(l.y / h) * 100}%`, transform: 'translate(-50%, -50%)', width: 170, height: 32, textAlign: 'center' }} />
        ))}
      </div>
    </div>
  );
}
