import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { characterScenes, scenesOf, uid } from '../core/model';
import { CHARACTER_FIELDS, type Character, type Project } from '../core/types';
import { initialsOf, titleCase, unlistedSpeakers } from '../core/world';
import { useStore } from '../store/store';
import { pickImage } from '../ui/io';
import { Empty, Icon, toast } from '../ui/ui';
import { StatusBar } from './ProjectShell';

const ROLES = ['Lead', 'Co-lead', 'Supporting', 'Antagonist', 'Minor', 'Cameo'];
const TRAIT_IDEAS = ['Stubborn', 'Gentle', 'Funny', 'Secretive', 'Loyal', 'Restless', 'Proud', 'Fearless', 'Anxious', 'Warm', 'Cold', 'Curious'];

export function Avatarish({ c, size = 40 }: { c: Character; size?: number }) {
  return c.image
    ? <img src={c.image} alt="" style={{ width: size, height: size, objectFit: 'cover', borderRadius: 2, flex: 'none' }} />
    : <span className="chip" style={{ width: size, height: size, justifyContent: 'center', background: 'var(--sunk)', flex: 'none', fontSize: size * 0.36, padding: 0 }}>{c.short}</span>;
}

export function Characters({ p }: { p: Project }) {
  const update = useStore((s) => s.update);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [trait, setTrait] = useState('');
  const sel = p.characters.find((c) => c.id === params.get('c')) ?? p.characters[0];
  const matrix = useMemo(() => characterScenes(p), [p]);
  const scenes = scenesOf(p.script);
  const unlisted = unlistedSpeakers(p);

  const set = (id: string, patch: Partial<Character>, key = 'x') => update(p.id, (x) => ({ ...x, characters: x.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)) }), { coalesce: `char:${id}:${key}` });
  const add = (name = 'New character') => {
    const c: Character = { id: uid('ch'), name, short: initialsOf(name), desc: '', traits: [], profile: {} };
    update(p.id, (x) => ({ ...x, characters: [...x.characters, c] }));
    setParams({ c: c.id });
    return c;
  };
  const importSpeakers = () => {
    const fresh = unlisted.map((n) => ({ id: uid('ch'), name: titleCase(n), short: initialsOf(n), desc: '', traits: [], profile: {} }));
    update(p.id, (x) => ({ ...x, characters: [...x.characters, ...fresh] }));
    toast(`${fresh.length} character${fresh.length > 1 ? 's' : ''} added from the script`);
  };
  const lines = (c: Character) => p.script.filter((l, i) => l.type === 'dialogue' && p.script.slice(0, i).reverse().find((x) => x.type === 'character')?.text.replace(/\s*\(.*\)$/, '').trim().toUpperCase() === c.name.toUpperCase()).length;

  return (
    <>
      <div className="ws">
        <aside className="side" data-tour="char-list" style={{ width: 320, padding: '18px 14px' }}>
          <div className="row" style={{ padding: '0 8px 12px' }}>
            <span className="label grow" style={{ margin: 0 }}>Characters · {p.characters.length}</span>
            <button className="btn sm" onClick={() => add()}><Icon name="plus" size={15} />Add</button>
          </div>
          {p.characters.map((c) => (
            <button key={c.id} className="row btn ghost" style={{ width: '100%', height: 'auto', padding: '10px 8px', justifyContent: 'flex-start', gap: 12, background: sel?.id === c.id ? 'var(--sunk)' : undefined, textAlign: 'left' }} onClick={() => setParams({ c: c.id })}>
              <Avatarish c={c} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 600 }}>{c.name || 'Unnamed'}</span>
                <span className="muted" style={{ display: 'block', fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[c.role, c.age, c.desc].filter(Boolean).join(' · ') || 'No details yet'}</span>
              </span>
              <span className="muted" style={{ fontSize: 12.5 }}>{matrix.get(c.id)?.size ?? 0} sc</span>
            </button>
          ))}
          {unlisted.length > 0 && (
            <div className="panel" style={{ padding: '12px 14px', marginTop: 16, background: 'var(--bg)' }}>
              <div style={{ fontWeight: 500 }}>In the script, not listed</div>
              <div className="muted" style={{ fontSize: 13, margin: '4px 0 10px' }}>{unlisted.map(titleCase).join(', ')}</div>
              <button className="btn sm" onClick={importSpeakers}><Icon name="plus" size={14} />Add {unlisted.length === 1 ? 'them' : `all ${unlisted.length}`}</button>
            </div>
          )}
        </aside>
        <div className="main" style={{ padding: '30px 44px' }}>
          {!sel ? (
            <Empty title="No characters yet"><p>Give each person a page: who they are, what they want, what they're hiding, how they talk.</p><button className="btn primary" onClick={() => add()}><Icon name="plus" size={16} />Add a character</button></Empty>
          ) : (
            <div data-tour="char-profile" style={{ maxWidth: 980 }}>
              <div className="row" style={{ alignItems: 'flex-start', gap: 28, flexWrap: 'wrap' }}>
                <div style={{ width: 200 }}>
                  <button onClick={async () => { const img = await pickImage(); if (img) set(sel.id, { image: img }); }} style={{ width: 200, height: 250, border: '1px dashed var(--line)', background: 'var(--sunk)', cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center', overflow: 'hidden', borderRadius: 4 }} aria-label="Upload photo">
                    {sel.image ? <img src={sel.image} alt={sel.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span className="muted col" style={{ alignItems: 'center', gap: 6 }}><Icon name="image" size={26} />Photo or casting ref</span>}
                  </button>
                  {sel.image && <button className="btn ghost sm" style={{ marginTop: 6 }} onClick={() => set(sel.id, { image: undefined })}><Icon name="x" size={14} />Remove photo</button>}
                </div>
                <div className="grow" style={{ minWidth: 320 }}>
                  <input className="serif" value={sel.name} onChange={(e) => set(sel.id, { name: e.target.value, short: initialsOf(e.target.value || '?') }, 'name')} placeholder="Name"
                    style={{ fontSize: 52, border: 0, background: 'none', width: '100%', padding: 0, outline: 'none', color: 'var(--ink)' }} aria-label="Name" />
                  <input value={sel.desc} onChange={(e) => set(sel.id, { desc: e.target.value }, 'desc')} placeholder="One line: who they are"
                    className="ink2" style={{ fontSize: 19, border: 0, background: 'none', width: '100%', padding: 0, outline: 'none', marginTop: 4 }} aria-label="Who they are" />
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginTop: 22 }}>
                    <label><div className="muted" style={{ fontSize: 13 }}>Age</div><input className="input" value={sel.age ?? ''} onChange={(e) => set(sel.id, { age: e.target.value }, 'age')} placeholder="40s" /></label>
                    <label><div className="muted" style={{ fontSize: 13 }}>Role in the story</div>
                      <select className="select" value={sel.role ?? ''} onChange={(e) => set(sel.id, { role: e.target.value })}><option value="">—</option>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
                    </label>
                    <label><div className="muted" style={{ fontSize: 13 }}>Played by</div><input className="input" value={sel.castAs ?? ''} onChange={(e) => set(sel.id, { castAs: e.target.value }, 'cast')} placeholder="Not cast yet" /></label>
                  </div>
                  <div className="label">Traits</div>
                  <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                    {(sel.traits ?? []).map((t) => <span key={t} className="chip dark">{t}<button onClick={() => set(sel.id, { traits: (sel.traits ?? []).filter((x) => x !== t) })} aria-label={`Remove ${t}`} style={{ border: 0, background: 'none', color: 'inherit', cursor: 'pointer', padding: 0, display: 'flex' }}><Icon name="x" size={12} /></button></span>)}
                    <input className="input" style={{ width: 160, height: 30 }} value={trait} placeholder="Add a trait…" onChange={(e) => setTrait(e.target.value)} onKeyDown={(e) => {
                      if (e.key === 'Enter' && trait.trim()) { set(sel.id, { traits: [...new Set([...(sel.traits ?? []), titleCase(trait.trim())])] }); setTrait(''); }
                    }} aria-label="Add trait" />
                  </div>
                  <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {TRAIT_IDEAS.filter((t) => !(sel.traits ?? []).includes(t)).slice(0, 8).map((t) => <button key={t} className="chip" style={{ cursor: 'pointer', opacity: 0.75 }} onClick={() => set(sel.id, { traits: [...(sel.traits ?? []), t] })}>+ {t}</button>)}
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 16, marginTop: 34 }}>
                {CHARACTER_FIELDS.map(([k, label]) => (
                  <label key={k} className="panel" style={{ padding: '14px 16px', display: 'block' }}>
                    <div className="label" style={{ margin: '0 0 6px' }}>{label}</div>
                    <textarea value={sel.profile?.[k] ?? ''} onChange={(e) => set(sel.id, { profile: { ...(sel.profile ?? {}), [k]: e.target.value } }, k)} rows={4}
                      className="serif" style={{ width: '100%', border: 0, background: 'none', resize: 'vertical', fontSize: 17, lineHeight: 1.45, outline: 'none', padding: 0, color: 'var(--ink)' }} placeholder="…" />
                  </label>
                ))}
              </div>

              <div className="label" style={{ marginTop: 34 }}>In {matrix.get(sel.id)?.size ?? 0} scenes · {lines(sel)} lines of dialogue</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                {scenes.filter((s) => matrix.get(sel.id)?.has(s.id)).map((s) => (
                  <button key={s.id} className="chip" style={{ cursor: 'pointer' }} onClick={() => nav(`/p/${p.id}/script?scene=${s.id}`)} title={s.heading}>{s.number} · {s.heading.replace(/^(INT|EXT|EST|INT\.?\/EXT|I\/E)[. ]+/i, '').slice(0, 34)}</button>
                ))}
                {!matrix.get(sel.id)?.size && <span className="muted">Not in the script yet. Use the name in a character cue or an action line and it shows up here.</span>}
              </div>
              <div className="row" style={{ marginTop: 40 }}>
                <span className="sp" />
                <button className="btn ghost sm" style={{ color: 'var(--error)' }} onClick={() => { update(p.id, (x) => ({ ...x, characters: x.characters.filter((c) => c.id !== sel.id) })); setParams({}); toast(`${sel.name} removed. Ctrl+Z brings them back.`); }}><Icon name="trash" size={15} />Remove character</button>
              </div>
            </div>
          )}
        </div>
      </div>
      <StatusBar><span>{p.characters.length} characters</span></StatusBar>
    </>
  );
}
