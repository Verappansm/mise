// Two easier ways in: write the story as prose per scene, or write only the dialogue.
// Both edit the same script and scene IDs, so switching to Screenplay later loses nothing.
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { framesForScene, scenesOf, uid, type SceneView } from '../core/model';
import { FORMAT_OPTIONS, type PageFormat, type Project, type ScriptLine } from '../core/types';
import { addScene, appendToScene, metaOf, withMeta } from '../core/world';
import { useStore } from '../store/store';
import { Icon, Seg, toast } from '../ui/ui';
import { CueChips, SceneCues } from './Cues';
import { StatusBar } from './ProjectShell';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function Toolbar({ p, onFormat, onAdd, hint }: { p: Project; onFormat: (f: PageFormat) => void; onAdd: () => void; hint: string }) {
  return (
    <div className="toolbar no-print">
      <button className="btn" onClick={onAdd}><Icon name="plus" size={16} />Scene</button>
      <span className="muted hide-sm">{hint}</span>
      <span className="sp" />
      <span data-tour="formats"><Seg value={p.format} onChange={onFormat} options={FORMAT_OPTIONS} /></span>
    </div>
  );
}

function SceneList({ p, scenes, active }: { p: Project; scenes: SceneView[]; active?: string }) {
  return (
    <aside className="side" style={{ width: 280, paddingTop: 16 }}>
      <div className="label" style={{ padding: '0 18px', marginTop: 0 }}>Scenes · {scenes.length}</div>
      {scenes.map((s) => (
        <a key={s.id} href={`#scene-${s.id}`} className={`scene-item ${active === s.id ? 'on' : ''}`} onClick={(e) => { e.preventDefault(); document.getElementById(`scene-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
          <span className="n">{s.number}</span>
          <div><div className="h">{s.heading.trim() || 'New scene'}</div><div className="muted" style={{ fontSize: 13 }}>{(metaOf(p, s.id).story ?? '').slice(0, 60) || plural(s.lines.filter((l) => l.type === 'dialogue').length, 'line')}</div></div>
        </a>
      ))}
    </aside>
  );
}

function Heading({ p, s }: { p: Project; s: SceneView }) {
  const update = useStore((st) => st.update);
  return (
    <div className="row" style={{ gap: 12 }}>
      <span className="mono" style={{ fontWeight: 700, width: 34 }}>{s.number}</span>
      <input className="mono grow" value={s.heading} placeholder="INT. PLACE - DAY"
        onChange={(e) => update(p.id, (x) => ({ ...x, script: x.script.map((l) => (l.id === s.id ? { ...l, text: e.target.value.toUpperCase() } : l)) }), { coalesce: `head:${s.id}` })}
        style={{ fontWeight: 700, fontSize: 16, border: 0, borderBottom: '1px solid var(--line)', background: 'none', padding: '6px 0', outline: 'none', color: 'var(--ink)' }} aria-label="Scene heading" />
    </div>
  );
}

export function StoryWriter({ p, onFormat }: { p: Project; onFormat: (f: PageFormat) => void }) {
  const update = useStore((s) => s.update);
  const scenes = scenesOf(p.script);
  const [open, setOpen] = useState<string | null>(null);
  const nav = useNavigate();
  const add = () => update(p.id, (x) => ({ ...x, script: addScene(x.script).script }));
  const toAction = (s: SceneView) => {
    const text = (metaOf(p, s.id).story ?? '').trim();
    if (!text) return;
    const paras = text.split(/\n\s*\n|\n/).map((t) => t.trim()).filter(Boolean);
    update(p.id, (x) => ({ ...x, script: appendToScene(x.script.filter((l) => !(s.lines.some((y) => y.id === l.id) && l.type === 'action' && !l.text.trim())), s.id, paras.map((t) => ({ id: uid('ln'), type: 'action' as const, text: t }))) }));
    toast(`${paras.length} action paragraph${paras.length > 1 ? 's' : ''} added to scene ${s.number}`);
  };

  return (
    <>
      <Toolbar p={p} onFormat={onFormat} onAdd={add} hint="Tell it like a story, scene by scene. Switch to Screenplay whenever you're ready." />
      <div className="ws">
        <SceneList p={p} scenes={scenes} />
        <div className="main" data-tour="writer" style={{ padding: '36px 0' }}>
          <div style={{ maxWidth: 820, margin: '0 auto', padding: '0 30px' }}>
            <div className="serif" style={{ fontSize: 40 }}>{p.title}</div>
            {p.logline && <p className="serif ink2" style={{ fontSize: 19, fontStyle: 'italic' }}>{p.logline}</p>}
            {scenes.map((s) => {
              const meta = metaOf(p, s.id);
              const cues = meta.cues ?? [];
              const dialogue = s.lines.filter((l) => l.type === 'dialogue').length;
              return (
                <section key={s.id} id={`scene-${s.id}`} style={{ marginTop: 40, scrollMarginTop: 20 }}>
                  <Heading p={p} s={s} />
                  <textarea className="serif" value={meta.story ?? ''} placeholder="What happens in this scene? Who's there, what they want, how it turns."
                    onChange={(e) => update(p.id, (x) => withMeta(x, s.id, (m) => ({ ...m, story: e.target.value })), { coalesce: `story:${s.id}` })}
                    onInput={(e) => { const t = e.currentTarget; t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; }}
                    ref={(t) => { if (t) { t.style.height = 'auto'; t.style.height = `${Math.max(90, t.scrollHeight)}px`; } }}
                    style={{ width: '100%', border: 0, background: 'none', fontSize: 20, lineHeight: 1.6, padding: '14px 0 0 46px', resize: 'none', outline: 'none', color: 'var(--ink)', minHeight: 90 }} aria-label={`Story of scene ${s.number}`} />
                  {!meta.story?.trim() && s.lines.some((l) => l.text.trim()) && (
                    <p className="muted" style={{ paddingLeft: 46, margin: '-6px 0 10px', fontSize: 14 }}>
                      In the screenplay: {s.lines.filter((l) => l.text.trim() && (l.type === 'action' || l.type === 'dialogue')).slice(0, 2).map((l) => l.text).join(' … ').slice(0, 180)}
                    </p>
                  )}
                  <div className="row" style={{ gap: 8, paddingLeft: 46, flexWrap: 'wrap' }}>
                    <CueChips cues={cues} />
                    <button className="btn ghost sm" onClick={() => setOpen(open === s.id ? null : s.id)}><Icon name="music" size={14} />{open === s.id ? 'Hide' : cues.length ? 'Edit' : 'Add'} music and sequences</button>
                    {meta.story?.trim() && <button className="btn ghost sm" onClick={() => toAction(s)} title="Copy this text into the screenplay as action lines"><Icon name="doc" size={14} />Use as screenplay action</button>}
                    <button className="btn ghost sm" onClick={() => nav(`/p/${p.id}/board?scene=${s.id}`)}><Icon name="grid" size={14} />Storyboard · {framesForScene(p, s.id).length}</button>
                    <span className="sp" /><span className="muted" style={{ fontSize: 13 }}>{dialogue ? `${plural(dialogue, 'line')} of dialogue` : ''}</span>
                  </div>
                  {open === s.id && <div style={{ paddingLeft: 46, marginTop: 12 }}><SceneCues p={p} sceneId={s.id} wide /></div>}
                </section>
              );
            })}
            <button className="btn" style={{ marginTop: 40 }} onClick={add}><Icon name="plus" size={16} />Add a scene</button>
          </div>
        </div>
      </div>
      <StatusBar><span>Story mode · {scenes.length} scenes</span></StatusBar>
    </>
  );
}

interface Speech { charId: string; name: string; parenId?: string; paren: string; lineId?: string; text: string; ids: string[] }

/** Group a scene's lines into speeches (cue + optional parenthetical + dialogue) and the action in between. */
function speechesOf(lines: ScriptLine[]): ({ kind: 'speech'; s: Speech } | { kind: 'action'; l: ScriptLine })[] {
  const out: ({ kind: 'speech'; s: Speech } | { kind: 'action'; l: ScriptLine })[] = [];
  let cur: Speech | null = null;
  for (const l of lines) {
    if (l.type === 'character') {
      cur = { charId: l.id, name: l.text, paren: '', text: '', ids: [l.id] };
      out.push({ kind: 'speech', s: cur });
    } else if (cur && l.type === 'parenthetical' && !cur.lineId) { cur.parenId = l.id; cur.paren = l.text.replace(/^\(|\)$/g, ''); cur.ids.push(l.id); }
    else if (cur && l.type === 'dialogue' && !cur.lineId) { cur.lineId = l.id; cur.text = l.text; cur.ids.push(l.id); }
    else if (cur && (l.type === 'dialogue' || l.type === 'parenthetical')) { cur.ids.push(l.id); }
    else { cur = null; if (l.type === 'action' && l.text.trim()) out.push({ kind: 'action', l }); }
  }
  return out;
}

export function DialogueWriter({ p, onFormat }: { p: Project; onFormat: (f: PageFormat) => void }) {
  const update = useStore((s) => s.update);
  const [params] = useSearchParams();
  const scenes = scenesOf(p.script);
  const refs = useRef(new Map<string, HTMLTextAreaElement>());
  const [focus, setFocus] = useState<string | null>(null);
  const names = [...new Set([...p.characters.map((c) => c.name.toUpperCase()), ...p.script.filter((l) => l.type === 'character').map((l) => l.text.replace(/\s*\(.*\)$/, '').trim().toUpperCase())])].filter(Boolean);

  useEffect(() => {
    if (focus) { refs.current.get(focus)?.focus(); setFocus(null); }
  }, [focus, p.script]);
  useEffect(() => {
    const id = params.get('scene');
    if (id) document.getElementById(`scene-${id}`)?.scrollIntoView({ block: 'start' });
  }, [params]);

  const setText = (id: string, text: string, type?: ScriptLine['type']) => update(p.id, (x) => ({ ...x, script: x.script.map((l) => (l.id === id ? { ...l, text, ...(type ? { type } : {}) } : l)) }), { coalesce: `dl:${id}` });
  const addSpeech = (sceneId: string, name: string) => {
    const lineId = uid('ln');
    update(p.id, (x) => ({ ...x, script: appendToScene(x.script.filter((l) => !(l.type === 'action' && !l.text.trim() && scenesOf(x.script).find((s) => s.id === sceneId)?.lines.some((y) => y.id === l.id))), sceneId, [{ id: uid('ln'), type: 'character', text: name || 'NAME' }, { id: lineId, type: 'dialogue', text: '' }]) }));
    setFocus(lineId);
  };
  const setParen = (sp: Speech, text: string) => {
    if (sp.parenId) {
      if (!text.trim()) return update(p.id, (x) => ({ ...x, script: x.script.filter((l) => l.id !== sp.parenId) }));
      return setText(sp.parenId, `(${text.replace(/^\(|\)$/g, '')})`);
    }
    if (!text.trim()) return;
    update(p.id, (x) => {
      const i = x.script.findIndex((l) => l.id === sp.charId);
      const s = [...x.script];
      s.splice(i + 1, 0, { id: uid('ln'), type: 'parenthetical', text: `(${text})` });
      return { ...x, script: s };
    });
  };
  const nextSpeaker = (all: Speech[], cur: Speech) => {
    const prev = [...all].reverse().find((s) => s.name !== cur.name);
    return prev?.name ?? cur.name;
  };

  return (
    <>
      <Toolbar p={p} onFormat={onFormat} onAdd={() => update(p.id, (x) => ({ ...x, script: addScene(x.script).script }))} hint="Just who says what. Enter adds the next line for the other person." />
      <div className="ws">
        <SceneList p={p} scenes={scenes} />
        <div className="main" data-tour="writer" style={{ padding: '36px 0' }}>
          <datalist id="dl-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
          <div style={{ maxWidth: 860, margin: '0 auto', padding: '0 30px' }}>
            {scenes.map((s) => {
              const items = speechesOf(s.lines);
              const speeches = items.filter((i): i is { kind: 'speech'; s: Speech } => i.kind === 'speech').map((i) => i.s);
              return (
                <section key={s.id} id={`scene-${s.id}`} style={{ marginBottom: 46, scrollMarginTop: 20 }}>
                  <Heading p={p} s={s} />
                  {metaOf(p, s.id).story && <p className="serif muted" style={{ paddingLeft: 46, fontSize: 16, fontStyle: 'italic' }}>{metaOf(p, s.id).story}</p>}
                  <div className="col" style={{ gap: 4, marginTop: 12 }}>
                    {items.map((it) => it.kind === 'action' ? (
                      <div key={it.l.id} className="muted" style={{ paddingLeft: 46, fontSize: 14, fontStyle: 'italic' }}>{it.l.text}</div>
                    ) : (
                      <div key={it.s.charId} className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
                        <input list="dl-names" className="input mono" style={{ width: 170, fontWeight: 700, height: 36, textTransform: 'uppercase' }} value={it.s.name}
                          onChange={(e) => setText(it.s.charId, e.target.value.toUpperCase())} aria-label="Who speaks" />
                        <div className="grow col" style={{ gap: 2 }}>
                          <input className="mono" value={it.s.paren} placeholder="(how, optional)" onChange={(e) => setParen(it.s, e.target.value)}
                            style={{ border: 0, background: 'none', fontSize: 13.5, color: 'var(--muted)', padding: '2px 0', outline: 'none' }} aria-label="Direction" />
                          <textarea ref={(t) => { if (t && it.s.lineId) { refs.current.set(it.s.lineId, t); t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; } }}
                            className="mono" rows={1} value={it.s.text} placeholder="What they say"
                            onChange={(e) => it.s.lineId && setText(it.s.lineId, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addSpeech(s.id, nextSpeaker(speeches, it.s)); }
                              if (e.key === 'Backspace' && !it.s.text && !e.currentTarget.selectionStart) { e.preventDefault(); update(p.id, (x) => ({ ...x, script: x.script.filter((l) => !it.s.ids.includes(l.id)) })); }
                            }}
                            style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: 'none', fontSize: 16, lineHeight: 1.5, padding: '2px 0 6px', resize: 'none', outline: 'none', color: 'var(--ink)' }} aria-label={`${it.s.name} says`} />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="row" style={{ gap: 6, marginTop: 12, paddingLeft: 46, flexWrap: 'wrap' }}>
                    <span className="muted" style={{ fontSize: 13 }}>Add a line for</span>
                    {[...new Set(speeches.map((x) => x.name))].slice(0, 5).map((n) => <button key={n} className="chip" style={{ cursor: 'pointer' }} onClick={() => addSpeech(s.id, n)}>{n}</button>)}
                    <button className="chip" style={{ cursor: 'pointer' }} onClick={() => addSpeech(s.id, names.find((n) => !speeches.some((x) => x.name === n)) ?? 'NAME')}>+ someone else</button>
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </div>
      <StatusBar><span>Dialogue mode · {p.script.filter((l) => l.type === 'dialogue').length} lines</span></StatusBar>
    </>
  );
}
