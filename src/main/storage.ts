import { readdir, stat, statfs } from 'node:fs/promises';
import path from 'node:path';
import type { StorageView } from '../shared/storage';

/** What stands in Milo's folder, by the name of its first part. Everything else there can be made again. */
const PARTS: [keyof StorageView['parts'], RegExp][] = [
  ['conversations', /^(?:milo\.sqlite3(?:-wal|-shm)?|conversation-records)$/],
  ['files', /^attachments$/],
  ['models', /^(?:voice|media|model-tests)$/],
  ['work', /^(?:auto-work|team-work)$/],
  ['added', /^(?:skills|skill-reading|plugins|fonts|icon)$/],
];
async function size(place: string): Promise<number> {
  try {
    const s = await stat(place);
    if (!s.isDirectory()) return s.size;
    let sum = 0;
    // A link inside leads to something that is not Milo's, such as the packages of a project.
    for (const e of await readdir(place, { withFileTypes: true })) if (!e.isSymbolicLink()) sum += await size(path.join(place, e.name));
    return sum;
  } catch {
    return 0; // Locked or gone in the meantime.
  }
}

/** How much room Milo takes. It only looks. `openCode`: the folder of OpenCode's own data, which Milo does not touch. */
export async function storageView(folder: string, openCode: string): Promise<StorageView> {
  const parts: StorageView['parts'] = { conversations: 0, files: 0, models: 0, work: 0, added: 0, temporary: 0 };
  for (const name of await readdir(folder).catch(() => [])) parts[PARTS.find(([, is]) => is.test(name))?.[0] || 'temporary'] += await size(path.join(folder, name));
  const history = await Promise.all(['opencode.db', 'opencode.db-wal'].map((n) => size(path.join(openCode, n))));
  const disk = await statfs(folder).catch(() => null);
  return { parts, openCode: history[0] + history[1], free: disk ? disk.bavail * disk.bsize : null };
}
