import { me } from '../sync/supabase';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { avRuntime, scenesOf, uid } from '../core/model';
import type { Project, TreatmentBlock, TreatmentPage } from '../core/types';
import { useStore } from '../store/store';
import { Icon, Paint, Seg, Sketch, toast } from '../ui/ui';

const W = 1200, H = 675;
const PAINTS = ['kitchen-dark', 'lamp', 'haze', 'city', 'wheelhouse', 'bridge', 'rain'];

/** Renders children at 1200×675 and scales to the container width. */
export function Scaled({ children, style }: { children: ReactNode; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setK(el.clientWidth / W));
    ro.observe(el);
    setK(el.clientWidth / W);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ position: 'relative', width: '100%', aspectRatio: `${W} / ${H}`, overflow: 'hidden', ...style }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, transform: `scale(${k})`, transformOrigin: '0 0' }}>{children}</div>
    </div>
  );
}

function Editable({ value, onChange, editing, className, style, multiline }: { value: string; onChange?: (v: string) => void; editing: boolean; className?: string; style?: React.CSSProperties; multiline?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (ref.current && ref.current.innerText !== value) ref.current.innerText = value; }, [value]);
  if (!editing) return <div className={className} style={{ whiteSpace: 'pre-wrap', ...style }}>{value}</div>;
  return (
    <div ref={ref} className={className} style={{ whiteSpace: 'pre-wrap', outline: 'none', ...style }} contentEditable="plaintext-only" suppressContentEditableWarning
      onInput={(e) => onChange?.(e.currentTarget.innerText)} onKeyDown={(e) => { if (!multiline && e.key === 'Enter') e.preventDefault(); }} />
  );
}

function Block({ p, b, editing, onChange, accent, onRemove }: { p: Project; b: TreatmentBlock; editing: boolean; onChange: (b: TreatmentBlock) => void; accent: string; onRemove: () => void }) {
  const remove = editing && b.kind !== 'text' ? <button className="btn sm icon" style={{ position: 'absolute', right: -8, top: -8, background: '#fff', zIndex: 2 }} onClick={onRemove} aria-label="Remove block"><Icon name="x" size={13} /></button> : null;
  switch (b.kind) {
    case 'text':
      return (
        <div>
          <Editable editing={editing} value={b.eyebrow} onChange={(v) => onChange({ ...b, eyebrow: v })} style={{ font: '600 15px var(--sans)', letterSpacing: '.12em', textTransform: 'uppercase', color: accent, marginBottom: 18 }} />
          <Editable editing={editing} value={b.heading} onChange={(v) => onChange({ ...b, heading: v })} className="serif" style={{ fontSize: 54, lineHeight: 1.08, fontWeight: 500, marginBottom: 26, letterSpacing: '-.01em' }} />
          <Editable editing={editing} multiline value={b.body} onChange={(v) => onChange({ ...b, body: v })} className="serif" style={{ fontSize: 21, lineHeight: 1.5, color: '#3A332C' }} />
        </div>
      );
    case 'frames': {
      const frames = b.frameIds.map((id) => p.frames.find((f) => f.id === id)).filter((f): f is NonNullable<typeof f> => !!f);
      const round = p.rounds[p.rounds.length - 1];
      return (
        <div style={{ position: 'relative', marginTop: 30 }}>
          {remove}
          {editing && <div style={{ textAlign: 'right', font: '600 14px var(--sans)', color: '#8E1B2B', marginBottom: 6 }}>Live from Board{round ? ` · ${round.label}` : ''}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(4, Math.max(3, frames.length > 4 ? 4 : frames.length))}, 1fr)`, gap: 12, padding: editing ? 10 : 0, border: editing ? '2px dashed #8E1B2B' : 0 }}>
            {frames.map((f) => <div key={f.id} style={{ border: '1px solid #CFC6B8' }}><Sketch strokes={f.strokes} aspect={p.aspect} /></div>)}
          </div>
        </div>
      );
    }
    case 'palette':
      return (
        <div style={{ position: 'relative', marginTop: 34 }}>
          {remove}
          <div style={{ display: 'flex', gap: 10 }}>
            {(p.palette.length ? p.palette : p.treatment.brand.map((hex) => ({ name: '', hex }))).map((s) => <div key={s.hex} style={{ flex: 1 }}><div style={{ height: 70, background: s.hex, border: '1px solid #0001' }} /><div style={{ font: '500 13px var(--sans)', marginTop: 6, color: '#4A463F' }}>{s.name || s.hex}</div></div>)}
          </div>
        </div>
      );
    case 'references':
      return <div style={{ position: 'relative', marginTop: 30, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>{remove}{(b.refIds.length ? b.refIds.map((id) => p.look.find((l) => l.id === id)) : p.look.slice(0, 3)).filter(Boolean).map((r) => <Paint key={r!.id} id={r!.paint} image={r!.image} style={{ aspectRatio: '4/3' }} />)}</div>;
    case 'script': {
      const sc = scenesOf(p.script).find((s) => s.id === b.sceneId) ?? scenesOf(p.script)[0];
      return (
        <div className="mono" style={{ position: 'relative', marginTop: 26, fontSize: 16, lineHeight: 1.35, background: '#fff', padding: 20, border: '1px solid #E2DACB' }}>
          {remove}
          {sc && <><b>{sc.heading.toUpperCase()}</b>{sc.lines.slice(0, 7).map((l) => <div key={l.id} style={{ marginTop: l.type === 'dialogue' || l.type === 'parenthetical' ? 0 : 12, paddingLeft: l.type === 'character' ? 200 : l.type === 'dialogue' ? 100 : l.type === 'parenthetical' ? 150 : 0 }}>{l.type === 'character' ? l.text.toUpperCase() : l.text}</div>)}</>}
        </div>
      );
    }
    case 'timing':
      return (
        <div style={{ position: 'relative', marginTop: 30, display: 'flex', gap: 14 }}>
          {remove}
          {p.av.versions.map((v) => <div key={v} style={{ flex: 1, border: '1px solid #DDD6C8', padding: '14px 16px', background: '#fff' }}><div style={{ font: '600 13px var(--sans)', letterSpacing: '.08em', color: '#6F695F' }}>{v.toUpperCase()}</div><div className="serif" style={{ fontSize: 40 }}>{avRuntime(p.av.rows, v).toFixed(1)}s</div><div style={{ font: '400 14px var(--sans)', color: '#6F695F' }}>{p.av.rows.filter((r) => r.durations[v] != null).length} shots</div></div>)}
        </div>
      );
  }
}

export function Slide({ p, page, index, editing = false, onChange }: { p: Project; page: TreatmentPage; index: number; editing?: boolean; onChange?: (pg: TreatmentPage) => void }) {
  const accent = p.treatment.brand[2] ?? '#8A6440';
  const set = (i: number, b: TreatmentBlock) => onChange?.({ ...page, blocks: page.blocks.map((x, k) => (k === i ? b : x)) });
  const remove = (i: number) => onChange?.({ ...page, blocks: page.blocks.filter((_, k) => k !== i) });
  const content = (
    <div style={{ padding: page.layout === 'split' ? '64px 58px 0' : '70px 110px 0', color: '#231A15', height: '100%', boxSizing: 'border-box', position: 'relative' }}>
      {page.blocks.map((b, i) => <Block key={i} p={p} b={b} editing={editing} onChange={(nb) => set(i, nb)} accent={accent} onRemove={() => remove(i)} />)}
      <div style={{ position: 'absolute', left: page.layout === 'split' ? 58 : 110, right: page.layout === 'split' ? 58 : 110, bottom: 30, display: 'flex', justifyContent: 'space-between', font: '400 14px var(--sans)', color: '#8A7E70' }}>
        <span>{p.title} · {p.by ?? me().name}</span><span>{index + 1} / {p.treatment.pages.length}</span>
      </div>
    </div>
  );
  return (
    <div style={{ width: W, height: H, background: '#F8F1E7', display: 'flex' }}>
      {page.layout === 'split' && <Paint id={page.art || 'kitchen-dark'} style={{ width: '46%', height: '100%' }} />}
      <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>{content}</div>
    </div>
  );
}

const BLOCKS: { kind: TreatmentBlock['kind']; icon: string; title: string; sub: string }[] = [
  { kind: 'text', icon: 'doc', title: 'Text', sub: 'Heading and paragraph' },
  { kind: 'frames', icon: 'grid', title: 'Frames', sub: 'From the board, stay in sync' },
  { kind: 'references', icon: 'image', title: 'References', sub: 'From Look' },
  { kind: 'palette', icon: 'palette', title: 'Palette', sub: 'Swatches with names' },
  { kind: 'script', icon: 'film', title: 'Script excerpt', sub: 'Formatted lines' },
  { kind: 'timing', icon: 'clock', title: 'Timing', sub: '30s, 15s and 6s table' },
];

function Deck({ p, start, onClose }: { p: Project; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const n = p.treatment.pages.length;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === ' ') setI((x) => Math.min(n - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [n, onClose]);
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0C0B0A', zIndex: 100, display: 'grid', placeItems: 'center' }} onClick={() => setI((x) => Math.min(n - 1, x + 1))}>
      <div style={{ width: 'min(96vw, calc(92vh * 16 / 9))' }}><Scaled><Slide p={p} page={p.treatment.pages[i]} index={i} /></Scaled></div>
      <div style={{ position: 'fixed', bottom: 16, color: '#948C80', font: '400 13px var(--sans)' }}>{i + 1} / {n} · arrows to move · Esc to close</div>
    </div>
  );
}

export function Treatment({ p }: { p: Project }) {
  const update = useStore((s) => s.update);
  const [sel, setSel] = useState(() => Math.min(2, Math.max(0, p.treatment.pages.length - 1)));
  const [tab, setTab] = useState<'blocks' | 'layout' | 'brand'>('blocks');
  const [preview, setPreview] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const pages = p.treatment.pages;
  const page = pages[sel];
  const setPages = (fn: (ps: TreatmentPage[]) => TreatmentPage[], key?: string) => update(p.id, (x) => ({ ...x, treatment: { ...x.treatment, pages: fn(x.treatment.pages) } }), key ? { coalesce: key } : undefined);
  const setPage = (pg: TreatmentPage) => setPages((ps) => ps.map((x) => (x.id === pg.id ? pg : x)), `tp:${pg.id}`);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 300);
    return () => window.removeEventListener('afterprint', done);
  }, [printing]);

  const addPage = () => {
    const pg: TreatmentPage = { id: uid('tp'), title: 'New page', layout: 'text', art: '', blocks: [{ kind: 'text', eyebrow: `${String(pages.length).padStart(2, '0')} — Section`, heading: 'Heading', body: '' }] };
    setPages((ps) => [...ps, pg]);
    setSel(pages.length);
  };
  const addBlock = (kind: TreatmentBlock['kind']) => {
    if (!page) return;
    const firstScene = scenesOf(p.script)[0]?.id ?? '';
    const b: TreatmentBlock = kind === 'text' ? { kind, eyebrow: 'Section', heading: 'Heading', body: '' }
      : kind === 'frames' ? { kind, frameIds: p.frames.slice(0, 3).map((f) => f.id) }
      : kind === 'references' ? { kind, refIds: p.look.slice(0, 3).map((l) => l.id) }
      : kind === 'script' ? { kind, sceneId: firstScene } : { kind } as TreatmentBlock;
    setPage({ ...page, blocks: [...page.blocks, b] });
    toast(`${BLOCKS.find((x) => x.kind === kind)?.title} block added. It stays in sync with the project.`);
  };

  if (!pages.length) {
    return (
      <div className="main" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <div className="serif" style={{ fontSize: 30 }}>No treatment yet</div>
          <p className="ink2">A pitch deck built from live blocks: logline, approach, references, palette, frames and timing, laid out for directors.</p>
          <button className="btn primary" onClick={() => update(p.id, (x) => ({ ...x, treatment: { ...x.treatment, pages: [
            { id: uid('tp'), title: 'Cover', layout: 'split', art: 'lamp', blocks: [{ kind: 'text', eyebrow: "Director's treatment", heading: x.title, body: x.logline }] },
            { id: uid('tp'), title: 'Approach', layout: 'text', art: '', blocks: [{ kind: 'text', eyebrow: '01 — Approach', heading: x.theme || 'How we will make it', body: '' }, { kind: 'frames', frameIds: x.frames.slice(0, 4).map((f) => f.id) }] },
            { id: uid('tp'), title: 'Look', layout: 'split', art: 'city', blocks: [{ kind: 'text', eyebrow: '02 — Look', heading: 'Light and colour', body: x.lookNotes[0]?.text ?? '' }, { kind: 'palette' }] },
          ] } }))}><Icon name="plus" size={16} />Start from the project</button>
        </div>
      </div>
    );
  }

  if (printing) {
    return (
      <div style={{ background: '#fff' }}>
        <style>{'@page { size: 1200px 675px; margin: 0 } @media print { .tp-print { page-break-after: always } }'}</style>
        {pages.map((pg, i) => <div key={pg.id} className="tp-print"><Slide p={p} page={pg} index={i} /></div>)}
      </div>
    );
  }

  return (
    <>
      <div className="toolbar" style={{ padding: '10px 24px' }}>
        <span style={{ fontSize: 19, fontWeight: 600 }}>Director's treatment</span>
        <span className="chip">{pages.length} pages</span>
        {p.treatment.client && <span className="chip">Client brand: {p.treatment.client}</span>}
        <span className="sp" />
        {p.treatment.views && <span className="muted hide-sm" style={{ fontSize: 13.5 }}>{p.treatment.views}</span>}
        <button className="btn" onClick={() => setPreview(true)}><Icon name="eye" size={16} />Preview</button>
        <button className="btn" onClick={() => setPrinting(true)}><Icon name="download" size={16} />PDF</button>
        <button className="btn primary" onClick={() => { navigator.clipboard?.writeText(`${location.origin}/r/${p.id}?tab=treatment`); toast('Treatment link copied'); }}><Icon name="link" size={16} />Share link</button>
      </div>
      <div className="ws">
        <aside className="side" style={{ width: 320, padding: '12px 0' }}>
          {pages.map((pg, i) => (
            <div key={pg.id} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag === null || drag === i) return; setPages((ps) => { const a = [...ps]; const [m] = a.splice(drag, 1); a.splice(i, 0, m); return a; }); setSel(i); setDrag(null); }}
              className="row" onClick={() => setSel(i)} style={{ padding: '10px 18px', gap: 14, cursor: 'pointer', background: i === sel ? 'var(--tint)' : undefined }}>
              <span className="muted tnum" style={{ width: 20 }}>{String(i + 1).padStart(2, '0')}</span>
              <div style={{ width: 150, flex: 'none', border: i === sel ? '2px solid var(--velvet)' : '1px solid var(--line)' }}><Scaled><Slide p={p} page={pg} index={i} /></Scaled></div>
              <span style={{ fontWeight: i === sel ? 600 : 400 }}>{pg.title}</span>
            </div>
          ))}
          <button className="btn ghost" style={{ margin: '8px 14px' }} onClick={addPage}><Icon name="plus" size={16} />Page</button>
        </aside>
        <div className="main" style={{ display: 'grid', placeItems: 'center', padding: 40, background: 'var(--sunk)' }}>
          {page && <div style={{ width: '100%', maxWidth: 1450, boxShadow: '0 10px 30px rgba(28,26,23,.15)' }}><Scaled><Slide p={p} page={page} index={sel} editing onChange={setPage} /></Scaled></div>}
        </div>
        <aside className="inspector">
          <Seg value={tab} onChange={setTab} options={[{ value: 'blocks', label: 'Blocks' }, { value: 'layout', label: 'Layout' }, { value: 'brand', label: 'Brand' }]} />
          {tab === 'blocks' && (
            <div className="col" style={{ gap: 10, marginTop: 16 }}>
              {BLOCKS.filter((b) => b.kind !== 'timing' || p.av.versions.length).map((b) => (
                <button key={b.kind} className="panel row" style={{ padding: '12px 16px', gap: 14, cursor: 'pointer', textAlign: 'left', background: 'var(--bg)' }} onClick={() => addBlock(b.kind)}>
                  <Icon name={b.icon} size={20} /><div className="grow"><div style={{ fontWeight: 600 }}>{b.title}</div><div className="muted" style={{ fontSize: 13 }}>{b.sub}</div></div><Icon name="plus" size={16} style={{ color: 'var(--muted)' }} />
                </button>
              ))}
            </div>
          )}
          {tab === 'layout' && page && (
            <div style={{ marginTop: 16 }}>
              <div className="label">Page title</div>
              <input className="input" value={page.title} onChange={(e) => setPage({ ...page, title: e.target.value })} />
              <div className="label">Layout</div>
              <Seg value={page.layout === 'full' ? 'text' : page.layout} onChange={(v) => setPage({ ...page, layout: v, art: page.art || 'lamp' })} options={[{ value: 'split', label: 'Picture and words' }, { value: 'text', label: 'Words' }]} />
              {page.layout === 'split' && (
                <>
                  <div className="label">Picture</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    {PAINTS.map((a) => <button key={a} onClick={() => setPage({ ...page, art: a })} style={{ padding: 0, border: page.art === a ? '2px solid var(--velvet)' : '1px solid var(--line)', cursor: 'pointer' }}><Paint id={a} style={{ aspectRatio: '1' }} /></button>)}
                    {p.look.filter((l) => l.image).map((l) => <button key={l.id} onClick={() => setPage({ ...page, art: l.paint })} style={{ padding: 0, border: '1px solid var(--line)' }}><Paint id={l.paint} image={l.image} style={{ aspectRatio: '1' }} /></button>)}
                  </div>
                </>
              )}
              <button className="btn ghost sm" style={{ marginTop: 22, color: 'var(--error)' }} onClick={() => { setPages((ps) => ps.filter((x) => x.id !== page.id)); setSel(Math.max(0, sel - 1)); }}><Icon name="trash" size={15} />Delete page</button>
            </div>
          )}
          {tab === 'brand' && (
            <div style={{ marginTop: 16 }}>
              <div className="label">Client</div>
              <input className="input" value={p.treatment.client} onChange={(e) => update(p.id, (x) => ({ ...x, treatment: { ...x.treatment, client: e.target.value } }), { coalesce: 'client' })} placeholder="Client name" />
              <div className="label">Brand colours</div>
              <div className="row" style={{ gap: 8 }}>
                {p.treatment.brand.map((c, i) => (
                  <label key={i} style={{ width: 42, height: 42, background: c, border: '1px solid var(--line)', borderRadius: 2, cursor: 'pointer', position: 'relative' }}>
                    <input type="color" value={c} onChange={(e) => update(p.id, (x) => ({ ...x, treatment: { ...x.treatment, brand: x.treatment.brand.map((y, k) => (k === i ? e.target.value.toUpperCase() : y)) } }), { coalesce: `br:${i}` })} style={{ opacity: 0, position: 'absolute', inset: 0 }} aria-label={`Brand colour ${i + 1}`} />
                  </label>
                ))}
                {p.treatment.brand.length < 6 && <button className="btn icon" onClick={() => update(p.id, (x) => ({ ...x, treatment: { ...x.treatment, brand: [...x.treatment.brand, '#8A6440'] } }))}><Icon name="plus" size={16} /></button>}
              </div>
              <p className="muted" style={{ fontSize: 13 }}>The third colour sets the section labels.</p>
              <div className="label">Type</div>
              <div className="row"><span className="serif" style={{ fontSize: 22 }}>Aa</span><span className="muted">Newsreader · Hanken Grotesk</span></div>
            </div>
          )}
        </aside>
      </div>
      {preview && <Deck p={p} start={sel} onClose={() => setPreview(false)} />}
    </>
  );
}
