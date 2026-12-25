import { execFile } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { promisify } from 'node:util';

const execute = promisify(execFile);
/** Hooks, signing and the file monitor would run programs of the project or ask the user. */
const git = async (root: string, ...args: string[]) =>
  (await execute('git', ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', '--literal-pathspecs', '-C', root, ...args], {
    windowsHide: true, timeout: 20_000, maxBuffer: 4_000_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  })).stdout.trim();

/** Never saved, whatever the project's own ignore file says. */
const PRIVATE = /(^|\/)(\.env(\..*)?|\.milo|node_modules|id_(rsa|ed25519|ecdsa).*|credentials(\.json)?|[^/]+\.(pem|pfx|p12|key|keystore))(\/|$)/i;

export type AutoGitState = { on: boolean; note: string; branch: string };

/**
 * Whether Auto Mode may save its steps in this project's Git history. A folder without one gets one. In a
 * project that has one, Milo works on a branch of its own, and only when nothing of the user's is unsaved.
 * It never pushes, and commits carry the user's own name.
 */
export async function openGit(root: string, now = new Date()): Promise<AutoGitState> {
  const off = (note: string): AutoGitState => ({ on: false, note, branch: '' });
  try {
    await git(root, '--version');
  } catch {
    return off('Git is not installed, so steps are not saved in Git.');
  }
  const top = await git(root, 'rev-parse', '--show-toplevel').catch(() => null);
  if (top !== null && (await realpath(top)).toLowerCase() !== (await realpath(root)).toLowerCase()) return off('This folder is part of a larger Git project, so Milo leaves its history alone.');
  const known = async (key: string) => Boolean(await git(root, 'config', key).catch(() => ''));
  if (!(await known('user.name')) || !(await known('user.email'))) return off('Git does not know your name and email yet, so steps are not saved in Git.');
  if (top === null) {
    await git(root, 'init');
    return { on: true, note: 'Milo started a Git history for this project.', branch: await git(root, 'symbolic-ref', '--short', 'HEAD').catch(() => '') };
  }
  if (await git(root, 'status', '--porcelain')) return off('The project has changes that are not committed yet, so Milo leaves Git to you.');
  const head = await git(root, 'rev-parse', '--verify', 'HEAD').catch(() => '');
  const current = await git(root, 'symbolic-ref', '--short', 'HEAD').catch(() => '');
  if (!head) return { on: true, note: '', branch: current };
  const branch = `milo/auto-${now.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}`;
  await git(root, 'switch', '-c', branch);
  return { on: true, note: `Milo works on its own branch, ${branch}. Your branch ${current || 'before that'} is unchanged.`, branch };
}

/** Saves these files as one commit. Null when nothing changed. */
export async function saveStep(root: string, state: AutoGitState, files: string[], message: string): Promise<string | null> {
  const current = await git(root, 'symbolic-ref', '--short', 'HEAD').catch(() => '');
  // Someone moved to another branch meanwhile: that one is not Milo's to write to.
  if (current !== state.branch) throw Error(`The project is on another branch now (${current || 'none'}).`);
  const wanted = [...new Set(files.map((f) => f.replaceAll('\\', '/')))].filter((f) => f && !f.startsWith('../') && !PRIVATE.test(f));
  if (!wanted.length) return null;
  const listed = (await git(root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...wanted)).split('\0').filter(Boolean);
  if (!listed.length) return null;
  await git(root, 'add', '--', ...listed);
  if (!(await git(root, 'diff', '--cached', '--name-only', '--', ...listed))) return null;
  await git(root, 'commit', '--no-verify', '-q', '-m', message.slice(0, 200), '--', ...listed);
  return git(root, 'rev-parse', '--short', 'HEAD');
}

/** What an attempt changed since the last saved step, for whoever judges it. New files are only named. */
export async function changesSince(root: string, files: string[], max = 14_000): Promise<string> {
  const wanted = [...new Set(files.map((f) => f.replaceAll('\\', '/')))].filter((f) => f && !f.startsWith('../') && !PRIVATE.test(f)).slice(0, 60);
  if (!wanted.length || !(await git(root, 'rev-parse', '--verify', 'HEAD').catch(() => ''))) return '';
  const diff = await git(root, 'diff', '--no-ext-diff', '--no-textconv', '--no-color', '-U2', 'HEAD', '--', ...wanted).catch(() => '');
  const fresh = (await git(root, 'ls-files', '--others', '--exclude-standard', '-z', '--', ...wanted).catch(() => '')).split('\0').filter(Boolean);
  return [diff.length > max ? `${diff.slice(0, max)}\n[… the rest is in the files]` : diff, fresh.length ? `New files: ${fresh.join(', ')}` : ''].filter(Boolean).join('\n');
}
