// Mise page engine: line-based pagination for the US screenplay page.
// Courier 12 pt sets 10 characters per inch and 6 lines per inch, so the page
// is a character grid. The same engine drives on-screen page breaks, the print
// view and (later) the server PDF renderer.
//
// Rules implemented:
//  - element widths and indents from the industry template
//  - blank-line spacing before elements, dropped at the top of a page
//  - a scene heading never ends a page (keeps with 2 lines of what follows)
//  - a character cue or parenthetical never ends a page
//  - dialogue splits across pages with (MORE) / NAME (CONT'D), preferring a
//    sentence end, with at least 2 lines on each side
//  - action splits only with at least 2 lines on each side (widows/orphans)
//  - per-scene length in eighths of a page

import type { ElementType, RevisionColor, ScriptLine } from './types';

export interface PageSpec {
  linesPerPage: number;
  sceneSpaceBefore: number;
}

export const US_LETTER: PageSpec = { linesPerPage: 54, sceneSpaceBefore: 1 };

/** Geometry in characters, measured from the 1.5" left margin. */
export const GEOMETRY: Record<ElementType, { indent: number; width: number; before: number }> = {
  scene: { indent: 0, width: 61, before: 1 },
  action: { indent: 0, width: 61, before: 1 },
  character: { indent: 22, width: 38, before: 1 },
  parenthetical: { indent: 16, width: 25, before: 0 },
  dialogue: { indent: 10, width: 35, before: 0 },
  transition: { indent: 0, width: 61, before: 1 },
};

export type PageLineKind = ElementType | 'blank' | 'more' | 'contd';

export interface PageLine {
  kind: PageLineKind;
  text: string;
  indent: number;
  elementId?: string;
  sceneNumber?: string;
  rev?: RevisionColor;
  /** first line of its element (where the revision mark and scene number go) */
  first?: boolean;
}

export interface Page { number: number; lines: PageLine[] }

export interface PaginationResult {
  pages: Page[];
  /** element id → page number where the element starts */
  pageOf: Map<string, number>;
  /** scene id → number of body lines it occupies */
  sceneLines: Map<string, number>;
}

/** Greedy word wrap at a fixed character width. Long words break hard. */
export function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/ +/).filter((w, i, a) => w.length || (i > 0 && i < a.length - 1));
    if (!words.length || para.trim() === '') { out.push(''); continue; }
    let line = '';
    for (let w of words) {
      while (w.length > width) {
        if (line) { out.push(line); line = ''; }
        out.push(w.slice(0, width));
        w = w.slice(width);
      }
      if (!line) line = w;
      else if (line.length + 1 + w.length <= width) line += ' ' + w;
      else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}

function displayText(l: ScriptLine): string {
  const t = l.text.trim();
  switch (l.type) {
    case 'scene':
    case 'character':
    case 'transition':
      return t.toUpperCase();
    case 'parenthetical':
      return t.startsWith('(') ? t : `(${t})`;
    default:
      return t;
  }
}

function linesFor(l: ScriptLine, sceneNumber?: string): PageLine[] {
  const g = GEOMETRY[l.type];
  const parts = wrap(displayText(l), g.width);
  if (l.gloss && l.type === 'dialogue') parts.push(...wrap(`(${l.gloss})`, g.width));
  return parts.map((text, i) => ({
    kind: l.type,
    text: l.type === 'transition' ? text.padStart(g.width) : text,
    indent: l.type === 'transition' ? 0 : g.indent,
    elementId: l.id,
    sceneNumber: i === 0 ? sceneNumber : undefined,
    rev: l.rev,
    first: i === 0,
  }));
}

interface Block {
  kind: 'scene' | 'action' | 'dialogue' | 'transition';
  before: number;
  lines: PageLine[];
  sceneId?: string;
  speaker?: string;
}

function toBlocks(script: ScriptLine[], spec: PageSpec): Block[] {
  const blocks: Block[] = [];
  let sceneNo = 0;
  let i = 0;
  while (i < script.length) {
    const l = script[i];
    if (l.omitted) { i++; continue; }
    if (l.type === 'scene') {
      sceneNo++;
      blocks.push({ kind: 'scene', before: spec.sceneSpaceBefore, lines: linesFor(l, l.sceneNumber ?? String(sceneNo)), sceneId: l.id });
      i++;
    } else if (l.type === 'character') {
      const lines = linesFor(l);
      const speaker = displayText(l).replace(/\s*\(CONT'D\)\s*$/, '');
      i++;
      while (i < script.length && (script[i].type === 'dialogue' || script[i].type === 'parenthetical')) {
        lines.push(...linesFor(script[i]));
        i++;
      }
      blocks.push({ kind: 'dialogue', before: GEOMETRY.character.before, lines, speaker });
    } else if (l.type === 'dialogue' || l.type === 'parenthetical') {
      // orphan dialogue without a cue: treat like a dialogue block with no speaker
      blocks.push({ kind: 'dialogue', before: 1, lines: linesFor(l) });
      i++;
    } else {
      blocks.push({ kind: l.type === 'transition' ? 'transition' : 'action', before: GEOMETRY[l.type].before, lines: linesFor(l) });
      i++;
    }
  }
  return blocks;
}

const SENTENCE_END = /[.?!…"”')]$/;

/** Choose how many lines of a block go on this page, or 0 to push it whole. */
function splitPoint(block: Block, room: number): number {
  const n = block.lines.length;
  if (block.kind === 'action') {
    const max = Math.min(room, n - 2);
    if (max < 2) return 0;
    for (let k = max; k >= 2; k--) if (SENTENCE_END.test(block.lines[k - 1].text)) return k;
    return max;
  }
  if (block.kind === 'dialogue') {
    // room includes one line reserved for (MORE); cue + 2 dialogue lines minimum
    const max = Math.min(room - 1, n - 2);
    if (max < 3) return 0;
    // never end the page on the cue or inside/after a parenthetical
    const ok = (k: number) => {
      const last = block.lines[k - 1];
      const next = block.lines[k];
      if (last.kind === 'character' || last.kind === 'contd' || last.kind === 'parenthetical') return false;
      return !(next && next.kind === 'parenthetical' && !next.first);
    };
    for (let k = max; k >= 3; k--) if (ok(k) && SENTENCE_END.test(block.lines[k - 1].text)) return k;
    for (let k = max; k >= 3; k--) if (ok(k)) return k;
    return 0;
  }
  return 0;
}

export function paginate(script: ScriptLine[], spec: PageSpec = US_LETTER): PaginationResult {
  const blocks = toBlocks(script, spec);
  const pages: Page[] = [];
  const pageOf = new Map<string, number>();
  const sceneLines = new Map<string, number>();
  let page: Page = { number: 1, lines: [] };
  let currentScene: string | undefined;

  const newPage = () => {
    pages.push(page);
    page = { number: page.number + 1, lines: [] };
  };
  const room = () => spec.linesPerPage - page.lines.length;
  const push = (lines: PageLine[]) => {
    for (const ln of lines) {
      if (ln.elementId && ln.first && !pageOf.has(ln.elementId)) pageOf.set(ln.elementId, page.number);
      page.lines.push(ln);
      if (currentScene) sceneLines.set(currentScene, (sceneLines.get(currentScene) ?? 0) + 1);
    }
  };
  const spacing = (n: number) => {
    if (page.lines.length === 0) return;
    for (let k = 0; k < n; k++) push([{ kind: 'blank', text: '', indent: 0 }]);
  };

  for (let b = 0; b < blocks.length; b++) {
    const block = blocks[b];
    if (block.kind === 'scene') currentScene = block.sceneId;

    const gap = page.lines.length === 0 ? 0 : block.before;
    let need = gap + block.lines.length;

    if (block.kind === 'scene') {
      // keep the heading with up to 2 lines of what follows
      const next = blocks[b + 1];
      if (next && next.kind !== 'scene') need += (page.lines.length === 0 ? next.before : next.before) + Math.min(2, next.lines.length);
      if (need > room() && page.lines.length > 0) newPage();
      spacing(page.lines.length === 0 ? 0 : block.before);
      push(block.lines);
      continue;
    }

    if (need <= room()) {
      spacing(gap);
      push(block.lines);
      continue;
    }

    // does not fit: try to split, else move whole block to the next page
    let rest: Block | null = block;
    while (rest) {
      const g = page.lines.length === 0 ? 0 : rest.before;
      if (g + rest.lines.length <= room()) {
        spacing(g);
        push(rest.lines);
        rest = null;
        break;
      }
      const k = page.lines.length === 0 ? Math.max(1, Math.min(rest.lines.length, room() - (rest.kind === 'dialogue' ? 1 : 0))) : splitPoint(rest, room() - g);
      if (k <= 0) {
        newPage();
        continue;
      }
      spacing(g);
      push(rest.lines.slice(0, k));
      const remaining = rest.lines.slice(k);
      if (rest.kind === 'dialogue' && rest.speaker) {
        push([{ kind: 'more', text: '(MORE)', indent: GEOMETRY.character.indent }]);
        newPage();
        const cue: PageLine = { kind: 'contd', text: `${rest.speaker} (CONT'D)`, indent: GEOMETRY.character.indent };
        rest = { ...rest, before: 0, lines: [cue, ...remaining.map((l) => ({ ...l, first: l.first }))] };
      } else {
        newPage();
        rest = { ...rest, before: 0, lines: remaining };
      }
    }
  }
  if (page.lines.length || !pages.length) pages.push(page);
  return { pages, pageOf, sceneLines };
}

/** Scene length in eighths of a page, at least 1/8. */
export function eighths(lines: number, spec: PageSpec = US_LETTER): number {
  return Math.max(1, Math.round((lines / spec.linesPerPage) * 8));
}

export function fmtEighths(e: number): string {
  const whole = Math.floor(e / 8);
  const rem = e % 8;
  if (!rem) return `${whole}`;
  return whole ? `${whole} ${rem}/8` : `${rem}/8`;
}

/** The industry rule of thumb: a page is a minute. */
export function screenSeconds(lines: number, spec: PageSpec = US_LETTER): number {
  return Math.round((lines / spec.linesPerPage) * 60);
}
