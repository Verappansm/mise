// Links between scenes and the things around them: sets, acts, episodes, shoot days, cues.
// All of these are looked up from IDs or the scene heading; nothing is copied.
import { characterScenes, scenesOf, uid, type SceneView } from './model';
import { eighths, paginate } from './pagination';
import type { Cue, ID, Place, Project, SceneMeta, ScriptLine } from './types';

const PREFIX = /^(INT\.?\/EXT|I\/E|INT|EXT|EST)[. ]+/i;

/** "INT. MEERA'S HOUSE - KITCHEN - NIGHT" → { ie: 'INT', place: "MEERA'S HOUSE", time: 'NIGHT' } */
export function parseHeading(h: string): { ie: string; place: string; time: string } {
  const ie = (h.match(PREFIX)?.[1] ?? '').toUpperCase();
  const rest = h.replace(PREFIX, '').trim();
  const parts = rest.split(/\s+-\s+/);
  const time = parts.length > 1 ? parts[parts.length - 1].trim() : '';
  return { ie, place: (parts[0] ?? '').trim(), time };
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9ഀ-ൿ ]/g, '').replace(/\s+/g, ' ').trim();

/** The set a scene happens in: the first place whose name appears in the heading's location. */
export function placeOfScene(p: Project, heading: string): Place | undefined {
  const loc = norm(parseHeading(heading).place);
  if (!loc) return undefined;
  const sets = p.places.filter((x) => x.id !== '__notes' && x.name.trim());
  return sets.find((x) => norm(x.name) === loc) ?? sets.filter((x) => loc.startsWith(norm(x.name))).sort((a, b) => b.name.length - a.name.length)[0];
}

export function scenesAtPlace(p: Project, place: Place): SceneView[] {
  return scenesOf(p.script).filter((s) => placeOfScene(p, s.heading)?.id === place.id);
}

/** Locations named in headings that have no set yet. */
export function unknownLocations(p: Project): string[] {
  const out = new Map<string, string>();
  scenesOf(p.script).forEach((s) => {
    const loc = parseHeading(s.heading).place;
    if (loc && !placeOfScene(p, s.heading) && !out.has(norm(loc))) out.set(norm(loc), loc);
  });
  return [...out.values()];
}

export const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase()).replace(/'S\b/g, "'s");

export const metaOf = (p: Project, sceneId: ID): SceneMeta => p.sceneMeta?.[sceneId] ?? {};
export const withMeta = (p: Project, sceneId: ID, fn: (m: SceneMeta) => SceneMeta): Project => ({
  ...p, sceneMeta: { ...(p.sceneMeta ?? {}), [sceneId]: fn(metaOf(p, sceneId)) },
});
export const newCue = (kind: Cue['kind'] = 'music'): Cue => ({ id: uid('cue'), kind, title: '', desc: '' });

/** Act of a scene: explicit choice first, then the act of a beat that links it. */
export function actOfScene(p: Project, sceneId: ID): number | undefined {
  const m = metaOf(p, sceneId).act;
  if (m !== undefined && m < p.acts.length) return m;
  return p.beats.find((b) => b.sceneIds.includes(sceneId))?.act;
}

/** Page length in eighths for every scene, from the real page engine. */
export function sceneEighths(p: Project): Map<ID, number> {
  const { sceneLines } = paginate(p.script);
  const out = new Map<ID, number>();
  scenesOf(p.script).forEach((s) => out.set(s.id, Math.max(1, eighths(sceneLines.get(s.id) ?? 1))));
  return out;
}

/** Cast in each scene: listed characters plus any cue names not yet listed. */
export function castOfScenes(p: Project): Map<ID, string[]> {
  const byChar = characterScenes(p);
  const out = new Map<ID, string[]>();
  scenesOf(p.script).forEach((s) => {
    const names = p.characters.filter((c) => byChar.get(c.id)?.has(s.id)).map((c) => c.name);
    s.lines.filter((l) => l.type === 'character').forEach((l) => {
      const n = titleCase(l.text.replace(/\s*\(.*\)$/, '').trim());
      if (n && !names.some((x) => x.toUpperCase() === n.toUpperCase())) names.push(n);
    });
    out.set(s.id, names);
  });
  return out;
}

/** Character cue names used in the script that are not in the character list yet. */
export function unlistedSpeakers(p: Project): string[] {
  const known = new Set(p.characters.map((c) => c.name.toUpperCase()));
  const out = new Set<string>();
  p.script.forEach((l) => {
    if (l.type !== 'character') return;
    const n = l.text.replace(/\s*\(.*\)$/, '').trim().toUpperCase();
    if (n && !known.has(n)) out.add(n);
  });
  return [...out];
}

export function initialsOf(name: string): string {
  const w = name.trim().split(/\s+/);
  return (w.length > 1 ? w[0][0] + w[1][0] : name.slice(0, 2)).toUpperCase().replace(/^(.)(.)$/, (_m, a, b) => a + b.toLowerCase());
}

/** Insert lines at the end of a scene (before the next heading). */
export function appendToScene(script: ScriptLine[], sceneId: ID, lines: ScriptLine[]): ScriptLine[] {
  const i = script.findIndex((l) => l.id === sceneId);
  if (i < 0) return [...script, ...lines];
  let j = i + 1;
  while (j < script.length && script[j].type !== 'scene') j++;
  return [...script.slice(0, j), ...lines, ...script.slice(j)];
}

/** Add a new scene at the end of the script, numbered after the last one. */
export function addScene(script: ScriptLine[], heading = 'INT. '): { script: ScriptLine[]; id: ID } {
  const n = script.filter((l) => l.type === 'scene').length + 1;
  const id = uid('sc');
  return { id, script: [...script, { id, type: 'scene', text: heading, sceneNumber: String(n) }, { id: uid('ln'), type: 'action', text: '' }] };
}
