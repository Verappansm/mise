import { describe, expect, it } from 'vitest';
import { eighths, fmtEighths, paginate, wrap, US_LETTER } from './pagination';
import { parseFDX, parseFountain, toFDX, toFountain } from './fountain';
import { coverage, frameStatus, hashText, scenesOf, stampFrame } from './model';
import { buildSeed } from './seed';
import type { ScriptLine } from './types';

const L = (type: ScriptLine['type'], text: string, id = Math.random().toString(36).slice(2)): ScriptLine => ({ id, type, text });

describe('wrap', () => {
  it('wraps at the width without breaking words', () => {
    const out = wrap('The ferry noses against tyres hung on the jetty wall. A single sodium lamp.', 35);
    expect(out.every((l) => l.length <= 35)).toBe(true);
    expect(out.join(' ')).toBe('The ferry noses against tyres hung on the jetty wall. A single sodium lamp.');
  });
  it('hard-breaks a word longer than the line', () => {
    expect(wrap('x'.repeat(70), 61)).toEqual(['x'.repeat(61), 'x'.repeat(9)]);
  });
});

describe('paginate', () => {
  it('fills 54 lines per page and numbers pages', () => {
    const script: ScriptLine[] = [L('scene', 'INT. ROOM - DAY')];
    for (let i = 0; i < 60; i++) script.push(L('action', `Line ${i}.`));
    const { pages } = paginate(script);
    expect(pages.length).toBeGreaterThan(1);
    pages.forEach((p) => expect(p.lines.length).toBeLessThanOrEqual(US_LETTER.linesPerPage));
    expect(pages.map((p) => p.number)).toEqual(pages.map((_, i) => i + 1));
  });

  it('never leaves a scene heading at the bottom of a page', () => {
    for (let pad = 40; pad < 56; pad++) {
      const script: ScriptLine[] = [L('scene', 'INT. A - DAY')];
      for (let i = 0; i < pad / 2; i++) script.push(L('action', `Beat ${i}.`));
      script.push(L('scene', 'EXT. B - NIGHT', 'B'));
      script.push(L('action', 'Something happens here.'));
      const { pages } = paginate(script);
      pages.forEach((p) => {
        const content = p.lines.filter((l) => l.kind !== 'blank');
        expect(content[content.length - 1].kind).not.toBe('scene');
      });
    }
  });

  it('splits long dialogue with (MORE) and CONT\'D', () => {
    const script: ScriptLine[] = [L('scene', 'INT. A - DAY')];
    for (let i = 0; i < 22; i++) script.push(L('action', `Beat ${i}.`));
    script.push(L('character', 'JOSEPH'));
    script.push(L('dialogue', Array.from({ length: 30 }, (_, i) => `Sentence number ${i} is here.`).join(' ')));
    const { pages } = paginate(script);
    const p1 = pages[0].lines;
    const more = p1.filter((l) => l.kind === 'more');
    expect(more.length).toBe(1);
    expect(p1[p1.length - 1].kind).toBe('more');
    expect(pages[1].lines[0]).toMatchObject({ kind: 'contd', text: "JOSEPH (CONT'D)" });
    // at least two dialogue lines on each side
    expect(p1.filter((l) => l.kind === 'dialogue').length).toBeGreaterThanOrEqual(2);
    expect(pages[1].lines.filter((l) => l.kind === 'dialogue').length).toBeGreaterThanOrEqual(2);
  });

  it('does not strand a character cue at the foot of a page', () => {
    for (let pad = 20; pad < 30; pad++) {
      const script: ScriptLine[] = [L('scene', 'INT. A - DAY')];
      for (let i = 0; i < pad; i++) script.push(L('action', `Beat ${i}.`));
      script.push(L('character', 'MEERA'), L('dialogue', 'Then we do not stop.'));
      const { pages } = paginate(script);
      pages.forEach((p) => {
        const content = p.lines.filter((l) => l.kind !== 'blank');
        expect(['character', 'parenthetical']).not.toContain(content[content.length - 1].kind);
      });
    }
  });

  it('measures scenes in eighths', () => {
    expect(fmtEighths(eighths(54))).toBe('1');
    expect(fmtEighths(eighths(67))).toBe('1 2/8');
    expect(fmtEighths(eighths(2))).toBe('1/8');
  });
});

describe('fountain', () => {
  const src = `Title: Low Tide
Author: Nila Varma

EXT. VYPIN JETTY - NIGHT #14#

The ferry noses against tyres hung on the jetty wall.

ANU
That's him.

MEERA
(eyes on the jetty)
Then we don't stop.

CUT TO:

INT. FERRY - WHEELHOUSE - CONTINUOUS

Joseph fills the doorway.
`;
  it('parses elements, scene numbers and the title page', () => {
    const { title, lines } = parseFountain(src);
    expect(title.title).toBe('Low Tide');
    expect(lines.map((l) => l.type)).toEqual([
      'scene', 'action', 'character', 'dialogue', 'character', 'parenthetical', 'dialogue', 'transition', 'scene', 'action',
    ]);
    expect(lines[0].sceneNumber).toBe('14');
  });
  it('round-trips through export', () => {
    const a = parseFountain(src).lines;
    const b = parseFountain(toFountain(a)).lines;
    expect(b.map((l) => [l.type, l.text, l.sceneNumber])).toEqual(a.map((l) => [l.type, l.text, l.sceneNumber]));
  });
  it('protects all-caps action on export', () => {
    const lines = [L('scene', 'INT. A - DAY'), L('action', 'BANG.'), L('action', 'Silence.')];
    const back = parseFountain(toFountain(lines)).lines;
    expect(back.map((l) => l.type)).toEqual(['scene', 'action', 'action']);
  });
});

describe('fdx', () => {
  it('round-trips types, text and scene numbers', () => {
    const lines = [L('scene', 'EXT. JETTY - NIGHT'), L('action', 'Rope & <tyres>.'), L('character', 'ANU'), L('dialogue', "That's him.")];
    lines[0].sceneNumber = '14A';
    const back = parseFDX(toFDX(lines));
    expect(back.map((l) => [l.type, l.text, l.sceneNumber])).toEqual(lines.map((l) => [l.type, l.text, l.sceneNumber]));
  });
});

describe('scene links', () => {
  it('flags a frame when a covered line changes, and clears on review', () => {
    const p = buildSeed().find((x) => x.title === 'Low Tide')!;
    const f = p.frames.find((x) => x.code === '14C')!;
    expect(frameStatus(p, f)).toBe('ok');
    const lineId = f.covers[f.covers.length - 1];
    const script = p.script.map((l) => (l.id === lineId ? { ...l, text: 'Then we keep going.' } : l));
    const edited = { ...p, script };
    expect(frameStatus(edited, f)).toBe('changed');
    expect(frameStatus(edited, stampFrame(script, f))).toBe('ok');
  });
  it('keeps scene ids stable when scenes are reordered', () => {
    const p = buildSeed().find((x) => x.title === 'Low Tide')!;
    const before = scenesOf(p.script).map((s) => s.id).sort();
    const reversed = [...p.script].reverse();
    expect(scenesOf(reversed).map((s) => s.id).sort()).toEqual(before);
  });
  it('reports coverage for scene 14', () => {
    const p = buildSeed().find((x) => x.title === 'Low Tide')!;
    const sc = scenesOf(p.script).find((s) => s.number === '14')!;
    const c = coverage(p, sc.id);
    expect(c.needed.length).toBeGreaterThan(0);
    expect(hashText(' a  b ')).toBe(hashText('a b'));
  });
});

import { moveScene } from './model';
describe('moveScene', () => {
  it('moves a scene block and keeps ids', () => {
    const s = [L('scene', 'A', 'a'), L('action', 'a1', 'a1'), L('scene', 'B', 'b'), L('action', 'b1', 'b1'), L('scene', 'C', 'c')];
    expect(moveScene(s, 'c', 'a').map((l) => l.id)).toEqual(['c', 'a', 'a1', 'b', 'b1']);
    expect(moveScene(s, 'a', null).map((l) => l.id)).toEqual(['b', 'b1', 'c', 'a', 'a1']);
    expect(moveScene(s, 'a', 'c').map((l) => l.id)).toEqual(['b', 'b1', 'a', 'a1', 'c']);
  });
});
