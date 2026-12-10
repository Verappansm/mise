import { describe, expect, it } from 'vitest';
import { buildSeed } from './seed';
import { scenesOf } from './model';
import { addScene, appendToScene, castOfScenes, parseHeading, placeOfScene, unknownLocations, unlistedSpeakers } from './world';
import { mergeReview } from '../store/store';

const lowTide = () => buildSeed(Date.now()).find((p) => p.id === 'low-tide')!;

describe('scenes and sets', () => {
  it('parses headings', () => {
    expect(parseHeading('INT. FERRY - WHEELHOUSE - NIGHT')).toEqual({ ie: 'INT', place: 'FERRY', time: 'NIGHT' });
    expect(parseHeading("EXT. MEERA'S HOUSE - DAY").place).toBe("MEERA'S HOUSE");
    expect(parseHeading('INT./EXT. CAR - DAY').ie).toBe('INT./EXT');
  });
  it('matches scenes to sets by location name', () => {
    const p = lowTide();
    const s14 = scenesOf(p.script).find((s) => s.number === '14')!;
    const s15 = scenesOf(p.script).find((s) => s.number === '15')!;
    expect(placeOfScene(p, s14.heading)?.name).toBe('Vypin Jetty');
    expect(placeOfScene(p, s15.heading)?.name).toBe('Ferry');
    expect(unknownLocations(p)).not.toContain('VYPIN JETTY');
  });
  it('lists cast per scene and speakers missing from the character list', () => {
    const p = lowTide();
    const s14 = scenesOf(p.script).find((s) => s.number === '14')!;
    expect(castOfScenes(p).get(s14.id)).toEqual(expect.arrayContaining(['Meera', 'Anu', 'Joseph']));
    const extra = { ...p, characters: p.characters.filter((c) => c.name !== 'Joseph') };
    expect(unlistedSpeakers(extra)).toContain('JOSEPH');
  });
  it('appends lines inside a scene and adds new scenes at the end', () => {
    const p = lowTide();
    const s1 = scenesOf(p.script)[0];
    const next = appendToScene(p.script, s1.id, [{ id: 'x', type: 'action', text: 'New line' }]);
    expect(scenesOf(next)[0].lines.at(-1)?.id).toBe('x');
    const { script, id } = addScene(p.script, 'EXT. BEACH - DAWN');
    expect(scenesOf(script).at(-1)?.id).toBe(id);
    expect(scenesOf(script).at(-1)?.number).toBe(String(scenesOf(p.script).length + 1));
  });
});

describe('review merge', () => {
  it('keeps local edits and adds reviewer notes and decisions', () => {
    const p = buildSeed(Date.now()).find((x) => x.id === 'ondu-first-light')!;
    const ours = { ...p, title: 'Edited here' };
    const note = { id: 'n1', target: { kind: 'board' as const, id: 'board' }, author: 'Client', authorId: 'CL', text: 'Love it', at: 1 };
    const theirs = { ...p, comments: [...p.comments, note], rounds: p.rounds.map((r, i, a) => (i === a.length - 1 ? { ...r, status: 'approved' as const } : r)) };
    const m = mergeReview(ours, theirs);
    expect(m.title).toBe('Edited here');
    expect(m.comments.some((c) => c.id === 'n1')).toBe(true);
    expect(m.rounds.at(-1)?.status).toBe('approved');
    expect(mergeReview(ours, ours)).toBe(ours);
  });
});
