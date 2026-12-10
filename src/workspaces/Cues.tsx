// Music, songs, dance, fights, stunts, camera moves, sound and VFX for a scene.
import { scenesOf } from '../core/model';
import { CUE_KINDS, type Cue, type CueKind, type Project } from '../core/types';
import { metaOf, newCue, withMeta } from '../core/world';
import { useStore } from '../store/store';
import { Dropdown, Icon } from '../ui/ui';

export const CUE_ICON: Record<CueKind, string> = { music: 'music', song: 'mic', dance: 'figure', fight: 'flag', stunt: 'figure', camera: 'camera', sound: 'mic', vfx: 'sparkle' };
export const cueLabel = (k: CueKind) => CUE_KINDS.find(([x]) => x === k)?.[1] ?? k;
const HINT: Record<CueKind, string> = {
  music: 'Mood, instruments, where it starts and stops',
  song: 'Song, singer, which verse plays here',
  dance: 'Style, dancers, beats of the choreography',
  fight: 'Who fights, the moves in order, how it ends',
  stunt: 'What happens, safety, doubles needed',
  camera: 'The move: crane up, long take, whip pan…',
  sound: 'What we hear: rain, engine, silence',
  vfx: 'What gets added or removed in post',
};

export function CueChips({ cues }: { cues: Cue[] }) {
  return <>{cues.map((c) => <span key={c.id} className="chip" title={c.desc}><Icon name={CUE_ICON[c.kind]} size={13} />{c.title || cueLabel(c.kind)}</span>)}</>;
}

export function SceneCues({ p, sceneId, wide }: { p: Project; sceneId: string; wide?: boolean }) {
  const update = useStore((s) => s.update);
  const cues = metaOf(p, sceneId).cues ?? [];
  const scene = scenesOf(p.script).find((s) => s.id === sceneId);
  const setCues = (fn: (c: Cue[]) => Cue[], key = 'x') => update(p.id, (x) => withMeta(x, sceneId, (m) => ({ ...m, cues: fn(m.cues ?? []) })), { coalesce: `cue:${sceneId}:${key}` });
  const patch = (id: string, c: Partial<Cue>, key: string) => setCues((cs) => cs.map((x) => (x.id === id ? { ...x, ...c } : x)), `${id}:${key}`);
  const lineOptions = scene?.lines.filter((l) => l.text.trim() && (l.type === 'dialogue' || l.type === 'action')) ?? [];

  return (
    <div className="col" style={{ gap: 10 }}>
      {cues.map((c) => (
        <div key={c.id} className="panel" style={{ padding: '10px 12px' }}>
          <div className="row" style={{ gap: 8 }}>
            <Icon name={CUE_ICON[c.kind]} size={16} style={{ color: 'var(--velvet)' }} />
            <select className="select" style={{ width: wide ? 170 : 140, height: 30 }} value={c.kind} onChange={(e) => patch(c.id, { kind: e.target.value as CueKind }, 'kind')} aria-label="Cue type">
              {CUE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <input className="input grow" style={{ height: 30 }} value={c.title} placeholder="Name it" onChange={(e) => patch(c.id, { title: e.target.value }, 'title')} aria-label="Cue name" />
            <button className="btn ghost sm icon" onClick={() => setCues((cs) => cs.filter((x) => x.id !== c.id))} aria-label="Remove cue"><Icon name="x" size={14} /></button>
          </div>
          <textarea className="input" rows={wide ? 3 : 2} style={{ marginTop: 8 }} value={c.desc} placeholder={HINT[c.kind]} onChange={(e) => patch(c.id, { desc: e.target.value }, 'desc')} aria-label="Cue description" />
          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <select className="select grow" style={{ height: 30, fontSize: 13 }} value={c.lineId ?? ''} onChange={(e) => patch(c.id, { lineId: e.target.value || undefined }, 'line')} aria-label="Starts at line">
              <option value="">Whole scene</option>
              {lineOptions.map((l) => <option key={l.id} value={l.id}>From: {l.text.slice(0, 50)}</option>)}
            </select>
            <input className="input" style={{ width: 90, height: 30, fontSize: 13 }} value={c.length ?? ''} placeholder="Length" onChange={(e) => patch(c.id, { length: e.target.value }, 'len')} aria-label="Length" />
          </div>
        </div>
      ))}
      <Dropdown trigger={(t) => <button className="btn sm" onClick={t} style={{ alignSelf: 'flex-start' }}><Icon name="plus" size={14} />Add music, sequence or camera move</button>}>
        {(close) => CUE_KINDS.map(([k, l]) => <button key={k} onClick={() => { close(); setCues((cs) => [...cs, newCue(k)]); }}><Icon name={CUE_ICON[k]} size={15} />{l}</button>)}
      </Dropdown>
    </div>
  );
}
