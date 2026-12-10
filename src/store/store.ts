// Local-first store. Every project lives in IndexedDB on this computer and writing
// never waits on the network. Tabs on one machine stay in sync over BroadcastChannel.
// When Supabase is configured and someone is signed in, projects also sync to their
// account: pulled on sign-in, pushed shortly after each change, and updated live
// when another device saves.
import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { buildSeed } from '../core/seed';
import type { Project } from '../core/types';
import { deleteRemote, pullProjects, pushProjects, syncEnabled, watchProjects } from '../sync/supabase';

const PREFS = 'mise:v1:prefs';
const keyFor = (user: string | null) => (user ? `mise:v1:projects:${user}` : 'mise:v1:projects');
const rescueFor = (user: string | null) => `${keyFor(user)}:rescue`;

export type ThemePref = 'auto' | 'paper' | 'screening';
export type SaveState = 'saved' | 'saving' | 'offline' | 'error';

interface History { past: Project[]; future: Project[]; lastPush: number }

interface State {
  ready: boolean;
  user: string | null;
  projects: Record<string, Project>;
  order: string[];
  save: SaveState;
  theme: ThemePref;
  history: Record<string, History>;
  /** Load the projects for a user (null = local-only mode). Safe to call again when the user changes. */
  load: (user?: string | null) => Promise<void>;
  update: (id: string, fn: (p: Project) => Project, opts?: { coalesce?: string }) => void;
  add: (p: Project) => void;
  remove: (id: string) => void;
  undo: (id: string) => void;
  redo: (id: string) => void;
  setTheme: (t: ThemePref) => void;
  reset: () => Promise<void>;
  addSamples: () => void;
}

/** Notes, approvals and round decisions from `theirs` that `ours` doesn't have yet. */
export function mergeReview(ours: Project, theirs: Project): Project {
  const ids = new Set(ours.comments.map((c) => c.id));
  const resolved = new Map(theirs.comments.filter((c) => c.resolved).map((c) => [c.id, c.resolved]));
  const newComments = theirs.comments.filter((c) => !ids.has(c.id));
  const key = (a: Project['approvals'][number]) => `${a.round}:${a.at}:${a.who}`;
  const have = new Set(ours.approvals.map(key));
  const newApprovals = theirs.approvals.filter((a) => !have.has(key(a)));
  const roundChanged = ours.rounds.some((r) => r.status === 'open' && theirs.rounds.find((x) => x.number === r.number && x.status !== 'open'));
  const resolveChanged = ours.comments.some((c) => !c.resolved && resolved.has(c.id));
  if (!newComments.length && !newApprovals.length && !roundChanged && !resolveChanged) return ours;
  return {
    ...ours,
    comments: [...ours.comments.map((c) => (!c.resolved && resolved.has(c.id) ? { ...c, resolved: resolved.get(c.id) } : c)), ...newComments],
    approvals: [...ours.approvals, ...newApprovals],
    rounds: ours.rounds.map((r) => { const t = theirs.rounds.find((x) => x.number === r.number); return r.status === 'open' && t && t.status !== 'open' ? { ...r, status: t.status } : r; }),
  };
}

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('mise-sync') : null;
let timer: ReturnType<typeof setTimeout> | undefined;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let lastCoalesce = '';
let loading: { user: string | null; p: Promise<void> } | undefined;
let unwatch: (() => void) | undefined;

export const useStore = create<State>((set, get) => {
  let dirty = false;
  /** Projects changed since the last successful push to Supabase. */
  const unpushed = new Set<string>();
  const deleted = new Set<string>();

  const push = async () => {
    clearTimeout(pushTimer);
    const user = get().user;
    if (!syncEnabled || !user || (!unpushed.size && !deleted.size)) { if (get().save === 'saving') set({ save: 'saved' }); return; }
    if (!navigator.onLine) { set({ save: 'offline' }); return; }
    const ids = [...unpushed];
    const gone = [...deleted];
    unpushed.clear(); deleted.clear();
    try {
      await pushProjects(ids.map((id) => get().projects[id]).filter(Boolean), user);
      await Promise.all(gone.map(deleteRemote));
      if (!unpushed.size) set({ save: 'saved' });
    } catch (e) {
      ids.forEach((id) => unpushed.add(id)); gone.forEach((id) => deleted.add(id));
      set({ save: 'error' });
      console.warn('Sync failed, will retry', e);
      pushTimer = setTimeout(push, 8000);
    }
  };
  const flush = async () => {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    const { projects, order, user } = get();
    await idbSet(keyFor(user), { projects, order, at: Date.now() });
    if (syncEnabled && user) push();
    else set({ save: navigator.onLine ? 'saved' : 'offline' });
  };
  /** IndexedDB writes can be cut off while a page unloads; localStorage is synchronous. */
  const rescue = () => {
    if (!dirty) return;
    try {
      const { projects, order, user } = get();
      localStorage.setItem(rescueFor(user), JSON.stringify({ projects, order, at: Date.now(), unpushed: [...unpushed] }));
    } catch { /* over quota (large images): the IndexedDB copy is at most a few hundred ms old */ }
  };
  const persist = (changed?: string) => {
    dirty = true;
    if (changed) unpushed.add(changed);
    set({ save: navigator.onLine ? 'saving' : 'offline' });
    clearTimeout(timer);
    timer = setTimeout(flush, 250);
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => { rescue(); flush(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { rescue(); flush(); } });
    window.addEventListener('online', () => { set({ save: 'saved' }); push(); });
    window.addEventListener('offline', () => set({ save: 'offline' }));
  }

  /** Apply a project that changed elsewhere (another device), keeping the newer copy. */
  const receive = (p: Project) => {
    const cur = get().projects[p.id];
    if (cur && unpushed.has(p.id)) {
      // we have edits not yet saved to the account: keep them, but take in any reviewer notes and decisions
      const merged = mergeReview(cur, p);
      if (merged !== cur) set((s) => ({ projects: { ...s.projects, [p.id]: merged } }));
      return;
    }
    if (cur && cur.updatedAt >= p.updatedAt) return;
    set((s) => ({ projects: { ...s.projects, [p.id]: p }, order: s.order.includes(p.id) ? s.order : [p.id, ...s.order] }));
    dirty = true; clearTimeout(timer); timer = setTimeout(flush, 250);
  };
  const drop = (id: string) => set((s) => { const p = { ...s.projects }; delete p[id]; return { projects: p, order: s.order.filter((x) => x !== id) }; });

  channel?.addEventListener('message', (e: MessageEvent) => {
    const msg = e.data as { type: 'project'; project: Project; user: string | null } | { type: 'remove'; id: string; user: string | null };
    if (msg.user !== get().user) return;
    if (msg.type === 'project') set((s) => ({ projects: { ...s.projects, [msg.project.id]: msg.project }, order: s.order.includes(msg.project.id) ? s.order : [msg.project.id, ...s.order] }));
    if (msg.type === 'remove') drop(msg.id);
  });
  const post = (msg: { type: 'project'; project: Project } | { type: 'remove'; id: string }) => channel?.postMessage({ ...msg, user: get().user });

  const doLoad = async (user: string | null) => {
    unwatch?.(); unwatch = undefined;
    unpushed.clear(); deleted.clear(); dirty = false;
    const [stored, prefs] = await Promise.all([idbGet(keyFor(user)), idbGet(PREFS)]);
    let data = stored as { projects: Record<string, Project>; order: string[]; at?: number } | undefined;
    try {
      const r = JSON.parse(localStorage.getItem(rescueFor(user)) ?? 'null');
      if (r?.projects && (!data?.at || r.at > data.at)) { data = r; dirty = true; (r.unpushed ?? []).forEach((id: string) => unpushed.add(id)); }
      localStorage.removeItem(rescueFor(user));
    } catch { /* ignore a damaged rescue copy */ }

    let projects: Record<string, Project> = data?.projects ?? {};
    let order: string[] = data?.order ?? [];
    if (!user && !order.length) {
      // local-only mode starts with the demo projects
      const seed = buildSeed();
      projects = Object.fromEntries(seed.map((p) => [p.id, p]));
      order = seed.map((p) => p.id);
      dirty = true;
    }
    set({ user, projects, order, history: {}, theme: prefs?.theme ?? 'auto', save: navigator.onLine ? 'saved' : 'offline' });

    if (user && syncEnabled) {
      try {
        const remote = await pullProjects();
        const local = get().projects;
        const merged = { ...local };
        remote.forEach((r) => { if (!local[r.id] || r.updatedAt > local[r.id].updatedAt) merged[r.id] = r; });
        // anything newer on this computer than in the account gets pushed
        Object.values(local).forEach((l) => { const r = remote.find((x) => x.id === l.id); if (!r || l.updatedAt > r.updatedAt) unpushed.add(l.id); });
        const ids = Object.keys(merged).sort((a, b) => merged[b].updatedAt - merged[a].updatedAt);
        set({ projects: merged, order: ids });
        dirty = true;
      } catch (e) {
        console.warn('Could not reach Supabase; working from this computer', e);
        set({ save: 'offline' });
      }
      unwatch = watchProjects(user, receive, (id) => { if (get().projects[id]) drop(id); });
    }
    set({ ready: true });
    if (dirty) persist();
  };

  return {
    ready: false,
    user: null,
    projects: {},
    order: [],
    save: 'saved',
    theme: 'auto',
    history: {},
    load: (user = null) => {
      if (loading && loading.user === user) return loading.p;
      if (get().user !== user) set({ ready: false });
      const p = (async () => { await flush(); await doLoad(user); })();
      loading = { user, p };
      return p;
    },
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
      post({ type: 'project', project: next });
      persist(id);
    },
    add: (p) => {
      set((s) => ({ projects: { ...s.projects, [p.id]: p }, order: [p.id, ...s.order.filter((x) => x !== p.id)] }));
      post({ type: 'project', project: p });
      persist(p.id);
    },
    remove: (id) => {
      drop(id);
      unpushed.delete(id); deleted.add(id);
      post({ type: 'remove', id });
      persist();
    },
    undo: (id) => {
      const h = get().history[id];
      const cur = get().projects[id];
      if (!h?.past.length || !cur) return;
      const prev = { ...h.past[h.past.length - 1], updatedAt: Date.now() };
      set((s) => ({ projects: { ...s.projects, [id]: prev }, history: { ...s.history, [id]: { past: h.past.slice(0, -1), future: [cur, ...h.future], lastPush: 0 } } }));
      post({ type: 'project', project: prev });
      persist(id);
    },
    redo: (id) => {
      const h = get().history[id];
      const cur = get().projects[id];
      if (!h?.future.length || !cur) return;
      const next = { ...h.future[0], updatedAt: Date.now() };
      set((s) => ({ projects: { ...s.projects, [id]: next }, history: { ...s.history, [id]: { past: [...h.past, cur], future: h.future.slice(1), lastPush: 0 } } }));
      post({ type: 'project', project: next });
      persist(id);
    },
    setTheme: (t) => {
      set({ theme: t });
      idbSet(PREFS, { theme: t });
    },
    reset: async () => {
      const seed = buildSeed();
      set({ projects: Object.fromEntries(seed.map((p) => [p.id, p])), order: seed.map((p) => p.id), history: {} });
      seed.forEach((p) => { post({ type: 'project', project: p }); unpushed.add(p.id); });
      persist();
    },
    /** Copy the sample film and ad into an account, with fresh IDs so they're theirs to change. */
    addSamples: () => {
      const seed = buildSeed().filter((p) => p.id === 'low-tide' || p.id === 'ondu-first-light');
      const stamp = Date.now().toString(36);
      seed.forEach((p) => get().add({ ...p, id: `${p.id}-${stamp}`, updatedAt: Date.now() }));
    },
  };
});

export const useProject = (id: string | undefined) => useStore((s) => (id ? s.projects[id] : undefined));
