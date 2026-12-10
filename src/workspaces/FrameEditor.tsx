import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { framesForScene, frameStatus, linesByIds, stampFrame, uid } from '../core/model';
import { INK, MOVE_BLUE, MOVE_RED, STAND_INS } from '../core/sketch';
import type { Frame, Layer, Point, Project, Stroke } from '../core/types';
import { useStore } from '../store/store';
import { pickImage } from '../ui/io';
import { Icon, Sketch, Toggle, toast } from '../ui/ui';
import { Diff, newFrame } from './Board';

type Tool = 'pencil' | 'brush' | 'eraser' | 'line' | 'rect' | 'ellipse' | 'arrow' | 'hand';
const TOOLS: { id: Tool; icon: string; label: string; key: string }[] = [
  { id: 'pencil', icon: 'pencil', label: 'Pencil', key: 'p' },
  { id: 'brush', icon: 'brush', label: 'Brush (tone)', key: 'b' },
  { id: 'eraser', icon: 'eraser', label: 'Eraser', key: 'e' },
  { id: 'line', icon: 'line', label: 'Line', key: 'l' },
  { id: 'rect', icon: 'square', label: 'Box', key: 'r' },
  { id: 'ellipse', icon: 'figure', label: 'Ellipse', key: 'o' },
  { id: 'arrow', icon: 'camera', label: 'Camera or actor move', key: 'a' },
  { id: 'hand', icon: 'hand', label: 'Pan', key: 'h' },
];
const COLORS = ['#1C1A17', '#5E5A53', '#A39D93', '#D6D0C5', '#FFFFFF', MOVE_RED, MOVE_BLUE];
const LAYERS: { id: Layer; label: string }[] = [
  { id: 'camera', label: 'Camera moves' }, { id: 'figures', label: 'Figures' }, { id: 'line', label: 'Line' }, { id: 'tone', label: 'Tone' },
];
const ASPECTS: [string, number][] = [['16:9', 16 / 9], ['2.39', 2.39], ['4:5', 0.8], ['9:16', 9 / 16]];

function sample(s: Stroke): Point[] {
  const pts = s.points;
  if (s.kind === 'free' || pts.length < 2) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const out: Point[] = [];
  const seg = (p: Point, q: Point) => { for (let t = 0; t <= 1; t += 0.05) out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, p: 0.5 }); };
  if (s.kind === 'rect') { const c = { x: b.x, y: a.y, p: 0 }, d = { x: a.x, y: b.y, p: 0 }; seg(a, c); seg(c, b); seg(b, d); seg(d, a); }
  else if (s.kind === 'ellipse') { const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2; for (let t = 0; t < Math.PI * 2; t += 0.15) out.push({ x: cx + Math.cos(t) * rx, y: cy + Math.sin(t) * ry, p: 0.5 }); }
  else for (let i = 1; i < pts.length; i++) seg(pts[i - 1], pts[i]);
  return out;
}

export function FrameEditor({ p, f }: { p: Project; f: Frame }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const svg = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<Tool>('pencil');
  const [size, setSize] = useState(3);
  const [opacity, setOpacity] = useState(0.85);
  const [color, setColor] = useState(INK);
  const [layer, setLayer] = useState<Layer>('line');
  const [hidden, setHidden] = useState<Layer[]>([]);
  const [guides, setGuides] = useState(true);
  const [onion, setOnion] = useState(false);
  const [pressure, setPressure] = useState(true);
  const [showRef, setShowRef] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [live, setLive] = useState<Stroke | null>(null);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const frames = framesForScene(p, f.sceneId);
  const idx = frames.findIndex((x) => x.id === f.id);
  const prev = frames[idx - 1];
  const h = 1000 / p.aspect;
  const status = frameStatus(p, f);
  const coveredNow = linesByIds(p.script, f.covers).map((l) => l.text).join('\n');

  const setStrokes = (fn: (s: Stroke[]) => Stroke[]) => update(p.id, (x) => ({ ...x, frames: x.frames.map((y) => (y.id === f.id ? { ...y, strokes: fn(y.strokes) } : y)) }));
  const toPt = (e: React.PointerEvent): Point => {
    const m = svg.current!.getScreenCTM()!.inverse();
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10, p: pressure ? (e.pointerType === 'mouse' ? 0.5 : e.pressure || 0.5) : 0.5 };
  };
  const erase = (pt: Point) => {
    const r = 14 + size * 2;
    const hit = f.strokes.filter((s) => !hidden.includes(s.layer) && sample(s).some((q) => Math.hypot(q.x - pt.x, q.y - pt.y) < r));
    if (hit.length) setStrokes((ss) => ss.filter((s) => !hit.includes(s)));
  };

  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    if (tool === 'hand' || e.button === 1) { drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; return; }
    const pt = toPt(e);
    if (tool === 'eraser') { erase(pt); return; }
    const kind: Stroke['kind'] = tool === 'pencil' || tool === 'brush' ? 'free' : tool === 'rect' ? 'rect' : tool === 'ellipse' ? 'ellipse' : tool === 'arrow' ? 'arrow' : 'line';
    const strokeLayer: Layer = tool === 'arrow' ? 'camera' : tool === 'brush' ? 'tone' : layer;
    setLive({ id: uid('st'), kind, layer: strokeLayer, color: tool === 'arrow' && color === INK ? MOVE_RED : color, width: tool === 'brush' ? size * 4 : size, opacity: tool === 'brush' ? Math.min(opacity, 0.35) : opacity, points: [pt, pt] });
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drag.current) { setPan({ x: drag.current.px + e.clientX - drag.current.x, y: drag.current.py + e.clientY - drag.current.y }); return; }
    if (tool === 'eraser' && e.buttons) { erase(toPt(e)); return; }
    if (!live) return;
    const pt = toPt(e);
    if (live.kind === 'free' || live.kind === 'arrow') {
      const last = live.points[live.points.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) < 2.5) return;
      setLive({ ...live, points: live.kind === 'arrow' && live.points.length > 1 && live.points[0] === live.points[1] ? [live.points[0], pt] : [...live.points, pt] });
    } else setLive({ ...live, points: [live.points[0], pt] });
  };
  const up = () => {
    drag.current = null;
    if (live && (live.points.length > 2 || Math.hypot(live.points[0].x - live.points[1].x, live.points[0].y - live.points[1].y) > 3)) {
      const s = live.kind === 'arrow' && live.points.length > 8 ? { ...live, points: live.points.filter((_, i, a) => i % 3 === 0 || i === a.length - 1) } : live;
      setStrokes((ss) => [...ss, s]);
    }
    setLive(null);
  };

  const addStandIn = (name: string) => {
    const strokes = STAND_INS[name](500, h / 2).map((s) => ({ ...s, id: uid('st'), layer: s.layer === 'camera' ? 'camera' : 'figures' as Layer }));
    setStrokes((ss) => [...ss, ...strokes]);
    toast(`${name} stand-in added to Figures`);
  };
  const go = (fr?: Frame) => fr && nav(`/p/${p.id}/board/${fr.id}`, { replace: true });
  const addFrame = () => {
    const nf = newFrame(p, f.sceneId);
    update(p.id, (x) => ({ ...x, frames: [...x.frames, nf] }));
    nav(`/p/${p.id}/board/${nf.id}`, { replace: true });
  };

  return (
    <div className="col grow" style={{ minHeight: 0 }} onKeyDown={(e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      const t = TOOLS.find((x) => x.key === e.key.toLowerCase());
      if (t && !e.ctrlKey && !e.metaKey) setTool(t.id);
      if (e.key === '[') setSize((s) => Math.max(1, s - 1));
      if (e.key === ']') setSize((s) => Math.min(24, s + 1));
    }} tabIndex={-1}>
      <div className="toolbar" style={{ gap: 14 }}>
        <button className="btn ghost" onClick={() => nav(`/p/${p.id}/board?scene=${f.sceneId}`)}><Icon name="arrow-left" size={16} />Sc {f.code.replace(/[A-Z]+$/, '')} board</button>
        <span style={{ width: 1, height: 24, background: 'var(--line)' }} />
        <span style={{ fontWeight: 600, fontSize: 16 }}>Frame {f.code}</span>
        {status === 'changed' && <span className="chip velvet"><Icon name="flag" size={14} />Script changed</span>}
        <span className="sp" />
        <label className="row hide-sm"><Toggle on={guides} onChange={setGuides} label="Guides" />Guides</label>
        <label className="row hide-sm"><Toggle on={onion} onChange={setOnion} label="Onion skin" />Onion skin</label>
        <label className="row hide-sm"><Toggle on={pressure} onChange={setPressure} label="Pen pressure" />Pen pressure</label>
        <div className="seg">
          {ASPECTS.map(([l, a]) => <button key={l} className={Math.abs(p.aspect - a) < 0.01 ? 'on' : ''} onClick={() => update(p.id, (x) => ({ ...x, aspect: a }))} title="Aspect ratio for the whole project">{l}</button>)}
        </div>
        <button className="btn" onClick={() => nav(`/p/${p.id}/board?scene=${f.sceneId}`)}>Done</button>
      </div>
      <div className="ws">
        <div className="col" style={{ width: 64, borderRight: '1px solid var(--line)', background: 'var(--surface)', padding: '12px 0', alignItems: 'center', gap: 8 }}>
          {TOOLS.map((t) => (
            <button key={t.id} className={`btn ${tool === t.id ? '' : 'ghost'} icon`} style={{ width: 42, height: 42, color: tool === t.id ? 'var(--velvet)' : undefined, borderColor: tool === t.id ? 'var(--velvet)' : undefined }} onClick={() => setTool(t.id)} title={`${t.label} (${t.key.toUpperCase()})`} aria-pressed={tool === t.id}>
              <Icon name={t.icon} size={20} />
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <button className="btn ghost icon" title="Zoom in" onClick={() => setZoom((z) => Math.min(3, z + 0.2))}><Icon name="plus" /></button>
          <button className="btn ghost icon" title="Fit" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}><Icon name="expand" /></button>
        </div>
        <div className="grow col" style={{ minWidth: 0, position: 'relative', background: 'var(--sunk)', overflow: 'hidden' }} onWheel={(e) => { if (e.ctrlKey) { e.preventDefault(); setZoom((z) => Math.max(0.4, Math.min(3, z - e.deltaY * 0.002))); } }}>
          {status === 'changed' && (
            <div className="panel row" style={{ position: 'absolute', top: 20, left: '50%', transform: 'translateX(-50%)', zIndex: 2, padding: '10px 14px', gap: 14, maxWidth: '86%', boxShadow: 'var(--shadow)' }}>
              <span className="chip velvet" style={{ padding: '0 6px' }}><Icon name="flag" size={15} /></span>
              <div style={{ fontSize: 14 }}><b>Changed line: </b><Diff from={f.coversText} to={coveredNow} />{p.revision.current && <div className="muted">{p.revision.current[0].toUpperCase() + p.revision.current.slice(1)} revision</div>}</div>
              <button className="btn" onClick={() => update(p.id, (x) => ({ ...x, frames: x.frames.map((y) => (y.id === f.id ? stampFrame(x.script, y) : y)) }))}>Mark reviewed</button>
            </div>
          )}
          <div className="grow" style={{ display: 'grid', placeItems: 'center', padding: 40, minHeight: 0 }}>
            <div style={{ position: 'relative', width: `min(${100 * zoom}%, ${Math.round(68 * p.aspect * zoom)}vh)`, transform: `translate(${pan.x}px, ${pan.y}px)`, boxShadow: '0 10px 40px rgba(0,0,0,.35)' }}>
              {f.ref && showRef && <img src={f.ref} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.3, pointerEvents: 'none' }} />}
              {onion && prev && <Sketch strokes={prev.strokes} aspect={p.aspect} style={{ position: 'absolute', inset: 0, width: '100%', opacity: 0.22, pointerEvents: 'none' }} />}
              <Sketch strokes={live ? [...f.strokes, live] : f.strokes} aspect={p.aspect} hidden={hidden} guides={guides} style={{ width: '100%', display: 'block', opacity: f.ref && showRef ? 0.92 : 1 }} />
              <svg
                ref={svg} viewBox={`0 0 1000 ${h}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: tool === 'hand' ? 'grab' : tool === 'eraser' ? 'cell' : 'crosshair' }}
                onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Drawing canvas"
              />
            </div>
          </div>
          <div className="row" style={{ position: 'absolute', left: 20, bottom: 16, gap: 8 }}>
            <button className={`btn sm ${guides ? '' : 'ghost'}`} onClick={() => setGuides((g) => !g)}><Icon name="eye" size={15} />Title safe</button>
            <button className={`btn sm ${guides ? '' : 'ghost'}`} onClick={() => setGuides((g) => !g)}>Thirds</button>
          </div>
          <span className="muted" style={{ position: 'absolute', right: 20, bottom: 18, fontSize: 13 }}>Zoom {Math.round(zoom * 100)}% · Ctrl+scroll to zoom · H to pan</span>
        </div>
        <aside className="inspector" style={{ width: 320 }}>
          <div className="label">{TOOLS.find((t) => t.id === tool)?.label}</div>
          <label className="row" style={{ gap: 12 }}><span style={{ width: 60 }}>Size</span><input type="range" min={1} max={24} value={size} onChange={(e) => setSize(+e.target.value)} className="grow" style={{ accentColor: 'var(--velvet)' }} /><span className="tnum" style={{ width: 40, textAlign: 'right' }}>{size} px</span></label>
          <label className="row" style={{ gap: 12, marginTop: 8 }}><span style={{ width: 60 }}>Opacity</span><input type="range" min={10} max={100} value={Math.round(opacity * 100)} onChange={(e) => setOpacity(+e.target.value / 100)} className="grow" style={{ accentColor: 'var(--velvet)' }} /><span className="tnum" style={{ width: 40, textAlign: 'right' }}>{Math.round(opacity * 100)}%</span></label>
          <div className="row" style={{ gap: 8, marginTop: 14 }}>
            {COLORS.map((c) => <button key={c} onClick={() => setColor(c)} aria-label={`Colour ${c}`} style={{ width: 30, height: 30, borderRadius: 2, background: c, border: c === color ? '2px solid var(--velvet)' : '1px solid var(--line)', outline: c === color ? '2px solid var(--surface)' : 'none', outlineOffset: -4, cursor: 'pointer' }} />)}
          </div>
          <p className="muted" style={{ fontSize: 13 }}>Graphite greys for drawing. Red and blue for camera and actor moves.</p>
          <div className="row"><span className="label grow">Layers</span></div>
          {LAYERS.map((l) => (
            <div key={l.id} className="row" style={{ padding: '8px 10px', margin: '0 -10px', borderRadius: 2, background: layer === l.id ? 'var(--tint)' : undefined, cursor: 'pointer' }} onClick={() => setLayer(l.id)}>
              <Icon name="drag" size={15} style={{ color: 'var(--muted)' }} /><span className="grow">{l.label}</span>
              <span className="muted" style={{ fontSize: 12 }}>{f.strokes.filter((s) => s.layer === l.id).length}</span>
              <button className="btn ghost sm icon" onClick={(e) => { e.stopPropagation(); setHidden((hd) => (hd.includes(l.id) ? hd.filter((x) => x !== l.id) : [...hd, l.id])); }} aria-label={`Toggle ${l.label}`} style={{ opacity: hidden.includes(l.id) ? 0.35 : 1 }}><Icon name="eye" size={16} /></button>
            </div>
          ))}
          <div className="row" style={{ padding: '8px 10px', margin: '0 -10px' }}>
            <Icon name="drag" size={15} style={{ color: 'var(--muted)' }} />
            <span className="grow">Reference photo{f.ref ? ' · 30%' : ''}</span>
            {f.ref ? (
              <>
                <button className="btn ghost sm icon" onClick={() => setShowRef((x) => !x)} style={{ opacity: showRef ? 1 : 0.35 }} aria-label="Toggle reference"><Icon name="eye" size={16} /></button>
                <button className="btn ghost sm icon" onClick={() => update(p.id, (x) => ({ ...x, frames: x.frames.map((y) => (y.id === f.id ? { ...y, ref: undefined } : y)) }))} aria-label="Remove reference"><Icon name="x" size={15} /></button>
              </>
            ) : <button className="btn ghost sm" onClick={async () => { const img = await pickImage(); if (img) update(p.id, (x) => ({ ...x, frames: x.frames.map((y) => (y.id === f.id ? { ...y, ref: img } : y)) })); }}><Icon name="upload" size={14} />Add</button>}
          </div>
          <div className="label">Stand-ins</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            {Object.keys(STAND_INS).map((n) => <button key={n} className="btn" style={{ height: 56, justifyContent: 'center', background: 'var(--frame-paper)', color: '#4A463F', fontSize: 13 }} onClick={() => addStandIn(n)}>{n}</button>)}
          </div>
          <div className="row" style={{ marginTop: 18, gap: 6 }}>
            <button className="btn sm" onClick={() => useStore.getState().undo(p.id)}><Icon name="undo" size={15} />Undo</button>
            <button className="btn sm" onClick={() => useStore.getState().redo(p.id)}><Icon name="redo" size={15} />Redo</button>
            <span className="sp" />
            <button className="btn sm ghost" onClick={() => { setStrokes((ss) => ss.filter((s) => s.layer !== layer)); toast(`Cleared the ${layer} layer`); }}>Clear layer</button>
          </div>
        </aside>
      </div>
      <div className="row" style={{ padding: '12px 16px', borderTop: '1px solid var(--line)', background: 'var(--surface)', gap: 12, overflowX: 'auto' }}>
        {frames.map((x) => (
          <button key={x.id} className={`frame ${x.id === f.id ? 'sel' : ''}`} style={{ width: 170, flex: 'none', padding: 0, cursor: 'pointer', opacity: x.id === f.id ? 1 : 0.8 }} onClick={() => go(x)} title={`${x.code} · ${x.caption}`}>
            <Sketch strokes={x.strokes} aspect={p.aspect} />
          </button>
        ))}
        <button className="btn" style={{ width: 170, height: Math.round(170 / p.aspect), flex: 'none', justifyContent: 'center', borderStyle: 'dashed' }} onClick={addFrame} aria-label="New frame"><Icon name="plus" /></button>
      </div>
    </div>
  );
}
