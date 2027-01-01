import { z } from 'zod';
import { boxOf, bytesOf, CLOSED, entryText, textOf, tokenOf, type Entry, type Knock, type Lock } from '../../../relay/src/shareProtocol';
import { GIT_ADDRESS, type ShareState } from '../../shared/share';
import type { Ask, BoxDeps, Line } from './boxLink';
import { isSigned, sign } from './seal';

/** GitHub as the signed-in user sees it. What GitHub refuses is thrown, with its number as `status`. */
export type Hub = {
  /** The account's name. Throws when nobody is signed in. */
  me(): Promise<string>;
  /** 304 comes back like an answer; everything else that is not fine is thrown. */
  call(path: string, init?: { method?: string; body?: unknown; etag?: string }): Promise<Response>;
};
export const statusOf = (e: unknown) => (e as { status?: number }).status;
export const repoOf = (address: string) => {
  const [, owner, name] = GIT_ADDRESS.exec(address) || [];
  if (!owner) throw Error('That is not a repository of Milo.');
  return { owner, name, full: `${owner}/${name}`, url: `https://github.com/${owner}/${name}` };
};

const PAGE = 1_000_000;
const LOOK_MS = 5000;
const CALM_MS = 30_000;
/** So long after something happened Milo looks often. */
const BUSY_MS = 10 * 60_000;
const PIECE = /^pieces\/(\d{8})\.(\d{1,3})\.(\d{1,8})\.([\w-]{43})\.json$/;
const COMMIT = 'mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}';
const key = z.string().regex(/^[\w-]{43}$/);
const boxShape = z.object({ box: z.string(), owner: key, salt: z.string().max(100) });
const membersShape = z.object({ people: z.record(key, z.array(z.object({ epoch: z.number().int(), lock: z.string().max(2000) })).max(10_000)), sig: z.string().max(200) });
const inviteShape = z.object({ until: z.number(), ask: z.string().max(4000).optional(), answer: z.string().max(4000).optional(), reveal: z.string().max(4000).optional() });
const entries = z.array(z.object({ writer: key, seq: z.number().int().positive(), epoch: z.number().int().positive(), sealed: z.string(), sig: z.string().max(200) })).max(999);
const treeShape = z.object({ truncated: z.boolean().catch(false), tree: z.array(z.object({ path: z.string(), type: z.string(), sha: z.string(), size: z.number().catch(0) })) });
const commitShape = z.object({ data: z.object({ createCommitOnBranch: z.object({ commit: z.object({ oid: z.string() }) }).nullable() }).nullish(), errors: z.array(z.object({ type: z.string().optional(), message: z.string().catch('') })).optional() });
const membersText = (box: string, people: unknown) => new TextEncoder().encode(`milo share people 1 ${box} ${JSON.stringify(people)}`);
/** Null takes the file away. */
type Change = Record<string, Uint8Array | object | null>;
type Files = Map<string, { sha: string; size: number }>;
class Shut extends Error {
  constructor(readonly code: number) {
    super('');
  }
}

/**
 * A box in a private repository of the person who shares. It answers the same questions as the one at Cloudflare
 * (relay/src/box.ts), but no program runs there: each Milo looks for itself, and every change is one commit on top of
 * the newest, so two who write at once never lose anything.
 *
 * Who was let into the repository can spoil its files for everybody. They cannot read what is not theirs or write in
 * somebody else's name: pieces and the list of people are signed.
 */
export class GitLink implements Line {
  state: ShareState = 'connecting';
  error = '';
  /** Pieces that may go in one commit. */
  readonly batch = 40;
  private files: Files = new Map();
  private head = '';
  private etag = '';
  private text = new Map<string, string>();
  private told = new Map<string, string>();
  private inside = false;
  private over = false;
  private tries = 0;
  private moved = Date.now();
  private wrote = 0;
  private timer: NodeJS.Timeout | undefined;
  private line: Promise<unknown> = Promise.resolve();
  private repo: ReturnType<typeof repoOf>;
  constructor(private deps: BoxDeps & { hub: Hub; /** The public key of the one who shares. */ owner: string; /** The GitHub account this began with. */ login: string; lookMs?: number; paceMs?: number }) {
    this.repo = repoOf(deps.addresses()[0]);
    this.soon(0);
  }
  private soon(ms: number) {
    clearTimeout(this.timer);
    if (this.over) return;
    this.timer = setTimeout(() => void this.turn(() => this.look()).catch(() => {}), ms);
    this.timer.unref();
  }
  /** One thing at a time. */
  private turn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.line.then(work);
    this.line = next.catch(() => {});
    return next;
  }
  private to(state: ShareState, error = '') {
    if (this.over || (this.state === state && this.error === error)) return;
    this.state = state;
    this.error = error;
    this.deps.changed();
  }
  private async look() {
    if (this.over) return;
    const fast = this.deps.lookMs ?? LOOK_MS;
    try {
      if (this.inside) await this.refresh();
      else await this.enter();
      this.tries = 0;
      this.soon(Date.now() - this.moved < BUSY_MS ? fast : Math.max(fast, this.deps.lookMs ?? CALM_MS));
    } catch (e) {
      if (this.over) return;
      if (e instanceof Shut) {
        this.inside = false;
        if (this.deps.closed(e.code)) return this.close();
        return this.soon(fast);
      }
      this.inside = false;
      const status = statusOf(e);
      // Without an answer it is the connection. Everything else is something the user can read and act on.
      this.to(status === 0 ? 'away' : 'wrong', (e as Error).message);
      this.soon(Math.min(5 * 60_000, (this.deps.firstPauseMs ?? fast) * 2 ** Math.min(this.tries++, 9)));
    }
  }
  private async json(path: string) {
    return (await this.deps.hub.call(`/repos/${this.repo.full}${path}`)).json() as Promise<unknown>;
  }
  /** The newest state of the repository. */
  private async pull() {
    let answer: Response;
    try {
      answer = await this.deps.hub.call(`/repos/${this.repo.full}/git/ref/heads/main`, { etag: this.etag });
    } catch (e) {
      if (statusOf(e) !== 404) throw e;
      const { as } = this.deps.as();
      // Nobody sees a repository that is not theirs, and GitHub does not say which of the two it is.
      if (as === 'guest') throw Error(`The GitHub account “${this.deps.login}” is not invited yet. Ask for an invitation to this name.`);
      throw new Shut(as === 'owner' ? CLOSED.gone : CLOSED.removed);
    }
    if (answer.status === 304) return false;
    const head = z.object({ object: z.object({ sha: z.string() }) }).parse(await answer.json()).object.sha;
    await this.tree(head);
    this.etag = answer.headers.get('etag') || '';
    return true;
  }
  private async tree(head: string) {
    if (head === this.head) return;
    const { tree, truncated } = treeShape.parse(await this.json(`/git/trees/${head}?recursive=1`));
    if (truncated) throw Error('This shared chat is too large for GitHub.');
    this.files = new Map(tree.filter((t) => t.type === 'blob').map((t) => [t.path, { sha: t.sha, size: t.size }]));
    this.head = head;
    this.moved = Date.now();
  }
  private async bytes(path: string) {
    const file = this.files.get(path);
    if (!file) return null;
    const { content } = z.object({ content: z.string() }).parse(await this.json(`/git/blobs/${file.sha}`));
    return Buffer.from(content, 'base64');
  }
  /** Small files, read once as long as they do not change. Null: not there, or not readable. */
  private async read<T>(path: string, shape: z.ZodType<T>): Promise<T | null> {
    const sha = this.files.get(path)?.sha;
    if (!sha) return null;
    if (!this.text.has(sha)) {
      if (this.text.size > 200) this.text.clear();
      this.text.set(sha, (await this.bytes(path))!.toString('utf8'));
    }
    try {
      return shape.parse(JSON.parse(this.text.get(sha)!));
    } catch {
      return null;
    }
  }
  /** One commit. `make` sees the newest state, and is asked again when somebody else was faster. */
  private async commit(make: () => Promise<Change>) {
    for (let n = 0; ; n++) {
      const all = Object.entries(await make());
      if (!all.length) return;
      const pause = this.wrote + (this.deps.paceMs ?? 1000) - Date.now();
      // GitHub asks for a second between two changes.
      if (pause > 0) await new Promise((r) => setTimeout(r, pause));
      this.wrote = Date.now();
      const body = { query: COMMIT, variables: { input: {
        branch: { repositoryNameWithOwner: this.repo.full, branchName: 'main' }, expectedHeadOid: this.head, message: { headline: 'Milo' },
        fileChanges: {
          additions: all.flatMap(([path, v]) => (v ? [{ path, contents: Buffer.from(v instanceof Uint8Array ? v : JSON.stringify(v)).toString('base64') }] : [])),
          deletions: all.flatMap(([path, v]) => (v ? [] : [{ path }])),
        },
      } } };
      const said = commitShape.parse(await (await this.deps.hub.call('/graphql', { method: 'POST', body })).json());
      const oid = said.data?.createCommitOnBranch?.commit.oid;
      if (oid) return this.tree(oid);
      const stale = said.errors?.some((e) => e.type === 'STALE_DATA' || /expected branch to point to/i.test(e.message));
      if (!stale || n > 7) throw Error(stale ? 'Too many people write at once. Milo tries again.' : `GitHub said: ${said.errors?.[0]?.message.slice(0, 200) || 'This was not saved.'}`);
      await new Promise((r) => setTimeout(r, Math.random() * (this.deps.paceMs ?? 1000) * (n + 1)));
      this.etag = '';
      await this.pull();
    }
  }

  private pieces() {
    return [...this.files.keys()].flatMap((path) => {
      const [, n, count, seq, writer] = PIECE.exec(path) || [];
      return writer ? [{ path, n: Number(n), count: Number(count), seq: Number(seq), writer }] : [];
    }).sort((a, b) => a.n - b.n);
  }
  private last = () => this.pieces().reduce((n, p) => Math.max(n, p.n + p.count - 1), 0);
  private size = () => [...this.files.values()].reduce((n, f) => n + f.size, 0);
  /** The last number of one's own pieces. A file that only carries one's name does not count. */
  private async mine() {
    const { me, box } = this.deps;
    for (const p of this.pieces().filter((x) => x.writer === me.sign).sort((a, b) => b.seq - a.seq)) {
      const e = (await this.read(p.path, entries))?.at(-1) as Entry | undefined;
      if (e && e.writer === me.sign && isSigned(e.writer, e.sig, entryText(box, e))) return e.seq;
    }
    return 0;
  }
  private async people() {
    const said = await this.read('people.json', membersShape);
    return said && isSigned(this.deps.owner, said.sig, membersText(this.deps.box, said.people)) ? said.people : {};
  }
  private async token() {
    const role = this.deps.as();
    return role.as === 'guest' ? tokenOf(role.token) : '';
  }

  private async enter() {
    const { deps } = this;
    const role = deps.as();
    const login = await deps.hub.me();
    // Another account sees nothing here, which must not look as if everything were deleted.
    if (login.toLowerCase() !== deps.login.toLowerCase()) throw Error(`This chat is shared with the GitHub account “${deps.login}”, and Milo is signed in as “${login}”.`);
    if (role.as === 'guest') {
      const open = z.array(z.object({ id: z.number(), repository: z.object({ full_name: z.string() }) })).parse(await (await deps.hub.call('/user/repository_invitations?per_page=100')).json());
      const mine = open.find((i) => i.repository.full_name.toLowerCase() === this.repo.full.toLowerCase());
      if (mine) await deps.hub.call(`/user/repository_invitations/${mine.id}`, { method: 'PATCH' });
    }
    await this.pull();
    if (this.files.has('ended.json')) throw new Shut(CLOSED.gone);
    if (role.as === 'owner' && !this.files.has('box.json')) {
      if (!role.make) throw new Shut(CLOSED.gone);
      await this.commit(async (): Promise<Change> => (this.files.has('box.json') ? {} : { 'box.json': { box: deps.box, owner: deps.me.sign, salt: role.salt } }));
    }
    const box = await this.read('box.json', boxShape);
    if (!box || box.box !== deps.box || box.owner !== deps.owner || (await boxOf(box.owner, box.salt)) !== deps.box) throw new Shut(CLOSED.gone);
    let locks: Lock[] = [];
    if (role.as === 'member') {
      const own = (await this.people())[deps.me.sign];
      if (!own) throw new Shut(CLOSED.removed);
      locks = own;
    }
    if (role.as === 'guest') await this.invitation();
    this.inside = true;
    this.told.clear();
    this.told.set('pieces', String(this.last()));
    this.told.set('people.json', this.files.get('people.json')?.sha || '');
    this.to('ready');
    const guest = role.as === 'guest';
    deps.entered({ t: 'in', as: role.as, last: guest ? 0 : this.last(), size: guest ? 0 : this.size(), locks, mine: guest ? 0 : await this.mine() });
    await this.knocks();
  }
  /** The guest's own invitation, as long as it holds. */
  private async invitation() {
    const invite = await this.read(`invites/${await this.token()}.json`, inviteShape);
    if (!invite || invite.until < Date.now()) throw new Shut(CLOSED.over);
    return invite;
  }
  private changed(what: string, now: string) {
    if (this.told.get(what) === now) return false;
    this.told.set(what, now);
    return true;
  }
  private async refresh() {
    await this.pull();
    await this.tell();
  }
  /** What is new since the last look. */
  private async tell() {
    const { deps } = this;
    if (this.files.has('ended.json') || !this.files.has('box.json')) throw new Shut(CLOSED.gone);
    const { as } = deps.as();
    if (as === 'guest') await this.invitation();
    if (as === 'member' && this.changed('people.json', this.files.get('people.json')?.sha || '')) {
      const locks = (await this.people())[deps.me.sign];
      if (!locks) throw new Shut(CLOSED.removed);
      deps.said({ t: 'locks', locks });
    }
    if (as !== 'guest' && this.changed('pieces', String(this.last()))) deps.said({ t: 'new' });
    await this.knocks();
  }
  private async knocks() {
    const { as } = this.deps.as();
    if (as === 'member') return;
    const own = await this.token();
    for (const path of this.files.keys()) {
      const [, token] = /^invites\/([\w-]{43})\.json$/.exec(path) || [];
      if (!token || (as === 'guest' && token !== own) || !this.changed(path, this.files.get(path)!.sha)) continue;
      const { until: _, ...knock } = (await this.read(path, inviteShape)) || { until: 0 };
      if ((knock as Knock).ask) this.deps.said({ t: 'knock', token, knock });
    }
  }

  ask<T = unknown>(said: Ask): Promise<T> {
    if (this.state !== 'ready') return Promise.reject(Error('Not connected now.'));
    return this.turn(async () => {
      if (!this.inside) throw Error('Not connected now.');
      const value = (await this.answer(said)) as T;
      // What one's own commit brought along from others is told too.
      this.soon(this.deps.lookMs ?? 200);
      return value;
    });
  }
  private async answer(said: Ask): Promise<unknown> {
    const { deps } = this;
    const role = deps.as();
    const owner = role.as === 'owner';
    if (said.t === 'knock') {
      const token = owner ? String(said.token) : await this.token();
      const path = `invites/${token}.json`;
      return this.commit(async () => {
        const invite = await this.read(path, inviteShape);
        if (!invite) throw Error('That invitation is over.');
        const step = owner ? 'answer' : invite.answer ? 'reveal' : 'ask';
        // The first who comes with the link is the only one it lets in.
        if (!owner && step === 'ask' && invite.ask && invite.ask !== said.text) {
          this.inside = false;
          if (deps.closed(CLOSED.used)) this.close();
          throw Error('That step was already made.');
        }
        if (invite[step] || (step === 'answer' && !invite.ask)) throw Error('That step was already made.');
        return { [path]: { ...invite, [step]: said.text } };
      });
    }
    if (role.as === 'guest') throw Error('Not allowed.');
    if (said.t === 'since') {
      const list: (Entry & { n: number })[] = [];
      let size = 0;
      let at = said.n;
      for (const p of this.pieces()) {
        if (p.n + p.count - 1 <= at) continue;
        for (const [i, e] of ((await this.read(p.path, entries)) || []).entries()) {
          if (i >= p.count || p.n + i <= at) continue;
          list.push({ ...(e as Entry), n: p.n + i });
          size += e.sealed.length;
        }
        at = p.n + p.count - 1;
        if (size > PAGE) break;
      }
      return { list, last: this.last() };
    }
    if (said.t === 'put') {
      const all = said.more ? [said.entry, ...said.more] : [said.entry];
      await this.commit(async () => {
        const mine = await this.mine();
        const news = all.filter((e) => e.seq > mine);
        if (!news.length) return {};
        if (news[0].seq !== mine + 1) throw Error('One is missing before this.');
        return { [`pieces/${String(this.last() + 1).padStart(8, '0')}.${news.length}.${news[0].seq}.${deps.me.sign}.json`]: news };
      });
      this.told.set('pieces', String(this.last()));
      return { size: this.size() };
    }
    if (said.t === 'store' || said.t === 'load' || said.t === 'erase') {
      const writer = said.t === 'load' ? said.writer : deps.me.sign;
      if (!/^[\w-]{43}$/.test(writer) || !/^[\w-]{1,80}$/.test(said.file)) throw Error('Unreadable.');
      const folder = `files/${writer}/${said.file}/`;
      if (said.t === 'load') {
        const bytes = await this.bytes(`${folder}${said.part}`);
        if (!bytes) throw Error('This file is not online any more.');
        return { sealed: textOf(new Uint8Array(bytes)) };
      }
      const bytes = said.t === 'store' ? bytesOf(said.sealed) : null;
      await this.commit(async () => (said.t === 'store' ? { [`${folder}${said.part}`]: bytes! } : Object.fromEntries([...this.files.keys()].filter((p) => p.startsWith(folder)).map((p) => [p, null]))));
      return { size: this.size() };
    }
    if (!owner) throw Error('Not allowed.');
    if (said.t === 'invite') return this.commit(async () => ({
      [`invites/${said.token}.json`]: { until: said.until },
      ...Object.fromEntries((await Promise.all([...this.files.keys()].filter((p) => p.startsWith('invites/')).map(async (p) => [p, await this.read(p, inviteShape)] as const))).filter(([, v]) => !v || v.until < Date.now()).map(([p]) => [p, null])),
    }));
    if (said.t === 'uninvite') return this.commit(async (): Promise<Change> => (this.files.has(`invites/${said.token}.json`) ? { [`invites/${said.token}.json`]: null } : {}));
    if (said.t === 'members') return this.commit(async () => {
      const before = await this.people();
      const people = Object.fromEntries(said.locks.map(({ member, lock, before: old }) => {
        const all = new Map([...(before[member] || []), ...(old || []), { epoch: said.epoch, lock }].map((l) => [l.epoch, l.lock]));
        return [member, [...all].map(([epoch, l]) => ({ epoch, lock: l })).sort((a, b) => a.epoch - b.epoch)];
      }));
      return { 'people.json': { people, sig: sign(deps.me, membersText(deps.box, people)) } };
    });
    if (said.t === 'end') return this.end();
    throw Error('Unreadable.');
  }
  /** The whole repository goes. Many sign-ins may not do that; then nothing in it points to the pieces any more, and the user deletes the rest. */
  private async end() {
    const { hub } = this.deps;
    const at = `/repos/${this.repo.full}`;
    try {
      await hub.call(at, { method: 'DELETE' });
      return { gone: true };
    } catch (e) {
      if (statusOf(e) === 404) return { gone: true };
      if (statusOf(e) !== 403) throw e;
    }
    const sha = async (path: string, body: unknown, method = 'POST') => z.object({ sha: z.string() }).parse(await (await hub.call(`${at}/git/${path}`, { method, body })).json()).sha;
    const tree = await sha('trees', { tree: [{ path: 'ended.json', mode: '100644', type: 'blob', content: '{}' }] });
    const commit = await sha('commits', { message: 'Milo', tree, parents: [] });
    await hub.call(`${at}/git/refs/heads/main`, { method: 'PATCH', body: { sha: commit, force: true } });
    return { gone: true, left: this.repo.url };
  }

  retry() {
    if (this.over || this.state === 'ready') return;
    this.tries = 0;
    this.soon(0);
  }
  restart() {
    if (this.over) return;
    this.inside = false;
    this.state = 'connecting';
    this.soon(0);
  }
  close() {
    this.over = true;
    clearTimeout(this.timer);
  }
}
