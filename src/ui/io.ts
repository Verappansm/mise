import { me } from '../sync/supabase';
import { parseFDX, parseFountain, toFDX, toFountain } from '../core/fountain';
import { uid } from '../core/model';
import type { Project, ScriptLine } from '../core/types';

export function download(name: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pickFile(accept: string): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      const f = input.files?.[0];
      resolve(f ? { name: f.name, text: await f.text() } : null);
    };
    input.click();
  });
}

/** Read an image file, scaled down so projects stay small enough to store and sync. */
export function readImage(f: File, max = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL(/png|gif/i.test(f.type) && k === 1 && f.size < 400_000 ? f.type : 'image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Not an image')); };
    img.src = url;
  });
}

export function pickImages(multiple = true): Promise<string[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = multiple;
    input.onchange = async () => {
      const files = [...(input.files ?? [])];
      const out: string[] = [];
      for (const f of files) { try { out.push(await readImage(f)); } catch { /* skip files that are not images */ } }
      resolve(out);
    };
    input.click();
  });
}

export async function pickImage(): Promise<string | null> {
  return (await pickImages(false))[0] ?? null;
}

export function parseScriptFile(name: string, text: string): { lines: ScriptLine[]; title?: string } {
  if (/\.fdx$/i.test(name) || text.trimStart().startsWith('<?xml')) return { lines: parseFDX(text) };
  const r = parseFountain(text);
  return { lines: r.lines, title: r.title.title };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'script';

export function exportFountain(p: Project) {
  download(`${slug(p.title)}.fountain`, toFountain(p.script, { title: p.title, credit: 'Written by', author: p.by ?? me().name, draft: p.draft }));
}
export function exportFDX(p: Project) {
  download(`${slug(p.title)}.fdx`, toFDX(p.script), 'application/xml');
}

export function shotListCSV(p: Project): string {
  const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
  const head = ['Scene', 'Shot', 'Setup', 'Size', 'Angle', 'Move', 'Lens', 'Subject', 'Duration (s)', 'Notes'];
  const rows = p.frames.map((f) => {
    const setup = p.setups.find((s) => s.id === f.setupId);
    const sc = p.script.find((l) => l.id === f.sceneId);
    return [sc?.sceneNumber ?? '', f.code, setup?.letter ?? '', f.shotSize, f.angle, f.movement, f.lens, f.subject, f.duration, f.notes].map(q).join(',');
  });
  return [head.map(q).join(','), ...rows].join('\n');
}

export function blankProject(title: string, kind: Project['kind'], lines?: ScriptLine[]): Project {
  const script = lines?.length ? lines : [{ id: uid('sc'), type: 'scene' as const, text: 'INT. ', sceneNumber: '1' }, { id: uid('ln'), type: 'action' as const, text: '' }];
  const commercial = kind === 'commercial';
  return {
    id: uid('pj'), title, kind, subtitle: `${kind[0].toUpperCase()}${kind.slice(1)} · Draft 1`,
    status: { label: 'New', tone: 'plain' }, footer: 'Created just now', members: [me().initials], by: me().name, cover: commercial ? 'kitchen' : 'empty',
    updatedAt: Date.now(), draft: 'Draft 1', aspect: commercial ? 16 / 9 : 2.39, format: commercial ? 'av' : 'screenplay',
    logline: '', theme: '', structure: commercial ? '30-second spot' : 'Three-act',
    acts: commercial
      ? [{ name: 'Hook', pages: '0-5s' }, { name: 'Tension', pages: '5-15s' }, { name: 'Turn', pages: '15-25s' }, { name: 'End card', pages: '25-30s' }]
      : [{ name: 'Act One', pages: '' }, { name: 'Act Two', pages: '' }, { name: 'Act Three', pages: '' }],
    characters: [], places: [], beats: [], script, revision: { current: null, date: '' }, lockedPages: false,
    setups: [], frames: [], look: [], lookNotes: [], palette: [],
    treatment: { pages: [], brand: [], client: '', views: '' },
    av: commercial ? { title, versions: ['30s', '15s', '6s'], targets: { '30s': 30, '15s': 15, '6s': 6 }, rows: [], wps: 2.6 } : { title: '', versions: [], targets: {}, rows: [], wps: 2.6 },
    comments: [], rounds: [], approvals: [], ai: false,
  };
}
