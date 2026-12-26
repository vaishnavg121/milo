// v0.10.4 Workspace Hub: Git facts from a disposable repository (read-only), and safe browser addresses.
import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { HubService } from '../../src/main/hubService';
import { mergeHubAnswer, safeBranchName, safeHost, type HubState } from '../../src/shared/hub';

const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...a], { encoding: 'utf8' });

test('Git facts: branch, upstream ahead/behind, staged/unstaged/untracked, commits, branches; nothing is changed', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-hub-'));
  const remote = path.join(root, 'remote.git');
  const work = path.join(root, 'work');
  try {
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
    execFileSync('git', ['clone', '-q', remote, work], { stdio: 'ignore' });
    await writeFile(path.join(work, 'a.py'), 'a = 1\n');
    git(work, 'add', '-A');
    git(work, 'commit', '-q', '-m', 'First commit');
    git(work, 'push', '-q', '-u', 'origin', 'main');
    await writeFile(path.join(work, 'b.py'), 'b = 1\n');
    git(work, 'add', 'b.py');
    git(work, 'commit', '-q', '-m', 'Second, not pushed');
    git(work, 'branch', 'feature/x');
    await writeFile(path.join(work, 'a.py'), 'a = 2\n');
    await writeFile(path.join(work, 'c.py'), 'c = 1\n');
    git(work, 'add', 'c.py');
    await writeFile(path.join(work, 'notes.md'), '# n\n');
    const before = git(work, 'status', '--porcelain=v1');
    const hub = new HubService({} as never, {} as never);
    const g = await hub.gitState(work);
    assert.equal(g.repository, true);
    assert.equal(g.branch, 'main');
    assert.equal(g.upstream, 'origin/main');
    assert.equal(g.ahead, 1);
    assert.equal(g.behind, 0);
    assert.equal(g.staged, 1);
    assert.equal(g.unstaged, 1);
    assert.equal(g.untracked, 1);
    assert.deepEqual(g.files.map((f) => f.path).sort(), ['a.py', 'c.py', 'notes.md']);
    assert.deepEqual(g.commits.map((c) => c.subject), ['Second, not pushed', 'First commit']);
    assert.ok(g.branches.some((b) => b.name === 'feature/x' && !b.current));
    assert.ok(g.branches.some((b) => b.name === 'main' && b.current && b.upstream === 'origin/main'));
    assert.equal(g.head?.length, 7);
    assert.equal(git(work, 'status', '--porcelain=v1'), before, 'reading changed nothing');
    const none = await hub.gitState(root);
    assert.equal(none.repository, false);
  } finally {
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});

test('browser addresses lose query strings, fragments and credentials', () => {
  assert.equal(safeHost('https://user:pw@accounts.example.com/o/oauth2/auth?code=SECRET&state=x#frag'), 'accounts.example.com/o/oauth2/auth');
  assert.equal(safeHost('https://example.com/'), 'example.com');
  assert.equal(safeHost('not a url'), '');
});

test('branch switching (v0.10.5): names are validated, every guard refuses without touching Git, a clean switch tracks a remote', async () => {
  for (const ok of ['main', 'feature/refresh', 'release-1.2', 'origin/remote-only']) assert.equal(safeBranchName(ok), true, ok);
  for (const bad of ['-f', '--force', 'a..b', 'x.lock', 'a b', 'a;rm', 'a@{1}', 'end/', '']) assert.equal(safeBranchName(bad), false, bad);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-hub-switch-'));
  const remote = path.join(root, 'remote.git');
  const work = path.join(root, 'work');
  try {
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
    execFileSync('git', ['clone', '-q', remote, work], { stdio: 'ignore' });
    await writeFile(path.join(work, 'a.py'), 'a = 1\n');
    git(work, 'add', '-A');
    git(work, 'commit', '-q', '-m', 'one');
    git(work, 'push', '-q', '-u', 'origin', 'main');
    git(work, 'branch', 'side');
    git(work, 'push', '-q', 'origin', 'side:shared');
    const hub = new HubService({} as never, {} as never);
    const head = () => git(work, 'rev-parse', '--abbrev-ref', 'HEAD').trim();
    await assert.rejects(hub.switchBranch(work, 'side', false, { busy: 'Codex is working.', unsaved: 0 }), /Codex is working/);
    await assert.rejects(hub.switchBranch(work, 'side', false, { busy: null, unsaved: 2 }), /2 unsaved/);
    await writeFile(path.join(work, 'a.py'), 'a = 2\n');
    await assert.rejects(hub.switchBranch(work, 'side', false, { busy: null, unsaved: 0 }), /uncommitted change/);
    assert.equal(head(), 'main');
    assert.match(git(work, 'status', '--porcelain'), /a\.py/, 'the change is left exactly as it was');
    git(work, 'checkout', '--', 'a.py');
    await assert.rejects(hub.switchBranch(work, 'nope', false, { busy: null, unsaved: 0 }), /no longer listed/);
    await assert.rejects(hub.switchBranch(work, '--orphan', false, { busy: null, unsaved: 0 }), /not a branch name/);
    const g = await hub.gitState(work);
    assert.deepEqual(g.remoteBranches.map((b) => b.name).sort(), ['origin/main', 'origin/shared']);
    assert.equal(g.remoteBranches.find((b) => b.name === 'origin/main')?.local, 'main');
    await assert.rejects(hub.switchBranch(work, 'origin/main', true, { busy: null, unsaved: 0 }), /already exists/);
    const after = await hub.switchBranch(work, 'origin/shared', true, { busy: null, unsaved: 0 });
    assert.equal(after.branch, 'shared');
    assert.equal(git(work, 'rev-parse', '--abbrev-ref', '@{u}').trim(), 'origin/shared');
    assert.equal((await hub.switchBranch(work, 'main', false, { busy: null, unsaved: 0 })).branch, 'main');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('Hub answers: a slow Git answer overtaken by a light refresh is still shown; older and other-project answers are not', () => {
  const answer = (at: string, branch: string | null, key = 'p') => ({ at, scope: { key }, git: branch ? { branch } : null }) as unknown as HubState;
  const start = { live: 1, git: 1 };
  const shown = answer('1', 'old');
  // Refresh (2) asks for Git; the light poll (3) answers first.
  const light = mergeHubAnswer(shown, start, 3, false, answer('3', null))!;
  assert.equal(light.hub.git?.branch, 'old', 'the last known Git stays until the new one arrives');
  const git = mergeHubAnswer(light.hub, light.order, 2, true, answer('2', 'new'))!;
  assert.equal(git.hub.git?.branch, 'new');
  assert.equal(git.hub.at, '3', 'the newer agents and tabs stay');
  assert.deepEqual(git.order, { live: 3, git: 2 });
  // Out of date in every part.
  assert.equal(mergeHubAnswer(git.hub, git.order, 1, true, answer('1', 'old')), null);
  assert.equal(mergeHubAnswer(git.hub, git.order, 2, false, answer('2', null)), null);
  // A late Git answer for the previous project never appears, and a new project never keeps the old Git.
  assert.equal(mergeHubAnswer(git.hub, git.order, 2, true, answer('2', 'other', 'q')), null);
  assert.equal(mergeHubAnswer(git.hub, git.order, 4, false, answer('4', null, 'q'))!.hub.git, null);
});

test('What needs you: a failure once and with its reason, a project that asks, and never a helper that Milo works around', async () => {
  const settings: Record<string, unknown> = { 'auto.parent/helper': 'project', 'auto.runs': ['project'], 'auto.run/project': { status: 'needs-you', note: 'Which bank?\nMore.' } };
  const repo = { setting: (k: string, d: unknown) => settings[k] ?? d, chat: (id: string) => ({ chat: { title: id === 'mine' ? 'Fix the header' : id }, messages: [] }) };
  const failed = (chatId: string) => ({ chatId, runtime: 'claude-code', model: 'haiku', effort: 'low', mode: 'work', turn: 'error', startedAt: null, current: null, approvals: 0, questions: 0, issue: 'Claude Code stopped before it answered: out of memory', running: false });
  const hub = new HubService(repo as never, { project: () => null, workspace: () => null, cli: { activeRuns: () => [failed('helper'), failed('mine')] }, openCode: () => null, accounts: () => null, plugins: () => null, browserTabs: () => [], terminals: () => [], unsaved: () => 0 } as never);
  const s = await hub.state(undefined, false);
  assert.deepEqual(s.pending.map((p) => [p.title, p.detail]), [
    ['Milo needs you', 'project: Which bank?'],
    ['Claude Code’s last turn failed', 'Fix the header: Claude Code stopped before it answered: out of memory'],
  ]);
  assert.deepEqual(s.agents, [], 'the list of agents is for those at work');
});
