import { useNavigate, useSearchParams } from 'react-router-dom';
import { framesForScene, uid } from '../core/model';
import { PLAN_STAMPS } from '../core/sketch';
import type { Place, Project } from '../core/types';
import { parseHeading, scenesAtPlace, titleCase, unknownLocations } from '../core/world';
import { useStore } from '../store/store';
import { DrawPad } from '../ui/DrawPad';
import { pickImages } from '../ui/io';
import { Empty, Icon, Sketch, toast } from '../ui/ui';
import { StatusBar } from './ProjectShell';

export function Sets({ p }: { p: Project }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const sets = p.places.filter((x) => x.id !== '__notes');
  const sel = sets.find((x) => x.id === params.get('set')) ?? sets[0];
  const unknown = unknownLocations(p);

  const set = (id: string, patch: Partial<Place>, key = 'x') => update(p.id, (x) => ({ ...x, places: x.places.map((y) => (y.id === id ? { ...y, ...patch } : y)) }), { coalesce: `set:${id}:${key}` });
  const add = (name = 'New set') => {
    const pl: Place = { id: uid('pl'), name, note: '', desc: '', images: [], plan: [], labels: [] };
    update(p.id, (x) => ({ ...x, places: [...x.places, pl] }));
    setParams({ set: pl.id });
  };
  const addFromScript = () => {
    const fresh = unknown.map((n) => ({ id: uid('pl'), name: titleCase(n), note: '', desc: '', images: [], plan: [], labels: [] }));
    update(p.id, (x) => ({ ...x, places: [...x.places, ...fresh] }));
    toast(`${fresh.length} set${fresh.length > 1 ? 's' : ''} added from scene headings`);
  };

  const scenes = sel ? scenesAtPlace(p, sel) : [];
  return (
    <>
      <div className="ws">
        <aside className="side" style={{ width: 300, padding: '18px 14px' }}>
          <div className="row" style={{ padding: '0 8px 12px' }}>
            <span className="label grow" style={{ margin: 0 }}>Sets and locations · {sets.length}</span>
            <button className="btn sm" onClick={() => add()}><Icon name="plus" size={15} />Add</button>
          </div>
          {sets.map((s) => {
            const n = scenesAtPlace(p, s).length;
            return (
              <button key={s.id} className="row btn ghost" style={{ width: '100%', height: 'auto', padding: '10px 8px', justifyContent: 'flex-start', gap: 12, background: sel?.id === s.id ? 'var(--sunk)' : undefined, textAlign: 'left' }} onClick={() => setParams({ set: s.id })}>
                {s.images?.[0] ? <img src={s.images[0]} alt="" style={{ width: 44, height: 34, objectFit: 'cover', borderRadius: 2 }} /> : s.plan?.length ? <Sketch strokes={s.plan} aspect={4 / 3} style={{ width: 44, border: '1px solid var(--line)' }} /> : <span className="chip" style={{ width: 44, height: 34, justifyContent: 'center', background: 'var(--sunk)' }}><Icon name="pin" size={16} /></span>}
                <span className="grow" style={{ minWidth: 0 }}><span style={{ display: 'block', fontWeight: 600 }}>{s.name}</span><span className="muted" style={{ fontSize: 13 }}>{n} scene{n === 1 ? '' : 's'}</span></span>
              </button>
            );
          })}
          {unknown.length > 0 && (
            <div className="panel" style={{ padding: '12px 14px', marginTop: 16, background: 'var(--bg)' }}>
              <div style={{ fontWeight: 500 }}>Named in scene headings</div>
              <div className="muted" style={{ fontSize: 13, margin: '4px 0 10px' }}>{unknown.map(titleCase).join(', ')}</div>
              <button className="btn sm" onClick={addFromScript}><Icon name="plus" size={14} />Make {unknown.length === 1 ? 'a set' : `${unknown.length} sets`}</button>
            </div>
          )}
        </aside>
        <div className="main" style={{ padding: '30px 44px' }}>
          {!sel ? (
            <Empty title="No sets yet"><p>A set is a place you shoot: a house, a street, a ferry. Draw its floor plan, keep photos, and see every scene that happens there.</p><button className="btn primary" onClick={() => add()}><Icon name="plus" size={16} />Add a set</button></Empty>
          ) : (
            <div style={{ maxWidth: 1200 }}>
              <input className="serif" value={sel.name} onChange={(e) => set(sel.id, { name: e.target.value }, 'name')} placeholder="Set name"
                style={{ fontSize: 48, border: 0, background: 'none', width: '100%', padding: 0, outline: 'none', color: 'var(--ink)' }} aria-label="Set name" />
              <p className="muted" style={{ margin: '2px 0 0', fontSize: 13.5 }}>Scenes are matched by the location in their heading, e.g. <span className="mono">INT. {sel.name.toUpperCase()} - NIGHT</span>. Add a room after a dash: <span className="mono">{sel.name.toUpperCase()} - KITCHEN</span>.</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(280px, 1fr)', gap: 30, marginTop: 24, alignItems: 'start' }}>
                <div>
                  <div className="row"><span className="label grow" style={{ margin: '0 0 10px' }}>Floor plan or set drawing</span></div>
                  <div data-tour="drawpad"><DrawPad strokes={sel.plan ?? []} onChange={(plan) => set(sel.id, { plan }, 'plan')} labels={sel.labels ?? []} onLabels={(labels) => set(sel.id, { labels }, 'labels')} stamps={PLAN_STAMPS} /></div>
                  <p className="muted" style={{ fontSize: 13 }}>Walls snap to the grid. Place doors, furniture, cameras and actors from the row above; label rooms with Label a room.</p>
                </div>
                <div>
                  <div className="label" style={{ marginTop: 0 }}>Description</div>
                  <textarea className="input serif" rows={5} style={{ fontSize: 17 }} value={sel.desc ?? sel.note ?? ''} onChange={(e) => set(sel.id, { desc: e.target.value }, 'desc')} placeholder="What it looks like, how it feels, what's practical about it (power, noise, access)." />
                  <div className="row"><span className="label grow">Photos · {sel.images?.length ?? 0}</span>
                    <button className="btn sm" style={{ marginTop: 14 }} onClick={async () => { const imgs = await pickImages(); if (imgs.length) set(sel.id, { images: [...(sel.images ?? []), ...imgs] }); }}><Icon name="upload" size={14} />Upload</button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                    {(sel.images ?? []).map((img, i) => (
                      <div key={i} style={{ position: 'relative' }}>
                        <img src={img} alt="" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block', borderRadius: 2 }} />
                        <button className="btn sm icon" style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(28,26,23,.7)', color: '#fff', border: 0 }} onClick={() => set(sel.id, { images: (sel.images ?? []).filter((_, k) => k !== i) })} aria-label="Remove photo"><Icon name="x" size={14} /></button>
                      </div>
                    ))}
                    {!sel.images?.length && <p className="muted" style={{ gridColumn: '1 / -1', fontSize: 13.5 }}>Recce photos, references, a map screenshot.</p>}
                  </div>
                  <div className="label">Scenes here · {scenes.length}</div>
                  <div className="panel">
                    {scenes.map((s) => {
                      const h = parseHeading(s.heading);
                      const fr = framesForScene(p, s.id).length;
                      return (
                        <div key={s.id} className="row" style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)', gap: 12, cursor: 'pointer' }} onClick={() => nav(`/p/${p.id}/script?scene=${s.id}`)}>
                          <b className="tnum" style={{ width: 28 }}>{s.number}</b>
                          <span className="grow">{h.ie} · {titleCase(h.place)}{h.time ? ` · ${titleCase(h.time)}` : ''}</span>
                          <span className="muted" style={{ fontSize: 13 }}>{fr} frame{fr === 1 ? '' : 's'}</span>
                        </div>
                      );
                    })}
                    {!scenes.length && <p className="muted" style={{ padding: '4px 14px' }}>No scene headings mention this place yet.</p>}
                  </div>
                  <div className="row" style={{ marginTop: 30 }}><span className="sp" />
                    <button className="btn ghost sm" style={{ color: 'var(--error)' }} onClick={() => { update(p.id, (x) => ({ ...x, places: x.places.filter((y) => y.id !== sel.id) })); setParams({}); toast(`${sel.name} removed. Ctrl+Z brings it back.`); }}><Icon name="trash" size={15} />Remove set</button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <StatusBar><span>{sets.length} sets · {unknown.length ? `${unknown.length} locations in the script without a set` : 'every scene has a set'}</span></StatusBar>
    </>
  );
}
