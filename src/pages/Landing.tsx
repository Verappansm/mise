import { Link } from 'react-router-dom';
import { framesForScene, scenesOf } from '../core/model';
import { useMemo } from 'react';
import { buildSeed } from '../core/seed';
import { useSpace } from '../ui/theme';
import { Icon, Paint, Sketch, Wordmark } from '../ui/ui';
import { Scaled, Slide } from '../workspaces/Treatment';

const FEATURES: [string, string, string][] = [
  ['book', 'Story', 'A logline, a beat board with real structures, an outline you can drag, and a timeline of the whole film.'],
  ['users', 'Characters', 'A page for every character: looks, personality, what they want, what they fear, how they talk, how they change.'],
  ['doc', 'Write your way', 'Tell it as a story, write only the dialogue, or write a properly formatted screenplay. Switch any time.'],
  ['grid', 'Storyboard', 'Draw each shot of a scene, or upload a photo to trace. If a line changes, its frames tell you.'],
  ['pin', 'Sets', 'Draw the floor plan of the house, place doors, furniture and cameras, keep recce photos, see every scene shot there.'],
  ['music', 'Music and sequences', 'Cue background music and songs, and spell out dance, fight and stunt sequences and big camera moves, scene by scene.'],
  ['camera', 'Shots', 'A shot list grouped by camera setup, with lens, angle and movement, and a top-down blocking plan.'],
  ['clock', 'Schedule', 'Put scenes on shoot days, grouped by set. See the script by act, or by episode for a series.'],
  ['palette', 'Look', 'A mood board of references, with the colour palette pulled from your images.'],
  ['film', 'Treatment', 'A pitch deck built from your own frames and references, ready to present or print.'],
  ['comment', 'Review', 'Share a link. People read, leave notes pinned to frames, and approve a version.'],
  ['globe', 'Your languages', 'Malayalam and other Indian scripts mixed line by line, with typing in English letters and the split-page format.'],
];
const STEPS: [string, string, string][] = [
  ['1', 'Sign in and start a project', 'A feature, a short, a series or an ad film. Your work saves as you type and works offline.'],
  ['2', 'Find the story', 'Logline, beats, characters. Write scenes as prose or just the dialogue if a screenplay feels like too much.'],
  ['3', 'See it', 'Storyboard the scenes that matter, draw the sets, add music and the big sequences.'],
  ['4', 'Plan the shoot', 'Shot list, shoot days by date, and a treatment and review link for everyone else.'],
];

export function Landing() {
  useSpace('landing');
  const projects = useMemo(() => Object.fromEntries(buildSeed().map((x) => [x.id, x])), []);
  const lt = projects['low-tide'];
  const ondu = projects['ondu-first-light'];
  const sc14 = lt && scenesOf(lt.script).find((s) => s.number === '14');
  const frames = lt && sc14 ? framesForScene(lt, sc14.id).slice(0, 4) : [];
  const highlight = frames[2];
  const approach = ondu?.treatment.pages.find((p) => p.title === 'Approach');

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100%' }}>
      <header className="row" style={{ padding: '18px 5vw', borderBottom: '1px solid var(--line)', gap: 28 }}>
        <Wordmark size={24} />
        <span className="sp" />
        <nav className="row hide-sm" style={{ gap: 28, fontSize: 15.5 }} aria-label="Site">
          <a href="#features">Features</a><a href="#how">How it works</a><Link to="/system">Design</Link>
        </nav>
        <Link to="/app" className="btn primary" style={{ marginLeft: 24 }}>Start writing</Link>
      </header>

      <section className="row" style={{ padding: '90px 5vw 70px', gap: '5vw', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 520px', paddingTop: 20 }}>
          <div className="label" style={{ color: 'var(--velvet)' }}>Screenplays · Storyboards · Treatments</div>
          <h1 className="serif" style={{ fontSize: 'clamp(52px, 6vw, 96px)', lineHeight: 1, fontWeight: 400, margin: '18px 0 30px', letterSpacing: '-.02em' }}>From page to frame, in one place.</h1>
          <p className="ink2" style={{ fontSize: 21, maxWidth: 600, lineHeight: 1.5 }}>Write the story, build your characters, draw the storyboard, plan the shots and the shoot days, all in one place where every frame knows which line it came from.</p>
          <div className="row" style={{ gap: 14, marginTop: 34 }}>
            <Link to="/app" className="btn primary" style={{ height: 50, padding: '0 24px', fontSize: 16 }}>Start writing</Link>
            <a href="#features" className="btn" style={{ height: 50, padding: '0 22px', fontSize: 16 }}>See what's inside</a>
          </div>
          <p className="muted" style={{ fontSize: 13.5, marginTop: 18 }}>Imports Final Draft and Fountain. Works offline. Your work is never used to train AI.</p>
        </div>
        <div style={{ flex: '1 1 520px', position: 'relative', minHeight: 560 }}>
          <div className="mono" style={{ background: '#fff', color: '#1C1A17', width: '78%', padding: '44px 40px', fontSize: 13.5, lineHeight: 1.35, boxShadow: '0 12px 40px rgba(28,26,23,.14)' }}>
            {sc14 && <>
              <b>{sc14.heading}</b>
              {sc14.lines.slice(0, 13).map((l) => (
                <div key={l.id} style={{ marginTop: l.type === 'dialogue' || l.type === 'parenthetical' ? 0 : 14, paddingLeft: l.type === 'character' ? '14ch' : l.type === 'parenthetical' ? '11ch' : l.type === 'dialogue' ? '7ch' : 0, background: highlight?.covers.includes(l.id) && l.type === 'dialogue' ? '#F3E3E2' : undefined, fontFamily: l.lang === 'ml' ? 'var(--indic)' : undefined }}>
                  {l.type === 'character' ? l.text.toUpperCase() : l.text}
                </div>
              ))}
            </>}
          </div>
          <div className="panel" style={{ position: 'absolute', right: 0, top: 110, width: '50%', padding: 14, boxShadow: 'var(--shadow)' }}>
            <div className="row" style={{ marginBottom: 10, fontSize: 13.5 }}><b className="grow">Sc 14 · Board</b><span className="muted">{lt ? framesForScene(lt, sc14!.id).length : 0} frames</span></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {frames.map((f) => <div key={f.id} className="frame" style={{ outline: f === highlight ? '2px solid var(--velvet)' : undefined, outlineOffset: 2 }}><Sketch strokes={f.strokes} aspect={lt!.aspect} /></div>)}
            </div>
            {highlight && <div className="row velvet" style={{ marginTop: 10, fontSize: 13.5, gap: 6 }}><Icon name="link" size={14} />{highlight.code} covers “{highlight.caption.replace(/^MEERA:\s*/, '')}”</div>}
          </div>
        </div>
      </section>

      <section id="features" style={{ margin: '0 5vw', padding: '20px 0 70px', borderTop: '1px solid var(--line)' }}>
        <div className="label" style={{ marginTop: 40 }}>Everything a film needs before the shoot</div>
        <h2 className="serif" style={{ fontSize: 52, fontWeight: 400, lineHeight: 1.05, margin: '14px 0 36px', maxWidth: 900 }}>Start with an idea. Leave with a script, a storyboard and a schedule.</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', borderTop: '1px solid var(--line)', borderLeft: '1px solid var(--line)' }}>
          {FEATURES.map(([icon, t, d]) => (
            <div key={t} style={{ padding: '28px 26px 30px', borderRight: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
              <Icon name={icon} size={22} style={{ color: 'var(--velvet)' }} />
              <div className="serif" style={{ fontSize: 27, margin: '18px 0 10px' }}>{t}</div>
              <p className="ink2" style={{ margin: 0, lineHeight: 1.6 }}>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="row" style={{ padding: '40px 5vw 90px', gap: '5vw', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 380px', maxWidth: 560 }}>
          <div className="label">How it works</div>
          <h2 className="serif" style={{ fontSize: 46, fontWeight: 400, lineHeight: 1.05, margin: '16px 0 26px' }}>Write the way you think. It all stays linked.</h2>
          {STEPS.map(([n, t, d]) => (
            <div key={n} className="row" style={{ alignItems: 'flex-start', gap: 18, marginTop: 22 }}>
              <span className="serif velvet" style={{ fontSize: 30, width: 30, lineHeight: 1 }}>{n}</span>
              <div><div style={{ fontWeight: 600, fontSize: 17 }}>{t}</div><p className="ink2" style={{ margin: '4px 0 0', lineHeight: 1.6 }}>{d}</p></div>
            </div>
          ))}
        </div>
        <div style={{ flex: '1 1 560px', background: 'var(--sunk)', padding: 40 }}>
          {ondu && approach ? <div style={{ boxShadow: '0 12px 30px rgba(28,26,23,.18)' }}><Scaled><Slide p={ondu} page={approach} index={ondu.treatment.pages.indexOf(approach)} /></Scaled></div> : <Paint id="kitchen-dark" style={{ aspectRatio: '16/9' }} />}
          <p className="muted" style={{ fontSize: 13.5, marginTop: 14 }}>A treatment page, built from the project's own frames and references.</p>
        </div>
      </section>

      <section className="row" style={{ margin: '0 5vw', padding: '60px 0', borderTop: '1px solid var(--line)', flexWrap: 'wrap', gap: 20 }}>
        <h2 className="serif grow" style={{ fontSize: 48, fontWeight: 400, margin: 0 }}>Start your next film on a clean page.</h2>
        <Link to="/app" className="btn primary" style={{ height: 50, padding: '0 26px', fontSize: 16 }}>Start writing</Link>
      </section>
      <footer className="row" style={{ margin: '0 5vw', padding: '28px 0 40px', borderTop: '1px solid var(--line)', gap: 26, flexWrap: 'wrap' }}>
        <Wordmark size={20} /><span className="muted grow" style={{ fontSize: 14 }}>Made for people who make films.</span>
        
      </footer>
    </div>
  );
}
