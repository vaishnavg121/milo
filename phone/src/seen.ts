/**
 * What the computer showed last, so that the app opens with the user's conversations while it is away. It lies in the
 * app's own storage, which Android keeps from other apps and out of backups, and goes when this phone is disconnected
 * or was removed on the computer.
 */
const MOST = 60;
const WRITE_MS = 2000;
type Entry = { key: string; at: number; value: unknown };

let opened: Promise<IDBDatabase> | null = null;
const base = () =>
  (opened ??= new Promise((done, failed) => {
    const asked = indexedDB.open('milo.seen', 1);
    asked.onupgradeneeded = () => asked.result.createObjectStore('seen', { keyPath: 'key' }).createIndex('at', 'at');
    asked.onsuccess = () => done(asked.result);
    asked.onerror = () => failed(asked.error);
  }));
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const change = (await base()).transaction('seen', mode);
  const asked = work(change.objectStore('seen'));
  await new Promise<void>((done, failed) => {
    change.oncomplete = () => done();
    change.onabort = change.onerror = () => failed(change.error);
  });
  return asked?.result;
}

const waiting = new Map<string, unknown>();
let timer: ReturnType<typeof setTimeout> | undefined;
function write() {
  clearTimeout(timer);
  timer = undefined;
  const entries = [...waiting].map(([key, value]): Entry => ({ key, value, at: Date.now() }));
  waiting.clear();
  if (!entries.length) return;
  void run('readwrite', (store) => {
    for (const e of entries) store.put(e);
    // The oldest make room.
    const all = store.index('at').getAllKeys();
    all.onsuccess = () => all.result.slice(0, Math.max(0, all.result.length - MOST)).forEach((key) => store.delete(key));
  }).catch(() => {});
}
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && write());

export function keep(key: string, value: unknown) {
  waiting.set(key, value);
  timer ??= setTimeout(write, WRITE_MS);
}
export async function lastSeen<T>(key: string): Promise<T | null> {
  if (waiting.has(key)) return waiting.get(key) as T;
  return run<Entry>('readonly', (store) => store.get(key)).then((e) => (e ? (e.value as T) : null), () => null);
}
/** These, or everything. */
export function forgetSeen(keys?: string[]) {
  if (keys && !keys.length) return;
  if (keys) keys.forEach((key) => waiting.delete(key));
  else waiting.clear();
  void run('readwrite', (store) => {
    if (keys) for (const key of keys) store.delete(key);
    else store.clear();
  }).catch(() => {});
}
