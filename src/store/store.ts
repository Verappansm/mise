// Local-first store. Every project lives in IndexedDB on this computer and
// writing never waits on a network. Tabs on the same machine stay in sync over
// BroadcastChannel; the planned server sync (Yjs over WebSocket) slots in at
// `persist` and `channel` without changing callers.
import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { buildSeed } from '../core/seed';
import type { Project } from '../core/types';

const KEY = 'mise:v1:projects';
const PREFS = 'mise:v1:prefs';
const RESCUE = 'mise:v1:rescue';

export type ThemePref = 'auto' | 'paper' | 'screening';
export type SaveState = 'saved' | 'saving' | 'offline';

interface History { past: Project[]; future: Project[]; lastPush: number }

interface State {
  ready: boolean;
  projects: Record<string, Project>;
  order: string[];
  save: SaveState;
  theme: ThemePref;
  history: Record<string, History>;
  load: () => Promise<void>;
  update: (id: string, fn: (p: Project) => Project, opts?: { coalesce?: string }) => void;
  add: (p: Project) => void;
  remove: (id: string) => void;
  undo: (id: string) => void;
  redo: (id: string) => void;
  setTheme: (t: ThemePref) => void;
  reset: () => Promise<void>;
}

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('mise-sync') : null;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastCoalesce = '';
/** load runs once even when React mounts twice (StrictMode) */
let loading: Promise<void> | undefined;

export const useStore = create<State>((set, get) => {
  let dirty = false;
  const flush = async () => {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    const { projects, order } = get();
    await idbSet(KEY, { projects, order, at: Date.now() });
    set({ save: navigator.onLine ? 'saved' : 'offline' });
  };
  /** IndexedDB writes can be cut off while a page unloads; localStorage is synchronous. */
  const rescue = () => {
    if (!dirty) return;
    try {
      const { projects, order } = get();
      localStorage.setItem(RESCUE, JSON.stringify({ projects, order, at: Date.now() }));
    } catch { /* over quota (large images): IndexedDB copy is still a few hundred ms old at most */ }
  };
  const persist = () => {
    dirty = true;
    set({ save: navigator.onLine ? 'saving' : 'offline' });
    clearTimeout(timer);
    timer = setTimeout(flush, 250);
  };
  // never lose the last keystrokes when the tab is hidden, closed or reloaded
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => { rescue(); flush(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { rescue(); flush(); } });
  }

  channel?.addEventListener('message', (e: MessageEvent) => {
    const msg = e.data as { type: 'project'; project: Project } | { type: 'remove'; id: string };
    if (msg.type === 'project') set((s) => ({ projects: { ...s.projects, [msg.project.id]: msg.project }, order: s.order.includes(msg.project.id) ? s.order : [msg.project.id, ...s.order] }));
    if (msg.type === 'remove') set((s) => { const p = { ...s.projects }; delete p[msg.id]; return { projects: p, order: s.order.filter((x) => x !== msg.id) }; });
  });

  return {
    ready: false,
    projects: {},
    order: [],
    save: 'saved',
    theme: 'auto',
    history: {},
    load: () => (loading ??= (async () => {
      const [stored, prefs] = await Promise.all([idbGet(KEY), idbGet(PREFS)]);
      let data = stored;
      try {
        const r = JSON.parse(localStorage.getItem(RESCUE) ?? 'null');
        if (r?.projects && (!stored?.at || r.at > stored.at)) { data = r; dirty = true; }
        localStorage.removeItem(RESCUE);
      } catch { /* ignore a damaged rescue copy */ }
      if (data?.projects && data.order?.length) { set({ projects: data.projects, order: data.order }); if (dirty) persist(); }
      else {
        const seed = buildSeed();
        set({ projects: Object.fromEntries(seed.map((p) => [p.id, p])), order: seed.map((p) => p.id) });
        persist();
      }
      set({ ready: true, theme: prefs?.theme ?? 'auto', save: navigator.onLine ? 'saved' : 'offline' });
      window.addEventListener('online', () => set({ save: 'saved' }));
      window.addEventListener('offline', () => set({ save: 'offline' }));
    })()),
    update: (id, fn, opts) => {
      const prev = get().projects[id];
      if (!prev) return;
      const next = { ...fn(prev), updatedAt: Date.now() };
      const h = get().history[id] ?? { past: [], future: [], lastPush: 0 };
      const now = Date.now();
      const merge = opts?.coalesce && opts.coalesce === lastCoalesce && now - h.lastPush < 1200;
      lastCoalesce = opts?.coalesce ?? '';
      const past = merge ? h.past : [...h.past.slice(-99), prev];
      set((s) => ({ projects: { ...s.projects, [id]: next }, history: { ...s.history, [id]: { past, future: [], lastPush: now } } }));
      channel?.postMessage({ type: 'project', project: next });
      persist();
    },
    add: (p) => {
      set((s) => ({ projects: { ...s.projects, [p.id]: p }, order: [p.id, ...s.order] }));
      channel?.postMessage({ type: 'project', project: p });
      persist();
    },
    remove: (id) => {
      set((s) => { const p = { ...s.projects }; delete p[id]; return { projects: p, order: s.order.filter((x) => x !== id) }; });
      channel?.postMessage({ type: 'remove', id });
      persist();
    },
    undo: (id) => {
      const h = get().history[id];
      const cur = get().projects[id];
      if (!h?.past.length || !cur) return;
      const prev = h.past[h.past.length - 1];
      set((s) => ({ projects: { ...s.projects, [id]: prev }, history: { ...s.history, [id]: { past: h.past.slice(0, -1), future: [cur, ...h.future], lastPush: 0 } } }));
      channel?.postMessage({ type: 'project', project: prev });
      persist();
    },
    redo: (id) => {
      const h = get().history[id];
      const cur = get().projects[id];
      if (!h?.future.length || !cur) return;
      const next = h.future[0];
      set((s) => ({ projects: { ...s.projects, [id]: next }, history: { ...s.history, [id]: { past: [...h.past, cur], future: h.future.slice(1), lastPush: 0 } } }));
      channel?.postMessage({ type: 'project', project: next });
      persist();
    },
    setTheme: (t) => {
      set({ theme: t });
      idbSet(PREFS, { theme: t });
    },
    reset: async () => {
      const seed = buildSeed();
      set({ projects: Object.fromEntries(seed.map((p) => [p.id, p])), order: seed.map((p) => p.id), history: {} });
      seed.forEach((p) => channel?.postMessage({ type: 'project', project: p }));
      persist();
    },
  };
});

export const useProject = (id: string | undefined) => useStore((s) => (id ? s.projects[id] : undefined));
