import { useEffect, useState } from 'react';

/** The repository that the GitHub tool shows next: another screen can ask for it before the tool is open. */
let wanted: { full: string; at: number } | null = null;
const WANTED = 'milo:open-repo';
export function takeRepo(full: string) {
  wanted = { full, at: Date.now() };
  window.dispatchEvent(new Event(WANTED));
}
export function useWantedRepo() {
  const [repo, setRepo] = useState(wanted);
  useEffect(() => {
    const change = () => setRepo(wanted);
    change();
    window.addEventListener(WANTED, change);
    return () => window.removeEventListener(WANTED, change);
  }, []);
  return repo;
}
