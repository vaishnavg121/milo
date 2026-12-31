import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { inspectZip, unzipSelected } from '../files/archive';

/** A program from its archive, which was compared with its checksum when it came. It gets its name only when it is whole. */
export async function unpacked(home: string, archive: string, name: string): Promise<string> {
  const folder = path.join(home, 'program');
  const program = path.join(folder, name);
  if (existsSync(program)) return program;
  const part = `${folder}.part`;
  await rm(part, { recursive: true, force: true });
  await mkdir(part, { recursive: true });
  const data = await readFile(path.join(home, archive));
  for (const entry of inspectZip(data)) {
    const file = path.posix.basename(entry.name);
    if (file.toLowerCase() === name.toLowerCase() || /^[\w.-]+\.(dll|txt)$/i.test(file)) await writeFile(path.join(part, file), unzipSelected(data, entry));
  }
  await rm(folder, { recursive: true, force: true });
  await rename(part, folder);
  return program;
}
