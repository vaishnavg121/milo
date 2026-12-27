import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { useSyncExternalStore } from 'react';
import { newestPhone, RELEASES_API, type PhoneRelease } from './release';

/** MiloUpdate.java. It takes files only from Milo's own releases page and compares the checksum before Android sees them. */
export interface UpdatePlugin {
  me(): Promise<{ build: number; key: string }>;
  download(file: { url: string; bytes: number; sha256: string }): Promise<void>;
  /** Opens Android's own question. `allowed` is false when the user first has to let Milo install apps; that page is open then. */
  install(): Promise<{ allowed: boolean }>;
  addListener(event: 'progress', listener: (now: { done: number }) => void): Promise<PluginListenerHandle>;
}
const native = registerPlugin<UpdatePlugin>('MiloUpdate', { web: () => import('./updateStandIn').then((m) => new m.UpdateStandIn()) });

export type PhoneUpdate = {
  /** found: a newer one can replace this app. other: it is signed with another key, so this app has to be removed first. ready: Android has been asked, or waits for the permission. */
  state: 'none' | 'found' | 'other' | 'downloading' | 'ready';
  /** 0 when this is not the installed app. */
  build: number;
  release: PhoneRelease | null;
  done: number;
  looking: boolean;
  lookedAt: number;
  permission: boolean;
  error: string;
};
const EVERY = 6 * 60 * 60_000;
let now: PhoneUpdate = { state: 'none', build: 0, release: null, done: 0, looking: false, lookedAt: 0, permission: false, error: '' };
const listeners = new Set<() => void>();
function set(next: Partial<PhoneUpdate>) {
  now = { ...now, ...next };
  for (const l of listeners) l();
}
export const useUpdate = () => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => now);

/** Looks for a newer version: by itself when the app comes to the front, at most every few hours, or because the user asked. */
export async function look(asked = false) {
  if (now.looking || now.state === 'downloading' || (!asked && Date.now() - now.lookedAt < EVERY)) return;
  set({ looking: true, ...(asked && { error: '' }) });
  try {
    const me = await native.me();
    if (!me.build) return;
    set({ build: me.build });
    const answer = await fetch(RELEASES_API, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20_000) });
    if (!answer.ok) throw new Error(String(answer.status));
    const release = newestPhone(await answer.json(), me.build);
    set({ lookedAt: Date.now() });
    // A file that is already here stays, unless there is a newer one.
    if (now.state === 'ready' && release?.sha256 === now.release?.sha256) return;
    set({ release, done: 0, permission: false, state: !release ? 'none' : release.key === me.key ? 'found' : 'other' });
  } catch {
    if (asked) set({ error: 'Milo could not reach the downloads page. Check your internet connection and try again.' });
  } finally {
    set({ looking: false });
  }
}

/** Downloads, checks, and lets Android ask. */
export async function update() {
  const { release, state } = now;
  if (!release || state !== 'found') return;
  set({ state: 'downloading', done: 0, error: '' });
  const progress = await native.addListener('progress', ({ done }) => set({ done }));
  try {
    await native.download({ url: release.url, bytes: release.bytes, sha256: release.sha256 });
    set({ state: 'ready' });
  } catch {
    return set({ state: 'found', error: 'The new version could not be downloaded. Try again.' });
  } finally {
    void progress.remove();
  }
  await install();
}
export async function install() {
  try {
    const { allowed } = await native.install();
    set({ permission: !allowed, error: '' });
  } catch {
    // The file is gone or was changed. It is fetched again.
    set({ state: 'found', error: 'The new version could not be opened. Download it again.' });
  }
}
