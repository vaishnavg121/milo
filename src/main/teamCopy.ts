import { execFile } from 'node:child_process';
import { copyFile, lstat, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { git, PRIVATE } from './autoGit';

const execute = promisify(execFile);
const MOST_FILES = 8000;
const MOST_BYTES = 300_000_000;
/** Made by programs or packages: never copied, and never brought into the project. */
const MADE = /(^|\/)(\.git|\.milo|node_modules|__pycache__|\.venv|venv|\.next|\.cache)(\/|$)/;
const slashes = (f: string) => f.replaceAll('\\', '/');
const setting = (f: string) => /^\.env(\..+)?$/.test(path.basename(f));

/** The project's own files, without what Git ignores. Works with and without a Git history. */
export async function filesOf(root: string): Promise<string[]> {
  const listed = await git(root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z').catch(() => null);
  if (listed !== null) return [...new Set(listed.split('\0'))].filter((f) => f && !MADE.test(f));
  const found: string[] = [];
  const folders = [''];
  while (folders.length && found.length <= MOST_FILES) {
    const folder = folders.shift()!;
    for (const e of await readdir(path.join(root, folder), { withFileTypes: true }).catch(() => [])) {
      const name = folder ? `${folder}/${e.name}` : e.name;
      if (e.isDirectory() ? MADE.test(name) || /^(dist|build|out|target|coverage)$/.test(e.name) : !e.isFile()) continue;
      if (e.isDirectory()) folders.push(name);
      else found.push(name);
    }
  }
  return found;
}

/**
 * A copy of the project as it is right now, also what is not committed. The user's own Git history is not touched: the
 * copy has a small one of its own, only to tell later what the agent changed.
 */
export async function openCopy(root: string, folder: string): Promise<void> {
  await closeCopy(folder);
  const files = (await filesOf(root)).filter((f) => !PRIVATE.test(f));
  const kept: string[] = [];
  let size = 0;
  for (const f of files) {
    const info = await lstat(path.join(root, f)).catch(() => null);
    if (!info?.isFile()) continue;
    size += info.size;
    kept.push(f);
    if (kept.length > MOST_FILES || size > MOST_BYTES) throw Error('This project is too large to give each agent a copy of its own. Ask them one after another instead.');
  }
  await mkdir(folder, { recursive: true });
  const made = new Set<string>();
  for (const f of kept) {
    const dir = path.dirname(path.join(folder, f));
    if (!made.has(dir)) await mkdir(dir, { recursive: true });
    made.add(dir);
    await copyFile(path.join(root, f), path.join(folder, f));
  }
  await git(folder, 'init', '-q');
  await writeFile(path.join(folder, '.git', 'info', 'exclude'), 'node_modules\n.milo\n.env\n.env.*\n');
  await git(folder, 'add', '-A', '-f', '--', '.').catch((e: Error) => {
    if (kept.length) throw e;
  });
  await git(folder, '-c', 'user.name=Milo', '-c', 'user.email=milo@localhost', 'commit', '-q', '--allow-empty', '--no-verify', '-m', 'The project as it was');
  // After the first commit, so that neither is ever part of it. Installed packages are shared, not copied.
  if ((await lstat(path.join(root, 'node_modules')).catch(() => null))?.isDirectory()) await symlink(path.join(root, 'node_modules'), path.join(folder, 'node_modules'), 'junction').catch(() => {});
  for (const f of await readdir(root)) if (setting(f)) await copyFile(path.join(root, f), path.join(folder, f)).catch(() => {});
}

/** Removes a copy. The link to the shared packages goes first, so that nothing behind it can be touched. */
export async function closeCopy(folder: string) {
  if (!(await lstat(folder).catch(() => null))) return;
  const link = path.join(folder, 'node_modules');
  if ((await lstat(link).catch(() => null))?.isSymbolicLink()) await unlink(link).catch(() => rm(link).catch(() => {}));
  if ((await lstat(link).catch(() => null))?.isSymbolicLink()) throw Error('A copy of the project could not be removed safely.');
  await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

/** What the agent changed in its copy. */
export async function changesIn(folder: string): Promise<{ files: string[]; removed: string[] }> {
  await git(folder, 'add', '-A');
  const first = await git(folder, 'rev-list', '--max-parents=0', 'HEAD');
  const parts = (await git(folder, 'diff', '--cached', '--no-renames', '--name-status', '-z', first)).split('\0');
  const files: string[] = [];
  const removed: string[] = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const file = slashes(parts[i + 1]);
    if (!MADE.test(file) && !PRIVATE.test(file)) (parts[i] === 'D' ? removed : files).push(file);
  }
  return { files, removed };
}
export async function diffOf(folder: string): Promise<string> {
  const { files, removed } = await changesIn(folder);
  const all = [...files, ...removed];
  return all.length ? git(folder, 'diff', '--cached', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', await git(folder, 'rev-list', '--max-parents=0', 'HEAD'), '--', ...all) : '';
}

const read = (file: string) => readFile(file).catch(() => null);
const binary = (b: Buffer | null) => Boolean(b?.subarray(0, 8000).includes(0));

/** One file with both sides' changes. `clash` when they changed the same lines: the text then holds conflict marks. */
async function together(ours: Buffer, base: Buffer, theirs: Buffer): Promise<{ text: Buffer; clash: boolean }> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'milo-join-'));
  try {
    const names = ['project', 'before', 'agent'].map((n) => path.join(dir, n));
    await Promise.all([ours, base, theirs].map((b, i) => writeFile(names[i], b)));
    const run = await execute('git', ['merge-file', '-p', '-L', 'the project', '-L', 'before', '-L', 'this agent', ...names], { cwd: dir, windowsHide: true, encoding: 'buffer', maxBuffer: 50_000_000 }).then(
      (r) => ({ text: r.stdout, clash: false }),
      (e: { code?: unknown; stdout?: Buffer }) => {
        // The exit code is the number of places that clash.
        if (typeof e.code !== 'number' || e.code >= 128 || !e.stdout) throw Error('Git could not bring the changes together.');
        return { text: e.stdout, clash: true };
      },
    );
    return run;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

type Plan = { file: string; content: Buffer | null; clash: boolean };
/** What each changed file would be in the project. Nothing is written here. */
async function plan(root: string, folder: string): Promise<Plan[]> {
  const { files } = await changesIn(folder);
  const first = await git(folder, 'rev-list', '--max-parents=0', 'HEAD');
  const real = await realpath(root);
  const out: Plan[] = [];
  for (const file of files) {
    const target = path.join(real, file);
    // No link in the project may lead a write outside of it.
    let parent = path.dirname(target);
    while (!(await lstat(parent).catch(() => null))) parent = path.dirname(parent);
    const inside = path.relative(real, await realpath(parent));
    if (inside.startsWith('..') || path.isAbsolute(inside) || (await lstat(target).catch(() => null))?.isSymbolicLink()) throw Error(`“${file}” leads outside the project, so nothing was added.`);
    if ((await lstat(path.join(folder, file))).isSymbolicLink()) throw Error(`“${file}” is a link, so nothing was added.`);
    const theirs = (await read(path.join(folder, file)))!;
    const ours = await read(target);
    const base = await execute('git', ['-C', folder, 'show', `${first}:${file}`], { windowsHide: true, encoding: 'buffer', maxBuffer: 50_000_000 }).then((r) => r.stdout, () => null);
    if (ours?.equals(theirs)) continue;
    if (ours === null ? base === null : base?.equals(ours)) out.push({ file, content: theirs, clash: false });
    // Removed from the project meanwhile, or not text: the user decides.
    else if (ours === null || binary(ours) || binary(theirs)) out.push({ file, content: null, clash: true });
    else {
      const both = await together(ours, base || Buffer.alloc(0), theirs);
      out.push({ file, content: both.text, clash: both.clash });
    }
  }
  return out;
}

/** Puts the agent's changes into the project as uncommitted changes, all of them or none. */
export async function addCopy(root: string, folder: string): Promise<{ added: string[]; conflicts: string[] }> {
  const files = await plan(root, folder);
  const conflicts = files.filter((f) => f.clash).map((f) => f.file);
  if (conflicts.length) return { added: [], conflicts };
  for (const f of files) {
    await mkdir(path.dirname(path.join(root, f.file)), { recursive: true });
    await writeFile(path.join(root, f.file), f.content!);
  }
  return { added: files.map((f) => f.file), conflicts: [] };
}

/** A new copy of the project as it is now with the agent's changes on top, marked where both changed the same lines. */
export async function renewCopy(root: string, folder: string): Promise<string[]> {
  const files = await plan(root, folder);
  const own = new Map(await Promise.all(files.map(async (f) => [f.file, f.content || (await read(path.join(folder, f.file)))!] as const)));
  await openCopy(root, folder);
  for (const [file, content] of own) {
    await mkdir(path.dirname(path.join(folder, file)), { recursive: true });
    await writeFile(path.join(folder, file), content);
  }
  return files.filter((f) => f.clash).map((f) => f.file);
}
