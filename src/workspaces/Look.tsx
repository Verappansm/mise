import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { scenesOf, uid } from '../core/model';
import type { LookRef, Project } from '../core/types';
import { useStore } from '../store/store';
import { pickImage } from '../ui/io';
import { Avatar, Icon, Paint, Sketch, toast } from '../ui/ui';

/** Pull a five-colour palette from an image: bucket pixels, keep the most common distinct colours, order dark to light. */
export async function extractPalette(src: string, n = 5): Promise<string[]> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, 64, 64);
  const data = ctx.getImageData(0, 0, 64, 64).data;
  const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const b = buckets.get(key) ?? { r: 0, g: 0, b: 0, n: 0 };
    b.r += data[i]; b.g += data[i + 1]; b.b += data[i + 2]; b.n++;
    buckets.set(key, b);
  }
  const cols = [...buckets.values()].sort((a, b) => b.n - a.n).map((b) => [b.r / b.n, b.g / b.n, b.b / b.n]);
  const picked: number[][] = [];
  for (const col of cols) {
    if (picked.every((p) => Math.hypot(p[0] - col[0], p[1] - col[1], p[2] - col[2]) > 48)) picked.push(col);
    if (picked.length === n) break;
  }
  const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return picked.sort((a, b) => lum(a) - lum(b)).map((c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase());
}

const KINDS: { id: 'all' | LookRef['kind']; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'light', label: 'Light' }, { id: 'colour', label: 'Colour' }, { id: 'places', label: 'Places' }, { id: 'wardrobe', label: 'Wardrobe' }, { id: 'lenses', label: 'Lenses' },
];

export function Look({ p }: { p: Project }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const [kind, setKind] = useState<(typeof KINDS)[number]['id']>('all');
  const [sel, setSel] = useState<string | undefined>(p.look.find((l) => l.paint === 'lamp')?.id ?? p.look[0]?.id);
  const refs = p.look.filter((l) => kind === 'all' || l.kind === kind);
  const ref = p.look.find((l) => l.id === sel);
  const setRef = (id: string, patch: Partial<LookRef>) => update(p.id, (x) => ({ ...x, look: x.look.map((l) => (l.id === id ? { ...l, ...patch } : l)) }), { coalesce: `lk:${id}:${Object.keys(patch).join()}` });
  const scenes = scenesOf(p.script);

  const add = async () => {
    const img = await pickImage();
    if (!img) return;
    const palette = await extractPalette(img).catch(() => []);
    const r: LookRef = { id: uid('lk'), title: 'New reference', kind: kind === 'all' ? 'light' : kind, sceneLabel: '', sceneIds: [], note: '', paint: '', image: img, palette, frameIds: [], source: `Own photo · added ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` };
    update(p.id, (x) => ({ ...x, look: [r, ...x.look] }));
    setSel(r.id);
    toast('Reference added with its palette');
  };

  const cols: LookRef[][] = [[], [], []];
  refs.forEach((r, i) => cols[i % 3].push(r));

  return (
    <>
      <div className="toolbar" style={{ padding: '10px 24px', gap: 14 }}>
        <span className="serif" style={{ fontSize: 34 }}>Look</span>
        <div className="seg">{KINDS.map((k) => <button key={k.id} className={kind === k.id ? 'on' : ''} onClick={() => setKind(k.id)}>{k.label}{k.id === 'all' ? ` ${p.look.length}` : ''}</button>)}</div>
        <span className="sp" />
        <span className="muted hide-sm">Your own photos and notes. Studio stills stay as links.</span>
        <button className="btn" onClick={add}><Icon name="upload" size={16} />Add references</button>
      </div>
      <div className="ws">
        <div className="main" style={{ padding: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 24, alignItems: 'start' }}>
            {cols.map((col, ci) => (
              <div key={ci} className="col" style={{ gap: 26 }}>
                {col.map((r) => (
                  <div key={r.id} onClick={() => setSel(r.id)} style={{ cursor: 'pointer' }}>
                    <Paint id={r.paint} image={r.image} style={{ aspectRatio: r.tall ? '4 / 5' : '4 / 3', borderRadius: 2, outline: sel === r.id ? '2px solid var(--velvet)' : 'none', outlineOffset: 3 }} />
                    <div className="row" style={{ marginTop: 10 }}><b className="grow">{r.title}</b><span className="muted" style={{ fontSize: 13 }}>{r.sceneLabel}</span></div>
                    <div className="ink2" style={{ fontSize: 14, marginTop: 4 }}>{r.note}</div>
                  </div>
                ))}
              </div>
            ))}
            <div className="col" style={{ gap: 16 }}>
              {p.lookNotes.map((n) => (
                <div key={n.id} className="panel" style={{ padding: '18px 22px' }}>
                  <div className="label">{n.label}</div>
                  <textarea value={n.text} onChange={(e) => update(p.id, (x) => ({ ...x, lookNotes: x.lookNotes.map((y) => (y.id === n.id ? { ...y, text: e.target.value } : y)) }), { coalesce: `ln:${n.id}` })}
                    className={n.serif ? 'serif' : ''} rows={n.serif ? 5 : 3} style={{ width: '100%', border: 0, background: 'none', resize: 'none', fontSize: n.serif ? 23 : 15.5, lineHeight: 1.35, marginTop: 8, padding: 0, outline: 'none' }} aria-label={n.label} />
                  {n.by && <div className="row muted" style={{ gap: 8, fontSize: 13 }}><Avatar id={n.by} size="sm" />Nila · pinned</div>}
                </div>
              ))}
              <button className="btn ghost" onClick={() => update(p.id, (x) => ({ ...x, lookNotes: [...x.lookNotes, { id: uid('ln'), label: 'Note', text: '' }] }))}><Icon name="plus" size={16} />Note</button>
            </div>
          </div>
          {!p.look.length && <p className="muted">No references yet. Add your own photos: lighting, palettes, wardrobe, locations.</p>}
        </div>
        <aside className="inspector">
          {ref ? (
            <>
              <div className="row"><span className="label grow" style={{ margin: 0 }}>Reference</span>
                <button className="btn ghost sm icon" title="Delete" onClick={() => { update(p.id, (x) => ({ ...x, look: x.look.filter((l) => l.id !== ref.id) })); setSel(undefined); }}><Icon name="trash" size={15} /></button>
              </div>
              <Paint id={ref.paint} image={ref.image} style={{ aspectRatio: '16 / 10', marginTop: 12 }} />
              <input value={ref.title} onChange={(e) => setRef(ref.id, { title: e.target.value })} style={{ border: 0, background: 'none', fontWeight: 600, fontSize: 17, width: '100%', marginTop: 12 }} aria-label="Title" />
              <div className="muted" style={{ fontSize: 13.5 }}>{ref.source}</div>
              <textarea className="input" rows={2} value={ref.note} onChange={(e) => setRef(ref.id, { note: e.target.value })} style={{ marginTop: 10 }} aria-label="Note" />
              <div className="label">Palette from this image</div>
              <div className="row" style={{ gap: 0, height: 46 }}>
                {ref.palette.map((c) => (
                  <button key={c} title={`${c}: add to film palette`} onClick={() => { if (!p.palette.some((s) => s.hex === c)) { update(p.id, (x) => ({ ...x, palette: [...x.palette, { name: 'New', hex: c }] })); toast(`${c} added to the film palette`); } }} style={{ flex: 1, height: '100%', background: c, border: 0, cursor: 'copy' }} />
                ))}
              </div>
              <div className="label">Film palette</div>
              {p.palette.map((s, i) => (
                <div key={s.hex + i} className="row" style={{ padding: '6px 0', gap: 12 }}>
                  <span style={{ width: 40, height: 40, background: s.hex, border: '1px solid var(--line)', borderRadius: 2 }} />
                  <input value={s.name} onChange={(e) => update(p.id, (x) => ({ ...x, palette: x.palette.map((y, k) => (k === i ? { ...y, name: e.target.value } : y)) }), { coalesce: `pal:${i}` })} className="grow" style={{ border: 0, background: 'none', fontSize: 15 }} aria-label="Swatch name" />
                  <span className="muted tnum" style={{ fontSize: 13 }}>{s.hex}</span>
                  <button className="btn ghost sm icon" onClick={() => update(p.id, (x) => ({ ...x, palette: x.palette.filter((_, k) => k !== i) }))} aria-label="Remove"><Icon name="x" size={13} /></button>
                </div>
              ))}
              <div className="label">Scenes</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                {ref.sceneIds.map((id) => { const s = scenes.find((x) => x.id === id); return s ? <button key={id} className="chip" onClick={() => setRef(ref.id, { sceneIds: ref.sceneIds.filter((x) => x !== id) })}>Sc {s.number}<Icon name="x" size={12} /></button> : null; })}
                <select className="select" style={{ width: 120, height: 28 }} value="" onChange={(e) => { const ids = [...ref.sceneIds, e.target.value]; setRef(ref.id, { sceneIds: ids, sceneLabel: `Sc ${scenes.filter((s) => ids.includes(s.id)).map((s) => s.number).join(', ')}` }); }} aria-label="Link scene">
                  <option value="">+ Scene</option>{scenes.filter((s) => !ref.sceneIds.includes(s.id)).map((s) => <option key={s.id} value={s.id}>{s.number}</option>)}
                </select>
              </div>
              <div className="label">Linked frames</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                {ref.frameIds.map((id) => { const f = p.frames.find((x) => x.id === id); return f ? <div key={id} className="frame" style={{ width: 130, cursor: 'pointer' }} onClick={() => nav(`/p/${p.id}/board/${f.id}`)} title={f.code}><Sketch strokes={f.strokes} aspect={p.aspect} /></div> : null; })}
                <span className="muted" style={{ fontSize: 13 }}>{ref.frameIds.map((id) => p.frames.find((f) => f.id === id)?.code).filter(Boolean).join(', ')}</span>
              </div>
              <select className="select" style={{ marginTop: 8 }} value="" onChange={(e) => setRef(ref.id, { frameIds: [...ref.frameIds, e.target.value] })} aria-label="Link a frame">
                <option value="">Link a frame…</option>{p.frames.filter((f) => !ref.frameIds.includes(f.id)).map((f) => <option key={f.id} value={f.id}>{f.code} · {f.caption}</option>)}
              </select>
            </>
          ) : <p className="muted">Select a reference.</p>}
        </aside>
      </div>
    </>
  );
}
