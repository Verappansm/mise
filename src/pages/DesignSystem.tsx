import { useState } from 'react';
import { Link } from 'react-router-dom';
import { REVISION_ORDER } from '../core/types';
import { useStore } from '../store/store';
import { useSpace } from '../ui/theme';
import { Icon, Mark, RevSwatch, Seg, Toggle, Wordmark } from '../ui/ui';

const TOKENS: [string, string, string, string][] = [
  ['Background', '--bg', '#F4F1EA', '#121110'], ['Surface', '--surface', '#FBF9F4', '#1B1A18'], ['Sunk', '--sunk', '#ECE7DC', '#0C0B0A'], ['Line', '--line', '#DDD6C8', '#312E2A'],
  ['Ink', '--ink', '#1C1A17', '#EDE8DF'], ['Ink 2', '--ink2', '#4A463F', '#C4BDB1'], ['Muted', '--muted', '#6F695F', '#948C80'], ['Velvet', '--velvet', '#8E1B2B', '#E06473'],
  ['Velvet tint', '--tint', '#F3E3E2', '#3A1D21'], ['Error', '--error', '#B23A16', '#F08A5D'], ['Success', '--success', '#3E7A4E', '#7FC08F'],
];
const ICONS = ['book', 'doc', 'grid', 'camera', 'palette', 'film', 'comment', 'pencil', 'brush', 'eraser', 'figure', 'link', 'flag', 'lock', 'branch', 'cloud', 'clock', 'mic', 'music', 'globe'];

export function DesignSystem() {
  const pref = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const space = useSpace('system');
  const [on, setOn] = useState(true);
  const [seg, setSeg] = useState('screenplay');
  const dark = space === 'screening';
  return (
    <div style={{ padding: '56px 5vw 80px', maxWidth: 1500, margin: '0 auto' }}>
      <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 30 }}>
        <div className="grow">
          <div className="label">Mise · Design system · v1 · Dec 2026</div>
          <h1 className="serif" style={{ fontSize: 'clamp(48px, 6vw, 92px)', fontWeight: 400, margin: '10px 0 16px', lineHeight: 1 }}>Paper for words, dark for pictures.</h1>
          <p className="ink2" style={{ fontSize: 20, maxWidth: 820, lineHeight: 1.55 }}>Warm neutrals, one accent, three typefaces. Writing spaces open on Paper; Board, Shots and Look open on Screening Room. Every screen exists in both.</p>
        </div>
        <div className="col" style={{ alignItems: 'flex-end', gap: 12 }}>
          <Wordmark size={34} />
          <span className="muted" style={{ fontSize: 14 }}>mise · from mise-en-scène</span>
          <Seg value={pref === 'auto' ? 'paper' : pref} onChange={(v) => setTheme(v)} options={[{ value: 'paper', label: 'Paper' }, { value: 'screening', label: 'Screening Room' }]} />
          <Link to="/app" className="btn ghost sm">Back to projects</Link>
        </div>
      </div>
      <hr className="hr" style={{ margin: '36px 0' }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(520px, 1fr))', gap: 60 }}>
        <section>
          <div className="label">Colour</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 14, marginTop: 16 }}>
            {TOKENS.map(([n, v, l, d]) => (
              <div key={n}><div style={{ height: 80, background: `var(${v})`, border: '1px solid var(--line)', borderRadius: 2 }} /><div style={{ fontWeight: 500, marginTop: 8 }}>{n}</div><div className="muted tnum" style={{ fontSize: 13 }}>{dark ? d : l}</div></div>
            ))}
          </div>
          <p className="ink2">Velvet is the only accent: brand, primary action, selection, and “needs you”. Error is always paired with an icon and words.</p>
          <div className="label" style={{ marginTop: 30 }}>Revision pages · industry order</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 16, marginTop: 12 }}>{REVISION_ORDER.map((c) => <span key={c} className="row" style={{ gap: 7 }}><RevSwatch color={c} />{c[0].toUpperCase() + c.slice(1)}</span>)}</div>
          <p className="ink2">Used only on page edges, revision chips and the scene list.</p>
        </section>
        <section>
          <div className="label">Type</div>
          <div className="serif" style={{ fontSize: 58, lineHeight: 1.1, marginTop: 12 }}>Newsreader for titles and prose</div>
          <div className="muted" style={{ fontSize: 13.5 }}>Display 76 / 46 / 34 / 24 · treatment body 15.5 · story cards 15</div>
          <hr className="hr" style={{ margin: '20px 0' }} />
          <div style={{ fontSize: 30, fontWeight: 500 }}>Hanken Grotesk runs the interface</div>
          <div className="ink2" style={{ fontSize: 17 }}>Menus, labels, tables, timecode <b className="tnum">00:00:11:12</b> with tabular figures.</div>
          <div className="muted" style={{ fontSize: 13.5 }}>15 / 13 / 12 / 11 · labels 11 caps +6% tracking</div>
          <hr className="hr" style={{ margin: '20px 0' }} />
          <div className="mono" style={{ fontSize: 22, lineHeight: 1.3 }}>MEERA<br />Then we don't stop.</div>
          <div className="muted" style={{ fontSize: 13.5 }}>Courier Prime 12 pt on the page, as the industry expects</div>
          <hr className="hr" style={{ margin: '20px 0' }} />
          <div className="ml" style={{ fontSize: 30 }}>ഇതാണ് അവസാനത്തെ യാത്ര.</div>
          <div className="muted" style={{ fontSize: 13.5 }}>Noto per script, matched in weight · Malayalam, Hindi, Tamil, Telugu, Kannada, Bengali</div>
        </section>
        <section>
          <div className="label">Components</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
            <button className="btn primary" style={{ height: 42 }}><Icon name="plus" />New project</button>
            <button className="btn" style={{ height: 42 }}>Import FDX</button>
            <button className="btn ghost" style={{ height: 42 }}>Cancel</button>
            <button className="btn primary">Approve</button>
            <button className="btn icon" style={{ background: 'var(--sunk)' }}><Icon name="pencil" /></button>
            <button className="btn ghost icon"><Icon name="comment" /></button>
          </div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
            <span className="chip dark">All 6</span><span className="chip">Commercials</span><span className="chip velvet">3</span>
            <span className="chip velvet"><Icon name="flag" size={14} />Script changed</span><span className="chip success"><Icon name="check" size={14} />Approved</span><span className="chip"><RevSwatch color="blue" />Blue pages</span>
          </div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 14, marginTop: 16 }}>
            <Seg value={seg} onChange={setSeg} options={[{ value: 'screenplay', label: 'Screenplay' }, { value: 'split', label: 'Split page' }, { value: 'av', label: 'A/V' }]} />
            <select className="select" style={{ width: 200 }}><option>Close-up</option></select>
            <Toggle on={on} onChange={setOn} label="Example" />
          </div>
          <div className="row" style={{ gap: 20, marginTop: 20, alignItems: 'flex-start' }}>
            <div className="panel" style={{ width: 300, overflow: 'hidden' }}>
              <div className="scene-item on"><span className="n">14</span><div><div className="h">EXT. VYPIN JETTY - NIGHT</div><div className="row muted" style={{ fontSize: 13, gap: 8 }}>1 2/8 pg <RevSwatch color="blue" /><span className="velvet">2 frames</span></div></div></div>
              <div className="scene-item"><span className="n">15</span><div><div className="h">INT. FERRY - WHEELHOUSE</div><div className="muted" style={{ fontSize: 13 }}>1 pg</div></div></div>
            </div>
          </div>
        </section>
        <section>
          <div className="label">Shape and motion</div>
          <div className="row" style={{ gap: 14, marginTop: 16 }}>
            {[['2 px', 'controls', 2], ['4 px', 'panels, cards', 4], ['1 px lines', 'not shadows', 0]].map(([t, s, r]) => (
              <div key={t as string} className="panel grow" style={{ padding: 18 }}>
                {r ? <div style={{ height: 44, border: '2px solid var(--ink)', borderRadius: r as number }} /> : <div style={{ height: 44, borderTop: '1px solid var(--ink)', marginTop: 22 }} />}
                <div style={{ fontWeight: 500, marginTop: 14 }}>{t}</div><div className="muted" style={{ fontSize: 13 }}>{s}</div>
              </div>
            ))}
          </div>
          <p className="ink2">4-point spacing. No gradients, glass or glow. Shadows only on menus, dialogs and the script page. Motion is a cut, not a bounce: 120 to 180 ms.</p>
          <div className="label" style={{ marginTop: 26 }}>Icons · 20 px grid, 1.5 px line</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 22, marginTop: 14 }}>{ICONS.map((i) => <Icon key={i} name={i} size={22} />)}</div>
          <div className="label" style={{ marginTop: 26 }}>Voice</div>
          <p className="ink2">Crew words: Scene, Setup, Frame, Take, Round. Say what happened (“Script changed under 2 frames”), never “magic”, never sparkles.</p>
          <div className="row" style={{ marginTop: 20, gap: 12 }}><Mark size={40} /><span className="muted">Two corner brackets of a camera frame with a Velvet dot, like a recording light.</span></div>
        </section>
      </div>
    </div>
  );
}
