// Supabase is optional. With VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set (see .env.example),
// people sign in and their projects sync to the `projects` table. Without them the app runs
// local-only on this computer, with the demo projects.
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { Project } from '../core/types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
export const syncEnabled = !!supabase;

export interface Me { id: string; initials: string; name: string; first: string; email?: string }

const LOCAL_ME: Me = { id: 'local', initials: 'NV', name: 'Nila Varma', first: 'Nila' };
let current: Me = LOCAL_ME;

export function meFromUser(u: User | null): Me {
  if (!u) return LOCAL_ME;
  const name = (u.user_metadata?.full_name as string | undefined)?.trim() || (u.email ?? 'You').split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const w = name.split(/\s+/);
  const initials = (w.length > 1 ? w[0][0] + w[w.length - 1][0] : name.slice(0, 2)).toUpperCase();
  return { id: u.id, initials, name, first: w[0], email: u.email };
}
export const me = () => current;
export const setMe = (m: Me) => { current = m; };

interface Row { id: string; owner: string; data: Project; updated_at: string }

export async function pullProjects(): Promise<Project[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('projects').select('id, data, updated_at').order('updated_at', { ascending: false });
  if (error) throw error;
  return (data as Row[]).map((r) => r.data);
}

export async function pushProjects(projects: Project[], owner: string): Promise<void> {
  if (!supabase || !projects.length) return;
  const rows = projects.map((p) => ({ id: p.id, owner, title: p.title, data: { ...p, owner }, updated_at: new Date(p.updatedAt).toISOString() }));
  const { error } = await supabase.from('projects').upsert(rows);
  if (error) throw error;
}

export async function deleteRemote(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('projects').delete().eq('id', id);
  if (error) throw error;
}

/** Live updates from the user's other devices and tabs. */
export function watchProjects(owner: string, onChange: (p: Project) => void, onDelete: (id: string) => void): () => void {
  if (!supabase) return () => {};
  const ch = supabase
    .channel(`projects:${owner}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects', filter: `owner=eq.${owner}` }, (e) => {
      if (e.eventType === 'DELETE') onDelete((e.old as { id: string }).id);
      else onChange((e.new as Row).data);
    })
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

// ---- review links -------------------------------------------------------
// Anyone with a link to a shared project can read it and add notes, through
// database functions that only append notes, resolve them, or record a decision.

export async function setShared(id: string, shared: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('projects').update({ shared }).eq('id', id);
  if (error) throw error;
}
export async function isShared(id: string): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.from('projects').select('shared').eq('id', id).maybeSingle();
  return !!(data as { shared?: boolean } | null)?.shared;
}
export async function reviewGet(id: string): Promise<Project | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('review_get', { pid: id });
  if (error) throw error;
  return (data as Project | null) ?? null;
}
export async function reviewAddComment(id: string, comment: unknown) {
  const { error } = await supabase!.rpc('review_add_comment', { pid: id, c: comment });
  if (error) throw error;
}
export async function reviewResolve(id: string, commentId: string, by: string) {
  const { error } = await supabase!.rpc('review_resolve', { pid: id, cid: commentId, who: by });
  if (error) throw error;
}
export async function reviewDecide(id: string, round: number, status: 'approved' | 'changes', approval: unknown | null) {
  const { error } = await supabase!.rpc('review_decide', { pid: id, rnd: round, st: status, a: approval });
  if (error) throw error;
}
