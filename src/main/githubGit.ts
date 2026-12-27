import { spawn } from 'node:child_process';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { PRIVATE } from './autoGit';
import type { GitHubProject } from '../shared/github';

/** GitHub refuses files over this size. */
const MOST = 100 * 1024 * 1024;
const TEMPLATE = /(^|\/)\.env\.(example|sample|template|dist)$/i;
const isPrivate = (file: string) => PRIVATE.test(file) && !TEMPLATE.test(file);
/** What keys look like, for `git log -G`. */
const KEYS = '-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-ant-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[abposr]-[A-Za-z0-9-]{10,}';
/** Settings in the project's own Git file that could send a push, or its sign-in, somewhere else. */
const REDIRECTS = /^(include(if)?\.|url\.|http\..*(proxy|ssl|curloptresolve)|remote\..*\.(proxy|vcs|receivepack)$|core\.(gitproxy|sshcommand|askpass)$)/i;

export class GitProblem extends Error {
  constructor(message: string, readonly output = '', readonly missing = false) {
    super(message);
  }
}
type Options = { config?: string[]; env?: Record<string, string>; input?: string; timeout?: number };

/** Hooks, signing and the file monitor would run programs of the project. Line endings stay as the user set them. */
export function run(cwd: string, args: string[], { config = [], env = {}, input, timeout = 20_000 }: Options = {}): Promise<string> {
  const set = ['core.fsmonitor=false', 'core.hooksPath=/dev/null', 'commit.gpgsign=false', ...config].flatMap((c) => ['-c', c]);
  return new Promise((resolve, reject) => {
    const child = spawn('git', [...set, '--literal-pathspecs', '-C', cwd, ...args], { windowsHide: true, shell: false, timeout, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C', ...env } });
    const out: Buffer[] = [];
    let size = 0;
    let err = '';
    child.stdout.on('data', (b: Buffer) => {
      size += b.length;
      if (size > 32_000_000) child.kill();
      else out.push(b);
    });
    child.stderr.on('data', (b: Buffer) => (err = (err + b.toString('utf8')).slice(-8000)));
    child.on('error', (e: NodeJS.ErrnoException) => reject(e.code === 'ENOENT' ? new GitProblem('Git is not installed. Install Git for Windows, then start Milo again.', '', true) : e));
    child.on('close', (code, signal) => {
      if (code === 0) return resolve(Buffer.concat(out).toString('utf8'));
      const line = err.split('\n').map((l) => l.trim()).find((l) => /^(fatal|error):/.test(l)) || err.trim().split('\n').at(-1) || '';
      reject(new GitProblem(signal ? 'Git took too long and was stopped.' : line.replace(/^(fatal|error):\s*/, '').slice(0, 300) || 'Git could not do this.', err));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input ?? '');
  });
}
const names = (text: string) => text.split('\0').filter(Boolean);

/** owner/name of a remote on GitHub, however its address is written. */
export function repoOfAddress(address: string, web = 'https://github.com'): string | null {
  const value = address.trim();
  const rest = value.startsWith(`${web}/`)
    ? value.slice(web.length + 1)
    : /^(?:https:\/\/(?:[^@/\s]+@)?(?:www\.)?github\.com\/|ssh:\/\/git@github\.com(?::22)?\/|git@github\.com:)(.+)$/i.exec(value)?.[1];
  const m = rest && /^([A-Za-z0-9][A-Za-z0-9-]*)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(rest);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** The project's own Git, read and written only where the folder is a repository of its own. */
export class ProjectGit {
  constructor(private root: string, private web = 'https://github.com') {}
  private git(args: string[], options?: Options) {
    return run(this.root, args, options);
  }
  private async line(...args: string[]) {
    return (await this.git(args).catch(() => '')).trim();
  }

  /** The remote on GitHub: `origin` first. */
  async remote(): Promise<{ name: string; full: string } | null> {
    const all = (await this.line('remote')).split('\n').filter(Boolean).sort((a, b) => Number(b === 'origin') - Number(a === 'origin'));
    for (const name of all) {
      const to = (await this.line('remote', 'get-url', '--push', '--all', name)).split('\n').filter(Boolean);
      const full = to.length === 1 ? repoOfAddress(to[0], this.web) : null;
      if (full) return { name, full };
    }
    return null;
  }
  private async changed() {
    const head = await this.line('rev-parse', '--verify', '-q', 'HEAD');
    const known = names(await this.git(head ? ['diff', '--name-only', '--no-renames', '-z', 'HEAD'] : ['ls-files', '--cached', '-z']));
    const fresh = names(await this.git(['ls-files', '--others', '--exclude-standard', '-x', 'node_modules', '-x', '.milo', '-z']));
    // A folder that is a repository itself ends with a slash; it is not part of this one.
    return [...new Set([...known, ...fresh])].filter((f) => !isPrivate(f) && !f.endsWith('/'));
  }

  async state(): Promise<GitHubProject> {
    const project: GitHubProject = { name: path.basename(this.root) || 'project', problem: '', repository: false, branch: '', changes: 0, waiting: null, commits: 0, full: null };
    let top: string;
    try {
      top = (await this.git(['rev-parse', '--show-toplevel'])).trim();
    } catch (e) {
      const problem = e as GitProblem;
      // “Dubious ownership” and the like also fail here, and are no reason to start a second history.
      return problem.missing || !/not a git repository/i.test(problem.output || '') ? { ...project, problem: problem.message } : project;
    }
    if ((await realpath(top)).toLowerCase() !== (await realpath(this.root)).toLowerCase()) return { ...project, problem: 'This folder is part of a larger Git project, so Milo leaves its Git alone.' };
    const branch = await this.line('symbolic-ref', '--short', '-q', 'HEAD');
    const remote = await this.remote();
    const commits = Number(await this.line('rev-list', '--count', 'HEAD')) || 0;
    let waiting: number | null = null;
    if (remote && commits && branch && (await this.line('rev-parse', '--verify', '-q', `refs/remotes/${remote.name}/${branch}`))) waiting = Number(await this.line('rev-list', '--count', `refs/remotes/${remote.name}/${branch}..HEAD`)) || 0;
    return { ...project, repository: true, branch, commits, waiting, full: remote?.full || null, changes: (await this.changed()).length, problem: branch ? '' : 'This project is not on a branch. Switch to one first.' };
  }

  async start() {
    await this.git(['init', '-q', '-b', 'main']);
  }

  /** Saves everything that is changed or new as one commit, without files that look private. */
  async save(message: string, author: { name: string; email: string } | null): Promise<boolean> {
    const dir = (await this.line('rev-parse', '--absolute-git-dir')) || path.join(this.root, '.git');
    for (const f of ['MERGE_HEAD', 'rebase-merge', 'rebase-apply', 'CHERRY_PICK_HEAD', 'REVERT_HEAD'])
      if (await stat(path.join(dir, f)).catch(() => null)) throw Error('A merge or rebase is in progress in this project. Finish it first.');
    const files = await this.changed();
    if (!files.length) return false;
    for (const f of files) if (((await stat(path.join(this.root, f)).catch(() => null))?.size || 0) > MOST) throw Error(`${f} is larger than 100 MB, which GitHub does not take. Add it to .gitignore first.`);
    const staged = names(await this.git(['diff', '--cached', '--name-only', '-z']));
    const secret = staged.find(isPrivate);
    if (secret) throw Error(`${secret} looks private and is prepared for the next commit. Take it out first (git restore --staged).`);
    await this.git(['add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], { input: files.join('\0'), timeout: 120_000 });
    if (!names(await this.git(['diff', '--cached', '--name-only', '-z'])).length) return false;
    const known = (await this.line('config', 'user.name')) && (await this.line('config', 'user.email'));
    if (!known && !author) throw Error('Git does not know your name and email yet. Sign in to GitHub in Milo, or set them with git config.');
    await this.git(['commit', '--no-verify', '-q', '-F', '-'], { input: message, config: known ? [] : [`user.name=${author!.name}`, `user.email=${author!.email}`], timeout: 60_000 });
    return true;
  }

  /** Files that look private in what a push would send, also when a later commit removed them again. */
  async worries(): Promise<string[]> {
    const remote = await this.remote();
    // What any branch on GitHub already has is not sent again.
    const range = remote ? ['HEAD', '--not', `--remotes=${remote.name}`] : ['HEAD'];
    const base = ['log', '--no-ext-diff', '--no-textconv', '--no-renames', '--format=', '--name-only', '-z'];
    const found = names(await this.git([...base, '--diff-filter=AM', ...range], { timeout: 60_000 })).map((f) => f.trim()).filter(isPrivate);
    const keys = names(await this.git([...base, '--text', `-G${KEYS}`, ...range], { config: ['grep.patternType=extended'], timeout: 120_000 })).map((f) => f.trim()).filter(Boolean);
    return [...new Set([...found, ...keys])].sort();
  }

  /** Why a push from here could not be trusted or would be incomplete; empty when it is fine. */
  private async unfit() {
    const own = names(await this.git(['config', '--local', '--includes', '--name-only', '-z', '--list']).catch(() => ''));
    if (own.some((k) => REDIRECTS.test(k))) return 'This project’s own Git settings change where or how it is pushed, so Milo does not push it. Push it in the terminal.';
    const lfs = await this.git(['grep', '-q', '-e', 'filter=lfs', 'HEAD', '--', '.gitattributes']).then(() => true, () => false);
    return lfs ? 'This project keeps large files with Git LFS, which Milo cannot push. Push it in the terminal.' : '';
  }

  /** Connects the project to a repository that was just made, and leaves an existing `origin` as it is. */
  async connect(full: string) {
    const taken = (await this.line('remote')).split('\n');
    const name = taken.includes('origin') ? 'github' : 'origin';
    if (taken.includes(name)) throw Error('This project already has a remote called “github”. Remove or rename it first.');
    await this.git(['remote', 'add', name, `${this.web}/${full}.git`]);
  }

  /**
   * Sends the current branch, never by force. The token reaches Git's own helper through the environment and only
   * for GitHub's address, so it is in no file, no address and no command line.
   */
  async push(token: string): Promise<{ full: string; branch: string }> {
    const remote = await this.remote();
    if (!remote) throw Error('This project has no repository on GitHub yet.');
    const branch = await this.line('symbolic-ref', '--short', '-q', 'HEAD');
    if (!branch) throw Error('This project is not on a branch. Switch to one first.');
    if (!(await this.line('rev-parse', '--verify', '-q', 'HEAD'))) throw Error('Nothing is saved in Git yet, so there is nothing to push.');
    const unfit = await this.unfit();
    if (unfit) throw Error(unfit);
    const config = [
      'credential.helper=',
      `credential.${this.web}.helper=`,
      `credential.${this.web}.helper=!f() { test "$1" = get && echo username=x-access-token && echo "password=$MILO_GITHUB_TOKEN"; }; f`,
      `url.${this.web}/.insteadOf=git@github.com:`,
      `url.${this.web}/.insteadOf=ssh://git@github.com/`,
    ];
    const send = (b: string) =>
      this.git(['push', '--no-recurse-submodules', '--no-follow-tags', '--set-upstream', remote.name, `refs/heads/${b}:refs/heads/${b}`], { config, env: { MILO_GITHUB_TOKEN: token, GCM_INTERACTIVE: 'false' }, timeout: 600_000 });
    try {
      // GitHub shows the first branch it gets as the main one, so the project's own goes before Milo's.
      if (branch.startsWith('milo/') && !(await this.line('for-each-ref', `refs/remotes/${remote.name}`)))
        for (const main of ['main', 'master'])
          if ((await this.line('rev-parse', '--verify', '-q', `refs/heads/${main}`)) && (await this.git(['merge-base', '--is-ancestor', main, 'HEAD']).then(() => true, () => false))) {
            await send(main);
            break;
          }
      await send(branch);
    } catch (e) {
      throw Error(whyNot(e as GitProblem));
    }
    return { full: remote.full, branch };
  }
}

function whyNot(e: GitProblem) {
  const text = e.output || e.message;
  if (/GH013|push protection|secret/i.test(text)) return 'GitHub found a key or password in the project and refused it. Take it out of the project and its Git history, then push again.';
  if (/GH007/i.test(text)) return 'GitHub refused the push, because it would show an email address that you keep private. Use GitHub’s noreply address in Git, or allow it in GitHub’s email settings.';
  if (/protected branch|GH006/i.test(text)) return 'This branch is protected on GitHub. Push to another branch and open a pull request.';
  if (/without [`'"]?workflow/i.test(text)) return 'Your sign-in may not change GitHub Actions files. Use an access token that allows workflows.';
  if (/non-fast-forward|fetch first|\[rejected\]/i.test(text)) return 'GitHub has commits that are not on this computer. Get them first (git pull), then push again. Milo never overwrites them.';
  if (/Authentication failed|could not read (Username|Password)|\b401\b/i.test(text)) return 'GitHub did not accept the sign-in. Sign in again.';
  if (/\b403\b|permission|denied/i.test(text)) return 'This account may not push to this repository.';
  if (/not found/i.test(text)) return 'The repository is not on GitHub any more, or this account cannot see it.';
  if (/could not resolve host|failed to connect|timed out|unable to access/i.test(text)) return 'GitHub could not be reached. Check the internet connection and try again.';
  return `The push did not work: ${e.message}`;
}
