import { me } from '../sync/supabase';
import { StoryWriter, DialogueWriter } from './Writers';
import { SceneCues } from './Cues';
import { FORMAT_OPTIONS } from '../core/types';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as RKE } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { parseFountain } from '../core/fountain';
import { framesForScene, frameStatus, scenesOf, timeAgo, uid } from '../core/model';
import { eighths, fmtEighths, paginate, screenSeconds } from '../core/pagination';
import { REVISION_ORDER, type ElementType, type PageFormat, type Project, type RevisionColor, type ScriptLine } from '../core/types';
import { useStore } from '../store/store';
import { exportFDX, exportFountain } from '../ui/io';
import { Avatar, Dropdown, Icon, RevSwatch, Seg, Sketch, toast } from '../ui/ui';
import { StatusBar } from './ProjectShell';
import { SplitPage } from './SplitPage';
import { AVScript } from './AVScript';
import '../styles/script.css';

export const ELEMENT_LABEL: Record<ElementType, string> = {
  scene: 'Scene heading', action: 'Action', character: 'Character', parenthetical: 'Parenthetical', dialogue: 'Dialogue', transition: 'Transition',
};
const PLACEHOLDER: Record<ElementType, string> = {
  scene: 'INT. LOCATION - DAY', action: 'Action', character: 'CHARACTER', parenthetical: '(beat)', dialogue: 'Dialogue', transition: 'CUT TO:',
};
// Final Draft's flow: what Enter creates next, and what Tab turns the element into
const NEXT_ON_ENTER: Record<ElementType, ElementType> = { scene: 'action', action: 'action', character: 'dialogue', parenthetical: 'dialogue', dialogue: 'action', transition: 'scene' };
const ON_TAB: Record<ElementType, ElementType> = { action: 'character', character: 'action', dialogue: 'parenthetical', parenthetical: 'dialogue', scene: 'action', transition: 'scene' };
const SCENE_START = /^(INT|EXT|EST|INT\.?\/EXT|I\/E)[. ]/i;

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// ---------- caret helpers ----------
function caretOffset(el: HTMLElement): number {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return 0;
  const r = sel.getRangeAt(0);
  const pre = r.cloneRange();
  pre.selectNodeContents(el);
  pre.setEnd(r.startContainer, r.startOffset);
  return pre.toString().length;
}
function setCaret(el: HTMLElement, offset: number) {
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  const node = el.firstChild;
  if (!node) { range.setStart(el, 0); }
  else { range.setStart(node, Math.min(offset, node.textContent?.length ?? 0)); }
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}
function caretOnEdgeLine(el: HTMLElement, edge: 'top' | 'bottom'): boolean {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return true;
  const rects = sel.getRangeAt(0).getClientRects();
  const box = el.getBoundingClientRect();
  if (!rects.length) return true;
  const lh = parseFloat(getComputedStyle(el).lineHeight) || 16;
  const r = rects[0];
  return edge === 'top' ? r.top - box.top < lh * 0.9 : box.bottom - r.bottom < lh * 0.9;
}

// ---------- one editable element ----------
function Line({ line, focused, ghost, onText, onKey, onFocus, setRef }: {
  line: ScriptLine; focused: boolean; ghost?: string;
  onText: (t: string) => void; onKey: (e: RKE<HTMLDivElement>) => void; onFocus: () => void; setRef: (el: HTMLDivElement | null) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (ref.current && ref.current.textContent !== line.text) ref.current.textContent = line.text;
  }, [line.text]);
  return (
    <div style={{ position: 'relative' }}>
      <div
        ref={(el) => { ref.current = el; setRef(el); }}
        className={`el el-${line.type} ${focused ? 'focused' : ''} ${line.lang === 'ml' ? 'lang-ml' : ''}`}
        contentEditable="plaintext-only" suppressContentEditableWarning spellCheck={line.type === 'action' || line.type === 'dialogue'}
        data-ph={PLACEHOLDER[line.type]} data-id={line.id} role="textbox" aria-label={ELEMENT_LABEL[line.type]}
        onInput={(e) => onText(e.currentTarget.textContent ?? '')}
        onKeyDown={onKey} onFocus={onFocus}
      />
      {ghost && focused && <span className="ac-ghost el-character" style={{ left: 0, top: 0, textTransform: 'uppercase' }}><span style={{ visibility: 'hidden' }}>{line.text}</span>{ghost}</span>}
      {line.gloss && <span className="gloss" style={{ display: 'block', marginLeft: '10ch', fontStyle: 'italic', color: '#4A463F' }}>({line.gloss})</span>}
    </div>
  );
}

// ---------- screenplay editor ----------
function ScreenplayEditor({ p, zoom, focusMode }: { p: Project; zoom: number; focusMode: boolean }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const refs = useRef(new Map<string, HTMLDivElement>());
  const [focusId, setFocusId] = useState<string | null>(null);
  const pending = useRef<{ id: string; offset: number } | null>(null);
  const { pages, pageOf, sceneLines } = useMemo(() => paginate(p.script), [p.script]);
  const scenes = useMemo(() => scenesOf(p.script), [p.script]);
  const sceneOfLine = useMemo(() => {
    const m = new Map<string, string>();
    scenes.forEach((s) => { m.set(s.id, s.id); s.lines.forEach((l) => m.set(l.id, s.id)); });
    return m;
  }, [scenes]);
  const currentScene = (focusId && sceneOfLine.get(focusId)) || params.get('scene') || scenes[0]?.id;
  const focusLine = p.script.find((l) => l.id === focusId);
  const names = useMemo(() => {
    const set = new Set<string>(p.characters.map((c) => c.name.toUpperCase()));
    p.script.forEach((l) => { if (l.type === 'character') set.add(l.text.replace(/\s*\(.*\)$/, '').toUpperCase()); });
    return [...set];
  }, [p.script, p.characters]);

  // deep links: ?scene= or ?line=
  useEffect(() => {
    const target = params.get('line') ?? params.get('scene');
    if (!target) return;
    const el = refs.current.get(target);
    if (el) { el.scrollIntoView({ block: 'center' }); setCaret(el, 0); setFocusId(target); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    if (!pending.current) return;
    const { id, offset } = pending.current;
    const el = refs.current.get(id);
    if (el) { setCaret(el, offset); setFocusId(id); }
    pending.current = null;
  });

  const commit = (script: ScriptLine[], key?: string) => update(p.id, (x) => ({ ...x, script }), key ? { coalesce: key } : undefined);
  const rev = p.revision.current;
  const markRev = (l: ScriptLine): ScriptLine => (rev && l.rev !== rev ? { ...l, rev } : l);

  const setText = (id: string, text: string) => {
    commit(p.script.map((l) => (l.id === id ? markRev({ ...l, text }) : l)), `t:${id}`);
  };

  const newSceneNumber = (index: number): string | undefined => {
    if (!p.lockedPages) return undefined;
    // locked: insert as an A-scene after the previous number
    const prev = [...p.script.slice(0, index)].reverse().find((l) => l.type === 'scene');
    const base = prev?.sceneNumber?.replace(/[A-Z]+$/, '') ?? '0';
    const taken = new Set(p.script.filter((l) => l.type === 'scene').map((l) => l.sceneNumber));
    for (const c of 'ABCDEFGHIJ') if (!taken.has(base + c)) return base + c;
    return base + 'Z';
  };

  const setType = (id: string, type: ElementType) => {
    const i = p.script.findIndex((l) => l.id === id);
    const l = p.script[i];
    if (!l || l.type === type) return;
    if (l.type === 'scene' && framesForScene(p, l.id).length) {
      toast(`Scene ${l.sceneNumber} has ${framesForScene(p, l.id).length} frames. Move them before removing its heading.`);
      return;
    }
    const sceneNumber = type === 'scene' ? newSceneNumber(i) : undefined;
    let text = l.text;
    if (type === 'parenthetical' && text && !text.startsWith('(')) text = `(${text})`;
    if (l.type === 'parenthetical' && type !== 'parenthetical') text = text.replace(/^\(|\)$/g, '');
    commit(p.script.map((x) => (x.id === id ? markRev({ ...x, type, text, sceneNumber }) : x)));
    pending.current = { id, offset: text.length };
  };

  const suggestion = (l: ScriptLine | undefined): string | undefined => {
    if (!l || l.type !== 'character' || !l.text.trim()) return undefined;
    const t = l.text.toUpperCase();
    const hit = names.find((n) => n.startsWith(t) && n !== t);
    return hit ? hit.slice(t.length) : undefined;
  };

  const onKey = (line: ScriptLine, i: number) => (e: RKE<HTMLDivElement>) => {
    const el = e.currentTarget;
    const text = el.textContent ?? '';
    const off = caretOffset(el);
    const ghost = suggestion({ ...line, text });

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      let type = line.type;
      let cur = text;
      if (ghost && type === 'character') cur = text + ghost;
      // Fountain-style detection on action lines
      if (type === 'action' && off === text.length) {
        if (SCENE_START.test(cur)) type = 'scene';
        else if (/^[A-Z0-9 .'-]+TO:$/.test(cur.trim())) type = 'transition';
        else if (cur.trim() && cur === cur.toUpperCase() && /[A-Z]/.test(cur) && cur.length <= 38 && !/[.!?]$/.test(cur.trim())) type = 'character';
      }
      // Enter on an empty non-action element turns it into action
      if (!cur.trim() && type !== 'action') {
        setType(line.id, 'action');
        return;
      }
      const before = cur.slice(0, ghost ? cur.length : off);
      const after = ghost ? '' : cur.slice(off);
      const nextType = NEXT_ON_ENTER[type];
      const next: ScriptLine = { id: uid(nextType === 'scene' ? 'sc' : 'ln'), type: nextType, text: after, ...(nextType === 'scene' ? { sceneNumber: newSceneNumber(i + 1) } : {}), ...(rev ? { rev } : {}) };
      const script = [...p.script];
      script[i] = markRev({ ...line, type, text: before, ...(type === 'scene' && line.type !== 'scene' ? { sceneNumber: newSceneNumber(i) } : {}) });
      script.splice(i + 1, 0, next);
      commit(script);
      pending.current = { id: next.id, offset: 0 };
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      if (ghost) { setText(line.id, text + ghost); pending.current = { id: line.id, offset: (text + ghost).length }; return; }
      setType(line.id, ON_TAB[line.type]);
      return;
    }
    if (e.key === 'ArrowRight' && ghost && off === text.length) {
      e.preventDefault();
      setText(line.id, text + ghost);
      pending.current = { id: line.id, offset: (text + ghost).length };
      return;
    }
    if (e.key === 'Backspace' && off === 0 && window.getSelection()?.isCollapsed && i > 0) {
      e.preventDefault();
      const prev = p.script[i - 1];
      if (line.type === 'scene' && framesForScene(p, line.id).length) {
        toast(`Scene ${line.sceneNumber} has frames linked to it. Its heading stays.`);
        return;
      }
      const script = p.script.filter((l) => l.id !== line.id);
      const joined = prev.text + text;
      script[i - 1] = markRev({ ...prev, text: joined });
      commit(script);
      pending.current = { id: prev.id, offset: prev.text.length };
      return;
    }
    if (e.key === 'ArrowUp' && i > 0 && caretOnEdgeLine(el, 'top')) {
      e.preventDefault();
      const prev = refs.current.get(p.script[i - 1].id);
      if (prev) setCaret(prev, Math.min(off, prev.textContent?.length ?? 0));
      return;
    }
    if (e.key === 'ArrowDown' && i < p.script.length - 1 && caretOnEdgeLine(el, 'bottom')) {
      e.preventDefault();
      const next = refs.current.get(p.script[i + 1].id);
      if (next) setCaret(next, Math.min(off, next.textContent?.length ?? 0));
      return;
    }
    if ((e.ctrlKey || e.metaKey) && /^[1-6]$/.test(e.key)) {
      e.preventDefault();
      setType(line.id, (['scene', 'action', 'character', 'parenthetical', 'dialogue', 'transition'] as ElementType[])[+e.key - 1]);
    }
  };

  const onPaste = (line: ScriptLine, i: number) => (e: React.ClipboardEvent<HTMLDivElement>) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text.includes('\n')) return;
    e.preventDefault();
    const parsed = parseFountain('\n' + text).lines.map((l) => (rev ? { ...l, rev } : l));
    if (!parsed.length) return;
    const script = [...p.script];
    const replace = !line.text.trim();
    script.splice(replace ? i : i + 1, replace ? 1 : 0, ...parsed);
    commit(script);
    pending.current = { id: parsed[parsed.length - 1].id, offset: parsed[parsed.length - 1].text.length };
    toast(`Pasted ${parsed.length} elements`);
  };

  // group elements by the page they start on
  const byPage = useMemo(() => {
    const m = new Map<number, ScriptLine[]>();
    let last = 1;
    p.script.forEach((l) => {
      const pg = pageOf.get(l.id) ?? last;
      last = pg;
      if (!m.has(pg)) m.set(pg, []);
      m.get(pg)!.push(l);
    });
    return m;
  }, [p.script, pageOf]);

  const fs = 16 * zoom;
  const commentsByScene = new Set(p.comments.filter((c) => c.target.kind === 'scene').map((c) => c.target.id));
  const revCount = rev ? p.script.filter((l) => l.rev === rev).length : 0;
  const focusPage = focusId ? pageOf.get(focusId) : 1;
  const ghost = suggestion(focusLine);

  return (
    <>
      <div className="ws">
        {!focusMode && (
          <aside className="side" aria-label="Scenes">
            <div className="row" style={{ padding: '16px 18px 8px' }}>
              <span className="label grow">Scenes</span><span className="muted">{scenes.length}</span>
            </div>
            {scenes.map((s) => {
              const frames = framesForScene(p, s.id);
              const changed = frames.filter((f) => frameStatus(p, f) === 'changed').length;
              const revColor = s.lines.find((l) => l.rev)?.rev;
              return (
                <div key={s.id} className={`scene-item ${s.id === currentScene ? 'on' : ''}`} onClick={() => { const el = refs.current.get(s.id); el?.scrollIntoView({ block: 'start', behavior: 'smooth' }); if (el) setCaret(el, 0); setFocusId(s.id); setParams({}, { replace: true }); }}>
                  <span className="n">{s.number}</span>
                  <div className="grow">
                    <div className="h">{s.heading.toUpperCase() || 'NEW SCENE'}</div>
                    <div className="row muted" style={{ fontSize: 13, marginTop: 3, gap: 10 }}>
                      {fmtEighths(eighths(sceneLines.get(s.id) ?? 1))} pg
                      {revColor && <RevSwatch color={revColor} />}
                      {changed > 0 && <span className="velvet" style={{ fontWeight: 500 }}>{changed} frame{changed > 1 ? 's' : ''}</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </aside>
        )}
        <div className="main desk" onClick={(e) => { if (e.target === e.currentTarget) { const last = p.script[p.script.length - 1]; const el = last && refs.current.get(last.id); if (el) setCaret(el, last.text.length); } }}>
          {[...byPage.entries()].map(([num, lines]) => (
            <div key={num} className="sheet" style={{ ['--fs' as string]: `${fs}px` }}>
              <div className="pg-head">
                <span className="rev">{rev ? `${cap(rev)} revision · ${p.revision.date}` : ''}</span>
                <span>{num > 1 ? `${num}.` : ''}</span>
              </div>
              <div className="body">
                {lines.map((l, k) => {
                  const i = p.script.indexOf(l);
                  const prev = lines[k - 1];
                  const tight = (l.type === 'dialogue' || l.type === 'parenthetical') && prev && (prev.type === 'character' || prev.type === 'parenthetical' || prev.type === 'dialogue');
                  return (
                    <div key={l.id} className={`el-wrap ${k === 0 ? 'first' : ''} ${tight ? 'tight' : ''} ${l.type === 'scene' && l.id === currentScene ? 'sel-scene' : ''}`} onPaste={onPaste(l, i)}>
                      {l.type === 'scene' && <><span className="scn l">{l.sceneNumber}</span><span className="scn r">{l.sceneNumber}</span></>}
                      {l.type === 'scene' && commentsByScene.has(l.id) && <span className="comment-dot" title="Comments on this scene" />}
                      {l.rev && l.type !== 'scene' && <span className="star" title={`Changed in ${l.rev} revision`}>*</span>}
                      {l.lang && l.lang !== 'en' && <span className="lang">{l.lang.toUpperCase()}</span>}
                      <Line
                        line={l} focused={focusId === l.id} ghost={focusId === l.id ? ghost : undefined}
                        setRef={(el) => { if (el) refs.current.set(l.id, el); else refs.current.delete(l.id); }}
                        onText={(t) => setText(l.id, t)} onKey={onKey(l, i)} onFocus={() => setFocusId(l.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {!focusMode && <SceneInspector p={p} sceneId={currentScene} sceneLines={sceneLines.get(currentScene ?? '') ?? 0} onOpenBoard={() => nav(`/p/${p.id}/board?scene=${currentScene}`)} />}
      </div>
      <StatusBar
        right={<span>Courier Prime 12 pt · US Letter</span>}
      >
        <span>Page {focusPage ?? 1} of {pages.length}</span>
        {rev && <span>{cap(rev)} revision · {revCount} change{revCount === 1 ? '' : 's'}</span>}
        {focusLine && <span>{ELEMENT_LABEL[focusLine.type]} · <span className="kbd">Tab</span> {ELEMENT_LABEL[ON_TAB[focusLine.type]].toLowerCase()} · <span className="kbd">Enter</span> {ELEMENT_LABEL[NEXT_ON_ENTER[focusLine.type]].toLowerCase()}</span>}
      </StatusBar>
      <ElementBridge onSet={(t) => focusId && setType(focusId, t)} current={focusLine?.type} />
    </>
  );
}

// Lets the toolbar's element picker act on the focused element.
let bridge: { set: (t: ElementType) => void; current?: ElementType } = { set: () => {} };
const listeners = new Set<() => void>();
function ElementBridge({ onSet, current }: { onSet: (t: ElementType) => void; current?: ElementType }) {
  // keep the latest setter without re-rendering; only tell the toolbar when the element type changes
  bridge.set = onSet;
  useEffect(() => {
    if (bridge.current === current) return;
    bridge.current = current;
    listeners.forEach((f) => f());
  }, [current]);
  return null;
}
function useBridge() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return bridge;
}

// ---------- scene inspector ----------
function SceneInspector({ p, sceneId, sceneLines, onOpenBoard }: { p: Project; sceneId?: string; sceneLines: number; onOpenBoard: () => void }) {
  const update = useStore((s) => s.update);
  const [draft, setDraft] = useState('');
  const nav = useNavigate();
  const scene = scenesOf(p.script).find((s) => s.id === sceneId);
  if (!scene) return <aside className="inspector" />;
  const frames = framesForScene(p, scene.id);
  const changed = frames.filter((f) => frameStatus(p, f) === 'changed');
  const setups = new Set(frames.map((f) => f.setupId).filter(Boolean));
  const cues = [...new Set(scene.lines.filter((l) => l.type === 'character').map((l) => l.text.replace(/\s*\(.*\)$/, '').trim()))];
  const known = new Set(p.characters.map((c) => c.name.toUpperCase()));
  const inAction = p.characters.filter((c) => !cues.some((q) => q.toUpperCase() === c.name.toUpperCase()) && scene.lines.some((l) => l.type === 'action' && new RegExp(`\\b${c.name}\\b`, 'i').test(l.text))).map((c) => c.name);
  const m = scene.heading.match(/^(?:INT|EXT|EST|INT\.?\/EXT|I\/E)[. ]+(.+?)(?:\s+-\s+([^-]+))?$/i);
  const place = m?.[1]?.split(' - ')[0];
  const time = m?.[2]?.trim();
  const comments = p.comments.filter((c) => c.target.kind === 'scene' && c.target.id === scene.id);
  const roots = comments.filter((c) => !c.parentId);
  const starred = scene.lines.filter((l) => l.rev).length;
  const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

  const addComment = () => {
    if (!draft.trim()) return;
    update(p.id, (x) => ({ ...x, comments: [...x.comments, { id: uid('cm'), target: { kind: 'scene', id: scene.id }, author: me().first, authorId: me().initials, text: draft.trim(), at: Date.now() }] }));
    setDraft('');
  };

  return (
    <aside className="inspector" aria-label="Scene details">
      <div className="row"><span className="label grow" style={{ margin: 0 }}>Scene {scene.number}</span></div>
      <div style={{ fontWeight: 600, fontSize: 18, margin: '8px 0 16px' }}>{scene.heading.toUpperCase()}</div>
      <div className="row" style={{ gap: 10 }}>
        <div className="panel sunk grow" style={{ padding: '10px 14px' }}><div className="muted" style={{ fontSize: 12.5 }}>Length</div><div style={{ fontWeight: 600 }}>{fmtEighths(eighths(sceneLines || 1))} pages</div></div>
        <div className="panel sunk grow" style={{ padding: '10px 14px' }}><div className="muted" style={{ fontSize: 12.5 }}>Est. screen time</div><div style={{ fontWeight: 600 }}>{Math.floor(screenSeconds(sceneLines) / 60) ? `${Math.floor(screenSeconds(sceneLines) / 60)} min ` : ''}{screenSeconds(sceneLines) % 60} s</div></div>
      </div>
      <div className="label">In this scene</div>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {cues.map((c) => <span key={c} className="chip">{title(c)}{!known.has(c.toUpperCase()) && <span className="muted">new</span>}</span>)}
        {inAction.map((c) => <span key={c} className="chip">{c}</span>)}
        {place && <span className="chip"><Icon name="pin" size={14} />{title(place)}</span>}
        {time && <span className="chip"><Icon name="night" size={14} />{title(time)}</span>}
      </div>
      <div className="label">Linked</div>
      <div className="panel" style={{ overflow: 'hidden' }}>
        <div className="row" style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={onOpenBoard}>
          <Icon name="grid" size={17} /><span className="grow" style={{ fontWeight: 500 }}>Board · {frames.length} frames</span>
          {changed.length > 0 && <span className="chip velvet"><Icon name="flag" size={14} />{changed.length} need review</span>}
        </div>
        {frames.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, padding: '0 14px 12px' }}>
            {frames.slice(0, 6).map((f) => (
              <button key={f.id} className={`frame ${frameStatus(p, f) === 'changed' ? 'sel' : ''}`} style={{ padding: 0, cursor: 'pointer' }} onClick={() => nav(`/p/${p.id}/board/${f.id}`)} title={`${f.code} · ${f.caption}`}>
                <Sketch strokes={f.strokes} aspect={p.aspect} />
              </button>
            ))}
          </div>
        )}
        <div className="row" style={{ padding: '10px 14px', borderTop: '1px solid var(--line)', cursor: 'pointer' }} onClick={() => nav(`/p/${p.id}/shots?scene=${scene.id}`)}>
          <Icon name="camera" size={17} /><span className="grow" style={{ fontWeight: 500 }}>Shots · {frames.length} in {setups.size || (frames.length ? 1 : 0)} setups</span><Icon name="chev-right" size={16} />
        </div>
      </div>
      {starred > 0 && <p className="muted" style={{ fontSize: 13, marginTop: 10 }}>The starred lines changed in this revision.{changed.length > 0 && ` Frames ${changed.map((f) => f.code).join(' and ')} were drawn from an earlier draft.`}</p>}
      <div data-tour="cues">
        <div className="label">Music, sequences and camera</div>
        <SceneCues p={p} sceneId={scene.id} />
      </div>
      <div className="label">Comments · {comments.length}</div>
      {roots.map((c) => (
        <div key={c.id}>
          <div className="comment"><Avatar id={c.authorId} size="sm" /><div><div className="who">{c.author}<span className="when">{timeAgo(c.at)}</span></div><div>{c.text}</div></div></div>
          {comments.filter((r) => r.parentId === c.id).map((r) => (
            <div key={r.id} className="comment reply"><Avatar id={r.authorId} size="sm" /><div><div className="who">{r.author}<span className="when">{timeAgo(r.at)}</span></div><div>{r.text}</div></div></div>
          ))}
        </div>
      ))}
      <textarea className="input" rows={2} placeholder={`Comment on scene ${scene.number}…`} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addComment(); }} />
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 6 }}><button className="btn sm" onClick={addComment} disabled={!draft.trim()}>Comment</button></div>
    </aside>
  );
}

// ---------- print view: lines straight from the page engine ----------
function PrintView({ p, onClose }: { p: Project; onClose: () => void }) {
  const { pages } = useMemo(() => paginate(p.script), [p.script]);
  return (
    <div className="main desk" style={{ flex: 1 }}>
      <div className="print-chrome row" style={{ maxWidth: 816, margin: '0 auto 18px' }}>
        <button className="btn" onClick={onClose}><Icon name="arrow-left" size={16} />Back to editing</button>
        <span className="muted grow">{pages.length} pages, laid out by the Mise page engine.</span>
        <button className="btn primary" onClick={() => window.print()}><Icon name="print" size={16} />Print or save as PDF</button>
      </div>
      {pages.map((pg) => (
        <div key={pg.number} className="sheet print-page">
          {pg.number > 1 && <span className="pg-num">{pg.number}.</span>}
          <div className="body">
            {pg.lines.map((ln, i) => (
              <div key={i} className={`ln k-${ln.kind}`} style={{ paddingLeft: `${ln.indent}ch`, fontFamily: /[ഀ-ൿ]/.test(ln.text) ? 'var(--indic)' : undefined }}>
                {ln.sceneNumber && <><span className="n-l">{ln.sceneNumber}</span><span className="n-r">{ln.sceneNumber}</span></>}
                {ln.text || ' '}
                {ln.rev && ln.first && <span className="n-r" style={{ left: `${65 - ln.indent}ch` }}>*</span>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------- workspace ----------
export function Script({ p }: { p: Project }) {
  const update = useStore((s) => s.update);
  const [params, setParams] = useSearchParams();
  const [zoom, setZoom] = useState(0.85);
  const [focusMode, setFocusMode] = useState(false);
  const b = useBridge();
  const view = p.format;
  const setView = (f: PageFormat) => update(p.id, (x) => ({ ...x, format: f }));

  if (params.get('print')) return <PrintView p={p} onClose={() => setParams({})} />;

  const rev = p.revision.current;
  return (
    <>
      {view === 'screenplay' && (
        <div className="toolbar no-print">
          <select className="select" style={{ width: 170 }} value={b.current ?? ''} onChange={(e) => b.set(e.target.value as ElementType)} aria-label="Element type" onMouseDown={(e) => e.stopPropagation()}>
            {!b.current && <option value="">Element</option>}
            {(Object.keys(ELEMENT_LABEL) as ElementType[]).map((t, i) => <option key={t} value={t}>{ELEMENT_LABEL[t]}  (Ctrl+{i + 1})</option>)}
          </select>
          <span className="kbd">Tab</span><span className="muted hide-sm" style={{ marginLeft: -4 }}>next element</span>
          <span style={{ width: 1, height: 24, background: 'var(--line)' }} />
          <Dropdown
            trigger={(t) => <button className="btn" onClick={t}>{rev ? <RevSwatch color={rev} /> : <Icon name="pencil" size={16} />}{rev ? `${cap(rev)} revision` : 'Revisions off'}<Icon name="chev-down" size={14} /></button>}
          >
            {(close) => (
              <>
                <button onClick={() => { update(p.id, (x) => ({ ...x, revision: { current: null, date: '' } })); close(); }}>{!rev && <Icon name="check" size={16} />}<span style={{ marginLeft: rev ? 26 : 0 }}>Off: no change marks</span></button>
                <hr className="hr" style={{ margin: 4 }} />
                {REVISION_ORDER.map((c) => (
                  <button key={c} onClick={() => { update(p.id, (x) => ({ ...x, revision: { current: c as RevisionColor, date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) } })); close(); toast(`${cap(c)} revision: changed lines get a * in the margin`); }}>
                    <RevSwatch color={c} />{cap(c)}{c === rev && <Icon name="check" size={14} style={{ marginLeft: 'auto' }} />}
                  </button>
                ))}
                {rev && <><hr className="hr" style={{ margin: 4 }} /><button onClick={() => { update(p.id, (x) => ({ ...x, script: x.script.map((l) => ({ ...l, rev: undefined })) })); close(); }}>Clear all change marks</button></>}
              </>
            )}
          </Dropdown>
          <button className={`btn ${p.lockedPages ? '' : 'ghost'} icon`} title={p.lockedPages ? 'Scene numbers locked: new scenes get A-numbers' : 'Lock scene numbers'} onClick={() => { update(p.id, (x) => ({ ...x, lockedPages: !x.lockedPages })); toast(p.lockedPages ? 'Scene numbers unlocked' : 'Scene numbers locked. New scenes get A-numbers.'); }} aria-pressed={p.lockedPages}><Icon name="lock" size={17} /></button>
          {!p.lockedPages && <button className="btn ghost sm" onClick={() => { let n = 0; update(p.id, (x) => ({ ...x, script: x.script.map((l) => (l.type === 'scene' ? { ...l, sceneNumber: String(++n) } : l)) })); toast('Scenes renumbered'); }}>Renumber</button>}
          <span className="sp" />
          <span data-tour="formats"><Seg value={view} onChange={setView} options={FORMAT_OPTIONS} /></span>
          <button className={`btn ${focusMode ? '' : 'ghost'} icon`} title="Focus mode" onClick={() => setFocusMode((f) => !f)} aria-pressed={focusMode}><Icon name="expand" size={17} /></button>
          <select className="select" style={{ width: 82 }} value={zoom} onChange={(e) => setZoom(+e.target.value)} aria-label="Zoom">
            {[0.7, 0.85, 1, 1.15, 1.3].map((z) => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}
          </select>
          <Dropdown align="right" trigger={(t) => <button className="btn" onClick={t}><Icon name="download" size={16} />Export</button>}>
            {(close) => (
              <>
                <button onClick={() => { close(); setParams({ print: '1' }); }}><Icon name="print" size={16} />PDF (print view)</button>
                <button onClick={() => { close(); exportFDX(p); }}><Icon name="doc" size={16} />Final Draft (.fdx)</button>
                <button onClick={() => { close(); exportFountain(p); }}><Icon name="doc" size={16} />Fountain (.fountain)</button>
              </>
            )}
          </Dropdown>
        </div>
      )}
      {view === 'screenplay' && <ScreenplayEditor p={p} zoom={zoom} focusMode={focusMode} />}
      {view === 'story' && <StoryWriter p={p} onFormat={setView} />}
      {view === 'dialogue' && <DialogueWriter p={p} onFormat={setView} />}
      {view === 'split' && <SplitPage p={p} onFormat={setView} />}
      {view === 'av' && <AVScript p={p} onFormat={setView} />}
    </>
  );
}

