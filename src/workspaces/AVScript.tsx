import { me } from '../sync/supabase';
import { FORMAT_OPTIONS } from '../core/types';
import { useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { avRuntime, scenesOf, timeAgo, uid } from '../core/model';
import { preset } from '../core/sketch';
import type { AVRow, Frame, PageFormat, Project } from '../core/types';
import { useStore } from '../store/store';
import { download } from '../ui/io';
import { Avatar, Empty, Icon, Seg, Sketch, toast } from '../ui/ui';
import { AnimaticPlayer } from './Animatic';
import { StatusBar } from './ProjectShell';

function Grow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = '0'; el.style.height = `${el.scrollHeight}px`; } }, [value]);
  return <textarea ref={ref} rows={1} value={value} onChange={(e) => onChange(e.target.value)} />;
}

/** Spoken words in an audio cue: what follows "NAME:" or "VO:", ignoring SFX and MUSIC. */
export function spokenSeconds(audio: string, wps: number): number {
  const m = audio.match(/^(?!SFX|MUSIC)[A-Z][A-Z .()]*:\s*(.+)$/);
  if (!m) return 0;
  const words = m[1].replace(/[^\w\s']/g, ' ').split(/\s+/).filter(Boolean).length;
  return Math.round((words / wps) * 10) / 10;
}

export function AVScript({ p, onFormat }: { p: Project; onFormat: (f: PageFormat) => void }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const [version, setVersion] = useState<string>('all');
  const [sel, setSel] = useState<string | undefined>(p.av.rows[4]?.id ?? p.av.rows[0]?.id);
  const [play, setPlay] = useState(false);
  const [reply, setReply] = useState('');
  const versions = p.av.versions;
  const master = versions[0];
  const rows = version === 'all' ? p.av.rows : p.av.rows.filter((r) => r.durations[version] != null);
  const frameOf = (r: AVRow) => p.frames.find((f) => f.id === r.frameId);

  const setRow = (id: string, patch: Partial<AVRow>) => update(p.id, (x) => ({ ...x, av: { ...x.av, rows: x.av.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) } }), { coalesce: `av:${id}:${Object.keys(patch).join()}` });
  const setDur = (r: AVRow, v: string, val: string) => {
    const n = val.trim() === '' || val.trim() === '-' ? null : Math.max(0, Math.round(parseFloat(val) * 10) / 10);
    if (n !== null && Number.isNaN(n)) return;
    setRow(r.id, { durations: { ...r.durations, [v]: n } });
    // the frame's own duration follows the master version, so the board and animatic agree
    if (v === master && r.frameId && n != null) update(p.id, (x) => ({ ...x, frames: x.frames.map((f) => (f.id === r.frameId ? { ...f, duration: n } : f)) }), { coalesce: `avf:${r.id}` });
  };

  const addRow = () => {
    const sceneId = scenesOf(p.script)[0]?.id;
    const order = p.frames.length;
    const frame: Frame = { id: uid('fr'), sceneId, code: String(p.av.rows.length + 1), order, caption: 'New shot', shotSize: 'MS', angle: 'Eye level', movement: 'Static', lens: '35mm', duration: 2, subject: '', notes: '', covers: [], coversHash: '', coversText: '', strokes: preset('empty', p.aspect) };
    const row: AVRow = { id: uid('av'), title: 'New shot', frameId: frame.id, video: '', audio: '', durations: Object.fromEntries(versions.map((v, i) => [v, i === 0 ? 2 : null])) };
    update(p.id, (x) => ({ ...x, frames: [...x.frames, frame], av: { ...x.av, rows: [...x.av.rows, row] } }));
    setSel(row.id);
  };
  const fromBoard = () => {
    const vs = ['30s', '15s', '6s'];
    const rows = [...p.frames].sort((a, b) => a.order - b.order).map((f) => ({ id: uid('av'), title: f.caption, frameId: f.id, video: f.caption, audio: '', durations: { '30s': f.duration, '15s': null, '6s': null } }));
    update(p.id, (x) => ({ ...x, av: { title: x.title, versions: vs, targets: { '30s': 30, '15s': 15, '6s': 6 }, rows, wps: 2.6 } }));
    toast(`${rows.length} rows built from the board. Mark which ones survive the 15 and the 6.`);
  };

  if (!p.av.rows.length && !versions.length) {
    return (
      <>
        <div className="toolbar"><span className="sp" /><Seg value="av" onChange={onFormat} options={FORMAT_OPTIONS} /></div>
        <div className="main"><Empty title="No A/V script yet">
          <p>A two-column A/V script with live running time and linked 15- and 6-second cutdowns.</p>
          <button className="btn primary" onClick={fromBoard} disabled={!p.frames.length}><Icon name="grid" size={16} />Build rows from the {p.frames.length} board frames</button>
        </Empty></div>
      </>
    );
  }

  const selRow = p.av.rows.find((r) => r.id === sel);
  const selFrame = selRow && frameOf(selRow);
  const frameComments = selFrame ? p.comments.filter((c) => (c.target.kind === 'frame' && c.target.id === selFrame.id) || (c.target.kind === 'row' && c.target.id === selRow?.id)) : [];
  const playVersion = version === 'all' ? master : version;
  const clips = p.av.rows.filter((r) => r.durations[playVersion] != null && frameOf(r)).map((r) => ({ frame: frameOf(r)!, duration: r.durations[playVersion]! }));
  const round = p.rounds[p.rounds.length - 1];
  const csv = () => {
    const q = (s: string | number | null) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    download(`${p.title.replace(/\W+/g, '-').toLowerCase()}-av.csv`, [['#', 'Video', 'Audio', ...versions].map(q).join(','), ...p.av.rows.map((r, i) => [i + 1, r.video, r.audio, ...versions.map((v) => r.durations[v])].map(q).join(','))].join('\n'));
  };

  return (
    <>
      <div className="toolbar" style={{ padding: '10px 20px' }}>
        <span className="serif" style={{ fontSize: 26 }}>“{p.av.title || p.title}”</span>
        {round && <span className="chip">{round.label}</span>}
        <span className="sp" />
        <span data-tour="formats"><Seg value="av" onChange={onFormat} size="sm" options={FORMAT_OPTIONS} /></span>
        <Seg value={version} onChange={setVersion} options={[{ value: 'all', label: 'All versions' }, ...versions.map((v) => ({ value: v, label: v }))]} />
        <button className="btn" onClick={() => setPlay(true)} disabled={!clips.length}><Icon name="play" size={16} />Play animatic</button>
        <button className="btn" onClick={csv}><Icon name="download" size={16} />Export</button>
      </div>
      <div className="ws">
        <div className="main" style={{ padding: 24 }}>
          <table className="av-table">
            <thead>
              <tr>
                <th className="label" style={{ width: 40 }}>#</th>
                <th className="label" style={{ width: 160 }}>Frame</th>
                <th className="label">Video</th>
                <th className="label">Audio</th>
                {(version === 'all' ? versions : [version]).map((v, i) => <th key={v} className="label" style={{ width: 110 }}>{i === 0 && version === 'all' ? v : `${v} cut`}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const f = frameOf(r);
                const i = p.av.rows.indexOf(r);
                const vo = spokenSeconds(r.audio, p.av.wps);
                const short = vo > 0 && (r.durations[master] ?? 0) < vo;
                return (
                  <tr key={r.id} className={r.id === sel ? 'sel' : ''} onClick={() => setSel(r.id)}>
                    <td>{i + 1}</td>
                    <td>{f ? <div className="frame" style={{ width: 132, cursor: 'pointer' }} onDoubleClick={() => nav(`/p/${p.id}/board/${f.id}`)} title="Double-click to draw"><Sketch strokes={f.strokes} aspect={p.aspect} /></div> : <span className="muted">No frame</span>}</td>
                    <td><Grow value={r.video} onChange={(v) => setRow(r.id, { video: v })} /></td>
                    <td>
                      <Grow value={r.audio} onChange={(v) => setRow(r.id, { audio: v })} />
                      {short && <div style={{ color: 'var(--error)', fontSize: 12.5, marginTop: 4 }} className="row"><Icon name="clock" size={14} />Spoken line needs {vo}s at {p.av.wps} words a second</div>}
                    </td>
                    {(version === 'all' ? versions : [version]).map((v) => {
                      const d = r.durations[v];
                      const trim = v !== master && d != null && r.durations[master] != null && d < r.durations[master]!;
                      return (
                        <td key={v} className="tnum">
                          {d == null ? (
                            <button className="btn ghost sm" style={{ color: 'var(--muted)' }} onClick={(e) => { e.stopPropagation(); setDur(r, v, String(r.durations[master] ?? 2)); }} title={`Keep in the ${v}`}>—</button>
                          ) : (
                            <span className="row" style={{ gap: 2 }}>
                              <input className="dur-in" value={d.toFixed(1)} onChange={(e) => setDur(r, v, e.target.value)} onFocus={(e) => e.target.select()} aria-label={`${v} duration`} />
                              <span>s</span>
                              {trim && <span className="muted" style={{ fontSize: 12.5, marginLeft: 4 }}>trim</span>}
                              {v !== master && <button className="btn ghost sm icon" style={{ marginLeft: 'auto', opacity: 0.6 }} onClick={(e) => { e.stopPropagation(); setDur(r, v, ''); }} title={`Cut from the ${v}`}><Icon name="x" size={13} /></button>}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              <tr>
                <td />
                <td colSpan={1}><button className="btn ghost sm" onClick={addRow}><Icon name="plus" size={15} />Row</button></td>
                <td style={{ fontWeight: 600 }}>Running time</td>
                <td className="muted" style={{ fontSize: 13 }}>VO at {p.av.wps} words a second</td>
                {(version === 'all' ? versions : [version]).map((v) => {
                  const t = avRuntime(p.av.rows, v);
                  const target = p.av.targets[v] ?? 0;
                  const over = t > target + 0.05;
                  return (
                    <td key={v} className="tnum">
                      <div style={{ fontWeight: 600, color: over ? 'var(--error)' : 'var(--success)' }}>{t.toFixed(1)}s</div>
                      <div className="muted" style={{ fontSize: 12.5 }}>{over ? `${(t - target).toFixed(1)}s over ` : 'of '}{target}s</div>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
        <aside className="inspector">
          {selRow ? (
            <>
              <div className="row"><span className="label grow" style={{ margin: 0 }}>Row {p.av.rows.indexOf(selRow) + 1} · {selRow.title}</span>
                <button className="btn ghost sm icon" title="Delete row" onClick={() => { update(p.id, (x) => ({ ...x, av: { ...x.av, rows: x.av.rows.filter((r) => r.id !== selRow.id) } })); setSel(undefined); }}><Icon name="trash" size={15} /></button>
              </div>
              {selFrame && (
                <>
                  <div className="frame" style={{ marginTop: 12, cursor: 'pointer' }} onClick={() => nav(`/p/${p.id}/board/${selFrame.id}`)}><Sketch strokes={selFrame.strokes} aspect={p.aspect} /></div>
                  <button className="row btn ghost sm" style={{ marginTop: 8, color: 'var(--muted)' }} onClick={() => nav(`/p/${p.id}/board/${selFrame.id}`)}><Icon name="link" size={14} />Frame {selFrame.code} on the board · {selFrame.shotSize} {selFrame.lens}</button>
                </>
              )}
              <div className="label">Duration per version</div>
              {versions.map((v, i) => {
                const d = selRow.durations[v];
                return (
                  <div key={v} className="row" style={{ padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
                    <span className="grow">{v} {i === 0 ? 'master' : 'cut'}</span>
                    <span className="tnum" style={{ fontWeight: 600, width: 50, textAlign: 'right' }}>{d == null ? '—' : `${d.toFixed(1)}s`}</span>
                    <span className="muted" style={{ fontSize: 12.5, width: 70, textAlign: 'right' }}>{d == null ? 'cut' : i === 0 ? 'full' : d < (selRow.durations[master] ?? 0) ? `trim ${((selRow.durations[master] ?? 0) - d).toFixed(1)}s` : 'full'}</span>
                  </div>
                );
              })}
              <p className="muted" style={{ fontSize: 13 }}>Change the shot once; every version that uses it updates.</p>
              <div className="label">Client comments</div>
              {!frameComments.length && <p className="muted" style={{ fontSize: 13 }}>No comments on this frame.</p>}
              {frameComments.filter((c) => !c.parentId).map((c) => (
                <div key={c.id} style={{ opacity: c.resolved ? 0.6 : 1 }}>
                  <div className="comment"><Avatar id={c.authorId} size="sm" /><div><div className="who">{c.author}{c.org && <span className="muted" style={{ fontWeight: 400 }}> · {c.org}</span>}<span className="when">{timeAgo(c.at)}</span></div><div>{c.text}</div></div></div>
                  {frameComments.filter((r) => r.parentId === c.id).map((r) => (
                    <div key={r.id} className="comment reply"><Avatar id={r.authorId} size="sm" /><div><div className="who">{r.author}<span className="when">{timeAgo(r.at)}</span></div><div>{r.text}</div></div></div>
                  ))}
                  {c.resolved && <div className="chip success" style={{ marginBottom: 12 }}><Icon name="check" size={14} />Resolved by {c.resolved.by}</div>}
                </div>
              ))}
              {selFrame && (
                <div className="row" style={{ gap: 6 }}>
                  <input className="input" placeholder="Reply to the client…" value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => {
                    if (e.key !== 'Enter' || !reply.trim()) return;
                    const root = frameComments.find((c) => !c.parentId);
                    update(p.id, (x) => ({ ...x, comments: [...x.comments, { id: uid('cm'), target: { kind: 'frame', id: selFrame.id }, author: me().name, authorId: me().initials, text: reply.trim(), at: Date.now(), parentId: root?.id }] }));
                    setReply('');
                  }} />
                </div>
              )}
            </>
          ) : <p className="muted">Select a row.</p>}
        </aside>
      </div>
      <StatusBar right={round ? <span>{round.label} · sent to {round.sentTo}</span> : undefined}>
        <span>{versions.length} versions from one script</span>
      </StatusBar>
      {play && <AnimaticPlayer clips={clips} aspect={p.aspect} title={`${p.title} · ${playVersion}`} onClose={() => setPlay(false)} />}
    </>
  );
}
