import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { frameStatus, scenesOf, timeAgo } from '../core/model';
import { preset } from '../core/sketch';
import type { PageFormat, Project, ProjectKind } from '../core/types';
import { useStore } from '../store/store';
import { HelpButton, tourSeen, useGuide } from '../ui/Guide';
import { useAuth } from '../sync/auth';
import { me, syncEnabled } from '../sync/supabase';
import { CommandBar, useHotkey, type Command } from '../ui/CommandBar';
import { blankProject, parseScriptFile, pickFile } from '../ui/io';
import { useSpace } from '../ui/theme';
import { Avatar, Avatars, Dropdown, Icon, RevSwatch, Seg, Sketch, toast, Wordmark } from '../ui/ui';

const FILTERS: { id: string; label: string; kinds: ProjectKind[] }[] = [
  { id: 'features', label: 'Features', kinds: ['feature'] },
  { id: 'series', label: 'Series', kinds: ['series'] },
  { id: 'commercials', label: 'Commercials', kinds: ['commercial'] },
  { id: 'shorts', label: 'Shorts', kinds: ['short'] },
  { id: 'music', label: 'Music videos', kinds: ['music video'] },
];

function Card({ p }: { p: Project }) {
  const nav = useNavigate();
  const { remove, add } = useStore.getState();
  const strokes = useMemo(() => p.frames.find((f) => f.code === '5' || f.code === '14A')?.strokes ?? preset(p.cover, 16 / 9), [p]);
  const s = p.status;
  const scenes = scenesOf(p.script).length;
  const footer = p.footer || (p.kind === 'feature' ? `${scenes} scenes · ${p.frames.length} frames` : '');
  return (
    <div className="card" style={{ overflow: 'hidden', cursor: 'pointer', display: 'flex', flexDirection: 'column' }} onClick={() => nav(`/p/${p.id}`)} role="link" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') nav(`/p/${p.id}`); }}>
      <div style={{ borderBottom: '1px solid var(--line)', background: 'var(--frame-paper)', aspectRatio: '16 / 9', overflow: 'hidden' }}>
        <Sketch strokes={strokes} aspect={p.frames.some((f) => f.strokes === strokes) ? p.aspect : 16 / 9} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
      <div style={{ padding: '16px 22px 0' }}>
        <div className="row">
          <span className="serif grow" style={{ fontSize: 27 }}>{p.title}</span>
          <span onClick={(e) => e.stopPropagation()}>
            <Dropdown align="right" trigger={(t) => <button className="btn ghost sm icon" onClick={t} aria-label="Project menu"><Icon name="more" /></button>}>
              {(close) => (
                <>
                  <button onClick={() => { close(); add({ ...p, id: `${p.id}-copy-${Date.now().toString(36)}`, title: `${p.title} (copy)`, updatedAt: Date.now() }); toast('Project duplicated'); }}>Duplicate</button>
                  <button onClick={() => { close(); remove(p.id); toast(`${p.title} moved to trash`); }} style={{ color: 'var(--error)' }}>Delete</button>
                </>
              )}
            </Dropdown>
          </span>
        </div>
        <div className="muted" style={{ marginTop: 2 }}>{p.subtitle}</div>
        <div className="row" style={{ margin: '14px 0 16px' }}>
          <span className={`chip ${s.tone === 'velvet' ? 'velvet' : s.tone === 'success' ? 'success' : ''}`}>
            {s.tone === 'rev' && s.rev && <RevSwatch color={s.rev} />}{s.tone === 'success' && <Icon name="check" size={14} />}{s.label}
          </span>
          <span className="sp" /><Avatars ids={p.members} size="sm" />
        </div>
      </div>
      <div className="muted" style={{ borderTop: '1px solid var(--line)', margin: '0 22px', padding: '12px 0 16px', fontSize: 14, marginTop: 'auto' }}>{footer || ' '}</div>
    </div>
  );
}

export function Home() {
  useSpace('home');
  const { projects, order, add, reset } = useStore();
  const nav = useNavigate();
  const [filter, setFilter] = useState('all');
  const [folder, setFolder] = useState<string | null>(null);
  const [sort, setSort] = useState<'edited' | 'title'>('edited');
  const [list, setList] = useState(false);
  const [cmd, setCmd] = useState(false);
  const [creating, setCreating] = useState(false);
  useHotkey('mod+k', (e) => { e.preventDefault(); setCmd((x) => !x); });
  // first visit: offer the tour
  useEffect(() => { if (!tourSeen()) useGuide.getState().setWelcome(true); }, []);

  const all = order.map((id) => projects[id]).filter(Boolean);
  const f = FILTERS.find((x) => x.id === filter);
  let shown = all.filter((p) => (!f || f.kinds.includes(p.kind)) && (!folder || p.folder === folder));
  shown = [...shown].sort((a, b) => (sort === 'title' ? a.title.localeCompare(b.title) : b.updatedAt - a.updatedAt));
  const folders = [...new Set(all.map((p) => p.folder).filter(Boolean))] as string[];

  // "Waiting on you": built from the projects themselves
  const waiting = all.flatMap((p) => {
    const out: { id: string; who: string; node: React.ReactNode; sub: string; at: number; go: string; icon?: 'flag' }[] = [];
    p.approvals.forEach((a) => out.push({ id: `ap${p.id}${a.at}`, who: a.who.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(), node: <><b>{a.who}</b> approved <b>Board · Round {a.round}</b></>, sub: p.title, at: a.at, go: `/p/${p.id}/review` }));
    p.comments.filter((c) => !c.resolved && !c.parentId && c.authorId !== me().initials).forEach((c) => {
      const sc = c.target.kind === 'scene' ? scenesOf(p.script).find((s) => s.id === c.target.id) : undefined;
      const fr = c.target.kind === 'frame' ? p.frames.find((x) => x.id === c.target.id) : undefined;
      out.push({ id: c.id, who: c.authorId, node: <><b>{c.author.split(' ')[0]}</b> commented on <b>{sc ? `Sc ${sc.number}` : fr ? `Frame ${fr.code}` : 'the board'}</b>: “{c.text.length > 60 ? c.text.slice(0, 60) + '…' : c.text}”</>, sub: p.title, at: c.at, go: sc ? `/p/${p.id}/script?scene=${sc.id}` : fr ? `/p/${p.id}/review` : `/p/${p.id}/review` });
    });
    const changed = p.frames.filter((x) => frameStatus(p, x) === 'changed');
    if (changed.length) {
      const sc = scenesOf(p.script).find((s) => s.id === changed[0].sceneId);
      out.push({ id: `ch${p.id}`, who: '', icon: 'flag', node: <><b>Script changed</b> under {changed.length} frame{changed.length > 1 ? 's' : ''}{sc ? ` in Sc ${sc.number}` : ''}. Review them before the next export.</>, sub: p.title, at: p.updatedAt - 3600_000, go: `/p/${p.id}/board?scene=${changed[0].sceneId}` });
    }
    return out;
  }).sort((a, b) => b.at - a.at).slice(0, 6);

  const [newTitle, setNewTitle] = useState('');
  const [writeAs, setWriteAs] = useState<PageFormat>('story');
  const create = (kind: ProjectKind) => {
    const p = blankProject(newTitle.trim() || (kind === 'commercial' ? 'Untitled spot' : 'Untitled'), kind);
    if (kind !== 'commercial') p.format = writeAs;
    if (kind === 'series') p.episodes = [{ id: `ep-${p.id}`, number: 1, title: '' }];
    add(p);
    setCreating(false); setNewTitle('');
    nav(`/p/${p.id}/script`);
  };
  const importFile = async () => {
    const file = await pickFile('.fountain,.fdx,.txt,.spmd');
    if (!file) return;
    const { lines, title } = parseScriptFile(file.name, file.text);
    if (!lines.length) return toast('No script elements found in that file');
    const p = blankProject(title || file.name.replace(/\.\w+$/, ''), 'feature', lines);
    add(p);
    toast(`Imported ${scenesOf(lines).length} scenes from ${file.name}`);
    nav(`/p/${p.id}/script`);
  };

  const commands: Command[] = [
    ...all.map((p) => ({ id: p.id, group: 'Projects', label: p.title, hint: p.subtitle, icon: 'folder', run: () => nav(`/p/${p.id}`) })),
    ...all.flatMap((p) => scenesOf(p.script).map((s) => ({ id: `${p.id}${s.id}`, group: 'Scenes', label: `${s.number} ${s.heading}`, hint: p.title, icon: 'doc', run: () => nav(`/p/${p.id}/script?scene=${s.id}`) }))),
    ...all.flatMap((p) => p.script.filter((l) => l.type === 'dialogue').map((l) => ({ id: `${p.id}${l.id}`, group: 'Lines', label: l.text, hint: p.title, icon: 'text', run: () => nav(`/p/${p.id}/script?line=${l.id}`) }))),
    { id: 'new', group: 'Actions', label: 'New project', icon: 'plus', run: () => setCreating(true) },
    { id: 'import', group: 'Actions', label: 'Import FDX or Fountain', icon: 'upload', run: importFile },
    { id: 'reset', group: 'Actions', label: 'Reset demo projects', icon: 'undo', run: () => { reset(); toast('Demo projects restored'); } },
    { id: 'system', group: 'Actions', label: 'Design system', icon: 'palette', run: () => nav('/system') },
  ];

  return (
    <div className="col" style={{ height: '100%' }}>
      <header className="topbar" style={{ justifyContent: 'space-between' }}>
        <Link to="/"><Wordmark size={24} /></Link>
        <button className="search" data-tour="search" style={{ width: 'min(600px, 40vw)', height: 40 }} onClick={() => setCmd(true)}><Icon name="search" /><span style={{ flex: 1, textAlign: 'left', fontSize: 15 }}>Search projects, scenes and lines</span><span className="kbd">Ctrl K</span></button>
        <div className="row" style={{ gap: 14 }}><HelpButton /><Link to="/app" className="btn ghost icon" aria-label="Inbox"><Icon name="inbox" /></Link><Avatar id={me().initials} /></div>
      </header>
      <div className="ws">
        <aside className="side" style={{ display: 'flex', flexDirection: 'column', padding: '20px 14px' }}>
          <div className="row" style={{ padding: '0 8px 18px', gap: 12 }}>
            <span className="chip dark" style={{ width: 36, height: 36, justifyContent: 'center', fontSize: 15 }}>{me().initials}</span>
            <div className="grow" style={{ minWidth: 0 }}><div style={{ fontWeight: 500, fontSize: 16 }}>{me().name}</div><div className="muted" style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis' }}>{syncEnabled ? me().email : 'On this computer'}</div></div>
            {syncEnabled && <button className="btn ghost sm" onClick={() => useAuth.getState().signOut()}>Sign out</button>}
          </div>
          {[['home', 'Projects', () => { setFolder(null); setFilter('all'); }], ['users', 'Shared with me', () => toast('Projects others share with you appear here once sync is connected')], ['inbox', 'Review inbox', () => nav(waiting[0]?.go ?? '/app')], ['template', 'Templates', () => setCreating(true)], ['trash', 'Trash', () => toast('Deleted projects can be restored with Ctrl+Z inside a project')]].map(([icon, label, fn], i) => (
            <button key={label as string} className="row btn ghost" style={{ justifyContent: 'flex-start', height: 42, fontSize: 16, background: i === 0 && !folder ? 'var(--sunk)' : undefined, gap: 12 }} onClick={fn as () => void}>
              <Icon name={icon as string} />{label as string}{label === 'Review inbox' && waiting.length > 0 && <span className="chip velvet" style={{ marginLeft: 'auto', height: 24 }}>{waiting.length}</span>}
            </button>
          ))}
          <div className="label" style={{ padding: '24px 12px 8px' }}>Folders</div>
          {folders.map((fo) => (
            <button key={fo} className="row btn ghost" style={{ justifyContent: 'flex-start', height: 40, fontSize: 15.5, gap: 12, background: folder === fo ? 'var(--sunk)' : undefined }} onClick={() => setFolder(folder === fo ? null : fo)}><Icon name="film" />{fo}</button>
          ))}
          <span className="sp" />
          <div className="panel" style={{ padding: '14px 18px', background: 'var(--bg)' }}>
            <div style={{ fontWeight: 500 }}>{navigator.onLine ? 'Offline ready' : 'Working offline'}</div>
            <div className="muted" style={{ fontSize: 13.5 }}>{all.length} project{all.length === 1 ? '' : 's'} saved on this computer{syncEnabled ? ' and in your account' : ''}. {syncEnabled ? 'Changes sync when you reconnect.' : 'Set up Supabase to sign in and sync.'}</div>
          </div>
        </aside>
        <main className="main" style={{ padding: '34px 46px' }}>
          <div className="row" style={{ marginBottom: 26, flexWrap: 'wrap', gap: 12 }}>
            <span className="serif grow" style={{ fontSize: 46 }}>{folder ?? 'Projects'}</span>
            <button className="btn" data-tour="import" style={{ height: 42 }} onClick={importFile}><Icon name="upload" />Import FDX or Fountain</button>
            <button className="btn primary" data-tour="new-project" style={{ height: 42 }} onClick={() => setCreating(true)}><Icon name="plus" />New project</button>
          </div>
          <div className="row" style={{ marginBottom: 24, gap: 10, flexWrap: 'wrap' }}>
            <button className={`chip ${filter === 'all' ? 'dark' : ''}`} style={{ height: 34, padding: '0 14px', fontSize: 15 }} onClick={() => setFilter('all')}>All {all.length}</button>
            {FILTERS.map((x) => <button key={x.id} className={`chip ${filter === x.id ? 'dark' : ''}`} style={{ height: 34, padding: '0 14px', fontSize: 15 }} onClick={() => setFilter(x.id)}>{x.label}</button>)}
            <span className="sp" />
            <select className="select" style={{ width: 150, border: 0, background: 'transparent' }} value={sort} onChange={(e) => setSort(e.target.value as 'edited')} aria-label="Sort"><option value="edited">Last edited</option><option value="title">Title</option></select>
            <div className="seg"><button className={!list ? 'on' : ''} onClick={() => setList(false)} aria-label="Grid"><Icon name="grid" /></button><button className={list ? 'on' : ''} onClick={() => setList(true)} aria-label="List"><Icon name="list" /></button></div>
          </div>
          {list ? (
            <div className="panel">
              {shown.map((p) => (
                <div key={p.id} className="row" style={{ padding: '14px 20px', borderBottom: '1px solid var(--line)', cursor: 'pointer', gap: 18 }} onClick={() => nav(`/p/${p.id}`)}>
                  <span className="serif grow" style={{ fontSize: 21 }}>{p.title}</span><span className="muted" style={{ width: 240 }}>{p.subtitle}</span><span className="chip">{p.status.label}</span><span className="muted" style={{ width: 90, textAlign: 'right' }}>{timeAgo(p.updatedAt)}</span>
                </div>
              ))}
            </div>
          ) : (
            !all.length ? (
              <div className="panel" style={{ padding: '40px 44px', maxWidth: 760 }}>
                <div className="serif" style={{ fontSize: 38 }}>Welcome{me().first ? `, ${me().first}` : ''}.</div>
                <p className="ink2" style={{ fontSize: 17, lineHeight: 1.6 }}>Start a project and begin writing: a story, just the dialogue, or a full screenplay. Add characters, draw the storyboard and the sets, plan the shoot. Or open the sample film to see how it all fits together.</p>
                <div className="row" style={{ gap: 10, marginTop: 20, flexWrap: 'wrap' }}>
                  <button className="btn primary" style={{ height: 44 }} onClick={() => setCreating(true)}><Icon name="plus" />Start a project</button>
                  <button className="btn" style={{ height: 44 }} onClick={() => { useStore.getState().addSamples(); toast('Sample film and ad added. They are yours to change.'); }}><Icon name="film" />Add the sample projects</button>
                  <button className="btn ghost" style={{ height: 44 }} onClick={importFile}><Icon name="upload" />Import a script</button>
                </div>
              </div>
            ) :
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 26 }}>{shown.map((p) => <Card key={p.id} p={p} />)}</div>
          )}
        </main>
        <aside data-tour="waiting" className="inspector" style={{ width: 460, padding: '34px 34px' }}>
          <div className="row"><span className="serif grow" style={{ fontSize: 32 }}>Waiting on you</span></div>
          <div className="muted" style={{ margin: '4px 0 18px' }}>Approvals, comments and changed scenes across projects</div>
          {waiting.map((w) => (
            <div key={w.id} className="row" style={{ alignItems: 'flex-start', gap: 14, padding: '16px 0', borderBottom: '1px solid var(--line)', cursor: 'pointer' }} onClick={() => nav(w.go)}>
              {w.icon ? <span className="chip velvet" style={{ width: 28, height: 28, borderRadius: '50%', justifyContent: 'center', padding: 0 }}><Icon name="flag" size={15} /></span> : <Avatar id={w.who} size="sm" />}
              <div className="grow"><div style={{ fontSize: 15.5 }}>{w.node}</div><div className="muted" style={{ fontSize: 13.5, marginTop: 4 }}>{w.sub} · {timeAgo(w.at)}</div></div>
            </div>
          ))}
          {!waiting.length && <p className="muted">Nothing waiting. Good.</p>}
          <div className="label" style={{ marginTop: 34 }}>This week</div>
          {all.filter((p) => /due|shoot/i.test(`${p.status.label} ${p.footer}`)).map((p) => {
            const m = `${p.status.label} ${p.footer}`.match(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*\s+(\d+)|(\d+)\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/);
            return (
              <div key={p.id} className="panel row" style={{ padding: 0, marginBottom: 12, cursor: 'pointer', background: 'var(--bg)' }} onClick={() => nav(`/p/${p.id}`)}>
                <div style={{ width: 84, textAlign: 'center', padding: '14px 0', borderRight: '1px solid var(--line)' }}><div className="muted" style={{ fontSize: 13 }}>{m?.[1]?.toUpperCase() ?? m?.[4]?.toUpperCase()}</div><div className="serif" style={{ fontSize: 30 }}>{m?.[2] ?? m?.[3]}</div></div>
                <div style={{ padding: '0 18px' }}><div style={{ fontWeight: 600 }}>{p.title}: {/due/i.test(p.status.label) ? 'treatment due' : p.footer.toLowerCase()}</div><div className="muted" style={{ fontSize: 13.5 }}>{p.rounds[p.rounds.length - 1]?.sentTo ?? p.subtitle}</div></div>
              </div>
            );
          })}
        </aside>
      </div>
      <CommandBar open={cmd} onClose={() => setCmd(false)} commands={commands} />
      {creating && (
        <div className="scrim" onMouseDown={() => setCreating(false)}>
          <div className="dialog" style={{ width: 560 }} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="New project">
            <div style={{ padding: '22px 24px 8px' }}>
              <div className="serif" style={{ fontSize: 28 }}>New project</div>
              <input className="input" autoFocus style={{ height: 44, fontSize: 17, marginTop: 14 }} placeholder="Title (you can change it later)" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} aria-label="Title" />
              <div className="muted" style={{ fontSize: 13.5, margin: '16px 0 6px' }}>How do you want to start writing? You can switch any time.</div>
              <Seg value={writeAs} onChange={setWriteAs} options={[{ value: 'story', label: 'As a story' }, { value: 'dialogue', label: 'Just dialogue' }, { value: 'screenplay', label: 'Screenplay' }, { value: 'split', label: 'Split page' }]} />
              <div className="muted" style={{ fontSize: 13.5, margin: '18px 0 0' }}>What are you making?</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: '14px 24px 24px' }}>
              {(['feature', 'series', 'short', 'commercial', 'music video', 'documentary'] as ProjectKind[]).map((k) => (
                <button key={k} className="panel" style={{ padding: '14px 16px', textAlign: 'left', cursor: 'pointer', background: 'var(--bg)' }} onClick={() => create(k)}>
                  <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{k}</div>
                  <div className="muted" style={{ fontSize: 13 }}>{k === 'commercial' ? 'A/V script with 30, 15 and 6 second cuts' : k === 'music video' ? 'Treatment and storyboard first' : k === 'series' ? 'Episodes, scenes split by episode' : k === 'documentary' ? 'Story outline and interviews' : 'Beats, characters, script'}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
