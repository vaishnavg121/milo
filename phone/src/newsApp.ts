import { registerPlugin } from '@capacitor/core';
import { useEffect, useSyncExternalStore } from 'react';
import { base64url } from '../../src/shared/phone';
import type { RoutinesForPhone } from '../../src/shared/routines';
import { pairing, useWatch } from './bridge';
import { readKept, take, type Notice } from './tidings';

export type NewsState = { /** The user wants to be told. */ on: boolean; words: boolean; /** Android lets Milo notify. */ allowed: boolean; kept: string };
/** MiloNews.java */
export interface NewsPlugin {
  state(): Promise<NewsState>;
  /** Android asks the user the first time. Off when it does not allow it. */
  set(o: { on: boolean; words: boolean; /** What the look in the background needs to reach the computer. Kept encrypted. */ link: string }): Promise<NewsState>;
  /** `clear`: the user has Milo open, so nothing needs to stand among the notifications. */
  tell(o: { kept: string; show: Notice[]; gone: string[]; clear: boolean; link: string }): Promise<void>;
}
const native = registerPlugin<NewsPlugin>('MiloNews', { web: () => import('./newsStandIn').then((m) => new m.NewsStandIn()) });

const link = () => {
  const known = pairing();
  return known ? JSON.stringify({ secret: base64url(known.keys.secret), host: known.host }) : '';
};
export const newsState = () => native.state();
export async function setNews(on: boolean, words: boolean) {
  const now = await native.set({ on, words, link: link() });
  if (latest) await settle(latest);
  return now;
}

let latest: RoutinesForPhone | null = null;
const listeners = new Set<() => void>();
/** One after the other: each builds on what the one before kept. */
let line: Promise<unknown> = Promise.resolve();
const settle = (got: RoutinesForPhone) => (line = line.then(async () => {
  const now = await native.state();
  if (!now.on || !link()) return;
  const { kept, show, gone } = take(readKept(now.kept), got, now.words);
  // Android leaves an app running for a while after the user went elsewhere: then they are told from here, at once.
  const open = document.visibilityState === 'visible';
  await native.tell({ kept: JSON.stringify(kept), show: open ? [] : show, gone, clear: open, link: link() });
}).catch(() => {}));

/** What the routines have to say, followed while Milo is open. Null: the Milo on the computer has none. Used once, by the sidebar. */
export function useNews() {
  const { value } = useWatch('phone.news', undefined);
  useEffect(() => {
    latest = value;
    for (const l of listeners) l();
    if (value) void settle(value);
  }, [value]);
  useEffect(() => {
    const seen = () => void (document.visibilityState === 'visible' && latest && settle(latest));
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, []);
  return value;
}
/** The same for others, without asking the computer twice. */
export const useNewsNow = () => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => latest);
