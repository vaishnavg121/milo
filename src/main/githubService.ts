import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { z } from 'zod';
import { REPO, repoName, type GitHubAccount, type GitHubItem, type GitHubList, type GitHubPart, type GitHubProject, type GitHubPush, type GitHubRepo, type GitHubRow, type GitHubVisibility } from '../shared/github';
import type { GitHubGraph } from '../shared/home';
import type { Repository } from './database';
import { ProjectGit } from './githubGit';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
type Secrets = { set: (plugin: string, name: string, value: string) => Promise<void>; get: (plugin: string, name: string) => Promise<string | null>; remove: (plugin: string, name: string) => Promise<void> };
type Credential = { username: string; password: string };
/** Git's own sign-in for GitHub, as `git credential` gives it to any program that works with Git. */
export type GitSignIn = { fill: (ask: boolean) => Promise<Credential | null>; reject: (c: Credential) => Promise<void> };
type Deps = { fetch: Fetch; secrets: Secrets; signIn?: GitSignIn; /** Test seams. */ api?: string; web?: string };

/** How the user signed in: `git`, `token` or nothing. The sign-in itself is never in here. */
const HOW = 'github.signin';
const KEEP: [string, string] = ['github', 'token'];
const PAGE = 40;
const EMPTY: GitHubAccount = { signedIn: false, login: '', how: null, note: '' };

function credential(action: 'fill' | 'reject', input: string, ask: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    // From the home folder: a project's own Git settings have no say in this.
    const child = spawn('git', ['credential', action], { cwd: homedir(), windowsHide: true, shell: false, timeout: ask ? 300_000 : 20_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '', SSH_ASKPASS: '', GCM_INTERACTIVE: ask ? 'true' : 'false' } });
    let out = '';
    child.stdout.on('data', (b: Buffer) => (out += b.toString('utf8')));
    child.stderr.resume();
    child.on('error', (e: NodeJS.ErrnoException) => reject(Error(e.code === 'ENOENT' ? 'Git is not installed. Install Git for Windows, or use an access token.' : 'Git could not be started.')));
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(Error('Git has no sign-in for GitHub.'))));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}
export const gitSignIn: GitSignIn = {
  async fill(ask) {
    const out = await credential('fill', 'protocol=https\nhost=github.com\n\n', ask);
    const field = (name: string) => out.split(/\r?\n/).find((l) => l.startsWith(`${name}=`))?.slice(name.length + 1) || '';
    return field('password') ? { username: field('username'), password: field('password') } : null;
  },
  reject: async (c) => void (await credential('reject', `protocol=https\nhost=github.com\nusername=${c.username}\npassword=${c.password}\n\n`, false).catch(() => '')),
};

const person = z.object({ login: z.string() }).nullish().catch(null);
const text = z.string().nullish().catch('').transform((v) => v || '');
const count = z.number().catch(0);
const repoShape = z.object({
  full_name: z.string().regex(REPO), name: z.string(), owner: z.object({ login: z.string() }), private: z.boolean(), fork: z.boolean().catch(false), archived: z.boolean().catch(false),
  description: text, language: text, stargazers_count: count, default_branch: z.string().catch('main'), pushed_at: z.string().nullish().catch(null),
}).transform((r): GitHubRepo => ({ full: r.full_name, name: r.name, owner: r.owner.login, private: r.private, fork: r.fork, archived: r.archived, about: r.description, language: r.language, stars: r.stargazers_count, branch: r.default_branch, pushedAt: r.pushed_at ?? null }));
const commitShape = z.object({ sha: z.string(), commit: z.object({ message: z.string(), author: z.object({ name: text, date: text }).nullish(), comment_count: count }), author: person });
const threadShape = z.object({
  number: z.number(), title: z.string(), state: z.string(), draft: z.boolean().nullish(), user: person, created_at: text, body: text, comments: count, merged_at: z.string().nullish(),
  labels: z.array(z.object({ name: text })).catch([]), pull_request: z.object({ merged_at: z.string().nullish() }).nullish(), head: z.object({ ref: z.string() }).nullish().catch(null), base: z.object({ ref: z.string() }).nullish().catch(null),
});
const fileShape = z.array(z.object({ filename: z.string(), additions: count, deletions: count, patch: text })).catch([]);

const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
const GRAPH = 'query{viewer{login contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}';
const graphShape = z.object({
  data: z.object({ viewer: z.object({ login: z.string(), contributionsCollection: z.object({ contributionCalendar: z.object({
    totalContributions: count,
    weeks: z.array(z.object({ contributionDays: z.array(z.object({ date: z.string().regex(/^\d{4}-\d\d-\d\d$/), contributionCount: count, contributionLevel: text })) })),
  }) }) }) }),
});
const GRAPH_FRESH = 5 * 60_000;

const threadState = (t: z.infer<typeof threadShape>): GitHubRow['state'] => (t.merged_at || t.pull_request?.merged_at ? 'merged' : t.state === 'closed' ? 'closed' : t.draft ? 'draft' : 'open');

/** What GitHub answers besides data, in plain words. */
class Refused extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/**
 * GitHub for the user, not for agents: agents never get this sign-in. Milo reads what the user opens, and makes a
 * repository or pushes only when the user chose it, in the Git tool or when a project was set up.
 */
export class GitHubService {
  private token: string | null = null;
  private known: (GitHubAccount & { id: number }) | null = null;
  private opening: Promise<GitHubAccount> | null = null;
  private graphRead: { token: string; at: number; value: GitHubGraph } | null = null;
  private busy = new Set<string>();
  private readonly api: string;
  private readonly web: string;
  private readonly git: GitSignIn;

  constructor(private repo: Pick<Repository, 'setting' | 'saveSetting'>, private deps: Deps) {
    this.api = deps.api || 'https://api.github.com';
    this.web = deps.web || 'https://github.com';
    this.git = deps.signIn || gitSignIn;
  }

  // ---------- sign-in ----------

  /** Who is signed in. Asks Git quietly for the sign-in once after a start, and never opens a window. */
  async account(): Promise<GitHubAccount> {
    if (this.known) return this.view();
    const how = this.repo.setting<'git' | 'token' | null>(HOW, null);
    if (!how) return EMPTY;
    this.opening ??= (async () => {
      const token = how === 'token' ? await this.deps.secrets.get(...KEEP) : (await this.git.fill(false).catch(() => null))?.password || null;
      if (!token) return { ...EMPTY, note: 'Your sign-in is not there any more. Sign in again.' };
      try {
        return await this.enter(token, how);
      } catch (e) {
        return { ...EMPTY, note: (e as Error).message };
      }
    })().finally(() => (this.opening = null));
    return this.opening;
  }
  private view(): GitHubAccount {
    const { signedIn, login, how, note } = this.known!;
    return { signedIn, login, how, note };
  }
  private async enter(token: string, how: 'git' | 'token') {
    const response = await this.call(token, '/user');
    const user = z.object({ login: z.string(), id: z.number() }).parse(await response.json());
    // Only classic tokens and app sign-ins name their rights.
    const rights = response.headers.get('x-oauth-scopes');
    const note = rights && !rights.split(',').some((s) => s.trim() === 'repo') ? 'This sign-in may not see private repositories or make new ones.' : '';
    this.token = token;
    this.known = { signedIn: true, login: user.login, id: user.id, how, note };
    return this.view();
  }
  async signIn(given?: string): Promise<GitHubAccount> {
    if (given) {
      const token = given.trim();
      if (!/^[\x21-\x7e]{20,300}$/.test(token)) throw Error('This does not look like an access token of GitHub.');
      const account = await this.enter(token, 'token');
      await this.deps.secrets.set(...KEEP, token);
      this.repo.saveSetting(HOW, 'token');
      return account;
    }
    let c = await this.git.fill(true).catch((e: Error) => {
      throw Error(/not installed|not be started/.test(e.message) ? e.message : 'The sign-in was not finished. Try again, or use an access token.');
    });
    if (!c) throw Error('Git gave no sign-in for GitHub. Use an access token instead.');
    let account: GitHubAccount;
    try {
      account = await this.enter(c.password, 'git');
    } catch (e) {
      if ((e as Refused).status !== 401) throw e;
      // An old one that GitHub does not take any more: Git forgets it, as it does itself, and asks for a new one.
      await this.git.reject(c);
      c = await this.git.fill(true).catch(() => null);
      if (!c) throw Error('The sign-in was not finished. Try again, or use an access token.');
      account = await this.enter(c.password, 'git');
    }
    this.repo.saveSetting(HOW, 'git');
    return account;
  }
  /** Milo forgets the sign-in. That of Git itself stays, since other programs use it. */
  async signOut(): Promise<GitHubAccount> {
    this.token = this.known = this.graphRead = null;
    this.repo.saveSetting(HOW, null);
    await this.deps.secrets.remove(...KEEP);
    return EMPTY;
  }

  // ---------- requests ----------

  private async call(token: string, path: string, init: { method?: string; body?: unknown; accept?: string; etag?: string } = {}): Promise<Response> {
    let response: Response;
    try {
      response = await this.deps.fetch(`${this.api}${path}`, {
        method: init.method || 'GET',
        credentials: 'omit',
        signal: AbortSignal.timeout(30_000),
        headers: { Accept: init.accept || 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Milo', ...(init.etag ? { 'If-None-Match': init.etag } : {}), ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
        ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      });
    } catch {
      throw new Refused('GitHub could not be reached. Check the internet connection and try again.', 0);
    }
    if (response.ok || (response.status === 304 && init.etag)) return response;
    const said = z.object({ message: text, errors: z.array(z.object({ message: text })).catch([]) }).catch({ message: '', errors: [] }).parse(await response.json().catch(() => ({})));
    const why = [said.message, ...said.errors.map((e) => e.message)].filter(Boolean).join(' ').slice(0, 300);
    if (response.status === 401) {
      if (token === this.token) this.token = this.known = null;
      throw new Refused('GitHub did not accept the sign-in. Sign in again.', 401);
    }
    if (response.status === 429 || (response.status === 403 && (response.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(why)))) throw new Refused('GitHub allows no more requests for now. Try again in a while.', response.status);
    if (response.status === 403) throw new Refused(`This sign-in may not do that. ${why}`.trim(), 403);
    if (response.status === 404) throw new Refused('GitHub does not have this, or this account cannot see it.', 404);
    throw new Refused(why ? `GitHub said: ${why}` : `GitHub answered with an error (${response.status}).`, response.status);
  }
  private async signedIn() {
    if (!this.token) {
      const account = await this.account();
      if (!this.token) throw Error(account.note || 'Sign in to GitHub first.');
    }
    return this.token!;
  }
  private async get(path: string, accept?: string) {
    return this.call(await this.signedIn(), path, { accept });
  }
  private async page<T>(path: string, shape: z.ZodType<T>, page: number, size = PAGE): Promise<{ rows: T[]; more: boolean }> {
    const response = await this.get(`${path}${path.includes('?') ? '&' : '?'}per_page=${size}&page=${page}`);
    const all = z.array(z.unknown()).parse(await response.json());
    // One entry that is not as expected does not hide the others.
    return { rows: all.flatMap((v) => shape.safeParse(v).data ?? []) as T[], more: all.length === size };
  }

  /** For chats that the user shares over a repository of their own (share/gitLink.ts). */
  readonly hub = {
    me: async () => {
      const account = await this.account();
      if (!account.signedIn) throw Error(account.note || 'Sign in to GitHub first.');
      return account.login;
    },
    call: async (path: string, init?: { method?: string; body?: unknown; etag?: string }) => this.call(await this.signedIn(), path, init),
  };

  // ---------- what the user sees ----------

  async repos(page: number) {
    const { rows, more } = await this.page('/user/repos?sort=pushed&affiliation=owner,collaborator,organization_member', repoShape, page, 100);
    return { repos: rows, more };
  }
  /** The contributions of the last year, which GitHub gives only through its GraphQL interface. */
  async graph(): Promise<GitHubGraph> {
    const token = await this.signedIn();
    if (this.graphRead?.token === token && Date.now() - this.graphRead.at < GRAPH_FRESH) return this.graphRead.value;
    // GitHub answers a refused question with 200 and no data.
    const answer = graphShape.safeParse(await (await this.call(token, '/graphql', { method: 'POST', body: { query: GRAPH } })).json());
    if (!answer.success) throw Error('GitHub gave no contributions for this sign-in.');
    const { login, contributionsCollection: { contributionCalendar: calendar } } = answer.data.data.viewer;
    const value = { login, total: calendar.totalContributions, weeks: calendar.weeks.map((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: Math.max(0, LEVELS.indexOf(d.contributionLevel)) }))) };
    this.graphRead = { token, at: Date.now(), value };
    return value;
  }
  async repository(full: string) {
    const repo = repoShape.parse(await (await this.get(`/repos/${full}`)).json());
    const readme = await this.get(`/repos/${full}/readme`, 'application/vnd.github.raw+json').then((r) => r.text(), (e: Refused) => {
      if (e.status === 404) return '';
      throw e;
    });
    return { ...repo, readme: readme.slice(0, 200_000) };
  }
  async list(full: string, part: GitHubPart, page: number, { branch, closed = false }: { branch?: string; closed?: boolean } = {}): Promise<GitHubList> {
    if (part === 'commits') {
      const { rows, more } = await this.page(`/repos/${full}/commits${branch ? `?sha=${encodeURIComponent(branch)}` : ''}`, commitShape, page).catch((e: Refused) => {
        // A repository without any commit.
        if (e.status === 409) return { rows: [], more: false };
        throw e;
      });
      return { more, rows: rows.map((c) => ({ id: c.sha, title: c.commit.message.split('\n')[0], by: c.author?.login || c.commit.author?.name || '', at: c.commit.author?.date || null, state: null, labels: [], comments: c.commit.comment_count, note: c.sha.slice(0, 7) })) };
    }
    if (part === 'branches') {
      const { rows, more } = await this.page(`/repos/${full}/branches`, z.object({ name: z.string(), protected: z.boolean().catch(false), commit: z.object({ sha: z.string() }) }), page, 100);
      return { more, rows: rows.map((b) => ({ id: b.name, title: b.name, by: '', at: null, state: null, labels: b.protected ? ['protected'] : [], comments: 0, note: b.commit.sha.slice(0, 7) })) };
    }
    const { rows, more } = await this.page(`/repos/${full}/${part}?state=${closed ? 'closed' : 'open'}&sort=updated&direction=desc`, threadShape, page);
    return {
      more,
      // GitHub lists pull requests among the issues too.
      rows: rows.filter((t) => part === 'pulls' || !t.pull_request).map((t) => ({ id: String(t.number), title: t.title, by: t.user?.login || '', at: t.created_at || null, state: threadState(t), labels: t.labels.map((l) => l.name).filter(Boolean), comments: t.comments, note: `#${t.number}${t.head && t.base ? ` · ${t.head.ref} into ${t.base.ref}` : ''}` })),
    };
  }
  async item(full: string, part: 'commits' | 'pulls' | 'issues', id: string): Promise<GitHubItem> {
    const files = (value: unknown) => fileShape.parse(value).map((f) => ({ path: f.filename, added: f.additions, removed: f.deletions, diff: f.patch.slice(0, 40_000) }));
    if (part === 'commits') {
      const body = await (await this.get(`/repos/${full}/commits/${id}`)).json();
      const c = commitShape.parse(body);
      const [title, ...rest] = c.commit.message.split('\n');
      return { title, by: c.author?.login || c.commit.author?.name || '', at: c.commit.author?.date || null, state: null, text: rest.join('\n').trim(), comments: [], files: files((body as { files?: unknown }).files), url: `https://github.com/${full}/commit/${c.sha}` };
    }
    const [thread, comments, changed] = await Promise.all([
      this.get(`/repos/${full}/${part}/${id}`).then((r) => r.json()),
      this.page(`/repos/${full}/issues/${id}/comments`, z.object({ user: person, created_at: text, body: text }), 1, 100),
      part === 'pulls' ? this.get(`/repos/${full}/pulls/${id}/files?per_page=100`).then((r) => r.json()) : [],
    ]);
    const t = threadShape.parse(thread);
    return {
      title: t.title, by: t.user?.login || '', at: t.created_at || null, state: threadState(t), text: t.body.slice(0, 100_000),
      comments: comments.rows.map((c) => ({ by: c.user?.login || '', at: c.created_at || null, text: c.body.slice(0, 40_000) })),
      files: files(changed), url: `https://github.com/${full}/${part === 'pulls' ? 'pull' : 'issues'}/${id}`,
    };
  }

  // ---------- a project of the user ----------

  project(root: string): Promise<GitHubProject> {
    return new ProjectGit(root, this.web).state();
  }
  private async alone<T>(root: string, work: (git: ProjectGit) => Promise<T>): Promise<T> {
    const key = root.toLowerCase();
    if (this.busy.has(key)) throw Error('Milo is still busy with this project’s Git. Try again in a moment.');
    this.busy.add(key);
    try {
      return await work(new ProjectGit(root, this.web));
    } finally {
      this.busy.delete(key);
    }
  }
  private async fit(git: ProjectGit) {
    const state = await git.state();
    if (state.problem) throw Error(state.problem);
    return state;
  }
  /** The user's own name in Git; without one, the name and the private address that GitHub gives every account. */
  private author() {
    return this.known ? { name: this.known.login, email: `${this.known.id}+${this.known.login}@users.noreply.github.com` } : null;
  }
  save(root: string, message: string): Promise<GitHubProject> {
    return this.alone(root, async (git) => {
      await this.account();
      const state = await this.fit(git);
      if (!state.repository) await git.start();
      await git.save(message, this.author());
      return git.state();
    });
  }
  publish(root: string, input: { name: string; about: string; visibility: GitHubVisibility; include: boolean; anyway?: boolean }): Promise<GitHubPush> {
    return this.alone(root, async (git) => {
      const token = await this.signedIn();
      const name = repoName(input.name);
      if (!name) throw Error('Give the repository a name with letters or digits.');
      const state = await this.fit(git);
      if (state.full) throw Error(`This project already has a repository on GitHub: ${state.full}.`);
      if (!state.repository) await git.start();
      if (input.include || !state.commits) await git.save(state.commits ? 'Save the current state' : 'First version', this.author());
      if (!(await git.state()).commits) throw Error('The project folder has no files to put on GitHub yet.');
      if (!input.anyway) {
        const files = await git.worries();
        if (files.length) return { status: 'check', files };
      }
      let full: string;
      try {
        const made = await this.call(token, '/user/repos', { method: 'POST', body: { name, description: input.about.slice(0, 350), private: input.visibility === 'private', auto_init: false } });
        full = z.object({ full_name: z.string().regex(REPO) }).parse(await made.json()).full_name;
      } catch (e) {
        if ((e as Refused).status === 422 && /already exists/i.test((e as Error).message)) throw Error(`You already have a repository called ${name}. Choose another name.`);
        throw e;
      }
      await git.connect(full);
      try {
        return this.sent(await git.push(token));
      } catch (e) {
        throw Error(`The repository ${full} was made, but the project is not in it yet. ${(e as Error).message}`);
      }
    });
  }
  push(root: string, anyway = false): Promise<GitHubPush> {
    return this.alone(root, async (git) => {
      const token = await this.signedIn();
      await this.fit(git);
      const files = anyway ? [] : await git.worries();
      return files.length ? { status: 'check', files } : this.sent(await git.push(token));
    });
  }
  private sent({ full, branch }: { full: string; branch: string }): GitHubPush {
    return { status: 'done', full, branch, url: `https://github.com/${full}` };
  }

  /**
   * For a project whose user chose GitHub when it was set up. Nobody is there to ask, so files that look private
   * stop it. A project that already has a repository keeps it, whatever was chosen.
   */
  async finished(root: string, visibility: GitHubVisibility): Promise<{ full: string; url: string; branch: string }> {
    const state = await this.project(root);
    const result = state.full ? await this.push(root) : await this.publish(root, { name: state.name, about: '', visibility, include: false });
    if (result.status === 'check') throw Error(`These files look private: ${result.files.slice(0, 5).join(', ')}${result.files.length > 5 ? ' and more' : ''}. Look at them, then push from the Git tool.`);
    return result;
  }
}
