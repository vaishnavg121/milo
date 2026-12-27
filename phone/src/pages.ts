import { useEffect, useRef, useState } from 'react';
import type { PhoneFile } from '../../src/shared/phone';

export type Page =
  | { page: 'home' }
  | { page: 'milo' }
  /** Without a project: the newest files and the list of projects. */
  | { page: 'files'; project?: { path: string; name: string }; path?: string }
  | { page: 'file'; file: PhoneFile }
  | { page: 'chat'; id: string }
  | { page: 'settings' };
export const HOME: Page = { page: 'home' };
/** How many steps back the first page is. */
type Kept = Page & { depth: number };
const kept = () => (history.state?.page ? (history.state as Kept) : null);
export const nowOpen = (): Page => kept() || HOME;

/** Where the user is, kept in the history, so that the phone's own "back" works. The first page is always at its start. */
export function usePages() {
  const [page, setPage] = useState<Page>(nowOpen);
  const next = useRef<Page | null>(null);
  const put = (to: Page, how: 'push' | 'replace', depth: number) => {
    history[how === 'push' ? 'pushState' : 'replaceState']({ ...to, depth }, '');
    setPage(to);
  };
  const go = (to: Page) => {
    const now = kept();
    const depth = now?.depth || 0;
    if (to.page === 'home') return depth ? history.go(-depth) : setPage(HOME);
    const section = to.page === 'milo' || (to.page === 'files' && !to.project);
    if (section && depth > 1) {
      // A section stands right after the first page, however deep the user was.
      next.current = to;
      return history.go(1 - depth);
    }
    const instead = depth > 0 && (section || now!.page === to.page) && !(to.page === 'files' && to.project);
    put(to, instead ? 'replace' : 'push', instead ? depth : depth + 1);
  };
  useEffect(() => {
    if (!kept()) history.replaceState({ ...HOME, depth: 0 }, '');
    const popped = (e: PopStateEvent) => {
      const to = next.current;
      next.current = null;
      if (to) return put(to, 'replace', 1);
      setPage((e.state as Page) || HOME);
    };
    window.addEventListener('popstate', popped);
    return () => window.removeEventListener('popstate', popped);
  }, []);
  return { page, go, back: () => (kept()?.depth ? history.back() : setPage(HOME)), first: () => !kept()?.depth };
}
