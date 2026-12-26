import { execFile } from 'node:child_process';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execute = promisify(execFile);
/** Hooks, signing and the file monitor would run programs of the project or ask the user. */
export const git = async (root: string, ...args: string[]) =>
  (await execute('git', ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', '--literal-pathspecs', '-C', root, ...args], {
    windowsHide: true, timeout: 20_000, maxBuffer: 4_000_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  })).stdout.trim();

/** Never saved, whatever the project's own ignore file says. */
export const PRIVATE = /(^|\/)(\.env(\..*)?|\.milo|node_modules|id_(rsa|ed25519|ecdsa).*|credentials(\.json)?|[^/]+\.(pem|pfx|p12|key|keystore))(\/|$)/i;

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
    await begin(root);
    return { on: true, note: 'Milo started a Git history for this project.', branch: await git(root, 'symbolic-ref', '--short', 'HEAD').catch(() => '') };
  }
  if (await git(root, 'status', '--porcelain')) return off('The project has changes that are not committed yet, so Milo leaves Git to you.');
  const head = await git(root, 'rev-parse', '--verify', 'HEAD').catch(() => '');
  const current = await git(root, 'symbolic-ref', '--short', 'HEAD').catch(() => '');
  if (!head) {
    await begin(root);
    return { on: true, note: '', branch: current };
  }
  const branch = `milo/auto-${now.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}`;
  await git(root, 'switch', '-c', branch);
  return { on: true, note: `Milo works on its own branch, ${branch}. Your branch ${current || 'before that'} is unchanged.`, branch };
}

/** Copies of a project start from something saved, so a new history begins with an empty entry. */
const begin = (root: string) => git(root, 'commit', '--no-verify', '-q', '--allow-empty', '-m', 'Start of the project');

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

/** What was changed since the last saved step, for whoever judges it, with new files as a whole. */
export async function changesSince(root: string, files: string[], max = 24_000): Promise<string> {
  const wanted = [...new Set(files.map((f) => f.replaceAll('\\', '/')))].filter((f) => f && !f.startsWith('../') && !PRIVATE.test(f)).slice(0, 80);
  if (!wanted.length || !(await git(root, 'rev-parse', '--verify', 'HEAD').catch(() => ''))) return '';
  const diff = await git(root, 'diff', '--no-ext-diff', '--no-textconv', '--no-color', '-U2', 'HEAD', '--', ...wanted).catch(() => '');
  const fresh = (await git(root, 'ls-files', '--others', '--exclude-standard', '-z', '--', ...wanted).catch(() => '')).split('\0').filter(Boolean);
  const parts = diff ? diff.split(/^(?=diff --git )/m) : [];
  for (const f of fresh) {
    const text = await readFile(path.join(root, f), 'utf8').catch(() => '');
    parts.push(`New file ${f}${text.includes('\0') ? ' (not text)' : `:\n${text}`}`);
  }
  // Every file gets its share, so that one long one does not hide the others.
  const share = Math.max(1500, Math.floor(max / Math.max(1, parts.length)));
  let left = max;
  return parts.sort((a, b) => a.length - b.length).map((p, i) => {
    const room = Math.max(share, Math.floor(left / (parts.length - i)));
    const text = p.length > room ? `${p.slice(0, room)}\n[… ${p.length - room} more characters in the file]` : p.trimEnd();
    left -= text.length;
    return text;
  }).join('\n').slice(0, max + 2000);
}
