import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { ProjectGit } from '../../src/main/githubGit';
import { pathToFileURL } from 'node:url';
import { GitHubService, type GitSignIn } from '../../src/main/githubService';
import { repoOfAddress } from '../../src/main/githubGit';
import { repoName } from '../../src/shared/github';
import { schemas } from '../../src/shared/validation';
import { autoFixture, json, step } from '../support/autoFixture';

const passing = "require('node:test')('ok', () => {});\n";

const TOKEN = 'gho_' + 'a'.repeat(36);
const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
type Call = { method: string; path: string; auth: string; body: any };

/** GitHub's answers, and a folder of bare repositories in place of its files. */
async function fixture(options: { answers?: Record<string, unknown>; signIn?: GitSignIn; rights?: string; accept?: (token: string) => boolean } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-github-'));
  const files = path.join(root, 'hub');
  const folder = path.join(root, 'My Weather App');
  await mkdir(folder);
  const settings = new Map<string, any>();
  const kept = new Map<string, string>();
  const calls: Call[] = [];
  const make = () =>
    new GitHubService({ setting: (k: string, d: any) => settings.get(k) ?? d, saveSetting: (k: string, v: any) => void settings.set(k, v) } as never, {
      api: 'https://api.test',
      web: pathToFileURL(files).href,
      secrets: { set: async (_p, n, v) => void kept.set(n, v), get: async (_p, n) => kept.get(n) ?? null, remove: async (_p, n) => void kept.delete(n) },
      signIn: options.signIn || { fill: async () => ({ username: 'ada', password: TOKEN }), reject: async () => {} },
      fetch: async (url, init) => {
        const where = url.replace('https://api.test', '');
        const headers = init.headers as Record<string, string>;
        const body = init.body ? JSON.parse(String(init.body)) : null;
        calls.push({ method: init.method!, path: where, auth: headers.Authorization, body });
        const answer = (status: number, value: unknown) => new Response(typeof value === 'string' ? value : JSON.stringify(value), { status, headers: options.rights === undefined ? {} : { 'x-oauth-scopes': options.rights } });
        if (options.accept && !options.accept(headers.Authorization.slice(7))) return answer(401, { message: 'Bad credentials' });
        if (where === '/user') return answer(200, { login: 'ada', id: 7 });
        if (init.method === 'POST' && where === '/user/repos') {
          const dir = path.join(files, 'ada', `${body.name}.git`);
          if (existsSync(dir)) return answer(422, { message: 'Repository creation failed.', errors: [{ message: 'name already exists on this account' }] });
          execFileSync('git', ['init', '-q', '--bare', '-b', 'main', dir]);
          return answer(201, { full_name: `ada/${body.name}` });
        }
        const found = Object.entries(options.answers || {}).find(([k]) => where.split('?')[0] === k);
        return found ? answer(200, found[1]) : answer(404, { message: 'Not Found' });
      },
    });
  return { root, files, folder, settings, kept, calls, make, service: make(), close: () => rm(root, { recursive: true, force: true, maxRetries: 5 }) };
}
const own = (folder: string) => {
  git(folder, 'init', '-q', '-b', 'main');
  git(folder, 'config', 'user.name', 'Ada');
  git(folder, 'config', 'user.email', 'ada@example.com');
};
const plain = { about: '', visibility: 'private' as const, include: true };

test('a folder without Git gets a private repository, without secrets and node_modules', async () => {
  const f = await fixture();
  try {
    await writeFile(path.join(f.folder, 'index.html'), 'hello');
    await writeFile(path.join(f.folder, '.env'), 'KEY=1');
    await writeFile(path.join(f.folder, '.env.example'), 'KEY=');
    await mkdir(path.join(f.folder, 'node_modules', 'x'), { recursive: true });
    await writeFile(path.join(f.folder, 'node_modules', 'x', 'i.js'), '1');
    await assert.rejects(f.service.publish(f.folder, { ...plain, name: 'x' }), /Sign in/);
    assert.equal(f.calls.length, 0, 'nothing is asked before the user signs in');
    assert.equal((await f.service.signIn()).login, 'ada');
    assert.deepEqual({ ...(await f.service.project(f.folder)) }, { name: 'My Weather App', problem: '', repository: false, branch: '', changes: 0, waiting: null, commits: 0, full: null });
    const result = await f.service.publish(f.folder, { ...plain, name: 'My Weather App', about: 'Rain or sun' });
    assert.deepEqual(result, { status: 'done', full: 'ada/My-Weather-App', branch: 'main', url: 'https://github.com/ada/My-Weather-App' });
    const made = f.calls.find((c) => c.method === 'POST')!;
    assert.deepEqual(made.body, { name: 'My-Weather-App', description: 'Rain or sun', private: true, auto_init: false });
    const bare = path.join(f.files, 'ada', 'My-Weather-App.git');
    assert.deepEqual(git(bare, 'ls-tree', '-r', '--name-only', 'main').split('\n'), ['.env.example', 'index.html']);
    // Nothing of the sign-in stays in the project.
    assert.ok(!(await readFile(path.join(f.folder, '.git', 'config'), 'utf8')).includes(TOKEN));
    assert.deepEqual([...f.kept], []);
    assert.ok(!JSON.stringify([...f.settings]).includes(TOKEN));
    const state = await f.service.project(f.folder);
    assert.equal(state.full, 'ada/My-Weather-App');
    assert.equal(state.waiting, 0);
    await assert.rejects(f.service.publish(f.folder, { ...plain, name: 'y' }), /already has a repository/);

    // Later: save, see what waits, push.
    await writeFile(path.join(f.folder, 'index.html'), 'hello again');
    assert.equal((await f.service.project(f.folder)).changes, 1);
    const saved = await f.service.save(f.folder, 'Say it again');
    assert.deepEqual([saved.changes, saved.waiting], [0, 1]);
    assert.equal((await f.service.push(f.folder)).status, 'done');
    assert.equal(git(bare, 'log', '-1', '--format=%s', 'main'), 'Say it again');
    assert.equal((await f.service.project(f.folder)).waiting, 0);
  } finally {
    await f.close();
  }
});

test('commits carry the user’s own name, and GitHub’s private address when Git knows none', async () => {
  const f = await fixture();
  const old = { global: process.env.GIT_CONFIG_GLOBAL, system: process.env.GIT_CONFIG_NOSYSTEM };
  try {
    process.env.GIT_CONFIG_GLOBAL = path.join(f.root, 'none');
    process.env.GIT_CONFIG_NOSYSTEM = '1';
    await writeFile(path.join(f.folder, 'a.txt'), '1');
    await assert.rejects(f.service.save(f.folder, 'x'), /does not know your name/);
    await f.service.signIn();
    await f.service.save(f.folder, 'First');
    assert.equal(git(f.folder, 'log', '-1', '--format=%an|%ae|%b'), 'ada|7+ada@users.noreply.github.com|');
    git(f.folder, 'config', 'user.name', 'Ada L');
    git(f.folder, 'config', 'user.email', 'ada@example.com');
    await writeFile(path.join(f.folder, 'a.txt'), '2');
    await f.service.save(f.folder, 'Second');
    assert.equal(git(f.folder, 'log', '-1', '--format=%an|%ae'), 'Ada L|ada@example.com');
  } finally {
    for (const [k, v] of [['GIT_CONFIG_GLOBAL', old.global], ['GIT_CONFIG_NOSYSTEM', old.system]] as const) v === undefined ? delete process.env[k] : (process.env[k] = v);
    await f.close();
  }
});

test('files that look private stop a push, also those removed again later, until the user says so', async () => {
  const f = await fixture();
  try {
    own(f.folder);
    await writeFile(path.join(f.folder, 'server.pem'), 'x');
    await writeFile(path.join(f.folder, 'app.js'), `const key = "AKIA${'Q'.repeat(16)}";\n`);
    git(f.folder, 'add', '-A');
    git(f.folder, 'commit', '-qm', 'one');
    git(f.folder, 'rm', '-q', 'server.pem');
    await writeFile(path.join(f.folder, 'app.js'), 'const key = process.env.KEY;\n');
    git(f.folder, 'commit', '-qam', 'two');
    await f.service.signIn();
    assert.deepEqual(await f.service.publish(f.folder, { ...plain, name: 'w' }), { status: 'check', files: ['app.js', 'server.pem'] });
    assert.ok(!f.calls.some((c) => c.method === 'POST'), 'no repository was made');
    await assert.rejects(f.service.finished(f.folder, 'public'), /look private: app\.js, server\.pem/);
    assert.equal((await f.service.publish(f.folder, { ...plain, name: 'w', anyway: true })).status, 'done');
    // What GitHub has already is not asked about again.
    await writeFile(path.join(f.folder, 'b.txt'), '1');
    await f.service.save(f.folder, 'three');
    assert.equal((await f.service.push(f.folder)).status, 'done');
  } finally {
    await f.close();
  }
});

test('newer commits on GitHub are never overwritten, and hooks of the project never run', async () => {
  const f = await fixture();
  try {
    own(f.folder);
    await writeFile(path.join(f.folder, 'a.txt'), '1');
    await f.service.signIn();
    await f.service.publish(f.folder, { ...plain, name: 'w' });
    const other = path.join(f.root, 'other');
    git(f.root, 'clone', '-q', path.join(f.files, 'ada', 'w.git'), other);
    git(other, '-c', 'user.name=B', '-c', 'user.email=b@example.com', 'commit', '-q', '--allow-empty', '-m', 'theirs');
    git(other, 'push', '-q');
    for (const h of ['pre-push', 'pre-commit']) await writeFile(path.join(f.folder, '.git', 'hooks', h), '#!/bin/sh\ntouch ran\nexit 1\n', { mode: 0o755 });
    await writeFile(path.join(f.folder, 'a.txt'), '2');
    await f.service.save(f.folder, 'mine');
    await assert.rejects(f.service.push(f.folder), /commits that are not on this computer/);
    assert.equal(git(path.join(f.files, 'ada', 'w.git'), 'log', '-1', '--format=%s', 'main'), 'theirs');
    assert.ok(!existsSync(path.join(f.folder, 'ran')));
  } finally {
    await f.close();
  }
});

test('Milo’s own branch goes up after the user’s, so that theirs stays the main one', async () => {
  const f = await fixture();
  try {
    own(f.folder);
    await writeFile(path.join(f.folder, 'a.txt'), '1');
    git(f.folder, 'add', '-A');
    git(f.folder, 'commit', '-qm', 'mine');
    git(f.folder, 'switch', '-qc', 'milo/auto-1');
    git(f.folder, 'commit', '-q', '--allow-empty', '-m', 'step');
    await f.service.signIn();
    const done = await f.service.finished(f.folder, 'private');
    assert.deepEqual([done.full, done.branch], ['ada/My-Weather-App', 'milo/auto-1']);
    const heads = git(path.join(f.files, 'ada', 'My-Weather-App.git'), 'for-each-ref', '--format=%(refname:short)').split('\n');
    assert.deepEqual(heads, ['main', 'milo/auto-1']);
    // Finished again: the same repository.
    git(f.folder, 'commit', '-q', '--allow-empty', '-m', 'more');
    await f.service.finished(f.folder, 'public');
    assert.equal(f.calls.filter((c) => c.method === 'POST').length, 1);
  } finally {
    await f.close();
  }
});

test('the push signs in through Git itself, and the token goes nowhere else', async () => {
  const f = await fixture();
  const seen: string[] = [];
  // Git's own small server, behind a sign-in as GitHub has it.
  const server = createServer((request, response) => {
    seen.push(request.headers.authorization || '');
    if (request.headers.authorization !== `Basic ${Buffer.from(`x-access-token:${TOKEN}`).toString('base64')}`) return void response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="hub"' }).end();
    const [where, query = ''] = request.url!.split('?');
    const cgi = spawn('git', ['http-backend'], { env: { ...process.env, GIT_PROJECT_ROOT: f.files, GIT_HTTP_EXPORT_ALL: '1', PATH_INFO: where, QUERY_STRING: query, REQUEST_METHOD: request.method!, CONTENT_TYPE: request.headers['content-type'] || '', REMOTE_USER: 'ada', ...(request.headers['content-encoding'] ? { HTTP_CONTENT_ENCODING: String(request.headers['content-encoding']) } : {}) } });
    request.pipe(cgi.stdin);
    const out: Buffer[] = [];
    cgi.stdout.on('data', (b) => out.push(b));
    cgi.on('close', () => {
      const all = Buffer.concat(out);
      const end = all.indexOf('\r\n\r\n');
      const headers = Object.fromEntries(all.subarray(0, end).toString().split('\r\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));
      response.writeHead(Number.parseInt(headers.Status || '200'), headers).end(all.subarray(end + 4));
    });
  });
  try {
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const web = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(f.files, 'ada', 'w.git')]);
    own(f.folder);
    await writeFile(path.join(f.folder, 'a.txt'), '1');
    const project = new ProjectGit(f.folder, web);
    await project.save('one', null);
    await project.connect('ada/w');
    assert.deepEqual(await project.push(TOKEN), { full: 'ada/w', branch: 'main' });
    assert.equal(git(path.join(f.files, 'ada', 'w.git'), 'log', '-1', '--format=%s', 'main'), 'one');
    // Another server that asks for a sign-in gets none.
    seen.length = 0;
    await assert.rejects(new ProjectGit(f.folder, web).push('wrong-token'), /did not accept/);
    git(f.folder, 'remote', 'set-url', 'origin', `${web.replace('127.0.0.1', 'localhost')}/ada/w.git`);
    await assert.rejects(new ProjectGit(f.folder, web).push(TOKEN), /no repository on GitHub/);
    assert.ok(seen.every((h) => !h || h.includes(Buffer.from('x-access-token:wrong-token').toString('base64'))));
  } finally {
    server.close();
    await f.close();
  }
});

test('Git settings that lead elsewhere, a larger repository and a name that is taken', async () => {
  const f = await fixture();
  try {
    own(f.folder);
    await writeFile(path.join(f.folder, 'a.txt'), '1');
    await f.service.signIn();
    await f.service.publish(f.folder, { ...plain, name: 'w' });
    git(f.folder, 'config', 'http.sslVerify', 'false');
    await assert.rejects(f.service.push(f.folder), /own Git settings/);
    git(f.folder, 'config', '--unset', 'http.sslVerify');
    const sub = path.join(f.folder, 'sub');
    await mkdir(sub);
    assert.match((await f.service.project(sub)).problem, /larger Git project/);
    await assert.rejects(f.service.save(sub, 'x'), /larger Git project/);
    const second = path.join(f.root, 'second');
    await mkdir(second);
    own(second);
    git(second, 'remote', 'add', 'origin', 'https://gitlab.com/a/b.git');
    await writeFile(path.join(second, 'a.txt'), '1');
    await assert.rejects(f.service.publish(second, { ...plain, name: 'w' }), /already have a repository called w/);
    await f.service.publish(second, { ...plain, name: 'w2' });
    assert.equal(git(second, 'remote', 'get-url', 'origin'), 'https://gitlab.com/a/b.git');
    assert.equal((await f.service.project(second)).full, 'ada/w2');
    const empty = path.join(f.root, 'empty');
    await mkdir(empty);
    await assert.rejects(f.service.publish(empty, { ...plain, name: 'e' }), /no files/);
  } finally {
    await f.close();
  }
});

test('sign-in: Git’s own, renewed when GitHub refuses it, a token, and signing out', async () => {
  const good = 'ghp_' + 'b'.repeat(36);
  const given = ['old-password-of-git-123', TOKEN];
  const rejected: string[] = [];
  const asked: boolean[] = [];
  const f = await fixture({ rights: 'repo, gist', accept: (t) => t === TOKEN || t === good, signIn: { fill: async (ask) => (asked.push(ask), { username: 'ada', password: given[Math.min(rejected.length, 1)] }), reject: async (c) => void rejected.push(c.password) } });
  try {
    assert.equal((await f.service.account()).signedIn, false);
    assert.deepEqual(asked, [], 'nothing is asked by itself');
    assert.deepEqual(await f.service.signIn(), { signedIn: true, login: 'ada', how: 'git', note: '' });
    assert.deepEqual(rejected, ['old-password-of-git-123']);
    // After a restart: quietly.
    const again = f.make();
    assert.equal((await again.account()).login, 'ada');
    assert.equal(asked.at(-1), false);
    await assert.rejects(again.signIn('ghp_' + 'c'.repeat(36)), /did not accept/);
    await assert.rejects(again.signIn('short'), /does not look like/);
    assert.equal((await again.signIn(good)).how, 'token');
    assert.equal(f.kept.get('token'), good);
    assert.equal((await f.make().account()).how, 'token');
    assert.equal((await again.signOut()).signedIn, false);
    assert.equal(f.kept.size, 0);
    assert.equal((await f.make().account()).signedIn, false);
  } finally {
    await f.close();
  }
  const little = await fixture({ rights: 'gist' });
  assert.match((await little.service.signIn()).note, /may not see private/);
  await little.close();
});

test('lists: commits, branches, pull requests and issues, which GitHub mixes', async () => {
  const thread = { number: 3, title: 'Add rain', state: 'open', user: { login: 'bo' }, created_at: '2026-12-01T00:00:00Z', body: 'Please', comments: 1, labels: [{ name: 'idea' }] };
  const f = await fixture({
    answers: {
      '/user/repos': [{ full_name: 'ada/w', name: 'w', owner: { login: 'ada' }, private: true, description: null, language: null, stargazers_count: 2, default_branch: 'main', pushed_at: null }, { broken: true }],
      '/repos/ada/w/commits': [{ sha: 'a'.repeat(40), commit: { message: 'One\n\nMore', author: { name: 'Ada', date: '2026-12-01T00:00:00Z' }, comment_count: 0 }, author: null }],
      '/repos/ada/w/branches': [{ name: 'main', protected: true, commit: { sha: 'a'.repeat(40) } }],
      '/repos/ada/w/issues': [thread, { ...thread, number: 4, pull_request: { merged_at: null } }],
      '/repos/ada/w/pulls': [{ ...thread, number: 4, merged_at: '2026-12-02T00:00:00Z', state: 'closed', head: { ref: 'rain' }, base: { ref: 'main' } }],
      '/repos/ada/w/issues/3': thread,
      '/repos/ada/w/issues/3/comments': [{ user: null, created_at: '2026-12-02T00:00:00Z', body: 'Yes' }],
    },
  });
  try {
    await f.service.signIn();
    assert.deepEqual((await f.service.repos(1)).repos.map((r) => [r.full, r.private, r.about]), [['ada/w', true, '']]);
    const commits = await f.service.list('ada/w', 'commits', 1, { branch: 'a/b' });
    assert.deepEqual([commits.rows[0].title, commits.rows[0].by, commits.rows[0].note], ['One', 'Ada', 'aaaaaaa']);
    assert.ok(f.calls.some((c) => c.path.includes('sha=a%2Fb&per_page=')));
    assert.deepEqual((await f.service.list('ada/w', 'branches', 1)).rows[0].labels, ['protected']);
    assert.deepEqual((await f.service.list('ada/w', 'issues', 1)).rows.map((r) => r.id), ['3']);
    const pull = (await f.service.list('ada/w', 'pulls', 1, { closed: true })).rows[0];
    assert.deepEqual([pull.state, pull.note], ['merged', '#4 · rain into main']);
    const item = await f.service.item('ada/w', 'issues', '3');
    assert.deepEqual([item.text, item.comments[0].text, item.url], ['Please', 'Yes', 'https://github.com/ada/w/issues/3']);
    await assert.rejects(f.service.repository('ada/none'), /does not have this/);
    assert.ok(f.calls.every((c) => c.auth === `Bearer ${TOKEN}`));
  } finally {
    await f.close();
  }
});

test('addresses, names and what the window may ask for', () => {
  for (const a of ['https://github.com/ada/w.git', 'https://github.com/ada/w', 'https://x:y@github.com/ada/w.git', 'git@github.com:ada/w.git', 'ssh://git@github.com/ada/w']) assert.equal(repoOfAddress(a), 'ada/w', a);
  for (const a of ['https://github.com.evil.example/ada/w', 'https://gitlab.com/ada/w.git', 'https://evil.example/github.com/ada/w', 'git@work:ada/w.git', '']) assert.equal(repoOfAddress(a), null, a);
  assert.equal(repoName('Café – my app!'), 'Cafe-my-app');
  assert.equal(repoName('...'), '');
  assert.equal(schemas['github.repo'].safeParse({ repo: 'ada/../x' }).success, false);
  assert.equal(schemas['github.item'].safeParse({ repo: 'ada/w', part: 'issues', id: '1/../2' }).success, false);
  assert.equal(schemas['github.item'].safeParse({ repo: 'ada/w', part: 'commits', id: 'abcdef1' }).success, true);
});

test('Milo mode puts a finished project on GitHub only when the user chose it, and never waits for it', async () => {
  const asked: string[] = [];
  let fail = false;
  const f = await autoFixture(
    async (t) => {
      if (t.role === 'tester') return json({ works: true, summary: 'Fine.', issues: [] });
      if (t.role === 'worker') return writeFile(path.join(t.folder, 'a.test.js'), passing).then(() => 'Built.');
      return /# Now: plan/.test(t.text) ? json({ summary: 'A tool.', steps: [step('the tool')], prompt: 'build it' }) : json({ verdict: 'accept', reason: 'Good.' });
    },
    null,
    { github: async (_root: string, v: string) => { asked.push(v); if (fail) throw Error('No internet.'); return { full: 'ada/w', url: 'https://github.com/ada/w', branch: 'main' }; } },
  );
  const last = () => f.repo.chat(f.chatId).messages.at(-1)!.content;
  const settled = async (what: RegExp) => { for (let i = 0; i < 1000 && !what.test(last()); i++) await new Promise((r) => setTimeout(r, 20)); assert.match(last(), what); };
  try {
    own(f.folder);
    f.auto.start(f.chatId, 'x', { installs: false, git: true, github: 'private' });
    await f.until('finished');
    await settled(/Your project is on GitHub: \[ada\/w\]/);
    assert.deepEqual(asked, ['private']);
    assert.equal(f.run().github?.full, 'ada/w');
    fail = true;
    f.auto.say(f.chatId, 'Make it blue');
    await settled(/not on GitHub yet\. No internet\./);
  } finally {
    await f.close();
  }
});
