import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, useNavigate, useParams } from 'react-router-dom';
import { scenesOf } from '../core/model';
import type { Project } from '../core/types';
import { useStore } from '../store/store';
import { useAuth } from '../sync/auth';
import { HelpButton } from '../ui/Guide';
import { isShared, me, setShared, syncEnabled } from '../sync/supabase';
import { CommandBar, useHotkey, type Command } from '../ui/CommandBar';
import { exportFDX, exportFountain, parseScriptFile, pickFile } from '../ui/io';
import { useSpace } from '../ui/theme';
import { Avatar, Avatars, Dropdown, Icon, Mark, Toggle, toast } from '../ui/ui';
import { Story } from './Story';
import { Script } from './Script';
import { Board } from './Board';
import { Shots } from './Shots';
import { Look } from './Look';
import { Treatment } from './Treatment';
import { ReviewWorkspace } from './Review';
import { Characters } from './Characters';
import { Sets } from './Sets';
import { Schedule } from './Schedule';

export const WORKSPACES = ['story', 'characters', 'script', 'board', 'sets', 'shots', 'schedule', 'look', 'treatment', 'review'] as const;
export type Workspace = (typeof WORKSPACES)[number];
export const WS_INFO: Record<Workspace, { icon: string; info: string }> = {
  story: { icon: 'book', info: 'Logline, beats, outline and timeline: the shape of the story before the script' },
  characters: { icon: 'users', info: 'A page for each character: looks, wants, flaws, backstory, voice, arc' },
  script: { icon: 'doc', info: 'Write it as a story, as dialogue only, or as a formatted screenplay' },
  board: { icon: 'grid', info: 'Storyboard: draw each shot of a scene as a frame' },
  sets: { icon: 'pin', info: 'Places you shoot: floor plans, photos, and which scenes happen there' },
  shots: { icon: 'camera', info: 'Shot list: size, angle, lens and movement for every shot, grouped by camera setup' },
  schedule: { icon: 'clock', info: 'Shoot days by date, and scenes grouped by act, episode or set' },
  look: { icon: 'palette', info: 'Mood board: reference images and the colour palette of the film' },
  treatment: { icon: 'film', info: 'Pitch deck: how you will make the film, to show producers or clients' },
  review: { icon: 'comment', info: 'Send a link, collect notes and approvals on the script and board' },
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function SaveBadge() {
  const save = useStore((s) => s.save);
  return (
    <span className="row muted hide-sm" style={{ gap: 6, fontSize: 13.5 }} title="Stored on this computer first; syncs when connected">
      <Icon name={save === 'offline' ? 'offline' : 'cloud'} size={17} />
      {save === 'saving' ? 'Saving' : save === 'offline' ? 'Offline · saved here' : 'Saved'}
    </span>
  );
}

function ShareDialog({ p, onClose }: { p: Project; onClose: () => void }) {
  const [pw, setPw] = useState(false);
  const [expiry, setExpiry] = useState('7 days');
  const [watermark, setWatermark] = useState(true);
  const [shared, setSharedState] = useState<boolean | null>(syncEnabled ? null : true);
  const url = `${location.origin}/r/${p.id}`;
  useEffect(() => { if (syncEnabled) isShared(p.id).then(setSharedState).catch(() => setSharedState(false)); }, [p.id]);
  const toggleShared = async (on: boolean) => {
    setSharedState(on);
    try { await setShared(p.id, on); toast(on ? 'Anyone with the link can now review' : 'Link turned off. It no longer opens.'); }
    catch { setSharedState(!on); toast('Could not change sharing. Check your connection.'); }
  };
  return (
    <div className="scrim" onMouseDown={onClose}>
      <div className="dialog" style={{ width: 520 }} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Share">
        <div style={{ padding: '20px 22px 6px' }}>
          <div className="serif" style={{ fontSize: 26 }}>Share {p.title}</div>
          <p className="ink2" style={{ margin: '6px 0 0' }}>One link for script, board and treatment. Clients review without an account.</p>
        </div>
        <div style={{ padding: '14px 22px' }} className="col">
          <div className="row" style={{ gap: 8 }}>
            <input className="input" readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Review link" />
            <button className="btn primary" onClick={() => { navigator.clipboard?.writeText(url); toast('Review link copied'); }}><Icon name="link" size={16} />Copy</button>
          </div>
          <div className="col" style={{ gap: 12, marginTop: 18 }}>
            {syncEnabled && <label className="row"><span className="grow"><b>Anyone with the link can review</b><div className="muted" style={{ fontSize: 13 }}>They can read, leave notes and approve. They can't edit.</div></span><Toggle on={!!shared} onChange={toggleShared} label="Link sharing" /></label>}
            <label className="row"><span className="grow">Require a password</span><Toggle on={pw} onChange={setPw} label="Password" /></label>
            <label className="row"><span className="grow">Watermark with the viewer's name</span><Toggle on={watermark} onChange={setWatermark} label="Watermark" /></label>
            <label className="row"><span className="grow">Link expires after</span>
              <select className="select" style={{ width: 140 }} value={expiry} onChange={(e) => setExpiry(e.target.value)}>
                {['24 hours', '7 days', '30 days', 'Never'].map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
          </div>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 16 }}>
            {syncEnabled ? 'Password, watermark and expiry are not enforced yet; turning the link off works now.' : 'Without an account set up, review links open on this computer only.'}
          </p>
        </div>
        <div className="row" style={{ padding: '12px 22px', borderTop: '1px solid var(--line)', justifyContent: 'flex-end' }}>
          <Link className="btn" to={`/r/${p.id}`} target="_blank"><Icon name="eye" size={16} />Open as client</Link>
          <button className="btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

export function ProjectShell() {
  const { id, ws = 'story', sub } = useParams();
  const p = useStore((s) => (id ? s.projects[id] : undefined));
  const order = useStore((s) => s.order);
  const projects = useStore((s) => s.projects);
  const { update, undo, redo, theme, setTheme } = useStore.getState();
  const nav = useNavigate();
  const space = useSpace(ws);
  const [cmd, setCmd] = useState(false);
  const [share, setShare] = useState(false);

  useHotkey('mod+k', (e) => { e.preventDefault(); setCmd((x) => !x); });
  useHotkey('mod+z', (e) => { if (!id) return; e.preventDefault(); undo(id); }, [id]);
  useHotkey('mod+shift+z', (e) => { if (!id) return; e.preventDefault(); redo(id); }, [id]);
  useHotkey('mod+y', (e) => { if (!id) return; e.preventDefault(); redo(id); }, [id]);

  const commands = useMemo<Command[]>(() => {
    if (!p) return [];
    const out: Command[] = [];
    WORKSPACES.forEach((w, i) => out.push({ id: `ws-${w}`, group: 'Go to', label: cap(w), hint: `Alt+${i + 1}`, icon: WS_INFO[w].icon, run: () => nav(`/p/${p.id}/${w}`) }));
    scenesOf(p.script).forEach((s) => out.push({ id: `sc-${s.id}`, group: 'Scenes', label: `${s.number}  ${s.heading}`, icon: 'doc', run: () => nav(`/p/${p.id}/script?scene=${s.id}`) }));
    p.script.filter((l) => l.type === 'dialogue' || l.type === 'action').forEach((l) => out.push({ id: `ln-${l.id}`, group: 'Lines', label: l.text.slice(0, 90), icon: 'text', run: () => nav(`/p/${p.id}/script?line=${l.id}`) }));
    p.frames.forEach((f) => out.push({ id: `fr-${f.id}`, group: 'Frames', label: `${f.code}  ${f.caption}`, icon: 'grid', run: () => nav(`/p/${p.id}/board/${f.id}`) }));
    order.filter((x) => x !== p.id).forEach((x) => out.push({ id: `pj-${x}`, group: 'Projects', label: projects[x].title, icon: 'folder', run: () => nav(`/p/${x}`) }));
    out.push(
      { id: 'a-fountain', group: 'Actions', label: 'Export Fountain', icon: 'download', run: () => exportFountain(p) },
      { id: 'a-fdx', group: 'Actions', label: 'Export Final Draft (FDX)', icon: 'download', run: () => exportFDX(p) },
      { id: 'a-pdf', group: 'Actions', label: 'Print or save script as PDF', icon: 'print', run: () => nav(`/p/${p.id}/script?print=1`) },
      { id: 'a-import', group: 'Actions', label: 'Import FDX or Fountain into this project', icon: 'upload', run: async () => {
        const f = await pickFile('.fountain,.fdx,.txt,.spmd');
        if (!f) return;
        const { lines } = parseScriptFile(f.name, f.text);
        if (!lines.length) return toast('No script elements found in that file');
        update(p.id, (x) => ({ ...x, script: lines }));
        toast(`Imported ${lines.length} elements from ${f.name}`);
      } },
      { id: 'a-share', group: 'Actions', label: 'Share review link', icon: 'share', run: () => setShare(true) },
      { id: 'a-theme', group: 'Actions', label: `Theme: ${theme === 'auto' ? 'switch to Paper everywhere' : theme === 'paper' ? 'switch to Screening Room everywhere' : 'use workspace defaults'}`, icon: space === 'paper' ? 'moon' : 'sun', run: () => setTheme(theme === 'auto' ? 'paper' : theme === 'paper' ? 'screening' : 'auto') },
      { id: 'a-home', group: 'Actions', label: 'All projects', icon: 'home', run: () => nav('/app') },
    );
    return out;
  }, [p, order, projects, nav, theme, space, update, setTheme]);

  // Alt+1…9 jump between workspaces (the list is constant, so the hook count is stable)
  WORKSPACES.slice(0, 9).forEach((w, i) => useHotkey(`alt+${i + 1}`, () => p && nav(`/p/${p.id}/${w}`), [p?.id]));

  if (!p) return <Navigate to="/app" replace />;
  if (!WORKSPACES.includes(ws as Workspace)) return <Navigate to={`/p/${p.id}`} replace />;

  const others = p.members.filter((m) => m !== me().initials);
  return (
    <div className="col" style={{ height: '100%' }}>
      <header className="topbar no-print">
        <Link to="/app" aria-label="All projects"><Mark /></Link>
        <Dropdown
          trigger={(t) => (
            <button className="row btn ghost" onClick={t} style={{ fontSize: 16, padding: '0 8px', gap: 6 }}>
              <span style={{ fontWeight: 600 }}>{p.title}</span><span className="muted hide-sm">· {cap(p.kind)}</span><Icon name="chev-down" size={16} />
            </button>
          )}
        >
          {(close) => (
            <>
              {order.map((x) => (
                <button key={x} className={x === p.id ? 'on' : ''} onClick={() => { close(); nav(`/p/${x}`); }}>
                  <span className="grow">{projects[x].title}</span><span className="muted" style={{ fontSize: 12 }}>{cap(projects[x].kind)}</span>
                </button>
              ))}
              <hr className="hr" style={{ margin: 4 }} />
              <button onClick={() => { close(); nav('/app'); }}><Icon name="home" size={16} />All projects</button>
            </>
          )}
        </Dropdown>
        <nav className="tabs" style={{ marginLeft: 12 }}>
          {WORKSPACES.map((w) => <NavLink key={w} title={WS_INFO[w].info} to={`/p/${p.id}/${w}`} className={({ isActive }) => (isActive || ws === w ? 'active' : '')}>{cap(w)}</NavLink>)}
        </nav>
        <span className="sp" />
        <SaveBadge />
        <button className="search hide-sm" onClick={() => setCmd(true)} aria-label="Search and commands">
          <Icon name="search" size={17} /><span style={{ flex: 1, textAlign: 'left' }}>Search</span><span className="kbd">Ctrl K</span>
        </button>
        {others.length > 0 && <span className="hide-sm"><Avatars ids={others} /></span>}
        <HelpButton />
        <button className="btn primary" data-tour="share" onClick={() => setShare(true)}><Icon name="share" size={17} />Share</button>
        <Dropdown align="right" trigger={(t) => <button onClick={t} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer' }} aria-label="Account"><Avatar id={me().initials} /></button>}>
          {(close) => (
            <>
              <div className="label" style={{ padding: '8px 10px 4px' }}>Theme</div>
              {(['auto', 'paper', 'screening'] as const).map((t) => (
                <button key={t} className={theme === t ? 'on' : ''} onClick={() => { setTheme(t); close(); }}>
                  {theme === t ? <Icon name="check" size={16} /> : <span style={{ width: 16 }} />}
                  {t === 'auto' ? 'Workspace default' : t === 'paper' ? 'Paper (light)' : 'Screening Room (dark)'}
                </button>
              ))}
              <hr className="hr" style={{ margin: 4 }} />
              <button onClick={() => { update(p.id, (x) => ({ ...x, ai: !x.ai })); close(); toast(p.ai ? 'Assists turned off for this project' : 'Clerical assists on: breakdown, continuity, timing'); }}>
                <span style={{ width: 16 }} />Assists for this project: {p.ai ? 'on' : 'off'}
              </button>
              <button onClick={() => { close(); nav('/system'); }}><span style={{ width: 16 }} />Design system</button>
              {syncEnabled && <><hr className="hr" style={{ margin: 4 }} /><div className="muted" style={{ padding: '4px 10px', fontSize: 12.5 }}>{me().email}</div><button onClick={() => { close(); useAuth.getState().signOut(); }}><span style={{ width: 16 }} />Sign out</button></>}
            </>
          )}
        </Dropdown>
      </header>

      {ws === 'story' && <Story p={p} />}
      {ws === 'script' && <Script p={p} />}
      {ws === 'board' && <Board p={p} frameId={sub} />}
      {ws === 'shots' && <Shots p={p} />}
      {ws === 'look' && <Look p={p} />}
      {ws === 'treatment' && <Treatment p={p} />}
      {ws === 'review' && <ReviewWorkspace p={p} />}
      {ws === 'characters' && <Characters p={p} />}
      {ws === 'sets' && <Sets p={p} />}
      {ws === 'schedule' && <Schedule p={p} />}

      <CommandBar open={cmd} onClose={() => setCmd(false)} commands={commands} />
      {share && <ShareDialog p={p} onClose={() => setShare(false)} />}
    </div>
  );
}

export function StatusBar({ children, right }: { children?: React.ReactNode; right?: React.ReactNode }) {
  const save = useStore((s) => s.save);
  return (
    <footer className="statusbar no-print">
      <span className="row" style={{ gap: 6 }}><Icon name={save === 'offline' ? 'offline' : 'cloud'} size={15} />{save === 'offline' ? 'Offline · saved on this computer' : 'Saved · offline ready'}</span>
      {children}
      <span className="sp" />
      {right}
    </footer>
  );
}
