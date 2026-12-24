import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fmtDur, fmtTimecode, framesForScene, frameStatus, linesByIds, scenesOf, stampFrame, uid } from '../core/model';
import { preset } from '../core/sketch';
import type { Frame, Project } from '../core/types';
import { useStore } from '../store/store';
import { Empty, Icon, Seg, Sketch, toast } from '../ui/ui';
import { Timeline, useAnimatic } from './Animatic';
import { FrameEditor } from './FrameEditor';

export const SHOT_SIZES = ['EWS', 'WS', 'MS', 'MCU', 'CU', 'ECU', 'OTS', 'Insert', 'Two-shot', 'POV', 'Macro', 'Pack'];
export const ANGLES = ['Eye level', 'Low angle', 'High angle', 'Top down', 'Dutch', 'Through glass', 'Over Anu', 'Jetty level'];
export const MOVES = ['Static', 'Slow push in', 'Push in', 'Pull out', 'Pan left', 'Pan right', 'Tilt', 'Handheld', 'Dolly', 'Crane'];
export const LENSES = ['18mm', '24mm', '32mm', '35mm', '40mm', '50mm', '75mm', '100mm', '135mm'];
const withCurrent = (list: string[], v: string) => (list.includes(v) ? list : [v, ...list]);

/** Diff two strings word by word: what was struck and what was added. */
export function wordDiff(a: string, b: string): { text: string; kind: 'same' | 'del' | 'add' }[] {
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/);
  const n = A.length, m = B.length;
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: { text: string; kind: 'same' | 'del' | 'add' }[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ text: A[i], kind: 'same' }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ text: A[i++], kind: 'del' });
    else out.push({ text: B[j++], kind: 'add' });
  }
  while (i < n) out.push({ text: A[i++], kind: 'del' });
  while (j < m) out.push({ text: B[j++], kind: 'add' });
  return out;
}

export function Diff({ from, to }: { from: string; to: string }) {
  return (
    <span>
      {wordDiff(from, to).map((d, k) => d.kind === 'same' ? <span key={k}>{d.text}</span> : d.kind === 'del' ? <s key={k} className="muted">{d.text}</s> : <b key={k} style={{ fontWeight: 600 }}>{d.text}</b>)}
    </span>
  );
}

export function nextCode(p: Project, sceneId: string): string {
  const sc = scenesOf(p.script).find((s) => s.id === sceneId);
  const used = new Set(framesForScene(p, sceneId).map((f) => f.code));
  const base = sc?.number ?? '';
  for (let i = 0; i < 26 * 2; i++) {
    const c = i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(65 + i - 26);
    if (!used.has(base + c)) return base + c;
  }
  return base + uid('x').slice(-3);
}

export function newFrame(p: Project, sceneId: string): Frame {
  return {
    id: uid('fr'), sceneId, code: nextCode(p, sceneId), order: framesForScene(p, sceneId).length, caption: '', shotSize: 'MS', angle: 'Eye level',
    movement: 'Static', lens: '35mm', duration: 3, subject: '', notes: '', covers: [], coversHash: '', coversText: '', strokes: preset('empty', p.aspect),
  };
}

function FrameCard({ p, f, selected, onSelect, onReview, onOpen, onDrop }: { p: Project; f: Frame; selected: boolean; onSelect: () => void; onReview: () => void; onOpen: () => void; onDrop: (dragId: string) => void }) {
  const changed = frameStatus(p, f) === 'changed';
  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e.dataTransfer.getData('text/frame'))}>
      <div
        className={`frame ${selected ? 'sel' : ''}`} draggable onDragStart={(e) => e.dataTransfer.setData('text/frame', f.id)}
        onClick={onSelect} onDoubleClick={onOpen} style={{ cursor: 'pointer' }} role="button" aria-label={`Frame ${f.code}`} tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      >
        <Sketch strokes={f.strokes} aspect={p.aspect} />
        {changed && <span className="flag-badge"><Icon name="flag" size={14} />Script changed</span>}
        <span className="dur">{f.duration}s</span>
      </div>
      <div className="row" style={{ marginTop: 8, gap: 10 }}>
        <span style={{ fontWeight: 600, fontSize: 16 }}>{f.code}</span>
        <span className="muted" style={{ fontSize: 13.5 }}>{[f.shotSize, f.angle, f.lens, f.movement].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="ink2" style={{ marginTop: 4 }}>{f.caption || <span className="muted">No caption</span>}</div>
      {changed && (
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn sm" onClick={onReview}>Review change</button>
          <span className="muted" style={{ fontSize: 13 }}>Line edited{p.revision.current ? ` in ${p.revision.current} revision` : ''}</span>
        </div>
      )}
    </div>
  );
}

function ReviewDialog({ p, f, onClose }: { p: Project; f: Frame; onClose: () => void }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const now = linesByIds(p.script, f.covers).map((l) => l.text).join('\n');
  return (
    <div className="scrim" onMouseDown={onClose}>
      <div className="dialog" style={{ width: 640 }} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Review change">
        <div style={{ padding: '20px 22px' }}>
          <div className="flag" style={{ marginBottom: 6 }}><Icon name="flag" size={15} />Script changed under frame {f.code}</div>
          <div className="serif" style={{ fontSize: 24, marginBottom: 14 }}>Does the frame still hold?</div>
          <div className="row" style={{ alignItems: 'flex-start', gap: 18 }}>
            <div className="frame" style={{ width: 240, flex: 'none' }}><Sketch strokes={f.strokes} aspect={p.aspect} /></div>
            <div className="mono" style={{ fontSize: 14.5, lineHeight: 1.5 }}><Diff from={f.coversText} to={now} /></div>
          </div>
        </div>
        <div className="row" style={{ padding: '12px 22px', borderTop: '1px solid var(--line)', justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onClose}>Later</button>
          <button className="btn" onClick={() => { onClose(); nav(`/p/${p.id}/board/${f.id}`); }}><Icon name="pencil" size={15} />Redraw</button>
          <button className="btn primary" onClick={() => { update(p.id, (x) => ({ ...x, frames: x.frames.map((y) => (y.id === f.id ? stampFrame(x.script, y) : y)) })); onClose(); toast(`${f.code} marked reviewed`); }}><Icon name="check" size={15} />Mark reviewed</button>
        </div>
      </div>
    </div>
  );
}

function FrameInspector({ p, f }: { p: Project; f: Frame }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const [pick, setPick] = useState(false);
  const set = (patch: Partial<Frame>) => update(p.id, (x) => ({ ...x, frames: x.frames.map((y) => (y.id === f.id ? { ...y, ...patch } : y)) }), { coalesce: `fr:${f.id}:${Object.keys(patch).join()}` });
  const scene = scenesOf(p.script).find((s) => s.id === f.sceneId);
  const covered = linesByIds(p.script, f.covers);
  const status = frameStatus(p, f);
  const setups = p.setups.filter((s) => s.sceneId === f.sceneId);
  const sel = (label: string, value: string, list: string[], key: keyof Frame) => (
    <label className="col" style={{ gap: 4 }}>
      <span className="muted" style={{ fontSize: 13 }}>{label}</span>
      <select className="select" value={value} onChange={(e) => set({ [key]: e.target.value } as Partial<Frame>)}>{withCurrent(list, value).map((x) => <option key={x}>{x}</option>)}</select>
    </label>
  );
  const toggleCover = (id: string) => {
    const covers = f.covers.includes(id) ? f.covers.filter((x) => x !== id) : [...f.covers, id];
    const order = new Map(p.script.map((l, i) => [l.id, i]));
    covers.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    update(p.id, (x) => ({ ...x, frames: x.frames.map((y) => (y.id === f.id ? stampFrame(x.script, { ...y, covers }) : y)) }));
  };
  return (
    <aside className="inspector">
      <div className="row"><span className="label grow" style={{ margin: 0 }}>Frame {f.code}</span>
        <button className="btn ghost sm icon" title="Draw" onClick={() => nav(`/p/${p.id}/board/${f.id}`)}><Icon name="pencil" size={16} /></button>
        <button className="btn ghost sm icon" title="Delete frame" onClick={() => { update(p.id, (x) => ({ ...x, frames: x.frames.filter((y) => y.id !== f.id) })); toast(`Frame ${f.code} deleted. Ctrl+Z brings it back.`); }}><Icon name="trash" size={16} /></button>
      </div>
      <div className="frame" style={{ margin: '12px 0 16px', cursor: 'pointer' }} onClick={() => nav(`/p/${p.id}/board/${f.id}`)}><Sketch strokes={f.strokes} aspect={p.aspect} /></div>
      <input className="input" value={f.caption} placeholder="Caption" onChange={(e) => set({ caption: e.target.value })} style={{ marginBottom: 12 }} aria-label="Caption" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {sel('Shot size', f.shotSize, SHOT_SIZES, 'shotSize')}
        {sel('Angle', f.angle, ANGLES, 'angle')}
        {sel('Movement', f.movement, MOVES, 'movement')}
        {sel('Lens', f.lens, LENSES, 'lens')}
        <label className="col" style={{ gap: 4 }}>
          <span className="muted" style={{ fontSize: 13 }}>Duration</span>
          <select className="select" value={f.duration} onChange={(e) => set({ duration: +e.target.value })}>{[...new Set([f.duration, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10, 12, 15])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d.toFixed(1)}s</option>)}</select>
        </label>
        <label className="col" style={{ gap: 4 }}>
          <span className="muted" style={{ fontSize: 13 }}>Setup</span>
          <select className="select" value={f.setupId ?? ''} onChange={(e) => set({ setupId: e.target.value || undefined })}>
            <option value="">None</option>
            {setups.map((s) => <option key={s.id} value={s.id}>{s.letter} · {s.description.split(',')[0]}</option>)}
          </select>
        </label>
      </div>
      <div className="row" style={{ marginTop: 22 }}><span className="label grow" style={{ margin: 0 }}>Covers</span><button className="btn ghost sm" onClick={() => setPick((x) => !x)}>{pick ? 'Done' : 'Choose lines'}</button></div>
      {pick ? (
        <div className="panel" style={{ marginTop: 10, maxHeight: 280, overflow: 'auto' }}>
          {scene?.lines.filter((l) => l.type !== 'character').map((l) => (
            <label key={l.id} className="row" style={{ padding: '7px 10px', alignItems: 'flex-start', borderBottom: '1px solid var(--line)', cursor: 'pointer' }}>
              <input type="checkbox" checked={f.covers.includes(l.id)} onChange={() => toggleCover(l.id)} style={{ marginTop: 3 }} />
              <span className="mono" style={{ fontSize: 13 }}>{l.text}</span>
            </label>
          ))}
        </div>
      ) : (
        <div className="panel sunk mono" style={{ marginTop: 10, padding: '12px 14px', fontSize: 13.5, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
          {covered.length ? covered.map((l) => {
            const i = p.script.indexOf(l);
            const cue = l.type === 'dialogue' || l.type === 'parenthetical' ? [...p.script.slice(0, i)].reverse().find((x) => x.type === 'character') : undefined;
            return <div key={l.id} style={{ paddingLeft: l.type === 'dialogue' ? '4ch' : l.type === 'parenthetical' ? '2ch' : 0 }}>{cue && l.type !== 'parenthetical' && covered[covered.indexOf(l) - 1]?.type !== 'parenthetical' && <div style={{ paddingLeft: '6ch' }}>{cue.text.toUpperCase()}</div>}{l.text}</div>;
          }) : <span className="muted" style={{ fontFamily: 'var(--sans)' }}>No script lines linked yet.</span>}
        </div>
      )}
      {status === 'changed' ? (
        <div style={{ marginTop: 10 }}>
          <div className="flag"><Icon name="flag" size={14} />Script changed since this frame was drawn</div>
          <div className="mono" style={{ fontSize: 13, marginTop: 6 }}><Diff from={f.coversText} to={covered.map((l) => l.text).join('\n')} /></div>
          <button className="btn sm" style={{ marginTop: 8 }} onClick={() => update(p.id, (x) => ({ ...x, frames: x.frames.map((y) => (y.id === f.id ? stampFrame(x.script, y) : y)) }))}><Icon name="check" size={14} />Mark reviewed</button>
        </div>
      ) : covered.length > 0 && <div className="row muted" style={{ fontSize: 13, marginTop: 8 }}><Icon name="check" size={14} />Line unchanged since this frame was drawn</div>}
      <div className="label">Notes for camera</div>
      <textarea className="input" rows={4} value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Lens, light, blocking…" />
    </aside>
  );
}

export function Board({ p, frameId }: { p: Project; frameId?: string }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const scenes = useMemo(() => scenesOf(p.script), [p.script]);
  const firstWithFrames = scenes.find((s) => p.frames.some((f) => f.sceneId === s.id && frameStatus(p, f) === 'changed')) ?? scenes.find((s) => p.frames.some((f) => f.sceneId === s.id)) ?? scenes[0];
  const sceneId = params.get('scene') ?? firstWithFrames?.id;
  const scene = scenes.find((s) => s.id === sceneId) ?? scenes[0];
  const frames = scene ? framesForScene(p, scene.id) : [];
  const [selId, setSelId] = useState<string | undefined>(() => frames.find((f) => f.code.endsWith('C'))?.id ?? frames[0]?.id);
  const [reviewing, setReviewing] = useState<Frame | null>(null);
  const [view, setView] = useState<'grid' | 'strip'>('grid');
  const clips = frames.map((f) => ({ frame: f, duration: f.duration }));
  const anim = useAnimatic(clips);
  const sel = frames.find((f) => f.id === selId) ?? frames[0];

  if (frameId) {
    const f = p.frames.find((x) => x.id === frameId);
    if (f) return <FrameEditor p={p} f={f} />;
  }
  if (!scene) return <div className="main"><Empty title="No scenes yet">Write a scene heading in Script and its board appears here.</Empty></div>;

  const total = frames.reduce((t, f) => t + f.duration, 0);
  const nextScene = scenes[scenes.indexOf(scene) + 1];
  const nextFrames = nextScene ? framesForScene(p, nextScene.id) : [];
  const add = () => {
    const f = newFrame(p, scene.id);
    update(p.id, (x) => ({ ...x, frames: [...x.frames, f] }));
    nav(`/p/${p.id}/board/${f.id}`);
  };
  const reorder = (dragId: string, targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const ids = frames.map((f) => f.id).filter((id) => id !== dragId);
    ids.splice(ids.indexOf(targetId), 0, dragId);
    update(p.id, (x) => ({ ...x, frames: x.frames.map((f) => (ids.includes(f.id) ? { ...f, order: ids.indexOf(f.id) } : f)) }));
  };
  const cols = view === 'grid' ? 'repeat(auto-fill, minmax(300px, 1fr))' : 'repeat(auto-fill, minmax(190px, 1fr))';

  return (
    <div className="ws">
      <aside className="side" aria-label="Scenes">
        <div className="row" style={{ padding: '16px 18px 8px' }}><span className="label grow">Scenes</span></div>
        {scenes.map((s) => {
          const fs = framesForScene(p, s.id);
          const changed = fs.filter((f) => frameStatus(p, f) === 'changed').length;
          return (
            <div key={s.id} className={`scene-item ${s.id === scene.id ? 'on' : ''}`} onClick={() => { setParams({ scene: s.id }); setSelId(framesForScene(p, s.id)[0]?.id); }}>
              <span className="n">{s.number}</span>
              <div className="grow"><div className="h">{s.heading.toUpperCase()}</div>
                <div className="row muted" style={{ fontSize: 13, marginTop: 3, gap: 10 }}>{fs.length ? `${fs.length} frames · ${fmtDur(fs.reduce((t, f) => t + f.duration, 0))}` : 'No frames'}{changed > 0 && <span className="velvet" style={{ fontWeight: 500 }}>{changed} to review</span>}</div>
              </div>
            </div>
          );
        })}
      </aside>
      <div className="col grow" style={{ minWidth: 0 }}>
        <div className="main" style={{ padding: '18px 28px' }}>
          <div className="row" style={{ marginBottom: 18, gap: 12, flexWrap: 'wrap' }}>
            <span className="muted" style={{ fontSize: 20 }}>{scene.number}</span>
            <span style={{ fontSize: 20, fontWeight: 600 }}>{scene.heading.toUpperCase()}</span>
            <span className="chip">{frames.length} frames · {fmtDur(total)}</span>
            <span className="chip">{p.aspect.toFixed(2).replace(/\.?0+$/, '')} : 1</span>
            <span className="sp" />
            <Seg value={view} onChange={setView} options={[{ value: 'grid', label: <><Icon name="grid" size={16} />Grid</> }, { value: 'strip', label: <><Icon name="film" size={16} />Strip</> }]} />
            <button className="btn" onClick={() => nav(`/p/${p.id}/shots?scene=${scene.id}`)}><Icon name="list" size={16} />Shot list</button>
            <button className="btn primary" onClick={add}><Icon name="plus" size={16} />Frame</button>
          </div>
          {frames.length ? (
            <div data-tour="board-grid" style={{ display: 'grid', gridTemplateColumns: cols, gap: '26px 24px' }}>
              {frames.map((f) => (
                <FrameCard key={f.id} p={p} f={f} selected={sel?.id === f.id} onSelect={() => setSelId(f.id)} onReview={() => setReviewing(f)} onOpen={() => nav(`/p/${p.id}/board/${f.id}`)} onDrop={(d) => reorder(d, f.id)} />
              ))}
            </div>
          ) : (
            <Empty title={`Scene ${scene.number} has no frames`}>
              <p>Draw, upload a sketch, or start from framing guides and stand-in figures.</p>
              <button className="btn primary" onClick={add}><Icon name="plus" size={16} />First frame</button>
            </Empty>
          )}
          {nextScene && nextFrames.length > 0 && (
            <>
              <hr className="hr" style={{ margin: '32px 0 18px' }} />
              <div className="row" style={{ marginBottom: 14, gap: 12, cursor: 'pointer' }} onClick={() => { setParams({ scene: nextScene.id }); setSelId(nextFrames[0]?.id); }}>
                <span className="muted" style={{ fontSize: 18 }}>{nextScene.number}</span>
                <span style={{ fontSize: 18, fontWeight: 600 }}>{nextScene.heading.toUpperCase()}</span>
                <span className="chip">{nextFrames.length} frames · {fmtDur(nextFrames.reduce((t, f) => t + f.duration, 0))}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 18 }}>
                {nextFrames.map((f) => <div key={f.id} className="frame" style={{ cursor: 'pointer' }} onClick={() => { setParams({ scene: nextScene.id }); setSelId(f.id); }}><Sketch strokes={f.strokes} aspect={p.aspect} /></div>)}
              </div>
            </>
          )}
        </div>
        {frames.length > 0 && (
          <div data-tour="animatic" style={{ borderTop: '1px solid var(--line)', padding: '12px 28px 14px', background: 'var(--surface)' }}>
            <div className="row" style={{ marginBottom: 10, gap: 14 }}>
              <button className="btn icon" onClick={anim.toggle} aria-label={anim.playing ? 'Pause animatic' : 'Play animatic'}><Icon name={anim.playing ? 'pause' : 'play'} size={17} /></button>
              <span className="tnum" style={{ fontWeight: 600, fontSize: 16 }}>{fmtTimecode(anim.t)}</span>
              <span className="muted tnum">/ {fmtTimecode(anim.total)}</span>
              <span className="sp" />
              <span className="muted hide-sm">Animatic · 24 fps</span>
              {anim.playing && <span className="chip">{clips[anim.index]?.frame.code}</span>}
            </div>
            <Timeline clips={clips} aspect={p.aspect} a={anim} />
          </div>
        )}
      </div>
      {sel ? <FrameInspector p={p} f={sel} /> : <aside className="inspector"><p className="muted">Select a frame.</p></aside>}
      {reviewing && <ReviewDialog p={p} f={p.frames.find((x) => x.id === reviewing.id) ?? reviewing} onClose={() => setReviewing(null)} />}
    </div>
  );
}
