import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { coverage, fmtDur, framesForScene, frameStatus, scenesOf, speakerOf, stampFrame, uid } from '../core/model';
import type { Blocking, Frame, Mark, Project } from '../core/types';
import { useStore } from '../store/store';
import { download, shotListCSV } from '../ui/io';
import { Empty, Icon, Seg, toast } from '../ui/ui';
import { ANGLES, LENSES, MOVES, newFrame, SHOT_SIZES } from './Board';
import { StatusBar } from './ProjectShell';

const SETUP_COLORS = ['#E06473', '#6FC2BC', '#E0A93B', '#9C8BD9', '#7FC08F'];

function Cell({ value, list, onChange }: { value: string; list: string[]; onChange: (v: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} onClick={(e) => e.stopPropagation()}
      style={{ border: 0, background: 'none', padding: 0, appearance: 'none', cursor: 'pointer', width: '100%', color: 'inherit' }}>
      {(list.includes(value) ? list : [value, ...list]).map((x) => <option key={x}>{x}</option>)}
    </select>
  );
}

function BlockingPlan({ p, sceneId, active }: { p: Project; sceneId: string; active?: string }) {
  const update = useStore((s) => s.update);
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const plan: Blocking = p.blocking?.[sceneId] ?? { set: 'open', marks: [], notes: [] };
  const setPlan = (fn: (b: Blocking) => Blocking, key?: string) => update(p.id, (x) => ({ ...x, blocking: { ...(x.blocking ?? {}), [sceneId]: fn(x.blocking?.[sceneId] ?? { set: 'open', marks: [], notes: [] }) } }), key ? { coalesce: key } : undefined);
  const setMark = (id: string, patch: Partial<Mark>) => setPlan((b) => ({ ...b, marks: b.marks.map((m) => (m.id === id ? { ...m, ...patch } : m)) }), `mk:${id}`);
  const pt = (e: React.PointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
  const setups = p.setups.filter((s) => s.sceneId === sceneId);
  const colorOf = (m: Mark) => setups.find((s) => s.id === m.setupId)?.color ?? '#E06473';
  const add = (kind: Mark['kind']) => {
    const n = plan.marks.filter((m) => m.kind === kind).length;
    const setup = kind === 'camera' ? setups[n] : undefined;
    setPlan((b) => ({ ...b, marks: [...b.marks, { id: uid('mk'), kind, label: kind === 'camera' ? setup?.letter ?? String.fromCharCode(65 + n) : String(n + 1), x: 500, y: 550, angle: 0, setupId: setup?.id }] }));
  };

  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <span className="label grow">Blocking plan · top down</span>
        <button className="btn ghost sm" onClick={() => add('camera')}><Icon name="camera" size={15} />Camera</button>
        <button className="btn ghost sm" onClick={() => add('actor')}><Icon name="figure" size={15} />Actor</button>
      </div>
      <svg ref={svg} viewBox="0 0 1000 1100" style={{ width: '100%', background: 'var(--sunk)', border: '1px solid var(--line)', borderRadius: 4, touchAction: 'none', userSelect: 'none' }}
        onPointerMove={(e) => { if (drag) { const q = pt(e); setMark(drag, { x: Math.round(q.x), y: Math.round(q.y) }); } }}
        onPointerUp={() => setDrag(null)} onPointerLeave={() => setDrag(null)} aria-label="Blocking plan">
        <defs>
          <pattern id="water" width="40" height="18" patternUnits="userSpaceOnUse"><path d="M0 9q10-6 20 0t20 0" fill="none" stroke="var(--line)" strokeWidth="2" /></pattern>
          <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" fill="none" stroke="var(--line)" strokeWidth="1" /></pattern>
        </defs>
        {plan.set === 'ferry-jetty' ? (
          <g>
            <rect x="20" y="60" width="960" height="1000" fill="url(#water)" />
            <rect x="680" y="110" width="280" height="950" fill="var(--sunk)" stroke="var(--ink2)" strokeWidth="3" />
            <text x="820" y="160" textAnchor="middle" fill="var(--ink2)" fontSize="26" letterSpacing="3" fontFamily="var(--sans)" fontWeight="600">VYPIN JETTY</text>
            {[230, 330, 430, 530, 630, 730, 830, 930].map((y) => <circle key={y} cx="680" cy={y} r="16" fill="var(--sunk)" stroke="var(--ink2)" strokeWidth="2" />)}
            <path d="M110 420 Q110 230 330 230 Q550 230 550 420 V830 Q550 1030 330 1030 Q110 1030 110 830 Z" fill="var(--sunk)" stroke="var(--ink)" strokeWidth="3" />
            <line x1="330" y1="150" x2="330" y2="1060" stroke="var(--ink2)" strokeDasharray="10 9" strokeWidth="2" />
            <path d="M330 175 l-9 18 h18 z" fill="var(--ink2)" />
            <text x="350" y="200" fill="var(--ink2)" fontSize="24" fontFamily="var(--sans)">{plan.notes[0]}</text>
            <text x="330" y="300" textAnchor="middle" fill="var(--muted)" fontSize="22" letterSpacing="3" fontFamily="var(--sans)">BOW</text>
            <rect x="240" y="640" width="190" height="140" fill="none" stroke="var(--ink)" strokeWidth="3" />
            <text x="335" y="765" textAnchor="middle" fill="var(--ink2)" fontSize="22" letterSpacing="3" fontFamily="var(--sans)">WHEELHOUSE</text>
            <circle cx="840" cy="620" r="70" fill="#C9852C" opacity=".12" />
            <circle cx="840" cy="620" r="10" fill="#E0A93B" />
            <text x="860" y="610" fill="var(--muted)" fontSize="22" fontFamily="var(--sans)">lamp</text>
          </g>
        ) : <rect x="0" y="0" width="1000" height="1100" fill="url(#grid)" />}
        {plan.marks.filter((m) => m.kind === 'camera').map((m) => {
          const c = colorOf(m), a = (m.angle * Math.PI) / 180, L = 420, w = 0.32;
          const p1 = [m.x + Math.cos(a - w) * L, m.y + Math.sin(a - w) * L], p2 = [m.x + Math.cos(a + w) * L, m.y + Math.sin(a + w) * L];
          const on = !active || active === m.setupId;
          return <path key={`cone${m.id}`} d={`M${m.x} ${m.y}L${p1[0]} ${p1[1]}L${p2[0]} ${p2[1]}Z`} fill={c} opacity={on ? 0.2 : 0.06} />;
        })}
        {plan.marks.map((m) => m.kind === 'camera' ? (
          <g key={m.id} style={{ cursor: 'grab' }} onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); setDrag(m.id); }}
            onWheel={(e) => setMark(m.id, { angle: (m.angle + (e.deltaY > 0 ? 8 : -8) + 360) % 360 })}>
            <rect x={m.x - 22} y={m.y - 16} width="44" height="32" rx="3" fill={colorOf(m)} />
            <text x={m.x - 10} y={m.y - 26} fill={colorOf(m)} fontSize="30" fontWeight="600" fontFamily="var(--sans)">{m.label}</text>
            <title>Camera {m.label}. Drag to move, scroll to turn.</title>
          </g>
        ) : (
          <g key={m.id} style={{ cursor: 'grab' }} onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); setDrag(m.id); }}>
            <circle cx={m.x} cy={m.y} r="34" fill="var(--sunk)" stroke="var(--ink)" strokeWidth="3" />
            <text x={m.x} y={m.y + 10} textAnchor="middle" fill="var(--ink)" fontSize="28" fontWeight="600" fontFamily="var(--sans)">{m.label}</text>
          </g>
        ))}
      </svg>
      <div className="row" style={{ marginTop: 12, gap: 14, flexWrap: 'wrap', fontSize: 13.5 }}>
        {setups.map((s) => <span key={s.id} className="row" style={{ gap: 6 }}><span style={{ width: 12, height: 12, background: s.color, borderRadius: 2 }} />Setup {s.letter}</span>)}
        <span className="muted">{p.characters.map((c) => `${c.short} ${c.name}`).join(' · ')}</span>
      </div>
      <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>Drag marks to move them. Scroll over a camera to turn it.</p>
    </div>
  );
}

export function Shots({ p }: { p: Project }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const scenes = useMemo(() => scenesOf(p.script), [p.script]);
  const scene = scenes.find((s) => s.id === params.get('scene')) ?? scenes.find((s) => p.frames.some((f) => f.sceneId === s.id && f.setupId)) ?? scenes.find((s) => p.frames.some((f) => f.sceneId === s.id)) ?? scenes[0];
  const [order, setOrder] = useState<'setup' | 'script' | 'lens'>('setup');
  const [selId, setSelId] = useState<string | undefined>();
  if (!scene) return <div className="main"><Empty title="No scenes yet" /></div>;

  const frames = framesForScene(p, scene.id);
  const setups = p.setups.filter((s) => s.sceneId === scene.id);
  const cov = coverage(p, scene.id);
  const setF = (f: Frame, patch: Partial<Frame>) => update(p.id, (x) => ({ ...x, frames: x.frames.map((y) => (y.id === f.id ? { ...y, ...patch } : y)) }), { coalesce: `sh:${f.id}` });
  const total = frames.reduce((t, f) => t + f.duration, 0);
  const lensNum = (l: string) => parseInt(l, 10) || 0;
  const sorted = order === 'lens' ? [...frames].sort((a, b) => lensNum(a.lens) - lensNum(b.lens)) : frames;
  const groups = order === 'setup'
    ? [...setups.map((s) => ({ setup: s, shots: frames.filter((f) => f.setupId === s.id) })), { setup: undefined, shots: frames.filter((f) => !f.setupId || !setups.some((s) => s.id === f.setupId)) }].filter((g) => g.shots.length || g.setup)
    : [{ setup: undefined, shots: sorted }];
  const bySetupOrder = groups.flatMap((g) => g.shots);
  const lenses = [...new Set(frames.map((f) => f.lens))].sort((a, b) => lensNum(a) - lensNum(b));
  const lensChanges = bySetupOrder.reduce((n, f, i) => n + (i > 0 && f.lens !== bySetupOrder[i - 1].lens && f.setupId === bySetupOrder[i - 1].setupId ? 1 : 0), 0);
  const setupCount = setups.length || (frames.length ? 1 : 0);
  const estimate = setupCount * 40 + Math.round(total / 60) * 10 + (setupCount ? 10 : 0);
  const lightRef = p.look.find((l) => l.sceneIds.includes(scene.id) && l.kind === 'light') ?? p.look.find((l) => l.sceneIds.includes(scene.id));
  const rule = p.lookNotes.find((n) => n.label.toLowerCase() === 'rule');
  const thinLine = cov.thin[0];
  const thinSpeaker = thinLine ? speakerOf(p.script, thinLine.id) : undefined;
  const wide = thinLine ? frames.find((f) => f.covers.includes(thinLine.id)) : undefined;

  const addShot = (coverLine?: string, subject?: string) => {
    const f = { ...newFrame(p, scene.id), shotSize: coverLine ? 'MCU' : 'MS', subject: subject ?? '', covers: coverLine ? [coverLine] : [], caption: subject ? `${subject}: single` : '', setupId: setups[1]?.id };
    update(p.id, (x) => ({ ...x, frames: [...x.frames, stampFrame(x.script, f)] }));
    setSelId(f.id);
    toast(`Shot ${f.code} added. Its frame is on the board, ready to draw.`);
  };
  const addSetup = () => {
    const letter = String.fromCharCode(65 + setups.length);
    update(p.id, (x) => ({ ...x, setups: [...x.setups, { id: uid('su'), sceneId: scene.id, letter, description: 'New setup', color: SETUP_COLORS[setups.length % SETUP_COLORS.length] }] }));
  };

  const row = (f: Frame) => {
    const changed = frameStatus(p, f) === 'changed';
    const covers = f.covers.map((id) => p.script.find((l) => l.id === id)).filter(Boolean);
    const dlg = covers.find((l) => l!.type === 'dialogue');
    return (
      <tr key={f.id} className={selId === f.id ? 'sel' : ''} onClick={() => setSelId(f.id)} onDoubleClick={() => nav(`/p/${p.id}/board/${f.id}`)} style={{ cursor: 'pointer' }}>
        <td style={{ fontWeight: 600 }}>{f.code}</td>
        <td><Cell value={f.shotSize} list={SHOT_SIZES} onChange={(v) => setF(f, { shotSize: v })} /></td>
        <td><Cell value={f.angle} list={ANGLES} onChange={(v) => setF(f, { angle: v })} /></td>
        <td><Cell value={f.movement} list={MOVES} onChange={(v) => setF(f, { movement: v })} /></td>
        <td><Cell value={f.lens} list={LENSES} onChange={(v) => setF(f, { lens: v })} /></td>
        <td><input value={f.subject} onChange={(e) => setF(f, { subject: e.target.value })} onClick={(e) => e.stopPropagation()} style={{ border: 0, background: 'none', width: '100%' }} placeholder="Subject" /></td>
        <td>{dlg ? `“${dlg.text}”` : covers.length ? 'Action' : <span className="muted">Nothing linked</span>}</td>
        <td className="tnum">{f.duration}s</td>
        <td>{changed ? <span className="chip velvet">Review</span> : <span className="success" style={{ fontWeight: 500 }}>Ready</span>}</td>
      </tr>
    );
  };

  return (
    <>
      <div className="toolbar" style={{ padding: '10px 24px' }}>
        <select className="select" style={{ width: 'auto', minWidth: 300, fontWeight: 600, fontSize: 16 }} value={scene.id} onChange={(e) => setParams({ scene: e.target.value })} aria-label="Scene">
          {scenes.map((s) => <option key={s.id} value={s.id}>{s.number}  {s.heading}</option>)}
        </select>
        <span className="chip">{frames.length} shots · {setupCount} setups · {fmtDur(total)}</span>
        <span className="sp" />
        <div className="seg">
          <button onClick={() => nav(`/p/${p.id}/board?scene=${scene.id}`)}><Icon name="grid" size={16} />Frames</button>
          <button className="on"><Icon name="list" size={16} />Shot list</button>
        </div>
        <button className="btn" onClick={() => { download(`${p.title.replace(/\W+/g, '-').toLowerCase()}-shots.csv`, shotListCSV(p), 'text/csv'); }}><Icon name="download" size={16} />CSV</button>
        <button className="btn" onClick={() => { download(`${p.title.replace(/\W+/g, '-').toLowerCase()}-shots-for-scheduling.csv`, shotListCSV(p), 'text/csv'); toast('Shot list exported as CSV for StudioBinder or Movie Magic import'); }}>Send to scheduling</button>
      </div>
      <div className="ws">
        <div className="main" data-tour="shots" style={{ padding: 24 }}>
          <div className="panel row" style={{ padding: '14px 18px', marginBottom: 18, gap: 14 }}>
            {cov.uncovered.length ? (
              <><Icon name="flag" style={{ color: 'var(--velvet)' }} /><span className="grow"><b>{cov.uncovered.length} of {cov.needed.length} lines have no shot.</b> <span className="ink2">First: “{cov.uncovered[0].text.slice(0, 70)}{cov.uncovered[0].text.length > 70 ? '…' : ''}”</span></span>
                <button className="btn" onClick={() => addShot(cov.uncovered[0].id, speakerOf(p.script, cov.uncovered[0].id))}>Add shot</button></>
            ) : (
              <><Icon name="check" style={{ color: 'var(--success)' }} /><span className="grow"><b>All {cov.needed.length} lines are covered.</b>{thinLine && <span className="ink2"> {thinSpeaker ? `${thinSpeaker[0]}${thinSpeaker.slice(1).toLowerCase()}'s` : 'One'} line is covered only in the wide{wide ? ` (${wide.code})` : ''}. Add a single{thinSpeaker ? ` on ${thinSpeaker[0]}${thinSpeaker.slice(1).toLowerCase()}` : ''}?</span>}</span>
                <button className="btn" onClick={() => thinLine ? addShot(thinLine.id, thinSpeaker ? thinSpeaker[0] + thinSpeaker.slice(1).toLowerCase() : undefined) : addShot()}>Add shot</button></>
            )}
          </div>
          <table className="av-table" style={{ fontSize: 14.5 }}>
            <thead><tr>{['Shot', 'Size', 'Angle', 'Move', 'Lens', 'Subject', 'Covers', 'Dur', 'Status'].map((h) => <th key={h} className="label">{h}</th>)}</tr></thead>
            <tbody>
              {groups.map((g, gi) => (
                <FragmentRows key={g.setup?.id ?? `g${gi}`} head={order === 'setup' ? (
                  <tr><td colSpan={9} style={{ background: 'var(--sunk)' }}>
                    <span className="row" style={{ gap: 10 }}>
                      {g.setup ? <><span className="chip" style={{ height: 24, padding: '0 7px', borderColor: g.setup.color }}>{g.setup.letter}</span><b>Setup {g.setup.letter}</b>
                        <input className="muted grow" value={g.setup.description} onChange={(e) => update(p.id, (x) => ({ ...x, setups: x.setups.map((s) => (s.id === g.setup!.id ? { ...s, description: e.target.value } : s)) }), { coalesce: `su:${g.setup!.id}` })} style={{ border: 0, background: 'none' }} aria-label="Setup description" /></>
                        : <b className="grow muted">No setup</b>}
                      <span className="muted">{g.shots.length} shot{g.shots.length === 1 ? '' : 's'}</span>
                    </span>
                  </td></tr>
                ) : null}>
                  {g.shots.map(row)}
                </FragmentRows>
              ))}
            </tbody>
          </table>
          <div className="row" style={{ margin: '12px 0 24px', gap: 16, fontSize: 14 }}>
            <span className="muted">Order by</span>
            <Seg size="sm" value={order} onChange={setOrder} options={[{ value: 'setup', label: 'Setup' }, { value: 'script', label: 'Script order' }, { value: 'lens', label: 'Lens' }]} />
            <button className="btn ghost sm" onClick={addSetup}><Icon name="plus" size={14} />Setup</button>
            <span className="sp" />
            <span className="muted">Shots and frames are the same items: edit either view.</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
            <div className="panel" style={{ padding: '16px 20px' }}><div className="label">Lenses</div><div style={{ fontSize: 22, fontWeight: 600, margin: '8px 0 4px' }}>{lenses.map((l) => l.replace('mm', '')).join(' · ') || '—'}</div><div className="muted">{lenses.length} lenses, {lensChanges} changes if shot by setup</div></div>
            <div className="panel" style={{ padding: '16px 20px' }}><div className="label">Estimate</div><div style={{ fontSize: 22, fontWeight: 600, margin: '8px 0 4px' }}>{Math.floor(estimate / 60)} h {estimate % 60} min</div><div className="muted">{setupCount} setups, about 40 min each with resets</div></div>
            <div className="panel" style={{ padding: '16px 20px' }}><div className="label">Light</div><div style={{ fontSize: 22, fontWeight: 600, margin: '8px 0 4px' }}>{lightRef?.title ?? 'No reference yet'}</div><div className="muted">{lightRef ? lightRef.note : 'Link a Look reference to this scene.'}{rule && <> From the Look board: “{rule.text.split('.')[0].toLowerCase()}”</>}</div></div>
          </div>
        </div>
        <aside className="inspector" style={{ width: 460 }}>
          <BlockingPlan p={p} sceneId={scene.id} active={frames.find((f) => f.id === selId)?.setupId} />
        </aside>
      </div>
      <StatusBar right={<span>Blocking marks link to shots {frames[0]?.code}{frames.length > 1 ? `–${frames[frames.length - 1].code}` : ''}</span>}>
        <span>Scene {scene.number} · {scene.heading.split(' - ').pop()?.toLowerCase()}</span>
      </StatusBar>
    </>
  );
}

function FragmentRows({ head, children }: { head: React.ReactNode; children: React.ReactNode }) {
  return <>{head}{children}</>;
}
