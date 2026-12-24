// Guided tour and help. The tour walks through every part of Mise in the order you'd use it:
// each step can open a page, then spotlights the control it talks about. The help panel
// ("?" button or the ? key) explains every part, project type, writing format and shortcut.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { me } from '../sync/supabase';
import { Icon } from './ui';

// ---------------------------------------------------------------------------
// Steps

type WS = 'home' | 'story' | 'characters' | 'script' | 'board' | 'sets' | 'shots' | 'schedule' | 'look' | 'treatment' | 'review' | 'any';
export interface Step {
  ws: WS;
  /** CSS selector to spotlight. Missing or not found: the card sits in the middle. */
  target?: string;
  title: string;
  body: string;
  /** A short "try it" line. */
  tip?: string;
}

export const STEPS: Step[] = [
  { ws: 'home', title: 'Welcome to Mise', body: 'Mise is one place for a film from first idea to shoot day: story, characters, script, storyboard, sets, shots, schedule and pitch. Everything is linked by scene, so a change in one place shows up everywhere it matters.', tip: 'Use the arrow keys or the buttons below. Esc ends the tour at any time.' },
  { ws: 'home', target: '[data-tour="new-project"]', title: 'Start a project', body: 'Pick what you are making (feature, short, series, ad film, music video, documentary) and how you want to start writing. The type only changes the starting setup; you can use every feature in any project.' },
  { ws: 'home', target: '[data-tour="import"]', title: 'Bring a script in', body: 'Already wrote something in Final Draft or another app? Import a .fdx or .fountain file and it becomes scenes you can board, plan and schedule.' },
  { ws: 'home', target: '[data-tour="waiting"]', title: 'Waiting on you', body: 'Notes from collaborators and reviewers, approvals, and storyboard frames whose script lines changed, across all your projects.' },
  { ws: 'home', target: '[data-tour="search"]', title: 'Find anything', body: 'Search every project, scene and line of dialogue, and run commands, from anywhere.', tip: 'Press Ctrl+K (Cmd+K on a Mac).' },

  { ws: 'story', target: '.tabs', title: 'The parts of a project', body: 'Left to right is roughly the order you work in: shape the story, build the characters, write, then see it (board, sets, shots), plan it (schedule), and pitch it (look, treatment, review). Jump around freely.', tip: 'Alt+1 to Alt+9 jump between them.' },
  { ws: 'story', target: '[data-tour="logline"]', title: 'Story: logline and theme', body: 'The one-sentence version of your film (who wants what, and what stands in the way), and what it is really about. Short, but it keeps every later decision honest.' },
  { ws: 'story', target: '[data-tour="beats"]', title: 'Beats', body: 'Beats are the turning points of the plot, laid out by act. Pick a structure (Save the Cat, three acts, Hero\'s Journey…) to get empty cards, or add your own. Drag cards between acts; link each to the scenes that play it.' },
  { ws: 'story', target: '[data-tour="story-views"]', title: 'Board, outline, timeline', body: 'The same story three ways. Outline lists every scene in order: drag to reorder and the script follows. Timeline shows the length of each act and scene.' },
  { ws: 'story', target: '[data-tour="story-tabs"]', title: 'Who is in which scene', body: 'Characters shows a grid of every character against every scene, read straight from the script. Places lists every location. Notes is a scratch pad for research.' },

  { ws: 'characters', target: '[data-tour="char-list"]', title: 'Characters', body: 'Everyone in the film. Names used in the script but not listed yet appear below, ready to add in one click.' },
  { ws: 'characters', target: '[data-tour="char-profile"]', title: 'A page for each character', body: 'Look, personality, what they want, what they need, their flaw, backstory, how they talk and how they change. Add a photo or casting reference, traits, and who plays them. The scenes they appear in are listed at the bottom.' },

  { ws: 'script', target: '[data-tour="formats"]', title: 'Write it your way', body: 'Story: tell each scene in plain prose. Dialogue: just who says what. Screenplay: proper industry pages. Split page: the Indian format with pictures left and words right. A/V: the two-column script for ads. All five are the same scenes underneath, so switching never loses anything.' },
  { ws: 'script', target: '.sheet, [data-tour="writer"]', title: 'Typing a screenplay', body: 'Just type. Enter moves to the next sensible element (action → character → dialogue), Tab changes the element, Ctrl+1 to Ctrl+6 sets it directly. Write a name in capitals and press Enter for a character cue; names autocomplete.', tip: 'Pages break exactly like a printed screenplay: about a minute per page.' },
  { ws: 'script', target: '[data-tour="cues"]', title: 'Music, sequences and camera', body: 'For each scene, add background music, songs, dance, fight or stunt sequences, big camera moves, sound and VFX. Describe them and tie them to the line where they start. They show up in the schedule so the right crew is there on the day.' },

  { ws: 'board', target: '[data-tour="board-grid"]', title: 'Storyboard', body: 'Each card is one shot of the scene: a drawing plus shot size, angle, lens, movement and length. Double-click a frame to draw it with pencil, brush, shapes and stand-in figures, or trace over a photo.' },
  { ws: 'board', target: '.flag-badge', title: 'When the script changes', body: 'Every frame remembers which lines it shows. Change one of those lines and the frame is flagged Script changed, so a board never silently drifts from the script. Review the change, then redraw or mark it reviewed.' },
  { ws: 'board', target: '[data-tour="animatic"]', title: 'Animatic', body: 'Play the frames in order at their lengths to feel the rhythm of the scene before you shoot it.' },

  { ws: 'sets', target: '[data-tour="drawpad"]', title: 'Sets and floor plans', body: 'Draw the house (or jetty, or street) from above: walls snap to the grid; place doors, windows, beds, tables, stairs, cameras and actors; label each room. Keep recce photos beside it. Every scene whose heading names this place is listed.', tip: 'Scene headings like INT. MEERA\'S HOUSE - KITCHEN - NIGHT find the set "Meera\'s House".' },

  { ws: 'shots', target: '[data-tour="shots"]', title: 'Shot list', body: 'The storyboard as a list, grouped by setup (one camera position, so you shoot those shots together). Change size, angle, lens or movement inline. Coverage warnings point at lines no shot covers. Below, a top-down blocking plan shows where cameras and actors stand.' },

  { ws: 'schedule', target: '[data-tour="schedule-views"]', title: 'Schedule', body: 'Shoot days: give each day a date and call time and drag scenes onto it; page counts, cast, sets and sequences add up per day. By act, by episode (for a series) and by set show the same scenes grouped another way.', tip: 'Plan by set groups scenes that share a location, about five pages a day, as a first draft.' },

  { ws: 'look', target: '.main', title: 'Look', body: 'A mood board for how the film should feel: reference photos for light, colour, places, wardrobe and lenses. Click an image to pull its colours into the film\'s palette, and link references to scenes and frames.' },
  { ws: 'treatment', target: '.main', title: 'Treatment', body: 'A treatment is a short illustrated pitch: why this film, how it will look and feel, and how you will make it. You show it to producers, or to an agency to win an ad. Build pages from your own frames, references, palette and script, then present it or print to PDF.' },
  { ws: 'review', target: '.main', title: 'Review', body: 'Send rounds to collaborators or clients. They open a link (no account needed), read the script, flip through the board, pin notes on frames and approve a round. Every note and approval is recorded here.' },
  { ws: 'review', target: '[data-tour="share"]', title: 'Share', body: 'Turn on the review link and copy it. Reviewers can read, comment and approve; they can\'t edit.' },
  { ws: 'any', target: '[data-tour="help"]', title: 'Help is always here', body: 'Click ? (or press the ? key) any time for this tour, a tour of just the page you are on, and a guide to every part, project type, writing format and shortcut.', tip: 'That\'s it. Happy writing.' },
];

// ---------------------------------------------------------------------------
// State

interface GuideState {
  steps: Step[];
  index: number;
  projectId: string | null;
  helpOpen: boolean;
  welcome: boolean;
  start: (steps: Step[], projectId: string | null) => void;
  go: (i: number) => void;
  stop: () => void;
  setHelp: (v: boolean) => void;
  setWelcome: (v: boolean) => void;
}
export const useGuide = create<GuideState>((set) => ({
  steps: [], index: 0, projectId: null, helpOpen: false, welcome: false,
  start: (steps, projectId) => set({ steps, index: 0, projectId, helpOpen: false, welcome: false }),
  go: (index) => set({ index }),
  stop: () => set({ steps: [], index: 0 }),
  setHelp: (helpOpen) => set({ helpOpen }),
  setWelcome: (welcome) => set({ welcome }),
}));

const seenKey = () => `mise:tour-seen:${me().id}`;
export const tourSeen = () => !!localStorage.getItem(seenKey());
export const markTourSeen = () => localStorage.setItem(seenKey(), '1');

/** The project to tour: the open one, else a sample, else the most recent. */
function tourProject(current: string | null): string | null {
  const { projects, order } = useStore.getState();
  if (current && projects[current]) return current;
  return order.find((id) => id.startsWith('low-tide')) ?? order.find((id) => projects[id].kind !== 'commercial') ?? order[0] ?? null;
}

export function startFullTour(current: string | null) {
  markTourSeen();
  // a new account has nothing to tour: add the sample film first (it can be deleted afterwards)
  if (!useStore.getState().order.length) useStore.getState().addSamples();
  const pid = tourProject(current);
  useGuide.getState().start(pid ? STEPS : STEPS.filter((s) => s.ws === 'home' || s.ws === 'any'), pid);
}
export function startPageTour(ws: string, current: string | null) {
  const steps = STEPS.filter((s) => s.ws === ws);
  if (steps.length) useGuide.getState().start(steps, current);
}

// ---------------------------------------------------------------------------
// Tour overlay

const routeFor = (ws: WS, pid: string | null) => (ws === 'home' ? '/app' : ws === 'any' || !pid ? null : `/p/${pid}/${ws}`);

export function Tour() {
  const { steps, index, projectId, go, stop } = useGuide();
  const nav = useNavigate();
  const loc = useLocation();
  const [rect, setRect] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const [cardSize, setCardSize] = useState({ w: 380, h: 220 });
  const step = steps[index];

  // open the step's page
  useEffect(() => {
    if (!step) return;
    const to = routeFor(step.ws, projectId);
    if (to && !loc.pathname.startsWith(to)) nav(to);
  }, [step, projectId, nav, loc.pathname]);

  // find and follow the target (it may render a moment after navigation)
  useEffect(() => {
    if (!step) return;
    setRect(null);
    let raf = 0;
    let scrolled = false;
    const t0 = performance.now();
    const tick = () => {
      const el = step.target ? [...document.querySelectorAll<HTMLElement>(step.target)].find((e) => e.offsetParent !== null || e.getClientRects().length) : null;
      if (el) {
        if (!scrolled) { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); scrolled = true; }
        const r = el.getBoundingClientRect();
        setRect((old) => (old && Math.abs(old.x - r.x) < 0.5 && Math.abs(old.y - r.y) < 0.5 && Math.abs(old.width - r.width) < 0.5 && Math.abs(old.height - r.height) < 0.5 ? old : r));
      } else if (performance.now() - t0 > 1500) setRect(null);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step]);

  useLayoutEffect(() => {
    if (card.current) setCardSize({ w: card.current.offsetWidth, h: card.current.offsetHeight });
  }, [step, rect]);

  useEffect(() => {
    if (!step) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); stop(); }
      if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); if (index < steps.length - 1) go(index + 1); else stop(); }
      if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); go(index - 1); }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [step, index, steps.length, go, stop]);

  if (!step) return null;

  // spotlight: a big shadow around the target; card below, above, beside or centred
  const pad = 6;
  const vw = window.innerWidth, vh = window.innerHeight;
  const big = rect && rect.width * rect.height > vw * vh * 0.45; // large areas: highlight but keep the card in a corner
  let pos: React.CSSProperties = { left: (vw - cardSize.w) / 2, top: (vh - cardSize.h) / 2 };
  if (rect && big) pos = { right: 24, bottom: 24 };
  else if (rect) {
    const below = rect.bottom + pad + 12, above = rect.top - pad - 12 - cardSize.h;
    const left = Math.min(Math.max(16, rect.left + rect.width / 2 - cardSize.w / 2), vw - cardSize.w - 16);
    if (below + cardSize.h < vh - 16) pos = { left, top: below };
    else if (above > 16) pos = { left, top: above };
    else if (rect.right + 12 + cardSize.w < vw - 16) pos = { left: rect.right + 12 + pad, top: Math.min(Math.max(16, rect.top), vh - cardSize.h - 16) };
    else pos = { left: Math.max(16, rect.left - 12 - pad - cardSize.w), top: Math.min(Math.max(16, rect.top), vh - cardSize.h - 16) };
  }
  const last = index === steps.length - 1;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={`Tour: ${step.title}`}>
      <div className="tour-block" onClick={(e) => e.stopPropagation()} />
      {rect ? (
        <div className="tour-spot" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
      ) : <div className="tour-dim" />}
      <div ref={card} className="tour-card" style={pos}>
        <div className="row" style={{ gap: 8 }}>
          <span className="label grow" style={{ margin: 0 }}>{index + 1} of {steps.length}</span>
          <button className="btn ghost sm icon" onClick={stop} aria-label="End tour"><Icon name="x" size={15} /></button>
        </div>
        <div className="serif" style={{ fontSize: 26, lineHeight: 1.15, margin: '6px 0 8px' }}>{step.title}</div>
        <p className="ink2" style={{ margin: 0, lineHeight: 1.55, fontSize: 15 }}>{step.body}</p>
        {step.tip && <p className="row" style={{ gap: 8, margin: '12px 0 0', fontSize: 14, alignItems: 'flex-start' }}><Icon name="flag" size={14} style={{ color: 'var(--velvet)', marginTop: 3, flex: 'none' }} /><span>{step.tip}</span></p>}
        <div className="tour-dots" aria-hidden>{steps.map((_, i) => <span key={i} className={i === index ? 'on' : i < index ? 'done' : ''} />)}</div>
        <div className="row" style={{ gap: 8, marginTop: 14 }}>
          <button className="btn ghost sm" onClick={stop}>Skip tour</button>
          <span className="sp" />
          {index > 0 && <button className="btn sm" onClick={() => go(index - 1)}><Icon name="chev-left" size={14} />Back</button>}
          <button className="btn primary sm" autoFocus onClick={() => (last ? stop() : go(index + 1))}>{last ? 'Finish' : 'Next'}{!last && <Icon name="chev-right" size={14} />}</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Help panel

const PARTS: [string, string, string, string][] = [
  ['story', 'book', 'Story', 'Logline, theme, beats by act, an outline you can drag, a timeline, and who appears in which scene.'],
  ['characters', 'users', 'Characters', 'A profile per character: looks, personality, wants, needs, flaw, backstory, voice, arc, relationships, photo.'],
  ['script', 'doc', 'Script', 'The writing, five ways: Story, Dialogue, Screenplay, Split page, A/V. Plus music and sequence cues per scene.'],
  ['board', 'grid', 'Board', 'The storyboard: a drawing for each shot, flagged when its script line changes. Play it as an animatic.'],
  ['sets', 'pin', 'Sets', 'Locations: floor plans with walls, doors, furniture and cameras; photos; every scene shot there.'],
  ['shots', 'camera', 'Shots', 'The shot list by camera setup: size, angle, lens, movement. Coverage warnings and a blocking plan.'],
  ['schedule', 'clock', 'Schedule', 'Shoot days with dates and call times. Scenes by act, by episode or by set. CSV export.'],
  ['look', 'palette', 'Look', 'Mood board of reference images and the colour palette of the film.'],
  ['treatment', 'film', 'Treatment', 'A pitch deck: how you will make the film, built from your frames and references. Present or print.'],
  ['review', 'comment', 'Review', 'Rounds of notes and approvals from a share link. Reviewers need no account.'],
];
const KINDS: [string, string][] = [
  ['Feature', 'A full-length film. Starts with beats and characters; scenes in a screenplay.'],
  ['Short', 'A short film. Same tools as a feature, smaller.'],
  ['Series', 'Episodes. Put each scene in an episode and see the schedule by episode.'],
  ['Commercial', 'An ad film. Opens on the A/V script with 30, 15 and 6 second versions, then board, treatment and client review.'],
  ['Music video', 'Usually treatment and storyboard first, with the song as a music cue.'],
  ['Documentary', 'Outline the story, write narration and interview lines as dialogue, plan shoot days by location.'],
];
const FORMATS: [string, string][] = [
  ['Story', 'Prose, scene by scene, like a short story. Best for getting the idea down.'],
  ['Dialogue', 'Only who says what, line by line. Enter adds the next line for the other person.'],
  ['Screenplay', 'Industry format on real pages (one page ≈ one minute). Exports to PDF, Final Draft and Fountain.'],
  ['Split page', 'Indian production format: visuals on the left, dialogue on the right, with Malayalam and other scripts.'],
  ['A/V', 'Two columns, video and audio, with timings for each cut of an ad.'],
];
const KEYS: [string, string][] = [
  ['Ctrl+K', 'Search and commands'], ['?', 'Help'], ['Alt+1…9', 'Switch part'], ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo'],
  ['Enter', 'Next screenplay element'], ['Tab', 'Change element'], ['Ctrl+1…6', 'Scene, action, character, parenthetical, dialogue, transition'],
  ['P B E L R O A', 'Drawing tools in a frame'], ['[ ]', 'Brush size'],
];

export function HelpPanel() {
  const { helpOpen, setHelp } = useGuide();
  const loc = useLocation();
  const nav = useNavigate();
  const m = loc.pathname.match(/^\/p\/([^/]+)\/?([^/?]*)/);
  const pid = m?.[1] ?? null;
  const ws = m ? m[2] || 'story' : loc.pathname.startsWith('/app') ? 'home' : null;
  const [tab, setTab] = useState<'parts' | 'kinds' | 'formats' | 'keys'>('parts');
  useEffect(() => {
    if (!helpOpen) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setHelp(false); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [helpOpen, setHelp]);
  if (!helpOpen) return null;
  const page = PARTS.find((x) => x[0] === ws);
  const hasPageTour = ws && STEPS.some((s) => s.ws === ws);

  return (
    <div className="scrim" onMouseDown={() => setHelp(false)}>
      <aside className="help-panel" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Help">
        <div className="row"><span className="serif grow" style={{ fontSize: 30 }}>Help</span><button className="btn ghost icon" onClick={() => setHelp(false)} aria-label="Close help"><Icon name="x" /></button></div>
        <div className="col" style={{ gap: 8, marginTop: 14 }}>
          <button className="help-action" onClick={() => startFullTour(pid)}>
            <Icon name="play" size={18} /><span><b>Take the tour</b><span className="muted">Every feature, step by step · about 3 minutes</span></span>
          </button>
          {hasPageTour && (
            <button className="help-action" onClick={() => startPageTour(ws!, pid)}>
              <Icon name="eye" size={18} /><span><b>Tour this page{page ? `: ${page[2]}` : ''}</b><span className="muted">Just the controls on this screen</span></span>
            </button>
          )}
        </div>
        <div className="seg" style={{ marginTop: 22 }} role="tablist">
          {([['parts', 'Parts'], ['kinds', 'Project types'], ['formats', 'Writing formats'], ['keys', 'Shortcuts']] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
        <div style={{ marginTop: 14 }}>
          {tab === 'parts' && PARTS.map(([id, icon, name, d]) => (
            <button key={id} className="help-row" onClick={() => { if (pid) { nav(`/p/${pid}/${id}`); setHelp(false); } }} disabled={!pid} style={{ cursor: pid ? 'pointer' : 'default', background: id === ws ? 'var(--tint)' : undefined }}>
              <Icon name={icon} size={18} style={{ color: 'var(--velvet)', marginTop: 2 }} /><span><b>{name}</b><span className="ink2">{d}</span></span>
            </button>
          ))}
          {tab === 'kinds' && KINDS.map(([n, d]) => <div key={n} className="help-row"><span><b>{n}</b><span className="ink2">{d}</span></span></div>)}
          {tab === 'formats' && FORMATS.map(([n, d]) => <div key={n} className="help-row"><span><b>{n}</b><span className="ink2">{d}</span></span></div>)}
          {tab === 'keys' && KEYS.map(([k, d]) => <div key={k} className="row" style={{ padding: '9px 0', borderBottom: '1px solid var(--line)', gap: 12 }}><span className="kbd" style={{ minWidth: 120, justifyContent: 'center' }}>{k}</span><span className="ink2">{d}</span></div>)}
        </div>
        {tab === 'parts' && !pid && <p className="muted" style={{ fontSize: 13 }}>Open a project to jump straight to a part.</p>}
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// First visit, the ? button, and the ? key

export function WelcomePrompt() {
  const { welcome, setWelcome } = useGuide();
  if (!welcome) return null;
  const later = () => { markTourSeen(); setWelcome(false); };
  return (
    <div className="scrim" onMouseDown={later}>
      <div className="dialog" style={{ width: 520 }} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Welcome">
        <div style={{ padding: '28px 30px 10px' }}>
          <div className="serif" style={{ fontSize: 34, lineHeight: 1.1 }}>Welcome{me().first ? `, ${me().first}` : ''}.</div>
          <p className="ink2" style={{ fontSize: 16, lineHeight: 1.55 }}>Want a quick tour? It walks through every part of Mise (story, characters, writing, storyboard, sets, shots, schedule and pitch) using a sample film, in about three minutes.</p>
          <p className="muted" style={{ fontSize: 13.5 }}>{useStore.getState().order.length ? '' : 'It adds a sample film and ad to your projects; delete them whenever you like. '}You can take the tour again any time from the ? button.</p>
        </div>
        <div className="row" style={{ padding: '12px 30px 24px', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn ghost" onClick={later}>Not now</button>
          <button className="btn primary" autoFocus onClick={() => startFullTour(null)}><Icon name="play" size={15} />Take the tour</button>
        </div>
      </div>
    </div>
  );
}

export function HelpButton() {
  return (
    <button className="btn ghost icon" data-tour="help" onClick={() => useGuide.getState().setHelp(true)} aria-label="Help and tour" title="Help and tour (?)">
      <span style={{ width: 22, height: 22, borderRadius: '50%', border: '1.5px solid currentColor', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13 }}>?</span>
    </button>
  );
}

/** Opens help on "?" when not typing; offers the tour on the first visit. */
export function useGuideKeys() {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== '?' || e.ctrlKey || e.metaKey || t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (useGuide.getState().steps.length) return;
      e.preventDefault();
      useGuide.getState().setHelp(!useGuide.getState().helpOpen);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
}
