import { useEffect, useRef, useState } from 'react';
import type { PhoneFile } from '../../src/shared/phone';

export type Page =
  | { page: 'start' }
  | { page: 'home' }
  | { page: 'milo' }
  /** Without a project: the newest files and the list of projects. */
  | { page: 'files'; project?: { path: string; name: string }; path?: string }
  | { page: 'file'; file: PhoneFile }
  | { page: 'chat'; id: string; fromProject?: boolean }
  | { page: 'skills' }
  /** Without a number: all of them. */
  | { page: 'routines'; id?: string }
  | { page: 'settings' }
  /** The computer's own settings and pages. */
  | { page: 'computer'; section?: string; target?: string }
  | { page: 'plugins'; tab?: string; id?: string }
  | { page: 'videos' }
  | { page: 'brain' }
  | { page: 'shared'; id: string }
  /** The home page of a folder of the sidebar. */
  | { page: 'folder'; id: string };
export const NEW_CHAT: Page = { page: 'start' };
/** How many steps back the first page is. */
type Kept = Page & { depth: number };
const kept = () => (history.state?.page ? (history.state as Kept) : null);
export const nowOpen = (): Page => kept() || NEW_CHAT;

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
    if (to.page === 'start') return depth ? history.go(-depth) : setPage(NEW_CHAT);
    const section = to.page === 'home' || to.page === 'milo' || (to.page === 'files' && !to.project);
    if (section && depth > 1) {
      // A section stands right after the first page, however deep the user was.
      next.current = to;
      return history.go(1 - depth);
    }
    const instead = depth > 0 && (section || (now!.page === to.page && !(to.page === 'chat' && to.fromProject))) && !(to.page === 'files' && to.project) && !(to.page === 'routines' && to.id);
    put(to, instead ? 'replace' : 'push', instead ? depth : depth + 1);
  };
  useEffect(() => {
    if (!kept()) history.replaceState({ ...NEW_CHAT, depth: 0 }, '');
    const popped = (e: PopStateEvent) => {
      const to = next.current;
      next.current = null;
      if (to) return put(to, 'replace', 1);
      setPage((e.state as Page) || NEW_CHAT);
    };
    window.addEventListener('popstate', popped);
    return () => window.removeEventListener('popstate', popped);
  }, []);
  return { page, go, back: () => (kept()?.depth ? history.back() : setPage(NEW_CHAT)), first: () => !kept()?.depth };
}
