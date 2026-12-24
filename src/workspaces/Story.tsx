import { me } from '../sync/supabase';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { characterScenes, framesForScene, moveScene, scenesOf, timeAgo, uid } from '../core/model';
import { eighths, fmtEighths, paginate } from '../core/pagination';
import type { Act, Beat, Project } from '../core/types';
import { useStore } from '../store/store';
import { Avatar, Icon, Seg, toast } from '../ui/ui';
import { StatusBar } from './ProjectShell';

export const STRUCTURES: Record<string, { acts: string[]; beats: [number, string][] }> = {
  'Save the Cat': { acts: ['Act One', 'Act Two A', 'Act Two B', 'Act Three'], beats: [[0, 'Opening image'], [0, 'Set-up'], [0, 'Catalyst'], [0, 'Debate'], [1, 'Break into two'], [1, 'B story'], [1, 'Fun and games'], [1, 'Midpoint'], [2, 'Bad guys close in'], [2, 'All is lost'], [2, 'Dark night'], [3, 'Break into three'], [3, 'Finale'], [3, 'Final image']] },
  'Three-act': { acts: ['Act One', 'Act Two', 'Act Three'], beats: [[0, 'Set-up'], [0, 'Inciting incident'], [0, 'Plot point one'], [1, 'Rising action'], [1, 'Midpoint'], [1, 'Plot point two'], [2, 'Climax'], [2, 'Resolution']] },
  "Hero's Journey": { acts: ['Departure', 'Initiation', 'Return'], beats: [[0, 'Ordinary world'], [0, 'Call to adventure'], [0, 'Refusal'], [0, 'Mentor'], [0, 'Threshold'], [1, 'Tests, allies, enemies'], [1, 'Inmost cave'], [1, 'Ordeal'], [1, 'Reward'], [2, 'Road back'], [2, 'Resurrection'], [2, 'Return with the elixir']] },
  'Kishōtenketsu': { acts: ['Ki · introduction', 'Shō · development', 'Ten · twist', 'Ketsu · reconciliation'], beats: [[0, 'Ki'], [1, 'Shō'], [2, 'Ten'], [3, 'Ketsu']] },
  '30-second spot': { acts: ['Hook', 'Tension', 'Turn', 'Product', 'End card'], beats: [[0, 'Hook'], [1, 'Tension'], [2, 'Turn'], [3, 'Product'], [4, 'End card']] },
};

function scenesLabel(p: Project, ids: string[]): string {
  const nums = scenesOf(p.script).filter((s) => ids.includes(s.id)).map((s) => s.number);
  if (!nums.length) return '';
  const ints = nums.map((n) => parseInt(n, 10));
  const contiguous = ints.every((n, i) => i === 0 || n === ints[i - 1] + 1) && nums.every((n) => /^\d+$/.test(n));
  return contiguous && nums.length > 1 ? `Sc ${nums[0]}-${nums[nums.length - 1]}` : `Sc ${nums.join(', ')}`;
}

function BeatCard({ p, b, selected, onSelect, onDragStart }: { p: Project; b: Beat; selected: boolean; onSelect: () => void; onDragStart: (e: React.DragEvent) => void }) {
  const chars = p.characters.filter((c) => b.characterIds.includes(c.id));
  return (
    <div className="card" draggable onDragStart={onDragStart} onClick={onSelect} tabIndex={0} role="button" onKeyDown={(e) => { if (e.key === 'Enter') onSelect(); }}
      style={{ padding: '14px 18px', cursor: 'grab', borderColor: selected ? 'var(--velvet)' : undefined, boxShadow: selected ? '0 0 0 1px var(--velvet)' : undefined }}>
      <div className="row"><span className="label grow" style={{ color: 'var(--ink2)' }}>{b.label}</span><span style={{ fontWeight: 600, fontSize: 13, color: b.strand === 'A' ? 'var(--velvet)' : '#2F6F6A' }}>{b.strand}</span></div>
      <div className="serif" style={{ fontSize: 19, lineHeight: 1.3, margin: '6px 0 12px' }}>{b.text}</div>
      <div className="row" style={{ gap: 5 }}>
        {chars.map((c) => <span key={c.id} className="chip" style={{ height: 24, padding: '0 6px', fontSize: 12.5 }}>{c.short}</span>)}
        <span className="sp" />
        {b.sceneIds.length > 0 && <span className="row muted" style={{ fontSize: 13, gap: 4 }}><Icon name="link" size={14} />{scenesLabel(p, b.sceneIds)}</span>}
      </div>
    </div>
  );
}

function BeatInspector({ p, b, onClose }: { p: Project; b: Beat; onClose: () => void }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const [note, setNote] = useState('');
  const set = (patch: Partial<Beat>) => update(p.id, (x) => ({ ...x, beats: x.beats.map((y) => (y.id === b.id ? { ...y, ...patch } : y)) }), { coalesce: `bt:${b.id}:${Object.keys(patch).join()}` });
  const scenes = scenesOf(p.script);
  const pag = useMemo(() => paginate(p.script), [p.script]);
  const linked = scenes.filter((s) => b.sceneIds.includes(s.id));
  const notes = p.comments.filter((c) => c.target.kind === 'beat' && c.target.id === b.id);
  const pageOfFirst = linked[0] ? pag.pageOf.get(linked[0].id) : undefined;

  const addScene = () => {
    // a new scene goes after the last scene linked to any earlier beat
    const beats = p.beats;
    const idx = beats.indexOf(b);
    const before = beats.slice(0, idx).flatMap((x) => x.sceneIds);
    const lastIdx = Math.max(-1, ...before.map((id) => p.script.findIndex((l) => l.id === id)));
    const after = lastIdx >= 0 ? (scenes.find((s) => s.index === lastIdx)?.lines.length ?? 0) + lastIdx + 1 : p.script.length;
    const heading = { id: uid('sc'), type: 'scene' as const, text: 'INT. ', sceneNumber: p.lockedPages ? undefined : undefined };
    const action = { id: uid('ln'), type: 'action' as const, text: b.text };
    update(p.id, (x) => {
      const script = [...x.script];
      script.splice(after, 0, heading, action);
      let n = 0;
      const renumbered = x.lockedPages ? script : script.map((l) => (l.type === 'scene' ? { ...l, sceneNumber: String(++n) } : l));
      return { ...x, script: renumbered, beats: x.beats.map((y) => (y.id === b.id ? { ...y, sceneIds: [...y.sceneIds, heading.id] } : y)) };
    });
    toast('Scene added to the script and linked to this beat');
  };

  return (
    <aside className="inspector" style={{ width: 380 }}>
      <div className="row"><span className="label grow" style={{ margin: 0 }}>Beat</span><button className="btn ghost sm icon" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button></div>
      <input className="serif" value={b.label} onChange={(e) => set({ label: e.target.value })} style={{ fontSize: 30, border: 0, background: 'none', width: '100%', margin: '6px 0 2px', textTransform: 'capitalize' }} aria-label="Beat name" />
      <div className="muted" style={{ fontSize: 13.5 }}>{p.acts[b.act]?.name}{pageOfFirst ? ` · now page ${pageOfFirst}` : ''}</div>
      <textarea className="serif input" rows={4} value={b.text} onChange={(e) => set({ text: e.target.value })} style={{ fontSize: 19, marginTop: 14, background: 'var(--sunk)' }} aria-label="Beat text" />
      <div className="row" style={{ marginTop: 10, gap: 8 }}>
        <Seg size="sm" value={b.strand} onChange={(v) => set({ strand: v })} options={[{ value: 'A', label: 'A story' }, { value: 'B', label: 'B story' }]} />
        <select className="select" style={{ width: 'auto' }} value={b.act} onChange={(e) => set({ act: +e.target.value })} aria-label="Act">{p.acts.map((a, i) => <option key={i} value={i}>{a.name}</option>)}</select>
      </div>
      <div className="label">Characters</div>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {p.characters.map((c) => {
          const on = b.characterIds.includes(c.id);
          return <button key={c.id} className={`chip ${on ? 'on' : ''}`} onClick={() => set({ characterIds: on ? b.characterIds.filter((x) => x !== c.id) : [...b.characterIds, c.id] })}>{c.name}</button>;
        })}
      </div>
      <div className="label">Linked scene{linked.length > 1 ? 's' : ''}</div>
      {linked.map((s) => {
        const fr = framesForScene(p, s.id);
        const setups = new Set(fr.map((f) => f.setupId).filter(Boolean)).size;
        const rev = s.lines.find((l) => l.rev)?.rev;
        return (
          <div key={s.id} className="panel sunk" style={{ padding: '12px 14px', marginBottom: 8 }}>
            <div className="row"><span className="muted">{s.number}</span><b className="grow">{s.heading.toUpperCase()}</b>{rev && <span className="swatch-rev" style={{ background: `var(--rev-${rev})` }} />}</div>
            <div className="muted" style={{ fontSize: 13, margin: '4px 0 10px' }}>{fmtEighths(eighths(pag.sceneLines.get(s.id) ?? 1))} pages · {fr.length} frames · {fr.length} shots{setups ? ` in ${setups} setups` : ''}</div>
            <div className="row">
              <button className="btn sm" onClick={() => nav(`/p/${p.id}/script?scene=${s.id}`)}><Icon name="doc" size={15} />Open in Script</button>
              <button className="btn ghost sm" onClick={() => nav(`/p/${p.id}/board?scene=${s.id}`)}><Icon name="grid" size={15} />Board</button>
              <span className="sp" />
              <button className="btn ghost sm icon" title="Unlink" onClick={() => set({ sceneIds: b.sceneIds.filter((x) => x !== s.id) })}><Icon name="x" size={14} /></button>
            </div>
          </div>
        );
      })}
      <div className="row" style={{ gap: 6 }}>
        <select className="select grow" value="" onChange={(e) => e.target.value && set({ sceneIds: [...b.sceneIds, e.target.value] })} aria-label="Link a scene">
          <option value="">Link a scene…</option>
          {scenes.filter((s) => !b.sceneIds.includes(s.id)).map((s) => <option key={s.id} value={s.id}>{s.number}. {s.heading}</option>)}
        </select>
        <button className="btn" onClick={addScene} title="Write a new scene for this beat"><Icon name="plus" size={15} />Scene</button>
      </div>
      <div className="label">Notes</div>
      {notes.map((c) => <div key={c.id} className="comment"><Avatar id={c.authorId} size="sm" /><div><div className="who">{c.author}<span className="when">{timeAgo(c.at)}</span></div><div>{c.text}</div></div></div>)}
      <input className="input" placeholder="Add a note…" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => {
        if (e.key === 'Enter' && note.trim()) { update(p.id, (x) => ({ ...x, comments: [...x.comments, { id: uid('cm'), target: { kind: 'beat', id: b.id }, author: me().first, authorId: me().initials, text: note.trim(), at: Date.now() }] })); setNote(''); }
      }} />
      <button className="btn ghost sm" style={{ marginTop: 18, color: 'var(--error)' }} onClick={() => { update(p.id, (x) => ({ ...x, beats: x.beats.filter((y) => y.id !== b.id) })); onClose(); }}><Icon name="trash" size={15} />Delete beat</button>
    </aside>
  );
}

function Outline({ p }: { p: Project }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const scenes = scenesOf(p.script);
  const pag = useMemo(() => paginate(p.script), [p.script]);
  const [drag, setDrag] = useState<string | null>(null);
  const beatOf = (id: string) => p.beats.find((b) => b.sceneIds.includes(id));
  const drop = (target: string | null) => {
    if (!drag) return;
    const script = moveScene(p.script, drag, target);
    let n = 0;
    update(p.id, (x) => ({ ...x, script: x.lockedPages ? script : script.map((l) => (l.type === 'scene' ? { ...l, sceneNumber: String(++n) } : l)) }));
    setDrag(null);
    toast(p.lockedPages ? 'Scene moved. Numbers are locked, so they kept their numbers.' : 'Scene moved; the script follows');
  };
  return (
    <div style={{ maxWidth: 900 }}>
      <p className="muted" style={{ marginTop: 0 }}>Drag a scene card to reorder. The script, board and shot list follow, because they all point at the same scene.</p>
      {scenes.map((s) => {
        const b = beatOf(s.id);
        const summary = s.lines.find((l) => l.type === 'action')?.text ?? '';
        return (
          <div key={s.id} draggable onDragStart={() => setDrag(s.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(s.id)}
            className="card row" style={{ padding: '12px 16px', marginBottom: 8, alignItems: 'flex-start', gap: 14, cursor: 'grab', opacity: drag === s.id ? 0.4 : 1 }}>
            <Icon name="drag" size={16} style={{ color: 'var(--muted)', marginTop: 3 }} />
            <span className="muted" style={{ width: 26 }}>{s.number}</span>
            <div className="grow">
              <div className="row"><b className="grow">{s.heading.toUpperCase()}</b><span className="muted" style={{ fontSize: 13 }}>{fmtEighths(eighths(pag.sceneLines.get(s.id) ?? 1))} pg</span></div>
              <div className="serif ink2" style={{ fontSize: 16, marginTop: 3 }}>{summary}</div>
              {b && <div className="label" style={{ marginTop: 6, color: b.strand === 'A' ? 'var(--velvet)' : '#2F6F6A' }}>{b.label}</div>}
            </div>
            <button className="btn ghost sm" onClick={() => nav(`/p/${p.id}/script?scene=${s.id}`)}>Open</button>
          </div>
        );
      })}
      <div onDragOver={(e) => e.preventDefault()} onDrop={() => drop(null)} style={{ height: 40, border: '1px dashed var(--line)', borderRadius: 4, display: 'grid', placeItems: 'center' }} className="muted">Drop here to move to the end</div>
    </div>
  );
}

function Timeline({ p }: { p: Project }) {
  const pag = useMemo(() => paginate(p.script), [p.script]);
  const total = pag.pages.length;
  const scenes = scenesOf(p.script);
  return (
    <div>
      <div className="row muted" style={{ justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}><span>Page 1</span><span>Page {total}</span></div>
      <div style={{ position: 'relative', height: 40, background: 'var(--surface)', border: '1px solid var(--line)' }}>
        {scenes.map((s) => { const pg = pag.pageOf.get(s.id) ?? 1; return <span key={s.id} title={`${s.number}. ${s.heading}`} style={{ position: 'absolute', left: `${((pg - 1) / Math.max(1, total)) * 100}%`, top: 0, bottom: 0, width: 1, background: 'var(--line)' }} />; })}
      </div>
      <div style={{ position: 'relative', marginTop: 12, minHeight: 60 * 4 }}>
        {p.beats.map((b, i) => {
          const pg = b.sceneIds.map((id) => pag.pageOf.get(id) ?? 0).filter(Boolean);
          const at = pg.length ? Math.min(...pg) : 1;
          return (
            <div key={b.id} className="card" style={{ position: 'absolute', left: `${((at - 1) / Math.max(1, total)) * 100}%`, top: (i % 4) * 58, padding: '6px 10px', maxWidth: 220, fontSize: 13, borderLeft: `3px solid ${b.strand === 'A' ? 'var(--velvet)' : '#2F6F6A'}` }}>
              <div className="label">{b.label}</div><div className="muted">page {at}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Story({ p }: { p: Project }) {
  const update = useStore((s) => s.update);
  const [tab, setTab] = useState<'beats' | 'characters' | 'places' | 'notes'>('beats');
  const [view, setView] = useState<'board' | 'outline' | 'timeline'>('board');
  const [sel, setSel] = useState<string | null>(() => p.beats.find((b) => b.label.toLowerCase() === 'midpoint')?.id ?? null);
  const [drag, setDrag] = useState<string | null>(null);
  const scenes = scenesOf(p.script);
  const matrix = useMemo(() => characterScenes(p), [p]);
  const beat = p.beats.find((b) => b.id === sel);
  const set = (patch: Partial<Project>) => update(p.id, (x) => ({ ...x, ...patch }), { coalesce: `pj:${Object.keys(patch).join()}` });

  const moveBeat = (id: string, act: number, before?: string) => {
    update(p.id, (x) => {
      const b = x.beats.find((y) => y.id === id);
      if (!b) return x;
      const rest = x.beats.filter((y) => y.id !== id);
      const moved = { ...b, act };
      const at = before ? rest.findIndex((y) => y.id === before) : (() => { let last = -1; rest.forEach((y, i) => { if (y.act <= act) last = i; }); return last + 1; })();
      rest.splice(at < 0 ? rest.length : at, 0, moved);
      return { ...x, beats: rest };
    });
  };
  const addBeat = (act: number) => {
    const b: Beat = { id: uid('bt'), act, label: 'New beat', text: '', strand: 'A', characterIds: [], sceneIds: [] };
    update(p.id, (x) => ({ ...x, beats: [...x.beats, b] }));
    setSel(b.id);
  };
  const setStructure = (name: string) => {
    const s = STRUCTURES[name];
    const acts: Act[] = s.acts.map((a, i) => ({ name: a, pages: p.acts[i]?.pages ?? '' }));
    const fresh = !p.beats.length;
    update(p.id, (x) => ({
      ...x, structure: name, acts,
      beats: fresh ? s.beats.map(([act, label]) => ({ id: uid('bt'), act, label, text: '', strand: 'A' as const, characterIds: [], sceneIds: [] })) : x.beats.map((b) => ({ ...b, act: Math.min(b.act, acts.length - 1) })),
    }));
    toast(fresh ? `${name}: ${s.beats.length} empty beats laid out` : `${name}: your beats kept, columns renamed`);
  };

  return (
    <>
      <div className="ws">
        <aside className="side" style={{ width: 400, padding: '18px 24px' }}>
          <span data-tour="story-tabs" style={{ display: 'inline-block' }}><Seg value={tab} onChange={setTab} options={[{ value: 'beats', label: 'Beats' }, { value: 'characters', label: 'Characters' }, { value: 'places', label: 'Places' }, { value: 'notes', label: 'Notes' }]} /></span>
          <div data-tour="logline"><div className="label" style={{ marginTop: 26 }}>Logline</div>
          <textarea className="serif" value={p.logline} onChange={(e) => set({ logline: e.target.value })} placeholder="One sentence: who wants what, and what stands in the way."
            style={{ width: '100%', border: 0, background: 'none', resize: 'none', fontSize: 24, lineHeight: 1.35, minHeight: 200, padding: 0, outline: 'none' }} aria-label="Logline" />
          <div className="label" style={{ marginTop: 14 }}>Theme</div>
          <textarea value={p.theme} onChange={(e) => set({ theme: e.target.value })} rows={2} style={{ width: '100%', border: 0, background: 'none', resize: 'none', fontSize: 16, padding: 0, outline: 'none' }} className="ink2" aria-label="Theme" /></div>
          <div className="label" style={{ marginTop: 22 }}>Characters</div>
          {p.characters.map((c) => (
            <div key={c.id} className="row" style={{ padding: '7px 0', gap: 12 }}>
              <span className="chip" style={{ width: 34, height: 34, justifyContent: 'center', background: 'var(--sunk)' }}>{c.short}</span>
              <div className="grow"><Link to={`/p/${p.id}/characters?c=${c.id}`} style={{ fontWeight: 500, display: 'block' }}>{c.name}</Link><div className="muted" style={{ fontSize: 13 }}>{c.desc}</div></div>
              <span className="muted" style={{ fontSize: 13 }}>{matrix.get(c.id)?.size ?? 0} sc</span>
            </div>
          ))}
          <div className="label" style={{ marginTop: 22 }}>Structure</div>
          <select className="select" value={p.structure} onChange={(e) => setStructure(e.target.value)} aria-label="Structure">
            {Object.keys(STRUCTURES).map((s) => <option key={s} value={s}>{s} · {STRUCTURES[s].beats.length} beats</option>)}
          </select>
          <p className="muted" style={{ fontSize: 13 }}>Also: {Object.keys(STRUCTURES).filter((s) => s !== p.structure).join(', ')}</p>
        </aside>
        <div className="main" style={{ padding: '22px 30px' }}>
          {tab === 'beats' && (
            <>
              <div className="row" style={{ marginBottom: 20, gap: 14, flexWrap: 'wrap' }}>
                <span className="serif" style={{ fontSize: 40 }}>Beat board</span>
                <span className="chip">{p.beats.length} beats · {scenes.length} scenes</span>
                <span className="sp" />
                <span className="row hide-sm" style={{ gap: 6 }}><b className="velvet">A</b>{p.characters.slice(0, 2).map((c) => c.name).join(' and ')}</span>
                <span className="row hide-sm" style={{ gap: 6, marginRight: 8 }}><b style={{ color: '#2F6F6A' }}>B</b>{p.characters[2]?.name}</span>
                <span data-tour="story-views"><Seg value={view} onChange={setView} options={[{ value: 'board', label: 'Board' }, { value: 'outline', label: 'Outline' }, { value: 'timeline', label: 'Timeline' }]} /></span>
              </div>
              {view === 'board' && (
                <div data-tour="beats" style={{ display: 'grid', gridTemplateColumns: `repeat(${p.acts.length}, minmax(220px, 1fr))`, gap: 22, alignItems: 'start' }}>
                  {p.acts.map((a, ai) => (
                    <div key={ai} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag) moveBeat(drag, ai); setDrag(null); }}>
                      <div className="row" style={{ borderBottom: '2px solid var(--line)', paddingBottom: 8, marginBottom: 18 }}>
                        <input value={a.name} onChange={(e) => update(p.id, (x) => ({ ...x, acts: x.acts.map((y, k) => (k === ai ? { ...y, name: e.target.value } : y)) }), { coalesce: `act:${ai}` })} style={{ border: 0, background: 'none', fontWeight: 600, fontSize: 17, width: '60%' }} aria-label="Act name" />
                        <span className="sp" /><span className="muted" style={{ fontSize: 13.5 }}>{a.pages}</span>
                      </div>
                      <div className="col" style={{ gap: 14 }}>
                        {p.beats.filter((b) => b.act === ai).map((b) => (
                          <div key={b.id} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.stopPropagation(); if (drag && drag !== b.id) moveBeat(drag, ai, b.id); setDrag(null); }}>
                            <BeatCard p={p} b={b} selected={sel === b.id} onSelect={() => setSel(b.id)} onDragStart={() => setDrag(b.id)} />
                          </div>
                        ))}
                        <button className="btn ghost" style={{ justifyContent: 'flex-start' }} onClick={() => addBeat(ai)}><Icon name="plus" size={16} />Add beat</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {view === 'outline' && <Outline p={p} />}
              {view === 'timeline' && <Timeline p={p} />}
            </>
          )}
          {tab === 'characters' && (
            <>
              <div className="row" style={{ marginBottom: 18 }}><span className="serif grow" style={{ fontSize: 40 }}>Characters</span>
                <button className="btn" onClick={() => update(p.id, (x) => ({ ...x, characters: [...x.characters, { id: uid('ch'), name: 'New', short: 'N', desc: '' }] }))}><Icon name="plus" size={16} />Character</button>
                <Link className="btn" style={{ marginLeft: 8 }} to={`/p/${p.id}/characters`}><Icon name="users" size={16} />Full profiles</Link>
              </div>
              <div className="panel" style={{ overflow: 'auto' }}>
                <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                  <thead><tr><th className="label" style={{ textAlign: 'left', padding: 12 }}>Who</th>{scenes.map((s) => <th key={s.id} className="label" style={{ padding: '12px 4px', minWidth: 28 }} title={s.heading}>{s.number}</th>)}</tr></thead>
                  <tbody>
                    {p.characters.map((c) => (
                      <tr key={c.id} style={{ borderTop: '1px solid var(--line)' }}>
                        <td style={{ padding: '8px 12px', minWidth: 230 }}>
                          <input value={c.name} onChange={(e) => update(p.id, (x) => ({ ...x, characters: x.characters.map((y) => (y.id === c.id ? { ...y, name: e.target.value, short: e.target.value.slice(0, 2).replace(/^(.)(.)$/, (_m, a, b2) => (/[aeiou]/i.test(b2) ? a + b2 : a)) } : y)) }), { coalesce: `ch:${c.id}` })} style={{ border: 0, background: 'none', fontWeight: 600 }} aria-label="Name" />
                          <input value={c.desc} onChange={(e) => update(p.id, (x) => ({ ...x, characters: x.characters.map((y) => (y.id === c.id ? { ...y, desc: e.target.value } : y)) }), { coalesce: `chd:${c.id}` })} className="muted" style={{ border: 0, background: 'none', display: 'block', fontSize: 13 }} placeholder="Who they are" aria-label="Description" />
                        </td>
                        {scenes.map((s) => <td key={s.id} style={{ textAlign: 'center' }}>{matrix.get(c.id)?.has(s.id) ? <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: '50%', background: 'var(--ink)' }} /> : <span className="muted">·</span>}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted" style={{ fontSize: 13 }}>Read from character cues and names in action lines. Change the script and the matrix follows.</p>
            </>
          )}
          {tab === 'places' && (
            <>
              <div className="row"><span className="serif grow" style={{ fontSize: 40 }}>Places</span><Link className="btn" to={`/p/${p.id}/sets`}><Icon name="pin" size={16} />Open Sets: floor plans and photos</Link></div>
              <div className="col" style={{ gap: 10, marginTop: 18, maxWidth: 700 }}>
                {[...new Set(scenes.map((s) => s.heading.replace(/^(INT|EXT|EST|INT\.?\/EXT|I\/E)[. ]+/i, '').split(' - ')[0].trim()))].filter(Boolean).map((pl) => {
                  const n = scenes.filter((s) => s.heading.includes(pl)).length;
                  const note = p.places.find((x) => x.name.toUpperCase() === pl.toUpperCase());
                  return <div key={pl} className="card row" style={{ padding: '12px 16px' }}><Icon name="pin" size={17} /><b className="grow">{pl}</b><span className="muted">{note?.note}</span><span className="chip">{n} scene{n > 1 ? 's' : ''}</span></div>;
                })}
              </div>
            </>
          )}
          {tab === 'notes' && (
            <>
              <span className="serif" style={{ fontSize: 40 }}>Notes</span>
              <p className="muted">Research, clips and anything you want beside the work.</p>
              <textarea className="input serif" rows={18} style={{ fontSize: 18, maxWidth: 760 }} value={p.places.find((x) => x.id === '__notes')?.note ?? ''} onChange={(e) => update(p.id, (x) => ({ ...x, places: [...x.places.filter((y) => y.id !== '__notes'), { id: '__notes', name: '__notes', note: e.target.value }] }), { coalesce: 'notes' })} placeholder="Write anything." />
            </>
          )}
        </div>
        {beat && tab === 'beats' && view === 'board' && <BeatInspector p={p} b={beat} onClose={() => setSel(null)} />}
      </div>
      <StatusBar right={<span>{p.members.length > 1 ? `${p.members.length} people on this project` : 'Just you'}</span>}><span>{p.draft}</span></StatusBar>
    </>
  );
}
