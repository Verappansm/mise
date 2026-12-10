// Fountain (https://fountain.io) import and export, and a minimal FDX
// (Final Draft XML) round-trip. Both map to Mise's flat element list.

import { uid } from './model';
import type { ElementType, ScriptLine } from './types';

export interface ParsedScript { title: Record<string, string>; lines: ScriptLine[] }

const SCENE_RE = /^(?:\.(?!\.)|(?:INT|EXT|EST|INT\.?\/EXT|I\/E)[. ])/i;
const TRANSITION_RE = /^[A-Z0-9 .'-]+TO:$/;
const SCENE_NUM_RE = /\s*#([\w.-]+)#\s*$/;

function stripNotes(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\[\[[\s\S]*?\]\]/g, '');
}

function isCharacterCue(line: string, next: string | undefined): boolean {
  if (next === undefined || next.trim() === '') return false;
  if (line.startsWith('@')) return true;
  const name = line.replace(/\s*\(.*\)\s*\^?$/, '').trim();
  return name.length > 0 && /[A-Z]/.test(name) && name === name.toUpperCase() && !/^[!]/.test(line);
}

export function parseFountain(src: string): ParsedScript {
  const text = stripNotes(src.replace(/\r\n?/g, '\n'));
  const rows = text.split('\n');
  const title: Record<string, string> = {};
  let i = 0;

  // title page: key: value pairs before the first blank line
  if (/^[A-Za-z ]+:/.test(rows[0] ?? '')) {
    let key = '';
    while (i < rows.length && rows[i].trim() !== '') {
      const m = rows[i].match(/^([A-Za-z ]+):\s*(.*)$/);
      if (m) { key = m[1].trim().toLowerCase(); title[key] = m[2].trim(); }
      else if (key) title[key] = (title[key] ? title[key] + '\n' : '') + rows[i].trim();
      i++;
    }
  }

  const lines: ScriptLine[] = [];
  const add = (type: ElementType, t: string, extra: Partial<ScriptLine> = {}) =>
    lines.push({ id: uid(type === 'scene' ? 'sc' : 'ln'), type, text: t, ...extra });

  let inDialogue = false;
  let actionBuf: string[] = [];
  const flushAction = () => {
    if (actionBuf.length) {
      add('action', actionBuf.join('\n').replace(/^!/, ''));
      actionBuf = [];
    }
  };

  for (; i < rows.length; i++) {
    const raw = rows[i];
    const line = raw.trimEnd();
    const prevBlank = i === 0 || rows[i - 1].trim() === '';
    const next = rows[i + 1];

    if (line.trim() === '') { flushAction(); inDialogue = false; continue; }
    if (/^\s*(#|=)/.test(line) && !/^===/.test(line)) { continue; } // sections, synopses
    if (/^===+\s*$/.test(line)) { continue; } // page breaks: the engine decides

    if (inDialogue) {
      const t = line.trim();
      if (/^\(.*\)$/.test(t)) add('parenthetical', t);
      else add('dialogue', t);
      continue;
    }

    const forcedScene = /^\.(?!\.)/.test(line.trim());
    if (prevBlank && SCENE_RE.test(line.trim()) && (forcedScene || next === undefined || next.trim() === '')) {
      flushAction();
      let t = line.trim().replace(/^\./, '');
      let sceneNumber: string | undefined;
      const m = t.match(SCENE_NUM_RE);
      if (m) { sceneNumber = m[1]; t = t.replace(SCENE_NUM_RE, ''); }
      add('scene', t.toUpperCase(), sceneNumber ? { sceneNumber } : {});
      continue;
    }

    if (prevBlank && (line.trim().startsWith('>') && !line.trim().endsWith('<'))) {
      flushAction();
      add('transition', line.trim().slice(1).trim());
      continue;
    }
    if (prevBlank && TRANSITION_RE.test(line.trim()) && (next === undefined || next.trim() === '')) {
      flushAction();
      add('transition', line.trim());
      continue;
    }

    if (prevBlank && !line.startsWith('!') && isCharacterCue(line.trim(), next)) {
      flushAction();
      add('character', line.trim().replace(/^@/, '').replace(/\s*\^$/, ''));
      inDialogue = true;
      continue;
    }

    actionBuf.push(line.replace(/^!/, ''));
  }
  flushAction();
  return { title, lines };
}

export function toFountain(lines: ScriptLine[], title: Record<string, string> = {}): string {
  const out: string[] = [];
  const keys = Object.keys(title);
  if (keys.length) {
    keys.forEach((k) => out.push(`${k[0].toUpperCase()}${k.slice(1)}: ${title[k]}`));
    out.push('');
  }
  lines.forEach((l) => {
    const inBlock = l.type === 'dialogue' || l.type === 'parenthetical';
    if (out.length && !inBlock) out.push('');
    switch (l.type) {
      case 'scene': {
        const t = l.text.toUpperCase();
        const forced = SCENE_RE.test(t) ? t : `.${t}`;
        out.push(l.sceneNumber ? `${forced} #${l.sceneNumber}#` : forced);
        break;
      }
      case 'character': {
        const t = l.text.toUpperCase();
        out.push(/[a-z]/.test(l.text) && t !== l.text ? `@${l.text}` : t);
        break;
      }
      case 'parenthetical':
        out.push(l.text.startsWith('(') ? l.text : `(${l.text})`);
        break;
      case 'dialogue':
        out.push(l.text);
        break;
      case 'transition':
        out.push(TRANSITION_RE.test(l.text.toUpperCase()) ? l.text.toUpperCase() : `> ${l.text.toUpperCase()}`);
        break;
      default: {
        // protect action that would otherwise parse as a cue or heading
        const looksLikeCue = l.text === l.text.toUpperCase() && /[A-Z]/.test(l.text) && !l.text.includes('\n');
        const looksLikeScene = SCENE_RE.test(l.text);
        out.push(looksLikeCue || looksLikeScene ? `!${l.text}` : l.text);
      }
    }
  });
  return out.join('\n') + '\n';
}

// ---------- FDX ----------

const FDX_TYPES: Record<ElementType, string> = {
  scene: 'Scene Heading',
  action: 'Action',
  character: 'Character',
  parenthetical: 'Parenthetical',
  dialogue: 'Dialogue',
  transition: 'Transition',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export function toFDX(lines: ScriptLine[]): string {
  const paras = lines.map((l) => {
    const num = l.type === 'scene' && l.sceneNumber ? ` Number="${esc(l.sceneNumber)}"` : '';
    return `    <Paragraph Type="${FDX_TYPES[l.type]}"${num}>\n      <Text>${esc(l.text)}</Text>\n    </Paragraph>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>\n<FinalDraft DocumentType="Script" Template="No" Version="5">\n  <Content>\n${paras.join('\n')}\n  </Content>\n</FinalDraft>\n`;
}

export function parseFDX(xml: string): ScriptLine[] {
  const rev = Object.fromEntries(Object.entries(FDX_TYPES).map(([k, v]) => [v, k as ElementType]));
  const out: ScriptLine[] = [];
  const content = xml.match(/<Content>([\s\S]*?)<\/Content>/)?.[1] ?? xml;
  const re = /<Paragraph\b([^>]*)>([\s\S]*?)<\/Paragraph>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) {
    const attrs = m[1];
    const type = attrs.match(/Type="([^"]+)"/)?.[1] ?? 'Action';
    const number = attrs.match(/Number="([^"]+)"/)?.[1];
    const texts = [...m[2].matchAll(/<Text\b[^>]*>([\s\S]*?)<\/Text>/g)].map((t) => unesc(t[1]));
    const t = texts.join('');
    const kind: ElementType = rev[type] ?? (type === 'Shot' ? 'scene' : 'action');
    out.push({ id: uid(kind === 'scene' ? 'sc' : 'ln'), type: kind, text: t, ...(number ? { sceneNumber: number } : {}) });
  }
  return out;
}
