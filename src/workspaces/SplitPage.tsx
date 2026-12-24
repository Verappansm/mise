import { FORMAT_OPTIONS } from '../core/types';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { scenesOf } from '../core/model';
import { candidates } from '../core/translit';
import type { Lang, PageFormat, Project, ScriptLine } from '../core/types';
import { useStore } from '../store/store';
import { download } from '../ui/io';
import { Icon, Seg, Toggle, toast } from '../ui/ui';
import { StatusBar } from './ProjectShell';

const LANGS: Record<Lang, string> = { en: 'English', ml: 'Malayalam', hi: 'Hindi', ta: 'Tamil', te: 'Telugu', kn: 'Kannada', bn: 'Bengali' };
const LANG_COLOR: Partial<Record<Lang, string>> = { en: 'var(--ink)', ml: '#2F6F6A', hi: '#A7741C', ta: '#6B4A6E' };

function Auto({ value, onChange, className, onKeyDown, onFocus, taRef, placeholder }: {
  value: string; onChange: (v: string, caret: number) => void; className?: string; placeholder?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void; onFocus?: () => void; taRef?: (el: HTMLTextAreaElement | null) => void;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) { el.style.height = '0px'; el.style.height = `${el.scrollHeight}px`; }
  }, [value]);
  return (
    <textarea
      ref={(el) => { ref.current = el; taRef?.(el); }} rows={1} value={value} className={className} placeholder={placeholder}
      onChange={(e) => onChange(e.target.value, e.target.selectionStart)} onKeyDown={onKeyDown} onFocus={onFocus}
    />
  );
}

interface Row { visual?: ScriptLine; blocks: ScriptLine[][] }

function rowsOf(lines: ScriptLine[]): Row[] {
  const rows: Row[] = [];
  let cur: Row | null = null;
  for (const l of lines) {
    if (l.type === 'action' || l.type === 'transition') { cur = { visual: l, blocks: [] }; rows.push(cur); }
    else if (l.type === 'character') {
      if (!cur || cur.blocks.length) { cur = { blocks: [] }; rows.push(cur); }
      cur.blocks.push([l]);
    } else if (cur?.blocks.length) cur.blocks[cur.blocks.length - 1].push(l);
  }
  return rows;
}

export function SplitPage({ p, onFormat }: { p: Project; onFormat: (f: PageFormat) => void }) {
  const update = useStore((s) => s.update);
  const scenes = useMemo(() => scenesOf(p.script), [p.script]);
  const [sceneId, setSceneId] = useState(() => scenes.find((s) => s.lines.some((l) => l.lang === 'ml'))?.id ?? scenes[0]?.id);
  const [focus, setFocus] = useState<string | null>(null);
  const [translit, setTranslit] = useState(true);
  const [gloss, setGloss] = useState(true);
  const [pick, setPick] = useState<{ id: string; word: string; start: number; sel: number } | null>(null);
  const tas = useRef(new Map<string, HTMLTextAreaElement>());
  const scene = scenes.find((s) => s.id === sceneId) ?? scenes[0];
  const focusLine = p.script.find((l) => l.id === focus);

  const set = (id: string, patch: Partial<ScriptLine>, coalesce = true) => {
    const rev = p.revision.current;
    update(p.id, (x) => ({ ...x, script: x.script.map((l) => (l.id === id ? { ...l, ...patch, ...(rev && patch.text !== undefined ? { rev } : {}) } : l)) }), coalesce ? { coalesce: `sp:${id}` } : undefined);
  };

  const onDialogue = (l: ScriptLine) => (v: string, caret: number) => {
    set(l.id, { text: v });
    if (translit && l.lang === 'ml') {
      const m = v.slice(0, caret).match(/[A-Za-z]+$/);
      setPick(m ? { id: l.id, word: m[0], start: caret - m[0].length, sel: 0 } : null);
    } else setPick(null);
  };
  const accept = (l: ScriptLine, idx: number, suffix: string) => {
    if (!pick) return;
    const c = candidates(pick.word)[idx];
    if (!c) return;
    const text = l.text.slice(0, pick.start) + c.text + suffix + l.text.slice(pick.start + pick.word.length);
    set(l.id, { text }, false);
    const caret = pick.start + c.text.length + suffix.length;
    setPick(null);
    requestAnimationFrame(() => { const ta = tas.current.get(l.id); ta?.setSelectionRange(caret, caret); });
  };
  const onKey = (l: ScriptLine) => (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!pick || pick.id !== l.id) return;
    const list = candidates(pick.word);
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); accept(l, pick.sel, e.key === ' ' ? ' ' : ''); }
    else if (/^[1-4]$/.test(e.key) && +e.key <= list.length) { e.preventDefault(); accept(l, +e.key - 1, ''); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setPick({ ...pick, sel: Math.min(list.length - 1, pick.sel + 1) }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setPick({ ...pick, sel: Math.max(0, pick.sel - 1) }); }
    else if (e.key === 'Escape') { e.preventDefault(); setPick(null); }
  };

  const counts = useMemo(() => {
    const c: Partial<Record<Lang, number>> = {};
    p.script.forEach((l) => { if (l.type === 'dialogue') { const k = l.lang ?? 'en'; c[k] = (c[k] ?? 0) + 1; } });
    return c;
  }, [p.script]);
  const langs = (Object.keys(counts) as Lang[]).sort((a) => (a === 'en' ? -1 : 1));
  const [extra, setExtra] = useState<Lang[]>([]);

  const exportSRT = () => {
    let t = 0, n = 0;
    const fmt = (s: number) => { const ms = Math.round((s % 1) * 1000); const d = new Date(Math.floor(s) * 1000).toISOString().slice(11, 19); return `${d},${String(ms).padStart(3, '0')}`; };
    const out: string[] = [];
    p.script.forEach((l) => {
      if (l.type !== 'dialogue') return;
      const dur = Math.max(1.5, l.text.split(/\s+/).length / 2.6);
      out.push(`${++n}\n${fmt(t)} --> ${fmt(t + dur)}\n${l.gloss ?? l.text}\n`);
      t += dur + 0.5;
    });
    download(`${p.title.toLowerCase().replace(/\W+/g, '-')}.srt`, out.join('\n'));
    toast(`${n} subtitles exported`);
  };

  if (!scene) return null;
  const m = scene.heading.match(/^(INT\.?\/EXT|INT|EXT|EST|I\/E)[. ]+(.+?)(?:\s+-\s+([^-]+))?$/i);
  const cast = [...new Set(scene.lines.filter((l) => l.type === 'character').map((l) => l.text.replace(/\s*\(.*\)$/, '')))];
  const title = (s = '') => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <>
      <div className="toolbar">
        <select className="select" style={{ width: 260 }} value={scene.id} onChange={(e) => setSceneId(e.target.value)} aria-label="Scene">
          {scenes.map((s) => <option key={s.id} value={s.id}>{s.number}. {s.heading}</option>)}
        </select>
        <button className={`btn ${focusLine?.type === 'dialogue' ? '' : 'ghost'}`} disabled={focusLine?.type !== 'dialogue'} style={{ color: LANG_COLOR[focusLine?.lang ?? 'en'], borderColor: focusLine?.lang === 'ml' ? '#2F6F6A' : undefined }}
          onClick={() => focusLine && set(focusLine.id, { lang: focusLine.lang === 'ml' ? 'en' : 'ml', gloss: focusLine.lang === 'ml' ? focusLine.gloss : focusLine.gloss ?? (focusLine.text || undefined) }, false)}
          title="Language of the focused line">
          <Icon name="globe" size={16} />{LANGS[focusLine?.lang ?? 'en']}
        </button>
        <button className={`btn ${translit ? '' : 'ghost'}`} onClick={() => setTranslit((t) => !t)} aria-pressed={translit}>Transliterate {translit ? 'on' : 'off'}</button>
        <span className="sp" />
        <span data-tour="formats"><Seg value="split" onChange={onFormat} options={FORMAT_OPTIONS} /></span>
      </div>
      <div className="ws">
        <div className="main desk">
          <div className="sheet" style={{ width: 'min(1100px, 100%)', padding: '56px 60px', fontFamily: 'var(--sans)', minHeight: 900 }}>
            <div className="row muted" style={{ marginBottom: 22, fontSize: 14 }}><span className="grow">{p.title} · production draft · split page</span><span>Scene {scene.number}</span></div>
            <table className="split">
              <tbody>
                <tr className="hd">
                  <td style={{ width: 70 }}><span className="k">SC</span>{scene.number}</td>
                  <td style={{ width: 80 }}><span className="k">INT/EXT</span>{(m?.[1] ?? '').toUpperCase()}</td>
                  <td colSpan={1}><span className="k">LOCATION</span>{title(m?.[2]?.split(' - ')[0] ?? scene.heading)}</td>
                  <td style={{ width: 110 }}><span className="k">TIME</span>{title(m?.[3] ?? '')}</td>
                  <td><span className="k">CAST</span>{cast.map(title).join(', ')}</td>
                </tr>
              </tbody>
            </table>
            <table className="split" style={{ marginTop: -1 }}>
              <thead><tr><th style={{ width: '50%' }}>Visual</th><th>Dialogue</th></tr></thead>
              <tbody>
                {rowsOf(scene.lines).map((r, i) => (
                  <tr key={r.visual?.id ?? i}>
                    <td>{r.visual && <Auto value={r.visual.text} onChange={(v) => set(r.visual!.id, { text: v })} onFocus={() => setFocus(r.visual!.id)} />}</td>
                    <td>
                      {r.blocks.map((b) => (
                        <div key={b[0].id} style={{ marginBottom: 6 }}>
                          <div className="cue">{b[0].text.toUpperCase()}</div>
                          {b.slice(1).map((l) => (
                            <div key={l.id} className={l.lang === 'ml' ? 'ml' : ''} style={{ position: 'relative' }}>
                              <Auto
                                value={l.text} onChange={l.type === 'dialogue' ? onDialogue(l) : (v) => set(l.id, { text: v })} onKeyDown={onKey(l)} onFocus={() => setFocus(l.id)}
                                taRef={(el) => { if (el) tas.current.set(l.id, el); }} placeholder={l.lang === 'ml' ? 'Type Latin, get Malayalam' : ''}
                              />
                              {gloss && l.lang && l.lang !== 'en' && (
                                <div className="gloss"><Auto value={l.gloss ?? ''} onChange={(v) => set(l.id, { gloss: v })} placeholder="English line" /></div>
                              )}
                              {pick?.id === l.id && (
                                <div className="menu" style={{ top: '100%', right: 0, width: 320, fontFamily: 'var(--sans)', padding: 0 }} role="listbox">
                                  <div className="row" style={{ padding: '8px 12px', borderBottom: '1px solid var(--line)' }}><span className="muted grow">Typing</span><span className="mono">{pick.word}</span></div>
                                  {candidates(pick.word).map((c, k) => (
                                    <button key={c.text} className={k === pick.sel ? 'on' : ''} style={{ background: k === pick.sel ? 'var(--tint)' : undefined, borderRadius: 0, padding: '9px 12px' }} onMouseDown={(e) => { e.preventDefault(); accept(l, k, ''); }}>
                                      <span className="kbd">{k + 1}</span><span className="ml grow" style={{ fontSize: 17 }}>{c.text}</span>{c.gloss && <span className="muted" style={{ fontSize: 13 }}>{c.gloss}</span>}
                                    </button>
                                  ))}
                                  <div className="muted" style={{ padding: '8px 12px', borderTop: '1px solid var(--line)', fontSize: 12.5 }}>Space to accept · Esc for Latin</div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="inspector">
          <div className="label">Page format</div>
          <div className="panel sunk" style={{ padding: '12px 14px' }}>
            <div style={{ fontWeight: 600 }}>Split page</div>
            <div className="ink2" style={{ fontSize: 13.5 }}>Visuals left, dialogue right, scene header grid. Common in Indian production scripts.</div>
          </div>
          <div className="label">Languages</div>
          {[...langs, ...extra.filter((x) => !langs.includes(x))].map((l) => (
            <div key={l} className="row" style={{ padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
              <span style={{ width: 34, fontWeight: 600, color: LANG_COLOR[l] }}>{l.toUpperCase()}</span>
              <span className="grow">{LANGS[l]}</span>
              <span className="muted" style={{ fontSize: 13 }}>{l === 'en' ? 'Action, headings' : `Dialogue · ${counts[l] ?? 0} lines`}</span>
            </div>
          ))}
          <select className="select" style={{ marginTop: 10 }} value="" onChange={(e) => { setExtra((x) => [...x, e.target.value as Lang]); toast(`${LANGS[e.target.value as Lang]} added. Transliteration for it is on the roadmap.`); }} aria-label="Add language">
            <option value="">+ Add language</option>
            {(Object.keys(LANGS) as Lang[]).filter((l) => !langs.includes(l) && !extra.includes(l)).map((l) => <option key={l} value={l}>{LANGS[l]}</option>)}
          </select>
          <div className="label">Subtitles</div>
          <label className="row" style={{ padding: '6px 0' }}><span className="grow">Show English under each line</span><Toggle on={gloss} onChange={setGloss} label="Show English" /></label>
          <button className="btn" style={{ marginTop: 8 }} onClick={exportSRT}><Icon name="download" size={16} />Export subtitles as SRT</button>
          <div className="label">Same script, other formats</div>
          <button className="btn" style={{ width: '100%', justifyContent: 'space-between' }} onClick={() => onFormat('screenplay')}><span className="row"><Icon name="doc" size={16} />US screenplay</span><Icon name="chev-right" size={15} /></button>
          <p className="muted" style={{ fontSize: 13 }}>Scenes, shots and frames stay linked whichever page format you print.</p>
        </aside>
      </div>
      <StatusBar right={<span>Type Latin, get Malayalam · Space to accept</span>}>
        <span>Mixed-language script · {langs.length} language{langs.length === 1 ? '' : 's'}</span>
      </StatusBar>
    </>
  );
}
