// Shoot schedule: put scenes on shoot days, and see the script grouped by act, episode or set.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { scenesOf, uid, type SceneView } from '../core/model';
import { fmtEighths } from '../core/pagination';
import type { Episode, Project, ShootDay } from '../core/types';
import { actOfScene, castOfScenes, metaOf, parseHeading, placeOfScene, sceneEighths, titleCase, withMeta } from '../core/world';
import { useStore } from '../store/store';
import { download } from '../ui/io';
import { Icon, Seg, toast } from '../ui/ui';
import { CueChips } from './Cues';
import { StatusBar } from './ProjectShell';

type View = 'days' | 'acts' | 'episodes' | 'sets';
const iso = (d: Date) => d.toISOString().slice(0, 10);
const nextDate = (days: ShootDay[]) => {
  const last = days.map((d) => d.date).filter(Boolean).sort().pop();
  const d = last ? new Date(`${last}T12:00:00`) : new Date();
  d.setDate(d.getDate() + (last ? 1 : 7));
  if (d.getDay() === 0) d.setDate(d.getDate() + 1); // skip Sundays
  return iso(d);
};
const fmtDay = (date: string) => date ? new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : 'No date';

function SceneRow({ p, s, len, cast, dayLabel, onRemove, draggable, right }: { p: Project; s: SceneView; len: number; cast: string[]; dayLabel?: string; onRemove?: () => void; draggable?: boolean; right?: React.ReactNode }) {
  const nav = useNavigate();
  const h = parseHeading(s.heading);
  const cues = metaOf(p, s.id).cues ?? [];
  return (
    <div className="row" draggable={draggable} onDragStart={(e) => { e.dataTransfer.setData('text/scene', s.id); e.dataTransfer.effectAllowed = 'move'; }}
      style={{ padding: '9px 12px', borderBottom: '1px solid var(--line)', gap: 12, background: 'var(--surface)', cursor: draggable ? 'grab' : undefined, alignItems: 'flex-start' }}>
      <b className="tnum" style={{ width: 30, paddingTop: 1 }}>{s.number}</b>
      <div className="grow" style={{ minWidth: 0 }}>
        <button onClick={() => nav(`/p/${p.id}/script?scene=${s.id}`)} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', fontWeight: 600, textAlign: 'left', color: 'var(--ink)' }}>
          {h.ie && <span className="chip" style={{ height: 20, fontSize: 11.5, marginRight: 6, background: h.ie.startsWith('EXT') ? 'var(--tint)' : undefined }}>{h.ie}</span>}{titleCase(h.place || s.heading || 'New scene')}{h.time ? <span className="muted" style={{ fontWeight: 400 }}> · {titleCase(h.time)}</span> : null}
        </button>
        <div className="row muted" style={{ gap: 6, fontSize: 13, flexWrap: 'wrap', marginTop: 3 }}>
          <span>{fmtEighths(len)} pg</span>{cast.length > 0 && <span>· {cast.join(', ')}</span>}
          {cues.length > 0 && <CueChips cues={cues} />}
        </div>
      </div>
      {dayLabel && <span className="chip" style={{ flex: 'none' }}>{dayLabel}</span>}
      {right}
      {onRemove && <button className="btn ghost sm icon" onClick={onRemove} aria-label="Take off this day" title="Take off this day"><Icon name="x" size={14} /></button>}
    </div>
  );
}

function Column({ title, sub, ids, pages, children }: { title: React.ReactNode; sub?: React.ReactNode; ids: string[]; pages: number; children?: React.ReactNode }) {
  return (
    <div className="panel" style={{ overflow: 'hidden', marginBottom: 18 }}>
      <div className="row" style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)', gap: 10, background: 'var(--bg)' }}>
        <span className="grow" style={{ fontWeight: 600, fontSize: 16 }}>{title}</span>
        <span className="muted" style={{ fontSize: 13 }}>{ids.length} scene{ids.length === 1 ? '' : 's'} · {fmtEighths(pages)} pg</span>{sub}
      </div>
      {children}
      {!ids.length && <p className="muted" style={{ padding: '0 14px' }}>Nothing here yet.</p>}
    </div>
  );
}

export function Schedule({ p }: { p: Project }) {
  const update = useStore((s) => s.update);
  const series = p.kind === 'series' || (p.episodes?.length ?? 0) > 0;
  const [view, setView] = useState<View>('days');
  const [over, setOver] = useState<string | null>(null);
  const scenes = scenesOf(p.script);
  const len = useMemo(() => sceneEighths(p), [p]);
  const cast = useMemo(() => castOfScenes(p), [p]);
  const days = [...(p.schedule ?? [])].sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  const dayOf = new Map<string, ShootDay>();
  days.forEach((d) => d.sceneIds.forEach((id) => dayOf.set(id, d)));
  const byId = new Map(scenes.map((s) => [s.id, s]));
  const unscheduled = scenes.filter((s) => !dayOf.has(s.id));
  const eps = [...(p.episodes ?? [])].sort((a, b) => a.number - b.number);

  const setDays = (fn: (d: ShootDay[]) => ShootDay[], key = 'x') => update(p.id, (x) => ({ ...x, schedule: fn(x.schedule ?? []) }), { coalesce: `sched:${key}` });
  const patchDay = (id: string, patch: Partial<ShootDay>, key: string) => setDays((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)), `${id}:${key}`);
  const addDay = () => setDays((ds) => [...ds, { id: uid('day'), date: nextDate(ds), sceneIds: [], call: '07:00' }]);
  const moveTo = (sceneId: string, dayId: string | null) => setDays((ds) => ds.map((d) => ({ ...d, sceneIds: d.id === dayId ? [...d.sceneIds.filter((x) => x !== sceneId), sceneId] : d.sceneIds.filter((x) => x !== sceneId) })));
  const planBySet = () => {
    // group unscheduled scenes by set, about 5 pages (40 eighths) a day
    const groups = new Map<string, SceneView[]>();
    unscheduled.forEach((s) => { const k = placeOfScene(p, s.heading)?.id ?? parseHeading(s.heading).place.toUpperCase() ?? '?'; groups.set(k, [...(groups.get(k) ?? []), s]); });
    const fresh: ShootDay[] = [];
    const all = p.schedule ?? [];
    groups.forEach((list) => {
      // day and night scenes at one set still go on the same day; split only by length
      let cur: ShootDay | null = null; let total = 0;
      list.forEach((s) => {
        const e = len.get(s.id) ?? 1;
        if (!cur || total + e > 40) { cur = { id: uid('day'), date: nextDate([...all, ...fresh]), sceneIds: [], call: '07:00' }; fresh.push(cur); total = 0; }
        cur.sceneIds.push(s.id); total += e;
      });
    });
    setDays((ds) => [...ds, ...fresh]);
    toast(`${fresh.length} shoot day${fresh.length === 1 ? '' : 's'} planned, grouped by set. Drag scenes to adjust.`);
  };
  const exportCSV = () => {
    const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [['Day', 'Date', 'Call', 'Scene', 'INT/EXT', 'Set', 'Time', 'Pages', 'Cast', 'Music and sequences', 'Notes'].map(q).join(',')];
    days.forEach((d, i) => d.sceneIds.forEach((id) => {
      const s = byId.get(id); if (!s) return;
      const h = parseHeading(s.heading);
      rows.push([i + 1, d.date, d.call ?? '', s.number, h.ie, titleCase(h.place), titleCase(h.time), fmtEighths(len.get(id) ?? 1), (cast.get(id) ?? []).join('; '), (metaOf(p, id).cues ?? []).map((c) => c.title || c.kind).join('; '), d.notes ?? ''].map(q).join(','));
    }));
    download(`${p.title.replace(/\W+/g, '-').toLowerCase()}-schedule.csv`, rows.join('\n'), 'text/csv');
  };
  const sum = (ids: string[]) => ids.reduce((t, id) => t + (len.get(id) ?? 0), 0);
  const drop = (dayId: string | null) => (e: React.DragEvent) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/scene'); if (id) moveTo(id, dayId); };
  const dragOver = (id: string) => (e: React.DragEvent) => { e.preventDefault(); setOver(id); };

  const setAct = (sceneId: string, act: number | undefined) => update(p.id, (x) => withMeta(x, sceneId, (m) => ({ ...m, act })));
  const setEp = (sceneId: string, episodeId: string | undefined) => update(p.id, (x) => withMeta(x, sceneId, (m) => ({ ...m, episodeId })));
  const addEp = () => update(p.id, (x) => ({ ...x, episodes: [...(x.episodes ?? []), { id: uid('ep'), number: (x.episodes?.length ?? 0) + 1, title: '' }] }));
  const patchEp = (id: string, patch: Partial<Episode>) => update(p.id, (x) => ({ ...x, episodes: (x.episodes ?? []).map((e) => (e.id === id ? { ...e, ...patch } : e)) }), { coalesce: `ep:${id}` });

  const views = [{ value: 'days' as View, label: 'Shoot days' }, { value: 'acts' as View, label: 'By act' }, ...(series ? [{ value: 'episodes' as View, label: 'By episode' }] : []), { value: 'sets' as View, label: 'By set' }];

  return (
    <>
      <div className="toolbar">
        <span data-tour="schedule-views"><Seg value={view} onChange={setView} options={views} /></span>
        <span className="sp" />
        {view === 'days' && <>
          {unscheduled.length > 0 && <button className="btn" onClick={planBySet} title="Make shoot days from unscheduled scenes, grouped by set"><Icon name="pin" size={16} />Plan by set</button>}
          <button className="btn" onClick={addDay}><Icon name="plus" size={16} />Shoot day</button>
          <button className="btn" onClick={exportCSV} disabled={!days.length}><Icon name="download" size={16} />Export CSV</button>
        </>}
        {view === 'episodes' && <button className="btn" onClick={addEp}><Icon name="plus" size={16} />Episode</button>}
      </div>
      <div className="ws">
        {view === 'days' && (
          <aside className="side" style={{ width: 380, paddingTop: 16, background: over === 'pool' ? 'var(--tint)' : undefined }} onDragOver={dragOver('pool')} onDragLeave={() => setOver(null)} onDrop={drop(null)}>
            <div className="label" style={{ padding: '0 14px', marginTop: 0 }}>Not scheduled · {unscheduled.length} scenes · {fmtEighths(sum(unscheduled.map((s) => s.id)))} pg</div>
            {unscheduled.map((s) => <SceneRow key={s.id} p={p} s={s} len={len.get(s.id) ?? 1} cast={cast.get(s.id) ?? []} draggable />)}
            {!unscheduled.length && <p className="muted" style={{ padding: '0 14px' }}>Every scene is on a shoot day.</p>}
            <p className="muted" style={{ padding: '10px 14px', fontSize: 13 }}>Drag scenes onto a day. Drag back here to unschedule.</p>
          </aside>
        )}
        <div className="main" style={{ padding: '24px 30px' }}>
          {view === 'days' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))', gap: 18, alignItems: 'start' }}>
              {days.map((d, i) => {
                const sets = [...new Set(d.sceneIds.map((id) => { const s = byId.get(id); return s ? (placeOfScene(p, s.heading)?.name ?? titleCase(parseHeading(s.heading).place)) : ''; }).filter(Boolean))];
                const people = [...new Set(d.sceneIds.flatMap((id) => cast.get(id) ?? []))];
                return (
                  <div key={d.id} className="panel" style={{ overflow: 'hidden', outline: over === d.id ? '2px solid var(--velvet)' : undefined }} onDragOver={dragOver(d.id)} onDragLeave={() => setOver(null)} onDrop={drop(d.id)}>
                    <div className="row" style={{ padding: '12px 14px', gap: 10, background: 'var(--bg)', borderBottom: '1px solid var(--line)', flexWrap: 'wrap' }}>
                      <span className="serif" style={{ fontSize: 24 }}>Day {i + 1}</span>
                      <span className="muted">{fmtDay(d.date)}</span>
                      <span className="sp" />
                      <input type="date" className="input" style={{ width: 150, height: 32 }} value={d.date} onChange={(e) => patchDay(d.id, { date: e.target.value }, 'date')} aria-label="Shoot date" />
                      <label className="row muted" style={{ gap: 6, fontSize: 13 }}>Call<input type="time" className="input" style={{ width: 100, height: 32 }} value={d.call ?? ''} onChange={(e) => patchDay(d.id, { call: e.target.value }, 'call')} aria-label="Call time" /></label>
                      <button className="btn ghost sm icon" onClick={() => setDays((ds) => ds.filter((x) => x.id !== d.id))} aria-label="Delete day" title="Delete day (scenes go back to Not scheduled)"><Icon name="trash" size={15} /></button>
                    </div>
                    <div className="row muted" style={{ padding: '8px 14px', gap: 14, fontSize: 13, flexWrap: 'wrap' }}>
                      <span><b style={{ color: 'var(--ink)' }}>{fmtEighths(sum(d.sceneIds))}</b> pages</span>
                      {sets.length > 0 && <span><Icon name="pin" size={13} /> {sets.join(', ')}</span>}
                      {people.length > 0 && <span><Icon name="users" size={13} /> {people.join(', ')}</span>}
                      {sum(d.sceneIds) > 56 && <span style={{ color: 'var(--error)' }}><Icon name="flag" size={13} /> Over 7 pages: a heavy day</span>}
                    </div>
                    {d.sceneIds.map((id) => byId.get(id)).filter((s): s is SceneView => !!s).map((s) => (
                      <SceneRow key={s.id} p={p} s={s} len={len.get(s.id) ?? 1} cast={cast.get(s.id) ?? []} draggable onRemove={() => moveTo(s.id, null)} />
                    ))}
                    {!d.sceneIds.length && <p className="muted" style={{ padding: '6px 14px' }}>Drop scenes here.</p>}
                    <textarea className="input" rows={2} style={{ margin: 0, border: 0, borderTop: '1px solid var(--line)', borderRadius: 0 }} placeholder="Notes for the day: unit, equipment, weather backup…" value={d.notes ?? ''} onChange={(e) => patchDay(d.id, { notes: e.target.value }, 'notes')} aria-label="Day notes" />
                  </div>
                );
              })}
              {!days.length && (
                <div className="panel" style={{ padding: 28 }}>
                  <div className="serif" style={{ fontSize: 26 }}>No shoot days yet</div>
                  <p className="ink2">Add days with a date and call time, then drag scenes onto them. Or let Plan by set group scenes that share a location, about five pages a day.</p>
                  <div className="row" style={{ gap: 8 }}><button className="btn primary" onClick={planBySet} disabled={!unscheduled.length}><Icon name="pin" size={16} />Plan by set</button><button className="btn" onClick={addDay}><Icon name="plus" size={16} />Add a day</button></div>
                </div>
              )}
            </div>
          )}

          {view === 'acts' && (
            <div style={{ maxWidth: 1000 }}>
              {[...p.acts.map((a, i) => ({ key: String(i), title: a.name, act: i as number | undefined })), { key: 'none', title: 'Not in an act yet', act: undefined }].map((col) => {
                const list = scenes.filter((s) => actOfScene(p, s.id) === col.act);
                if (col.act === undefined && !list.length) return null;
                return (
                  <Column key={col.key} title={col.title} ids={list.map((s) => s.id)} pages={sum(list.map((s) => s.id))}>
                    {list.map((s) => (
                      <SceneRow key={s.id} p={p} s={s} len={len.get(s.id) ?? 1} cast={cast.get(s.id) ?? []} dayLabel={dayOf.get(s.id) ? fmtDay(dayOf.get(s.id)!.date) : undefined}
                        right={<select className="select" style={{ width: 150, height: 30 }} value={actOfScene(p, s.id) ?? ''} onChange={(e) => setAct(s.id, e.target.value === '' ? undefined : +e.target.value)} aria-label="Act">
                          <option value="">No act</option>{p.acts.map((a, i) => <option key={i} value={i}>{a.name}</option>)}
                        </select>} />
                    ))}
                  </Column>
                );
              })}
              <p className="muted" style={{ fontSize: 13 }}>A scene's act comes from the beat it's linked to on the beat board, unless you pick one here.</p>
            </div>
          )}

          {view === 'episodes' && (
            <div style={{ maxWidth: 1000 }}>
              {[...eps.map((e) => ({ key: e.id, ep: e as Episode | undefined })), { key: 'none', ep: undefined }].map(({ key, ep }) => {
                const list = scenes.filter((s) => (metaOf(p, s.id).episodeId ?? undefined) === ep?.id && (ep || !eps.some((x) => x.id === metaOf(p, s.id).episodeId)));
                if (!ep && !list.length) return null;
                return (
                  <Column key={key} ids={list.map((s) => s.id)} pages={sum(list.map((s) => s.id))}
                    title={ep ? <span className="row" style={{ gap: 8 }}>Episode<input className="input" type="number" min={1} style={{ width: 64, height: 30 }} value={ep.number} onChange={(e) => patchEp(ep.id, { number: +e.target.value || 1 })} aria-label="Episode number" /><input className="input" style={{ height: 30 }} value={ep.title} placeholder="Title" onChange={(e) => patchEp(ep.id, { title: e.target.value })} aria-label="Episode title" /></span> : 'No episode yet'}>
                    {list.map((s) => (
                      <SceneRow key={s.id} p={p} s={s} len={len.get(s.id) ?? 1} cast={cast.get(s.id) ?? []}
                        right={<select className="select" style={{ width: 150, height: 30 }} value={metaOf(p, s.id).episodeId ?? ''} onChange={(e) => setEp(s.id, e.target.value || undefined)} aria-label="Episode">
                          <option value="">No episode</option>{eps.map((x) => <option key={x.id} value={x.id}>Ep {x.number}{x.title ? ` · ${x.title}` : ''}</option>)}
                        </select>} />
                    ))}
                  </Column>
                );
              })}
              {!eps.length && <p className="ink2">Add episodes, then put each scene in one.</p>}
            </div>
          )}

          {view === 'sets' && (
            <div style={{ maxWidth: 1000 }}>
              {(() => {
                const groups = new Map<string, SceneView[]>();
                scenes.forEach((s) => { const k = placeOfScene(p, s.heading)?.name ?? (titleCase(parseHeading(s.heading).place) || 'No location'); groups.set(k, [...(groups.get(k) ?? []), s]); });
                return [...groups.entries()].sort((a, b) => b[1].length - a[1].length).map(([name, list]) => (
                  <Column key={name} title={<span className="row" style={{ gap: 8 }}><Icon name="pin" size={16} />{name}</span>} ids={list.map((s) => s.id)} pages={sum(list.map((s) => s.id))}>
                    {list.map((s) => <SceneRow key={s.id} p={p} s={s} len={len.get(s.id) ?? 1} cast={cast.get(s.id) ?? []} dayLabel={dayOf.get(s.id) ? fmtDay(dayOf.get(s.id)!.date) : 'Not scheduled'} />)}
                  </Column>
                ));
              })()}
            </div>
          )}
        </div>
      </div>
      <StatusBar right={<span>{fmtEighths(sum(scenes.map((s) => s.id)))} pages in all</span>}><span>{days.length} shoot days · {scenes.length - unscheduled.length} of {scenes.length} scenes scheduled</span></StatusBar>
    </>
  );
}
