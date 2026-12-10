import { useEffect } from 'react';
import { useStore } from '../store/store';

export type Space = 'paper' | 'screening';
const VISUAL = new Set(['board', 'shots', 'look']);
export const defaultSpace = (ws: string): Space => (VISUAL.has(ws) ? 'screening' : 'paper');

/** Writing spaces open on Paper; visual spaces on Screening Room. A user pref overrides both. */
export function useSpace(ws: string) {
  const pref = useStore((s) => s.theme);
  const space: Space = pref === 'auto' ? defaultSpace(ws) : pref;
  useEffect(() => {
    document.documentElement.dataset.theme = space;
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', space === 'paper' ? '#F4F1EA' : '#121110');
  }, [space]);
  return space;
}
