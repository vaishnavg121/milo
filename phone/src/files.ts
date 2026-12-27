import { registerPlugin } from '@capacitor/core';
import type { PhoneFile } from '../../src/shared/phone';
import { ask } from './bridge';

/** MiloFiles.java. A file lies in the app's own cache until the user saves, opens or shares it. */
export interface FilesPlugin {
  begin(file: { name: string }): Promise<{ id: string }>;
  add(part: { id: string; /** base64 */ data: string }): Promise<void>;
  /** Into Android's Downloads. `saved` is false on phones older than Android 10, where the user picks a place by sharing. */
  save(file: { id: string }): Promise<{ saved: boolean }>;
  /** `opened` is false when no app on this phone can show it. */
  open(file: { id: string }): Promise<{ opened: boolean }>;
  share(file: { id: string }): Promise<void>;
}
export const phoneFiles = registerPlugin<FilesPlugin>('MiloFiles', { web: () => import('./filesStandIn').then((m) => new m.FilesStandIn()) });

/** Asks for one part after the other. All parts are of the same version of the file, or this fails. */
export async function readFile(file: Pick<PhoneFile, 'project' | 'path'>, each: (base64: string, share: number) => Promise<void> | void, stop?: AbortSignal) {
  let at: number | null = 0;
  let stamp: string | undefined;
  while (at !== null) {
    const part: Awaited<ReturnType<typeof ask<'phone.file'>>> = await ask('phone.file', { project: file.project, path: file.path, at, ...(stamp !== undefined && { stamp }) });
    if (stop?.aborted) throw new Error('Stopped.');
    stamp = part.stamp;
    at = part.next;
    await each(part.data, part.next === null ? 1 : part.next / part.bytes);
  }
  return stamp!;
}
export const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
/** The whole file onto this phone. */
export async function fetchToPhone(file: PhoneFile, progress: (share: number) => void, stop?: AbortSignal) {
  const { id } = await phoneFiles.begin({ name: file.name });
  await readFile(file, async (data, share) => {
    await phoneFiles.add({ id, data });
    progress(share);
  }, stop);
  return id;
}
