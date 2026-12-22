import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execute = promisify(execFile);
type Git = (cwd: string, args: string[]) => Promise<string>;

const defaultGit: Git = (cwd, args) =>
  execute('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', cwd, ...args], {
    windowsHide: true,
    timeout: 20_000,
    maxBuffer: 8 * 1024 * 1024,
    env: { PATH: process.env.PATH || '', SystemRoot: process.env.SystemRoot || '', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' },
  }).then((r) => r.stdout);

const same = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const inside = (parent: string, child: string) => {
  const r = path.relative(path.resolve(parent), path.resolve(child));
  return !r || (!r.startsWith('..') && !path.isAbsolute(r));
};

export type WorktreeChange = { path: string; status: string };

/**
 * Prepared, internal worktree operations for a future parallel mode (v0.10.3). No UI and no IPC call
 * them yet. Each change needs an explicit `authorized: true` from a caller that asked you; nothing
 * merges, nothing forces, and a worktree with any change is never removed.
 */
export class WorktreeManager {
  constructor(private git: Git = defaultGit) {}

  /** A new worktree's folder: absolute, outside the repository, not existing, with an existing parent. */
  validatePath(repositoryRoot: string, target: string): string | null {
    if (!path.isAbsolute(target)) return 'Choose an absolute folder for the worktree.';
    if (inside(repositoryRoot, target)) return 'The worktree folder must be outside the repository itself.';
    if (existsSync(target)) return 'That folder already exists. Choose a new one.';
    if (!existsSync(path.dirname(target))) return 'The parent folder does not exist.';
    if (same(path.parse(target).root, path.dirname(target))) return 'Choose a folder below a drive root, not the root itself.';
    return null;
  }

  async validateBranch(repositoryRoot: string, branch: string): Promise<string | null> {
    try {
      await this.git(repositoryRoot, ['check-ref-format', '--branch', branch]);
    } catch {
      return `"${branch}" is not a valid branch name.`;
    }
    const exists = await this.git(repositoryRoot, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]).then(() => true, () => false);
    return exists ? `Branch "${branch}" already exists. Choose a new name.` : null;
  }

  /** Create an isolated worktree on a new branch from `base` (default HEAD), after you authorized it. */
  async create(input: { repositoryRoot: string; target: string; branch: string; base?: string; authorized: boolean }) {
    if (input.authorized !== true) throw Error('Creating a worktree needs your explicit approval.');
    const top = (await this.git(input.repositoryRoot, ['rev-parse', '--show-toplevel'])).trim();
    if (!same(top, input.repositoryRoot)) throw Error('Open the repository’s top folder to create a worktree.');
    const problem = this.validatePath(top, input.target) || (await this.validateBranch(top, input.branch));
    if (problem) throw Error(problem);
    const base = input.base || 'HEAD';
    const commit = (await this.git(top, ['rev-parse', '--verify', `${base}^{commit}`])).trim();
    const dirty = Boolean((await this.git(top, ['status', '--porcelain=v1'])).trim());
    await this.git(top, ['worktree', 'add', '-b', input.branch, input.target, commit]);
    return {
      path: input.target,
      branch: input.branch,
      base: commit.slice(0, 12),
      notes: dirty ? ['The main folder has uncommitted changes; they are not in the new worktree.'] : [],
    };
  }

  /** Uncommitted changes inside a worktree. */
  async changes(worktree: string): Promise<WorktreeChange[]> {
    const out = await this.git(worktree, ['status', '--porcelain=v1', '-z', '--untracked-files=normal']);
    const rows = out.split('\0').filter(Boolean);
    const result: WorktreeChange[] = [];
    for (let i = 0; i < rows.length; i++) {
      result.push({ status: rows[i].slice(0, 2), path: rows[i].slice(3) });
      if (/[RC]/.test(rows[i].slice(0, 2))) i++;
    }
    return result;
  }

  /**
   * Files both sides touched: uncommitted or committed since the fork in the worktree, and
   * uncommitted or committed since the fork in the main folder. Overlap means a merge needs review.
   */
  async conflicts(repositoryRoot: string, worktree: string) {
    const mainHead = (await this.git(repositoryRoot, ['rev-parse', 'HEAD'])).trim();
    const wtHead = (await this.git(worktree, ['rev-parse', 'HEAD'])).trim();
    const base = (await this.git(repositoryRoot, ['merge-base', mainHead, wtHead])).trim();
    const committed = async (cwd: string, head: string) => (await this.git(cwd, ['diff', '--name-only', base, head])).split(/\r?\n/).filter(Boolean);
    const main = new Set([...(await committed(repositoryRoot, mainHead)), ...(await this.changes(repositoryRoot)).map((c) => c.path)]);
    const other = new Set([...(await committed(worktree, wtHead)), ...(await this.changes(worktree)).map((c) => c.path)]);
    return { base: base.slice(0, 12), overlapping: [...other].filter((f) => main.has(f)).sort(), worktreeOnly: [...other].filter((f) => !main.has(f)).sort() };
  }

  /** Remove a clean, unlocked linked worktree after you authorized it. Never forced; the branch is kept. */
  async remove(input: { repositoryRoot: string; worktree: string; authorized: boolean }) {
    if (input.authorized !== true) throw Error('Removing a worktree needs your explicit approval.');
    if (same(input.repositoryRoot, input.worktree)) throw Error('The main folder is not a removable worktree.');
    const list = await this.git(input.repositoryRoot, ['worktree', 'list', '--porcelain']);
    const block = list.split(/\r?\n\r?\n/).find((b) => {
      const line = b.split(/\r?\n/).find((l) => l.startsWith('worktree '));
      return line && same(line.slice(9), input.worktree);
    });
    if (!block) throw Error('That folder is not a worktree of this repository.');
    if (/^locked/m.test(block)) throw Error('That worktree is locked. Unlock it in Git first.');
    if ((await this.changes(input.worktree)).length) throw Error('That worktree has uncommitted changes. Commit or discard them yourself first; Milo never deletes them.');
    await this.git(input.repositoryRoot, ['worktree', 'remove', input.worktree]);
    return { removed: input.worktree };
  }
}
