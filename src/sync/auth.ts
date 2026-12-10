import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import { meFromUser, setMe, supabase, syncEnabled } from './supabase';
import { PEOPLE } from '../core/seed';

interface AuthState {
  ready: boolean;
  user: User | null;
  init: () => void;
  signOut: () => Promise<void>;
}

const COLORS = ['#7A4A2A', '#2F6F6A', '#A7741C', '#55703A', '#6B4A6E', '#8E1B2B'];

function adopt(user: User | null) {
  const m = meFromUser(user);
  setMe(m);
  // so <Avatar id={initials}> shows the right name and a stable colour
  if (user && !PEOPLE[m.initials]) PEOPLE[m.initials] = { name: m.name, color: COLORS[[...user.id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length] };
}

let started = false;
export const useAuth = create<AuthState>((set) => ({
  ready: !syncEnabled,
  user: null,
  init: () => {
    if (started || !supabase) return;
    started = true;
    supabase.auth.getSession().then(({ data }) => { adopt(data.session?.user ?? null); set({ user: data.session?.user ?? null, ready: true }); });
    supabase.auth.onAuthStateChange((_e, session) => {
      const u = session?.user ?? null;
      adopt(u);
      set((s) => (s.user?.id === u?.id ? { user: u } : { user: u, ready: true }));
    });
  },
  signOut: async () => { await supabase?.auth.signOut(); },
}));
