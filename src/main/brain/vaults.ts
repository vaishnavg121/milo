import { lstat, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { FoundVault } from '../../shared/brain';

/** Enough to tell two vaults apart. */
const MOST = 20_000;

/** How many notes lie below this folder, and when one of them was last changed. Nothing in them is read. */
export async function countNotes(folder: string, deep = true): Promise<{ notes: number; changed: number }> {
  let notes = 0, changed = 0;
  const look = async (at: string): Promise<void> => {
    const below: string[] = [], files: string[] = [];
    for (const e of await readdir(at, { withFileTypes: true }).catch(() => [])) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.isSymbolicLink()) continue;
      if (e.isDirectory()) below.push(path.join(at, e.name));
      else if (e.isFile() && /\.md$/i.test(e.name)) files.push(path.join(at, e.name));
    }
    notes += files.length;
    for (const time of await Promise.all(files.map((f) => stat(f).then((s) => s.mtimeMs, () => 0)))) changed = Math.max(changed, time);
    if (deep) for (const next of below) if (notes < MOST) await look(next);
  };
  await look(folder);
  return { notes, changed };
}

/** The vaults that Obsidian knows on this computer. Of its settings only the places are read, and nothing is written there. */
export async function foundVaults(file: string): Promise<FoundVault[]> {
  let places: string[] = [];
  try {
    const known = (JSON.parse(await readFile(file, 'utf8')) as { vaults?: Record<string, { path?: unknown }> }).vaults;
    places = Object.values(known || {}).map((v) => v?.path).filter((p): p is string => typeof p === 'string' && path.isAbsolute(p));
  } catch {
    // Obsidian was never started here, or keeps its list in another way: the user chooses the folder.
  }
  const out: FoundVault[] = [];
  for (const place of [...new Set(places.map((p) => path.resolve(p)))].slice(0, 20)) {
    if (!(await lstat(path.join(place, '.obsidian')).then((x) => x.isDirectory(), () => false))) continue;
    const { notes, changed } = await countNotes(place);
    out.push({ path: place, name: path.basename(place), notes, changed: changed ? new Date(changed).toISOString() : null });
  }
  return out.sort((a, b) => (b.changed || '').localeCompare(a.changed || ''));
}
