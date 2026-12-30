import { cp, lstat, mkdir, readFile, readdir, rm, stat, symlink, unlink } from 'node:fs/promises';
import path from 'node:path';
import { git, saveStep, type AutoGitState } from './autoGit';

/**
 * A copy of the project for one step (a Git worktree), so that several agents work at the same time and never see
 * each other's half-finished files. Milo joins a copy into the project once its step is accepted.
 */
const MOST_FILES = 400;
const MOST_BYTES = 60_000_000;

/** Whether this project can be worked on in copies; the reason when it cannot. */
export async function canCopy(root: string, state: AutoGitState | undefined): Promise<string> {
  if (!state?.on) return 'Agents work one after another, because steps are not saved in Git.';
  if (!(await git(root, 'rev-parse', '--verify', 'HEAD').catch(() => ''))) return 'Nothing is saved in Git yet.';
  const loose = await untracked(root);
  if (loose.length > MOST_FILES) return 'Agents work one after another, because the project has many files that are not in Git.';
  let size = 0;
  for (const f of loose) size += (await stat(path.join(root, f)).catch(() => null))?.size || 0;
  return size > MOST_BYTES ? 'Agents work one after another, because the project has large files that are not in Git.' : '';
}
const untracked = async (root: string) => (await git(root, 'ls-files', '--others', '--exclude-standard', '-z').catch(() => '')).split('\0').filter((f) => f && !/^\.milo\//.test(f));

export async function openPlace(root: string, state: AutoGitState, folder: string): Promise<string> {
  await closePlace(root, folder);
  // Only what is saved is in a copy: files that nobody has saved yet come first.
  const loose = await untracked(root);
  if (loose.length) await saveStep(root, state, loose, 'Files of the project');
  await mkdir(path.dirname(folder), { recursive: true });
  await git(root, 'worktree', 'add', '--detach', '--force', folder, 'HEAD');
  // Installed packages are shared, not copied. The program's own settings are needed to run it.
  if ((await lstat(path.join(root, 'node_modules')).catch(() => null))?.isDirectory()) await symlink(path.join(root, 'node_modules'), path.join(folder, 'node_modules'), 'junction').catch(() => {});
  for (const f of await readdir(root).catch(() => [])) if (/^\.env(\..+)?$/.test(f)) await cp(path.join(root, f), path.join(folder, f), { force: false }).catch(() => {});
  return git(folder, 'rev-parse', 'HEAD');
}

/** Removes a copy. The link to the shared packages goes first, so that nothing behind it can be touched. */
export async function closePlace(root: string, folder: string) {
  const info = await lstat(folder).catch(() => null);
  if (info) {
    const link = path.join(folder, 'node_modules');
    if ((await lstat(link).catch(() => null))?.isSymbolicLink()) await unlink(link).catch(() => rm(link).catch(() => {}));
    if ((await lstat(link).catch(() => null))?.isSymbolicLink()) throw Error('A copy of the project could not be removed safely.');
    await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  await git(root, 'worktree', 'prune').catch(() => {});
}

/**
 * Agents may not delete, so they empty the files they only tried something with. New, empty and named like a trial:
 * such a file goes with the copy instead of into the user's project.
 */
const TRIAL = /^(?:probe|trial|try|tmp|temp|scratch|debug|check)(?:[-_.\d]|$)/i;
async function dropTrials(folder: string) {
  for (const f of await untracked(folder))
    if (TRIAL.test(path.posix.basename(f)) && (await stat(path.join(folder, f)).catch(() => null))?.size === 0) await unlink(path.join(folder, f)).catch(() => {});
}

/** A tester gives its report as an answer. One that wrote it into a file as well leaves that in the user's project. */
export async function dropReports(root: string, since: number) {
  for (const f of (await untracked(root)).filter((f) => /^[^/]+\.json$/i.test(f)).slice(0, 20)) {
    const at = await stat(path.join(root, f)).catch(() => null);
    if (!at || at.size > 100_000 || at.mtimeMs < since) continue;
    try {
      const v = JSON.parse(await readFile(path.join(root, f), 'utf8'));
      if (typeof v?.works === 'boolean' && typeof v.summary === 'string' && Array.isArray(v.issues)) await unlink(path.join(root, f));
    } catch { /* Not a report. */ }
  }
}

export type Joined = { ok: true; commit: string } | { ok: false; why: 'conflict'; files: string[] } | { ok: false; why: 'moved' };

/**
 * Brings a copy onto the newest state of the project, with its own changes on top. "moved": the project had gone on
 * meanwhile and the changes fit, so the checks have to run once more before they are joined.
 */
export async function refreshPlace(root: string, folder: string, files: string[], message: string): Promise<Joined | { ok: true; commit: '' }> {
  await dropTrials(folder);
  const head = await git(root, 'rev-parse', 'HEAD');
  const commit = await saveStep(folder, { on: true, note: '', branch: '' }, files, message);
  const base = commit ? await git(folder, 'rev-parse', 'HEAD~1') : await git(folder, 'rev-parse', 'HEAD');
  if (base === head) return commit ? { ok: true, commit: await git(folder, 'rev-parse', 'HEAD') } : { ok: true, commit: '' };
  const own = commit ? await git(folder, 'rev-parse', 'HEAD') : '';
  await git(folder, 'checkout', '--detach', '--force', head);
  if (!own) return { ok: true, commit: '' };
  const clash = await git(folder, 'cherry-pick', '--no-commit', own).then(() => false, () => true);
  const open = clash ? (await git(folder, 'diff', '--name-only', '--diff-filter=U', '-z').catch(() => '')).split('\0').filter(Boolean) : [];
  // The changes stay in the files, unsaved, with marks where both sides changed the same lines.
  await git(folder, 'reset', '-q');
  return clash ? { ok: false, why: 'conflict', files: open } : { ok: false, why: 'moved' };
}

/**
 * Gives a copy what other steps finished meanwhile, while its own work is still under way. Null: nothing was new.
 * Never leaves a saved step in the copy, so it can be asked as often as needed.
 */
export async function catchUp(root: string, folder: string, files: string[], message: string) {
  if ((await git(root, 'rev-parse', 'HEAD')) === (await git(folder, 'rev-parse', 'HEAD'))) return null;
  return refreshPlace(root, folder, files, message);
}

/** Puts one saved step of a copy into the project itself. */
export async function joinPlace(root: string, state: AutoGitState, commit: string): Promise<string> {
  const current = await git(root, 'symbolic-ref', '--short', 'HEAD').catch(() => '');
  if (current !== state.branch) throw Error(`The project is on another branch now (${current || 'none'}).`);
  try {
    await git(root, 'cherry-pick', '--allow-empty', commit);
  } catch (e) {
    await git(root, 'cherry-pick', '--abort').catch(() => {});
    throw Error(`The finished step could not be joined: ${(e as Error).message.replace(/^Command failed:.*\n/, '').split('\n').slice(0, 3).join(' ').slice(0, 300)}`);
  }
  return git(root, 'rev-parse', '--short', 'HEAD');
}
