import type { AVRow, Frame, ID, Project, ScriptLine } from './types';

let counter = 0;
export function uid(prefix = 'id'): ID {
  counter = (counter + 1) % 1e6;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** FNV-1a 32-bit over normalised text. Drives the "Script changed" flag. */
export function hashText(text: string): string {
  const norm = text.replace(/\s+/g, ' ').trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export interface SceneView {
  id: ID;
  number: string;
  heading: string;
  index: number; // position of heading in script
  lines: ScriptLine[]; // elements after the heading, up to the next scene
}

/** Derive scenes from the flat script. Scene IDs are the heading element IDs. */
export function scenesOf(script: ScriptLine[]): SceneView[] {
  const out: SceneView[] = [];
  let n = 0;
  script.forEach((l, i) => {
    if (l.type === 'scene') {
      n++;
      out.push({ id: l.id, number: l.sceneNumber ?? String(n), heading: l.text, index: i, lines: [] });
    } else if (out.length) {
      out[out.length - 1].lines.push(l);
    }
  });
  return out;
}

export function sceneById(p: Project, id: ID) {
  return scenesOf(p.script).find((s) => s.id === id);
}

export function linesByIds(script: ScriptLine[], ids: ID[]): ScriptLine[] {
  const set = new Map(script.map((l) => [l.id, l]));
  return ids.map((id) => set.get(id)).filter((l): l is ScriptLine => !!l);
}

/** The text a frame covers, as it reads now. Character cues are folded in so a
 *  change of speaker also counts as a change. */
export function coveredText(script: ScriptLine[], ids: ID[]): string {
  return linesByIds(script, ids).map((l) => l.text).join('\n');
}

export function frameStatus(p: Project, f: Frame): 'ok' | 'changed' | 'orphan' {
  if (!f.covers.length) return 'ok';
  const lines = linesByIds(p.script, f.covers);
  if (!lines.length) return 'orphan';
  return hashText(coveredText(p.script, f.covers)) === f.coversHash ? 'ok' : 'changed';
}

/** Mark a frame as reviewed against the current script. */
export function stampFrame(script: ScriptLine[], f: Frame): Frame {
  const text = coveredText(script, f.covers);
  return { ...f, coversHash: hashText(text), coversText: text };
}

export function framesForScene(p: Project, sceneId: ID): Frame[] {
  return p.frames.filter((f) => f.sceneId === sceneId).sort((a, b) => a.order - b.order);
}

/** Lines in a scene that need coverage (action and dialogue), and which no frame covers. */
export function coverage(p: Project, sceneId: ID) {
  const scene = sceneById(p, sceneId);
  if (!scene) return { needed: [], uncovered: [], thin: [] as ScriptLine[] };
  const needed = scene.lines.filter((l) => l.type === 'action' || l.type === 'dialogue');
  const frames = framesForScene(p, sceneId);
  const count = new Map<ID, number>();
  frames.forEach((f) => f.covers.forEach((id) => count.set(id, (count.get(id) ?? 0) + 1)));
  const uncovered = needed.filter((l) => !count.get(l.id));
  // dialogue covered only by a wide shot
  const thin = needed.filter((l) => {
    if (l.type !== 'dialogue') return false;
    const fs = frames.filter((f) => f.covers.includes(l.id));
    return fs.length > 0 && fs.every((f) => /^(WS|EWS|Wide)/i.test(f.shotSize));
  });
  return { needed, uncovered, thin };
}

/** Who speaks before a dialogue line. */
export function speakerOf(script: ScriptLine[], lineId: ID): string | undefined {
  const i = script.findIndex((l) => l.id === lineId);
  for (let j = i; j >= 0; j--) {
    if (script[j].type === 'character') return script[j].text.replace(/\s*\(.*\)\s*$/, '');
    if (script[j].type === 'scene' || script[j].type === 'action') return undefined;
  }
  return undefined;
}

/** Character × scene appearances, from character cues and names in action. */
export function characterScenes(p: Project): Map<ID, Set<ID>> {
  const scenes = scenesOf(p.script);
  const out = new Map<ID, Set<ID>>();
  p.characters.forEach((c) => {
    const set = new Set<ID>();
    const re = new RegExp(`\\b${c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    scenes.forEach((s) => {
      if (s.lines.some((l) => (l.type === 'character' && re.test(l.text)) || (l.type === 'action' && re.test(l.text)))) set.add(s.id);
    });
    out.set(c.id, set);
  });
  return out;
}

export function avRuntime(rows: AVRow[], version: string): number {
  return Math.round(rows.reduce((t, r) => t + (r.durations[version] ?? 0), 0) * 10) / 10;
}

/** Version hash of what a reviewer is approving. */
export function boardVersionHash(p: Project): string {
  return hashText(p.frames.map((f) => `${f.id}:${f.duration}:${f.caption}:${f.strokes.length}`).join('|'));
}

export function fmtTimecode(seconds: number, fps = 24): string {
  const total = Math.max(0, seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const f = Math.floor((total - Math.floor(total)) * fps);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(h)}:${p(m)}:${p(s)}:${p(f)}`;
}

export function fmtDur(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function timeAgo(at: number, now = Date.now()): string {
  const d = Math.max(0, now - at) / 1000;
  if (d < 60) return 'now';
  if (d < 3600) return `${Math.floor(d / 60)} min`;
  if (d < 86400) return `${Math.floor(d / 3600)} h`;
  if (d < 172800) return 'Yesterday';
  return new Date(at).toLocaleDateString('en-GB', { weekday: 'short' });
}

/** Move a whole scene (heading and its lines) before another scene. IDs never change. */
export function moveScene(script: import('./types').ScriptLine[], sceneId: ID, beforeSceneId: ID | null): import('./types').ScriptLine[] {
  const scenes = scenesOf(script);
  const from = scenes.find((s) => s.id === sceneId);
  if (!from || sceneId === beforeSceneId) return script;
  const block = script.slice(from.index, from.index + 1 + from.lines.length);
  const rest = [...script.slice(0, from.index), ...script.slice(from.index + 1 + from.lines.length)];
  const at = beforeSceneId ? rest.findIndex((l) => l.id === beforeSceneId) : rest.length;
  return [...rest.slice(0, at < 0 ? rest.length : at), ...block, ...rest.slice(at < 0 ? rest.length : at)];
}
