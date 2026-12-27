import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** A saved key that Milo sees but that can never be read or used: no real key, also on Linux. */
export async function fakeJevKey(folder: string) {
  const file = path.join(folder, 'jev.key');
  await mkdir(folder, { recursive: true });
  await writeFile(file, 'MILO-DPAPI-1\nnot a key');
  return file;
}
