import { useSyncExternalStore } from 'react';
import { defaultStudio, resolveTheme, THEME_IDS, type ThemeStudio } from '../../src/shared/appearance';
import { variables } from '../../src/renderer/src/theme';

/** The colours of the GitHub widget on the home screen, apart from Milo's own. Null: the same as the app. */
export type GraphTheme = Pick<ThemeStudio, 'palette' | 'accentMode' | 'colors'> & { base: 'dark' | 'light' | 'black' };
const KEY = 'milo.phone.graphTheme', BASES = ['dark', 'light', 'black'];
/** What was saved, or null when it is damaged or from a Milo that knew other palettes. */
export function readGraphTheme(saved: string | null): GraphTheme | null {
  try {
    const t = JSON.parse(saved || 'null');
    const right = t && BASES.includes(t.base) && THEME_IDS.includes(t.palette) && ['single', 'dual', 'triple'].includes(t.accentMode) && Array.isArray(t.colors) && t.colors.length === 3 && t.colors.every((c: unknown) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c));
    return right ? { base: t.base, palette: t.palette, accentMode: t.accentMode, colors: t.colors } : null;
  } catch {
    return null;
  }
}
let now: GraphTheme | null | undefined;
const told = new Set<() => void>();
const get = () => (now === undefined ? (now = readGraphTheme(localStorage.getItem(KEY))) : now);
export function setGraphTheme(next: GraphTheme | null) {
  now = next;
  if (next) localStorage.setItem(KEY, JSON.stringify(next));
  else localStorage.removeItem(KEY);
  told.forEach((tell) => tell());
}
export const useGraphTheme = () => useSyncExternalStore((tell) => (told.add(tell), () => told.delete(tell)), get);
/** Its colours under the names that every style of Milo reads. */
export const graphColours = (theme = get()) => theme && variables(resolveTheme({ ...defaultStudio, ...theme }, false));
