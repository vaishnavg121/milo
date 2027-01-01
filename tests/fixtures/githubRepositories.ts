import { createHash, randomBytes } from 'node:crypto';

type Tree = Map<string, Buffer>;
type Repo = { name: string; owner: string; people: Set<string>; invited: Map<number, string>; commits: Map<string, { tree: Tree; parents: string[] }>; trees: Map<string, Tree>; head: string };
const shaOf = (b: Buffer) => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');

/** GitHub's private repositories, as far as sharing a chat needs them. Nothing leaves this process. */
export class Repositories {
  all = new Map<string, Repo>();
  users: string[];
  /** Whether sign-ins may delete a repository. Many may not. */
  mayDelete = false;
  asked: string[] = [];
  private next = 1;
  constructor(...users: string[]) {
    this.users = users;
  }
  private commit(repo: Repo, tree: Tree, parents: string[]) {
    const sha = randomBytes(20).toString('hex');
    repo.commits.set(sha, { tree, parents });
    return sha;
  }
  /** What somebody finds who looks at the repository now, with all that its history still leads to. */
  reachable(full: string) {
    const repo = this.all.get(full.toLowerCase())!;
    const seen: Buffer[] = [];
    const go = (sha: string) => {
      const c = repo.commits.get(sha);
      if (!c) return;
      seen.push(...c.tree.values(), Buffer.from([...c.tree.keys()].join('\n')));
      c.parents.forEach(go);
    };
    go(repo.head);
    return Buffer.concat(seen).toString('latin1');
  }
  answer(login: string, method: string, path: string, body: any, etag?: string): { status: number; value?: unknown; etag?: string } {
    this.asked.push(`${login} ${method} ${path}`);
    const url = path.split('?')[0];
    const no = (status: number, message: string) => ({ status, value: { message } });
    if (url === '/user') return { status: 200, value: { login, id: this.users.indexOf(login) + 1 } };
    const user = /^\/users\/(.+)$/.exec(url);
    if (user) return this.users.some((u) => u.toLowerCase() === user[1].toLowerCase()) ? { status: 200, value: { login: user[1] } } : no(404, 'Not Found');
    if (url === '/user/repos' && method === 'POST') {
      const at = `${login}/${body.name}`.toLowerCase();
      if (this.all.has(at)) return no(422, 'name already exists on this account');
      if (!body.private || !body.auto_init) return no(422, 'A shared chat has to be private.');
      const repo: Repo = { name: body.name, owner: login, people: new Set([login]), invited: new Map(), commits: new Map(), trees: new Map(), head: '' };
      repo.head = this.commit(repo, new Map([['README.md', Buffer.from(body.description)]]), []);
      this.all.set(at, repo);
      return { status: 201, value: { full_name: `${login}/${body.name}` } };
    }
    if (url === '/user/repository_invitations') return { status: 200, value: [...this.all.values()].flatMap((r) => [...r.invited].filter(([, who]) => who === login).map(([id]) => ({ id, repository: { full_name: `${r.owner}/${r.name}` } }))) };
    const accept = /^\/user\/repository_invitations\/(\d+)$/.exec(url);
    if (accept && method === 'PATCH') {
      const repo = [...this.all.values()].find((r) => r.invited.get(Number(accept[1])) === login);
      if (!repo) return no(404, 'Not Found');
      repo.invited.delete(Number(accept[1]));
      repo.people.add(login);
      return { status: 204 };
    }
    if (url === '/graphql') {
      const { branch, expectedHeadOid, fileChanges } = body.variables.input;
      const repo = this.all.get(branch.repositoryNameWithOwner.toLowerCase());
      if (!repo?.people.has(login)) return { status: 200, value: { data: { createCommitOnBranch: null }, errors: [{ type: 'NOT_FOUND', message: 'Could not resolve to a Repository.' }] } };
      if (repo.head !== expectedHeadOid) return { status: 200, value: { data: { createCommitOnBranch: null }, errors: [{ type: 'STALE_DATA', message: `Expected branch to point to "${expectedHeadOid}" but it did not.` }] } };
      const tree: Tree = new Map(repo.commits.get(repo.head)!.tree);
      for (const { path: p } of fileChanges.deletions) if (!tree.delete(p)) return { status: 200, value: { errors: [{ message: `no such file ${p}` }] } };
      for (const { path: p, contents } of fileChanges.additions) tree.set(p, Buffer.from(contents, 'base64'));
      repo.head = this.commit(repo, tree, [repo.head]);
      return { status: 200, value: { data: { createCommitOnBranch: { commit: { oid: repo.head } } } } };
    }
    const [, full, rest] = /^\/repos\/([^/]+\/[^/]+)(.*)$/.exec(url) || [];
    const repo = full && this.all.get(full.toLowerCase());
    if (!repo || !repo.people.has(login)) return no(404, 'Not Found');
    const mine = repo.owner === login;
    if (!rest && method === 'DELETE') {
      if (!mine || !this.mayDelete) return no(403, 'Must have admin rights to Repository.');
      this.all.delete(full.toLowerCase());
      return { status: 204 };
    }
    const person = /^\/collaborators\/(.+)$/.exec(rest);
    if (person && mine && method === 'PUT') {
      if (!repo.people.has(person[1])) repo.invited.set(this.next++, person[1]);
      return { status: 201, value: {} };
    }
    if (person && mine && method === 'DELETE') return repo.people.delete(person[1]), { status: 204 };
    if (rest === '/invitations' && mine) return { status: 200, value: [...repo.invited].map(([id, who]) => ({ id, invitee: { login: who } })) };
    const invitation = /^\/invitations\/(\d+)$/.exec(rest);
    if (invitation && mine && method === 'DELETE') return repo.invited.delete(Number(invitation[1])), { status: 204 };
    if (rest === '/git/ref/heads/main') return etag === `"${repo.head}"` ? { status: 304 } : { status: 200, value: { object: { sha: repo.head } }, etag: `"${repo.head}"` };
    const tree = /^\/git\/trees\/(\w+)$/.exec(rest);
    if (tree) return { status: 200, value: { truncated: false, tree: [...repo.commits.get(tree[1])!.tree].map(([p, b]) => ({ path: p, type: 'blob', sha: shaOf(b), size: b.length })) } };
    const blob = /^\/git\/blobs\/(\w+)$/.exec(rest);
    if (blob) {
      const found = [...repo.commits.values()].flatMap((c) => [...c.tree.values()]).find((b) => shaOf(b) === blob[1]);
      // In lines, as GitHub does it.
      return found ? { status: 200, value: { content: found.toString('base64').replace(/(.{60})/g, '$1\n'), encoding: 'base64' } } : no(404, 'Not Found');
    }
    if (rest === '/git/trees' && method === 'POST') {
      const sha = randomBytes(20).toString('hex');
      repo.trees.set(sha, new Map(body.tree.map((t: { path: string; content: string }) => [t.path, Buffer.from(t.content)])));
      return { status: 201, value: { sha } };
    }
    if (rest === '/git/commits' && method === 'POST') return { status: 201, value: { sha: this.commit(repo, repo.trees.get(body.tree)!, body.parents) } };
    if (rest === '/git/refs/heads/main' && method === 'PATCH' && body.force) return (repo.head = body.sha), { status: 200, value: {} };
    return no(404, 'Not Found');
  }
  /** What ShareService asks GitHub with, for one user. */
  hub(login: string) {
    return {
      me: async () => login,
      call: async (path: string, init: { method?: string; body?: unknown; etag?: string } = {}) => {
        const a = this.answer(login, init.method || 'GET', path, init.body && JSON.parse(JSON.stringify(init.body)), init.etag);
        if (a.status >= 400) throw Object.assign(Error((a.value as { message: string }).message), { status: a.status });
        return new Response(a.status === 204 || a.status === 304 ? null : JSON.stringify(a.value ?? {}), { status: a.status, headers: a.etag ? { etag: a.etag } : {} });
      },
    };
  }
}
