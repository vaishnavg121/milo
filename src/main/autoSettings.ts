import { lstat, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const read = async (file: string) => {
  const info = await lstat(file).catch(() => null);
  if (info && !info.isFile()) throw Error(`${path.basename(file)} in the project is not an ordinary file.`);
  return info ? readFile(file, 'utf8') : '';
};
const nameOf = (line: string) => /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/.exec(line)?.[1];

/**
 * Writes values that the user entered into the project's .env file, and keeps that file out of Git. They are never
 * shown again, logged, or given to an agent.
 */
async function add(root: string, values: string[][]) {
  for (const [, value] of values) if (/[\r\n\0]/.test(value)) throw Error('A value cannot have more than one line.');
  const file = path.join(root, '.env');
  const ignore = path.join(root, '.gitignore');
  const rules = await read(ignore);
  // First out of Git, then the secret.
  if (!rules.split(/\r?\n/).some((l) => ['.env', '/.env', '.env*', '*.env'].includes(l.trim()))) await writeFile(ignore, `${rules}${rules && !rules.endsWith('\n') ? '\n' : ''}.env\n`);
  const lines = (await read(file)).split(/\r?\n/).filter((l, i, all) => l || i < all.length - 1);
  for (const [name, value] of values) {
    const text = `${name}=${/^[\w.:/@+=~-]*$/.test(value) ? value : JSON.stringify(value)}`;
    const at = lines.findIndex((l) => nameOf(l) === name);
    if (at < 0) lines.push(text);
    else lines[at] = text;
  }
  await writeFile(file, `${lines.join('\n')}\n`, { mode: 0o600 });
}
export const addSettings = Object.assign(add, {
  /** Whether all of these have a value already. */
  has: async (root: string, names: string[]) => {
    const lines = (await read(path.join(root, '.env'))).split(/\r?\n/);
    return names.every((n) => lines.some((l) => nameOf(l) === n && l.split('=').slice(1).join('=').trim()));
  },
});
