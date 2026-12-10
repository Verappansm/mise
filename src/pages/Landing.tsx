import { Link } from 'react-router-dom';
import { framesForScene, scenesOf } from '../core/model';
import { useStore } from '../store/store';
import { useSpace } from '../ui/theme';
import { Icon, Paint, Sketch, Wordmark } from '../ui/ui';
import { Scaled, Slide } from '../workspaces/Treatment';

export function Landing() {
  useSpace('landing');
  const projects = useStore((s) => s.projects);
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
          <a href="#product">Product</a><a href="#directors">For directors</a><a href="#principles">For writers</a><a href="#pricing">Pricing</a><Link to="/system">Design system</Link>
        </nav>
        <Link to="/app" style={{ fontWeight: 500, marginLeft: 24 }}>Sign in</Link>
        <Link to="/app" className="btn primary">Start free</Link>
      </header>

      <section className="row" style={{ padding: '90px 5vw 70px', gap: '5vw', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 520px', paddingTop: 20 }}>
          <div className="label" style={{ color: 'var(--velvet)' }}>Screenplays · Storyboards · Treatments</div>
          <h1 className="serif" style={{ fontSize: 'clamp(52px, 6vw, 96px)', lineHeight: 1, fontWeight: 400, margin: '18px 0 30px', letterSpacing: '-.02em' }}>From page to frame, in one place.</h1>
          <p className="ink2" style={{ fontSize: 21, maxWidth: 600, lineHeight: 1.5 }}>Write the story, break it into shots, board it and pitch it, in one studio where every frame knows which line it came from.</p>
          <div className="row" style={{ gap: 14, marginTop: 34 }}>
            <Link to="/app" className="btn primary" style={{ height: 50, padding: '0 24px', fontSize: 16 }}>Start free</Link>
            <Link to="/p/low-tide/script" className="btn" style={{ height: 50, padding: '0 22px', fontSize: 16 }}><Icon name="play" size={15} />Open the demo project</Link>
          </div>
          <p className="muted" style={{ fontSize: 13.5, marginTop: 18 }}>Free for two projects. Imports Final Draft and Fountain. Works offline.</p>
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

      <section id="product" style={{ margin: '0 5vw', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
        {[['book', 'Story', 'Beat boards with real structures, characters and places, each card tied to its scenes.'], ['doc', 'Script', 'Exact screenplay pages, A/V scripts with cutdowns, and the Indian split page. FDX and Fountain in and out.'], ['grid', 'Board', 'Draw, upload or block out frames. When a line changes, the frames that use it tell you.'], ['film', 'Treatment', 'Pitch decks built from your own board and references, shared as a link you can track.']].map(([icon, t, d], i) => (
          <div key={t} style={{ padding: '32px 30px 36px', borderLeft: i ? '1px solid var(--line)' : undefined }}>
            <Icon name={icon} size={22} style={{ color: 'var(--velvet)' }} />
            <div className="serif" style={{ fontSize: 30, margin: '22px 0 12px' }}>{t}</div>
            <p className="ink2" style={{ margin: 0, lineHeight: 1.6 }}>{d}</p>
          </div>
        ))}
      </section>

      <section id="directors" className="row" style={{ padding: '100px 5vw', gap: '5vw', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 380px', maxWidth: 520 }}>
          <div className="label">For ad directors</div>
          <h2 className="serif" style={{ fontSize: 52, fontWeight: 400, lineHeight: 1.05, margin: '16px 0 26px' }}>Win the pitch without rebuilding the deck.</h2>
          <p className="ink2" style={{ fontSize: 17.5, lineHeight: 1.6 }}>Your treatment pulls frames, references and timing straight from the project. Change the board and the deck follows. Send one link: the client reads the script, flips the board and approves the round, no account needed.</p>
          {['30, 15 and 6-second cuts from one A/V script', 'See which page of your treatment the agency read, and for how long', 'Approvals recorded against the exact version'].map((t) => (
            <div key={t} className="row" style={{ alignItems: 'flex-start', gap: 14, marginTop: 16, fontSize: 16.5 }}><Icon name="check" size={17} style={{ color: 'var(--velvet)', marginTop: 3 }} />{t}</div>
          ))}
        </div>
        <div style={{ flex: '1 1 560px', background: 'var(--sunk)', padding: 40 }}>
          {ondu && approach ? <div style={{ boxShadow: '0 12px 30px rgba(28,26,23,.18)' }}><Scaled><Slide p={ondu} page={approach} index={ondu.treatment.pages.indexOf(approach)} /></Scaled></div> : <Paint id="kitchen-dark" style={{ aspectRatio: '16/9' }} />}
        </div>
      </section>

      <section id="principles" style={{ margin: '0 5vw', padding: '40px 0 70px', borderTop: '1px solid var(--line)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 40 }}>
        {[['Exact pages', 'Industry formatting, revision colours and locked pages. PDF, FDX and Fountain round-trip.'], ['Works offline', "Every project is kept on your computer first and syncs when you're back."], ['Your languages', 'Malayalam, Hindi, Tamil and more, mixed line by line, with type-as-you-hear input.'], ['AI that never writes for you', 'Breakdowns, timing and continuity checks. Your words and drawings stay yours, and we never train on them.']].map(([t, d]) => (
          <div key={t}><div style={{ fontWeight: 600, fontSize: 17, marginBottom: 10 }}>{t}</div><p className="ink2" style={{ margin: 0, lineHeight: 1.6 }}>{d}</p></div>
        ))}
      </section>

      <section id="pricing" style={{ margin: '0 5vw', padding: '60px 0', borderTop: '1px solid var(--line)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 18 }}>
          {[['Free', '$0', 'Students, first projects', '2 projects, all formats, PDF export, 1 collaborator'], ['Writer', '$8/mo', 'Screenwriters, billed yearly', 'Unlimited projects, revisions, FDX, offline'], ['Director', '$18/mo', 'Film and ad directors, billed yearly', 'Writer plus Board, Shots, Look, Treatment, cutdowns, Review links'], ['Studio', '$24/seat', 'Production companies and agencies', 'Director plus team workspace, roles, client branding, SSO']].map(([n, pr, who, inc], i) => (
            <div key={n} className="panel" style={{ padding: '24px 24px 28px', borderColor: i === 2 ? 'var(--velvet)' : undefined }}>
              <div style={{ fontWeight: 600 }}>{n}</div>
              <div className="serif" style={{ fontSize: 40, margin: '8px 0 2px' }}>{pr}</div>
              <div className="muted" style={{ fontSize: 13.5 }}>{who}</div>
              <p className="ink2" style={{ lineHeight: 1.55 }}>{inc}</p>
            </div>
          ))}
        </div>
        <p className="muted" style={{ fontSize: 13.5, marginTop: 16 }}>Nothing you write or draw is used to train models. Anything an assist touched carries a marker in the version history, and an owner can turn assists off for a whole project.</p>
      </section>

      <section className="row" style={{ margin: '0 5vw', padding: '60px 0', borderTop: '1px solid var(--line)', flexWrap: 'wrap', gap: 20 }}>
        <h2 className="serif grow" style={{ fontSize: 48, fontWeight: 400, margin: 0 }}>Start your next film on a clean page.</h2>
        <Link to="/app" className="btn primary" style={{ height: 50, padding: '0 26px', fontSize: 16 }}>Start free</Link>
        <a href="#pricing" className="btn" style={{ height: 50, padding: '0 26px', fontSize: 16 }}>See pricing</a>
      </section>
      <footer className="row" style={{ margin: '0 5vw', padding: '28px 0 40px', borderTop: '1px solid var(--line)', gap: 26, flexWrap: 'wrap' }}>
        <Wordmark size={20} /><span className="muted grow" style={{ fontSize: 14 }}>Made for people who make films.</span>
        {['Privacy', 'Terms', 'Security', 'Status', 'Contact'].map((x) => <span key={x} className="muted" style={{ fontSize: 14 }}>{x}</span>)}
      </footer>
    </div>
  );
}
