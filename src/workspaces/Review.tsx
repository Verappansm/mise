import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { avRuntime, boardVersionHash, framesForScene, scenesOf, timeAgo, uid } from '../core/model';
import { paginate } from '../core/pagination';
import type { Comment, Frame, Project } from '../core/types';
import { useStore } from '../store/store';
import { me, reviewAddComment, reviewDecide, reviewGet, reviewResolve, syncEnabled } from '../sync/supabase';
import { Avatar, Icon, Mark, Seg, Sketch, Toggle, toast } from '../ui/ui';
import { useSpace } from '../ui/theme';
import { AnimaticPlayer } from './Animatic';
import { Scaled, Slide } from './Treatment';
import { StatusBar } from './ProjectShell';

const REVIEWER_KEY = 'mise:reviewer';

/** Frames as the client sees them: the master version, in order. */
function masterFrames(p: Project): { f: Frame; dur: number; n: number }[] {
  if (p.av.rows.length) {
    const v = p.av.versions[0];
    return p.av.rows.map((r, i) => ({ f: p.frames.find((x) => x.id === r.frameId)!, dur: r.durations[v] ?? 0, n: i + 1 })).filter((x) => x.f);
  }
  return scenesOf(p.script).flatMap((s) => framesForScene(p, s.id)).map((f, i) => ({ f, dur: f.duration, n: i + 1 }));
}

function NoteThread({ c, all, onResolve, onReply, label }: { c: Comment; all: Comment[]; onResolve: () => void; onReply: (t: string) => void; label: string }) {
  const [reply, setReply] = useState('');
  const [open, setOpen] = useState(false);
  const replies = all.filter((r) => r.parentId === c.id);
  return (
    <div className="panel" style={{ padding: '16px 18px', marginBottom: 12, opacity: c.resolved ? 0.7 : 1 }}>
      <div style={{ marginBottom: 10 }}><b>{label}</b></div>
      {[c, ...replies].map((x) => (
        <div key={x.id} className="comment"><Avatar id={x.authorId} size="sm" /><div><div className="who">{x.author}{x.org && <span className="muted" style={{ fontWeight: 400 }}> · {x.org}</span>}<span className="when">{timeAgo(x.at)}</span></div><div>{x.text}</div></div></div>
      ))}
      {c.resolved ? <span className="chip success"><Icon name="check" size={14} />Resolved by {c.resolved.by}</span> : (
        <div className="row">
          <button className="btn sm" onClick={onResolve}><Icon name="check" size={14} />Resolve</button>
          <button className="btn ghost sm" onClick={() => setOpen((o) => !o)}>Reply</button>
        </div>
      )}
      {open && <input className="input" style={{ marginTop: 8 }} autoFocus value={reply} placeholder="Reply…" onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && reply.trim()) { onReply(reply.trim()); setReply(''); setOpen(false); } }} />}
    </div>
  );
}

/** The project behind a review link: from this computer if it's ours, otherwise the shared copy. */
function useReviewProject(id?: string) {
  const local = useStore((s) => (id ? s.projects[id] : undefined));
  const storeUpdate = useStore((s) => s.update);
  const [remote, setRemote] = useState<Project | null | undefined>(undefined);
  const fromServer = !local && syncEnabled && !!id;
  useEffect(() => {
    if (!fromServer || !id) return;
    let live = true;
    const fetch = () => reviewGet(id).then((x) => { if (live) setRemote(x); }).catch(() => { if (live) setRemote((r) => r ?? null); });
    fetch();
    const t = setInterval(fetch, 20000);
    return () => { live = false; clearInterval(t); };
  }, [fromServer, id]);
  if (!fromServer) return { p: local, update: storeUpdate, loading: false };
  const update = (pid: string, fn: (p: Project) => Project) => {
    if (!remote) return;
    const next = fn(remote);
    setRemote(next);
    sendReviewChanges(pid, remote, next).catch(() => toast('That note did not save. Check your connection and try again.'));
  };
  return { p: remote ?? undefined, update, loading: remote === undefined };
}

/** A reviewer can only add notes, resolve them and decide on a round: send just those. */
async function sendReviewChanges(id: string, a: Project, b: Project) {
  const old = new Map(a.comments.map((c) => [c.id, c]));
  for (const c of b.comments) {
    const o = old.get(c.id);
    if (!o) await reviewAddComment(id, c);
    else if (c.resolved && !o.resolved) await reviewResolve(id, c.id, c.resolved.by);
  }
  const decided = new Set<number>();
  for (const ap of b.approvals.filter((x) => !a.approvals.includes(x))) { await reviewDecide(id, ap.round, 'approved', ap); decided.add(ap.round); }
  for (const r of b.rounds) {
    const o = a.rounds.find((x) => x.number === r.number);
    if (o && o.status !== r.status && r.status !== 'open' && !decided.has(r.number)) await reviewDecide(id, r.number, r.status, null);
  }
}

export function PublicReview() {
  useSpace('review');
  const { id } = useParams();
  const [params] = useSearchParams();
  const { p, update, loading } = useReviewProject(id);
  const [tab, setTab] = useState<'script' | 'board' | 'treatment' | 'animatic'>((params.get('tab') as 'board') ?? 'board');
  const [compare, setCompare] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [noteTab, setNoteTab] = useState<'open' | 'resolved'>('open');
  const [draft, setDraft] = useState('');
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null);
  const [pinning, setPinning] = useState(false);
  const [name, setName] = useState(() => localStorage.getItem(REVIEWER_KEY) ?? '');
  const [nameDraft, setNameDraft] = useState('Priya R.');
  const [play, setPlay] = useState(false);
  const frames = useMemo(() => (p ? masterFrames(p) : []), [p]);
  const pag = useMemo(() => (p ? paginate(p.script) : null), [p]);
  if (loading) return <div style={{ padding: 60 }} className="muted">Opening…</div>;
  if (!p || !pag) return (
    <div style={{ padding: 60, maxWidth: 640 }}>
      <Mark />
      <div className="serif" style={{ fontSize: 32, marginTop: 24 }}>This review link isn't open</div>
      <p className="ink2">{syncEnabled ? 'The project may not be shared any more, or the link is mistyped. Ask the director to send it again.' : 'Review links open on this computer only until sync is set up.'}</p>
    </div>
  );

  const round = p.rounds[p.rounds.length - 1];
  const prevRound = p.rounds[p.rounds.length - 2];
  const approval = p.approvals.find((a) => a.round === round?.number && a.scope === 'board');
  const notes = p.comments.filter((c) => (c.target.kind === 'frame' && p.frames.some((f) => f.id === c.target.id)) || c.target.kind === 'board');
  const roots = notes.filter((c) => !c.parentId);
  const openRoots = roots.filter((c) => !c.resolved);
  const shown = roots.filter((c) => (noteTab === 'open' ? !c.resolved : c.resolved));
  const selFrame = frames.find((x) => x.f.id === sel);
  const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const me = { author: name || 'Guest', authorId: initials(name || 'Guest') };
  const labelFor = (c: Comment) => {
    if (c.target.kind === 'board') return 'Whole board';
    const fr = frames.find((x) => x.f.id === c.target.id);
    return fr ? `Frame ${fr.n} · ${fr.f.caption}` : 'Frame';
  };
  const addNote = () => {
    if (!draft.trim()) return;
    const c: Comment = { id: uid('cm'), target: sel ? { kind: 'frame', id: sel } : { kind: 'board', id: 'board' }, ...me, org: p.treatment.client || undefined, text: draft.trim(), at: Date.now(), ...(pin ? { pin } : {}) };
    update(p.id, (x) => ({ ...x, comments: [...x.comments, c] }));
    setDraft(''); setPin(null); setPinning(false);
    toast('Note added. The director sees it now.');
  };
  const approve = () => {
    update(p.id, (x) => ({ ...x, approvals: [...x.approvals, { round: round.number, who: me.author, at: Date.now(), versionHash: boardVersionHash(x), scope: 'board' }], rounds: x.rounds.map((r) => (r.number === round.number ? { ...r, status: 'approved' } : r)) }));
    toast(`Round ${round.number} approved`);
  };
  const versionsBelow = p.av.versions.slice(1).map((v) => ({ v, rows: p.av.rows.filter((r) => r.durations[v] != null) }));
  const before = (f: Frame) => prevRound?.snapshot?.find((x) => x.id === f.id);

  if (!name) {
    return (
      <div style={{ minHeight: '100%', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="panel" style={{ padding: '30px 32px', width: 420 }}>
          <Mark size={30} />
          <div className="serif" style={{ fontSize: 30, margin: '16px 0 6px' }}>{p.title}{round ? ` · ${round.label}` : ''}</div>
          <p className="ink2" style={{ marginTop: 0 }}>Read the script, flip the board and leave notes. No account needed: just tell the director who you are.</p>
          <input className="input" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="Your name" aria-label="Your name" autoFocus onKeyDown={(e) => { if (e.key === 'Enter' && nameDraft.trim()) { localStorage.setItem(REVIEWER_KEY, nameDraft.trim()); setName(nameDraft.trim()); } }} />
          <button className="btn primary" style={{ marginTop: 12, width: '100%', justifyContent: 'center' }} disabled={!nameDraft.trim()} onClick={() => { localStorage.setItem(REVIEWER_KEY, nameDraft.trim()); setName(nameDraft.trim()); }}>Start reviewing</button>
        </div>
      </div>
    );
  }

  return (
    <div className="col" style={{ minHeight: '100%' }}>
      <header className="row" style={{ padding: '16px 28px', borderBottom: '1px solid var(--line)', background: 'var(--surface)', gap: 24, flexWrap: 'wrap' }}>
        <div>
          <div className="muted" style={{ fontSize: 13.5 }}>{[round?.sentTo, p.treatment.client].filter(Boolean).join(' for ') || 'Review'}</div>
          <div className="serif" style={{ fontSize: 30, lineHeight: 1.1 }}>{p.av.title || p.title}{round ? ` · ${round.label}` : ''}</div>
        </div>
        <Seg value={tab} onChange={setTab} options={[{ value: 'script', label: 'Script' }, { value: 'board', label: 'Board' }, { value: 'treatment', label: 'Treatment' }, { value: 'animatic', label: 'Animatic' }]} />
        <span className="sp" />
        <label className="row" title={prevRound?.snapshot ? '' : 'No earlier round saved'} style={{ opacity: prevRound?.snapshot ? 1 : 0.5 }}><Toggle on={compare} onChange={(v) => prevRound?.snapshot && setCompare(v)} label="Compare" />Compare with {prevRound?.label ?? 'last round'}</label>
        <span className="chip" style={{ height: 32 }}><Icon name="eye" size={15} />Reviewing as {name} · no account needed</span>
        <button className="btn ghost sm" onClick={() => { localStorage.removeItem(REVIEWER_KEY); setName(''); }}>Not you?</button>
      </header>
      <div className="row" style={{ flex: 1, alignItems: 'stretch', flexWrap: 'wrap', minHeight: 0 }}>
        <main style={{ flex: '1 1 600px', padding: '22px 28px', minWidth: 0 }}>
          {tab === 'board' && (
            <>
              <div className="row" style={{ marginBottom: 14 }}>
                <b className="grow" style={{ fontSize: 17 }}>{p.av.versions[0] ? `${parseInt(p.av.versions[0], 10)}-second master` : 'Board'} · {frames.length} frames · {frames.reduce((t, x) => t + x.dur, 0).toFixed(1)}s</b>
                <span className="muted">{pinning ? 'Click the frame where your note belongs' : 'Click a frame to leave a note on it'}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '22px 26px' }}>
                {frames.map(({ f, dur, n }) => {
                  const pins = notes.filter((c) => c.target.id === f.id && c.pin && !c.resolved);
                  const old = compare ? before(f) : undefined;
                  const changed = old && (old.duration !== dur || old.caption !== f.caption);
                  return (
                    <div key={f.id}>
                      <div className={`frame ${sel === f.id ? 'sel' : ''}`} style={{ cursor: pinning ? 'crosshair' : 'pointer', borderWidth: sel === f.id ? 2 : 1 }}
                        onClick={(e) => {
                          if (pinning && sel === f.id) { const r = e.currentTarget.getBoundingClientRect(); setPin({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }); setPinning(false); return; }
                          setSel(f.id === sel ? null : f.id); setPin(null);
                        }}>
                        <Sketch strokes={f.strokes} aspect={p.aspect} />
                        {pins.map((c) => <span key={c.id} style={{ position: 'absolute', left: `${c.pin!.x * 100}%`, top: `${c.pin!.y * 100}%`, transform: 'translate(-50%,-50%)', boxShadow: '0 0 0 4px #E0647366', borderRadius: '50%' }}><Avatar id={c.authorId} size="sm" /></span>)}
                        {sel === f.id && pin && <span style={{ position: 'absolute', left: `${pin.x * 100}%`, top: `${pin.y * 100}%`, transform: 'translate(-50%,-50%)', width: 20, height: 20, borderRadius: '50%', background: 'var(--velvet)', border: '3px solid #fff' }} />}
                        {changed && <span className="flag-badge" style={{ background: 'var(--tint)', color: 'var(--velvet)' }}>Was {old!.duration.toFixed(1)}s</span>}
                      </div>
                      <div className="row" style={{ marginTop: 8 }}><b>{n}</b><span className="grow ink2">{f.caption}</span><span className="muted tnum">{dur.toFixed(1)}s</span></div>
                    </div>
                  );
                })}
              </div>
              {versionsBelow.map(({ v, rows }) => (
                <div key={v}>
                  <hr className="hr" style={{ margin: '28px 0 16px' }} />
                  <div className="row" style={{ marginBottom: 12 }}><b className="grow" style={{ fontSize: 17 }}>{parseInt(v, 10)}-second cut · {rows.length} frames · {avRuntime(p.av.rows, v).toFixed(1)}s</b><span className="muted">Same frames, trimmed. Notes carry across versions.</span></div>
                  <div className="row" style={{ gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    {rows.map((r) => { const f = p.frames.find((x) => x.id === r.frameId)!; const n = p.av.rows.indexOf(r) + 1; return f && (
                      <div key={r.id} style={{ width: Math.max(110, r.durations[v]! * 52) }}>
                        <div className="frame" onClick={() => setSel(f.id)} style={{ cursor: 'pointer' }}><Sketch strokes={f.strokes} aspect={p.aspect} /></div>
                        <div className="muted tnum" style={{ fontSize: 13, marginTop: 4 }}>{n} · {r.durations[v]!.toFixed(1)}s</div>
                      </div>
                    ); })}
                  </div>
                </div>
              ))}
            </>
          )}
          {tab === 'script' && (
            p.format === 'av' && p.av.rows.length ? (
              <table className="av-table">
                <thead><tr><th className="label">#</th><th className="label">Video</th><th className="label">Audio</th>{p.av.versions.map((v) => <th key={v} className="label">{v}</th>)}</tr></thead>
                <tbody>{p.av.rows.map((r, i) => <tr key={r.id}><td>{i + 1}</td><td>{r.video}</td><td>{r.audio}</td>{p.av.versions.map((v) => <td key={v} className="tnum">{r.durations[v] == null ? '—' : `${r.durations[v]!.toFixed(1)}s`}</td>)}</tr>)}</tbody>
              </table>
            ) : (
              <div style={{ background: 'var(--sunk)', padding: 20 }}>
                {pag.pages.slice(0, 40).map((pg) => (
                  <div key={pg.number} className="sheet print-page" style={{ ['--fs' as string]: '13px' }}>
                    {pg.number > 1 && <span className="pg-num">{pg.number}.</span>}
                    <div className="body">{pg.lines.map((ln, i) => <div key={i} className={`ln k-${ln.kind}`} style={{ paddingLeft: `${ln.indent}ch`, fontFamily: /[ഀ-ൿ]/.test(ln.text) ? 'var(--indic)' : undefined }}>{ln.sceneNumber && <><span className="n-l">{ln.sceneNumber}</span><span className="n-r">{ln.sceneNumber}</span></>}{ln.text || ' '}</div>)}</div>
                  </div>
                ))}
              </div>
            )
          )}
          {tab === 'treatment' && (
            <div className="col" style={{ gap: 24, maxWidth: 1100 }}>
              {p.treatment.pages.length ? p.treatment.pages.map((pg, i) => <div key={pg.id} style={{ boxShadow: '0 6px 22px rgba(28,26,23,.12)' }}><Scaled><Slide p={p} page={pg} index={i} /></Scaled></div>) : <p className="muted">No treatment shared in this round.</p>}
            </div>
          )}
          {tab === 'animatic' && (
            <div style={{ maxWidth: 900 }}>
              <div className="frame" style={{ cursor: 'pointer' }} onClick={() => setPlay(true)}><Sketch strokes={frames[0]?.f.strokes ?? []} aspect={p.aspect} /><span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}><span className="btn primary" style={{ height: 48, padding: '0 22px' }}><Icon name="play" />Play animatic · {frames.reduce((t, x) => t + x.dur, 0).toFixed(1)}s</span></span></div>
            </div>
          )}
        </main>
        <aside style={{ flex: '0 1 420px', borderLeft: '1px solid var(--line)', background: 'var(--surface)', padding: '20px 22px' }}>
          <div className="row" style={{ marginBottom: 16 }}><span style={{ fontSize: 18, fontWeight: 600 }} className="grow">Notes · {openRoots.length}</span><Seg value={noteTab} onChange={setNoteTab} size="sm" options={[{ value: 'open', label: 'Open' }, { value: 'resolved', label: 'Resolved' }]} /></div>
          {shown.map((c) => (
            <NoteThread key={c.id} c={c} all={notes} label={labelFor(c)}
              onResolve={() => update(p.id, (x) => ({ ...x, comments: x.comments.map((y) => (y.id === c.id ? { ...y, resolved: { by: me.author, at: Date.now() } } : y)) }))}
              onReply={(t) => update(p.id, (x) => ({ ...x, comments: [...x.comments, { id: uid('cm'), target: c.target, ...me, text: t, at: Date.now(), parentId: c.id }] }))} />
          ))}
          {!shown.length && <p className="muted">{noteTab === 'open' ? 'No open notes.' : 'Nothing resolved yet.'}</p>}
          <div className="panel row" style={{ padding: '6px 8px 6px 14px', marginTop: 8 }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addNote(); }} placeholder={selFrame ? `Add a note to frame ${selFrame.n}…` : 'Add a note to the whole board…'} style={{ border: 0, background: 'none', flex: 1, outline: 'none', height: 38 }} aria-label="Note" />
            {selFrame && <button className={`btn ghost sm icon ${pinning || pin ? 'velvet' : ''}`} onClick={() => setPinning((x) => !x)} title="Pin to a spot on the frame" aria-pressed={pinning}><Icon name="pin" size={17} /></button>}
            <button className="btn sm" onClick={addNote} disabled={!draft.trim()}>Add</button>
          </div>
        </aside>
      </div>
      {round && (
        <footer className="row" style={{ padding: '14px 28px', borderTop: '1px solid var(--line)', background: 'var(--surface)', gap: 16, flexWrap: 'wrap', position: 'sticky', bottom: 0 }}>
          {approval ? (
            <><Icon name="check" style={{ color: 'var(--success)' }} /><div className="grow"><b>{round.label} approved by {approval.who}</b><div className="muted" style={{ fontSize: 13.5 }}>{new Date(approval.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · board version {approval.versionHash}</div></div></>
          ) : (
            <>
              <div className="grow"><b>Ready to approve {round.label}?</b><div className="muted" style={{ fontSize: 13.5 }}>Approving records your name, time and this exact version of the board.</div></div>
              <span className="muted">{openRoots.length} open note{openRoots.length === 1 ? '' : 's'}</span>
              <button className="btn" onClick={() => { update(p.id, (x) => ({ ...x, rounds: x.rounds.map((r) => (r.number === round.number ? { ...r, status: 'changes' } : r)) })); toast('The director has been asked for changes'); }}>Request changes</button>
              <button className="btn primary" onClick={approve}><Icon name="check" size={16} />Approve {round.label}</button>
            </>
          )}
        </footer>
      )}
      {play && <AnimaticPlayer clips={frames.map((x) => ({ frame: x.f, duration: x.dur }))} aspect={p.aspect} title={p.title} onClose={() => setPlay(false)} />}
    </div>
  );
}

export function ReviewWorkspace({ p }: { p: Project }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const notes = p.comments.filter((c) => !c.parentId);
  const open = notes.filter((c) => !c.resolved);
  const round = p.rounds[p.rounds.length - 1];
  const nextRound = () => {
    const n = (round?.number ?? 0) + 1;
    update(p.id, (x) => ({ ...x, rounds: [...x.rounds.map((r) => (r.number === round?.number ? { ...r, snapshot: x.frames } : r)), { number: n, label: `Round ${n}`, sentTo: round?.sentTo ?? 'Client', status: 'open' }] }));
    toast(`Round ${n} started. Round ${n - 1} is kept for comparison.`);
  };
  const where = (c: Comment) => {
    if (c.target.kind === 'frame') { const f = p.frames.find((x) => x.id === c.target.id); return { label: `Frame ${f?.code ?? ''}`, go: () => nav(`/p/${p.id}/board/${c.target.id}`) }; }
    if (c.target.kind === 'scene') { const s = scenesOf(p.script).find((x) => x.id === c.target.id); return { label: `Sc ${s?.number ?? ''}`, go: () => nav(`/p/${p.id}/script?scene=${c.target.id}`) }; }
    if (c.target.kind === 'beat') { const b = p.beats.find((x) => x.id === c.target.id); return { label: `Beat · ${b?.label ?? ''}`, go: () => nav(`/p/${p.id}/story`) }; }
    return { label: 'Whole board', go: () => nav(`/p/${p.id}/board`) };
  };
  return (
    <>
      <div className="ws">
        <div className="main" style={{ padding: '28px 36px' }}>
          <div className="row" style={{ marginBottom: 20, flexWrap: 'wrap' }}>
            <span className="serif grow" style={{ fontSize: 40 }}>Review</span>
            <button className="btn" onClick={() => { navigator.clipboard?.writeText(`${location.origin}/r/${p.id}`); toast('Review link copied'); }}><Icon name="link" size={16} />Copy link</button>
            <Link className="btn" to={`/r/${p.id}`} target="_blank"><Icon name="eye" size={16} />Open client view</Link>
            <button className="btn primary" onClick={nextRound}><Icon name="plus" size={16} />Start {round ? `Round ${round.number + 1}` : 'Round 1'}</button>
          </div>
          <p className="ink2" style={{ maxWidth: 680, marginTop: 0 }}>One link for script, board and treatment. Clients read, comment and approve without an account. Each approval is recorded against the exact version they saw.</p>
          <div className="label" style={{ marginTop: 28 }}>Rounds</div>
          <div className="col" style={{ gap: 8, maxWidth: 760 }}>
            {[...p.rounds].reverse().map((r) => {
              const ap = p.approvals.filter((a) => a.round === r.number);
              return (
                <div key={r.number} className="panel row" style={{ padding: '12px 16px', gap: 14 }}>
                  <b style={{ width: 80 }}>{r.label}</b>
                  <span className="grow ink2">Sent to {r.sentTo}{r.snapshot ? ' · kept for comparison' : ''}</span>
                  {ap.length ? ap.map((a) => <span key={a.at} className="chip success"><Icon name="check" size={14} />{a.who} approved {a.scope} · {timeAgo(a.at)} · v{a.versionHash.slice(0, 6)}</span>)
                    : <span className={`chip ${r.status === 'changes' ? 'velvet' : ''}`}>{r.status === 'changes' ? 'Changes requested' : 'Waiting on client'}</span>}
                </div>
              );
            })}
            {!p.rounds.length && <p className="muted">No rounds yet. Start Round 1 when the board is ready to show.</p>}
          </div>
          <div className="label" style={{ marginTop: 28 }}>Open notes · {open.length}</div>
          <div className="col" style={{ gap: 8, maxWidth: 760 }}>
            {open.map((c) => { const w = where(c); return (
              <div key={c.id} className="panel row" style={{ padding: '12px 16px', gap: 12, alignItems: 'flex-start' }}>
                <Avatar id={c.authorId} size="sm" />
                <div className="grow"><div><b>{c.author}</b><span className="muted"> on </span><button className="btn ghost sm" style={{ padding: '0 4px', height: 22 }} onClick={w.go}>{w.label}</button><span className="when muted" style={{ fontSize: 12.5 }}> {timeAgo(c.at)}</span></div><div>{c.text}</div></div>
                <button className="btn sm" onClick={() => update(p.id, (x) => ({ ...x, comments: x.comments.map((y) => (y.id === c.id ? { ...y, resolved: { by: me().first, at: Date.now() } } : y)) }))}><Icon name="check" size={14} />Resolve</button>
              </div>
            ); })}
            {!open.length && <p className="muted">Nothing open.</p>}
          </div>
        </div>
      </div>
      <StatusBar right={<span>Share links are signed and expire once sync is connected</span>} />
    </>
  );
}
