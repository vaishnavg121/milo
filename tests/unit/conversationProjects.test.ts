// v0.10.6 conversation projects: each conversation's own folder or none, isolated folders for no
// project, no silent changes, side conversations inherit, and a Workspace Hub scoped to the
// conversation (two repositories, never the folder opened last; subfolders, conflicts, nested repositories).
import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { ConversationProjects } from '../../src/main/conversationProjects';
import { guideRoom } from '../../src/main/guide';
import { HubService } from '../../src/main/hubService';
import { projectFolderName, projectKey } from '../../src/shared/conversationProject';

const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

async function repoAt(dir: string, branch: string, file: string) {
  await mkdir(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', branch);
  await writeFile(path.join(dir, file), 'x = 1\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', `Start ${branch}`);
}

async function setup() {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-projects-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const state = { tools: null as string | null, busy: null as string | null, detached: [] as string[] };
  const projects = new ConversationProjects(repo, {
    dataRoot: path.join(root, 'data'),
    recent: () => (state.tools ? [{ id: 'w1', path: state.tools, name: path.basename(state.tools) }] : []),
    toolsPath: () => state.tools,
    busy: () => state.busy,
    detach: (chatId) => {
      state.detached.push(chatId);
      repo.forgetRuntimeSessions(chatId);
    },
  });
  return { root, repo, projects, state };
}

test('a new conversation has no project, even while a folder is open in the tools; choices are explicit and per conversation', async () => {
  const { root, repo, projects, state } = await setup();
  try {
    const one = path.join(root, 'one');
    const two = path.join(root, 'two');
    await mkdir(one);
    await mkdir(two);
    state.tools = one;
    const a = repo.createChat('A').id;
    const b = repo.createChat('B').id;
    assert.deepEqual(projects.get(a), { kind: 'none', source: 'default' }, 'the open folder is never inherited silently');
    const pa = projects.set(a, { kind: 'path', path: one });
    const pb = projects.set(b, { kind: 'path', path: two });
    assert.equal(pa.kind === 'folder' && pa.name, 'one');
    assert.equal(pb.kind === 'folder' && pb.name, 'two');
    assert.notEqual(projectKey(pa), projectKey(pb));
    // Opening another folder in the tools changes neither conversation.
    state.tools = two;
    assert.equal((projects.get(a) as { path: string }).path.toLowerCase(), one.toLowerCase());
    // A Milo project links the conversation (metadata) to it.
    const project = repo.createProject('Second', '', two);
    const linked = projects.set(a, { kind: 'project', projectId: project.id });
    assert.equal(linked.kind === 'folder' && linked.projectId, project.id);
    assert.equal(repo.chat(a).chat.projectId, project.id);
    assert.equal(projects.choices().projects[0].name, 'Second');
    // No project, explicitly.
    assert.deepEqual(projects.set(b, { kind: 'none' }), { kind: 'none', source: 'explicit' });
    // The change is visible in the conversation.
    assert.ok(repo.chat(b).messages.some((m) => m.role === 'system' && m.content.startsWith('Project: none')));
  } finally {
    try { repo.close(); } catch {}
    await rm(root, { recursive: true, force: true });
  }
});

test('no project: an empty Milo folder of its own (never the home folder or another project); side chats share their main conversation’s project', async () => {
  const { root, repo, projects } = await setup();
  try {
    const a = repo.createChat('A').id;
    const b = repo.createChat('B').id;
    const ra = projects.root(a);
    const rb = projects.root(b);
    assert.equal(ra.isolated, true);
    assert.notEqual(ra.root, rb.root, 'each conversation gets its own folder');
    assert.ok(ra.root.startsWith(path.join(root, 'data', 'sessions')));
    assert.notEqual(path.resolve(ra.root).toLowerCase(), path.resolve(homedir()).toLowerCase());
    assert.ok(existsSync(ra.root));
    const work = path.join(root, 'work');
    await mkdir(work);
    projects.set(a, { kind: 'path', path: work });
    const side = repo.createChat('Side').id;
    repo.saveSetting(`sidechat.parent/${side}`, a);
    assert.equal(projects.root(side).root.toLowerCase(), work.toLowerCase(), 'the side conversation uses the main one’s project');
    assert.throws(() => projects.set(side, { kind: 'none' }), /main conversation/);
  } finally {
    try { repo.close(); } catch {}
    await rm(root, { recursive: true, force: true });
  }
});

test('changing project is refused while the agent works; native sessions do not move to the new folder', async () => {
  const { root, repo, projects, state } = await setup();
  try {
    const one = path.join(root, 'one');
    const two = path.join(root, 'two');
    await mkdir(one);
    await mkdir(two);
    const a = repo.createChat('A').id;
    projects.set(a, { kind: 'path', path: one });
    repo.saveRuntimeSession({ chatId: a, runtime: 'codex', route: 'subscription', nativeId: 'thread-1', workspaceId: 'w1', directory: one, model: null, effort: null });
    state.busy = 'Codex is still working on this conversation.';
    assert.throws(() => projects.set(a, { kind: 'path', path: two }), /still working.*Let it finish or stop it/);
    assert.equal((projects.get(a) as { path: string }).path.toLowerCase(), one.toLowerCase(), 'nothing changed');
    state.busy = null;
    projects.set(a, { kind: 'path', path: two });
    assert.deepEqual(state.detached, [a]);
    assert.equal(repo.runtimeSessions(a).length, 0, 'the next turn starts a new session in the new folder');
    // Choosing the same project again changes nothing.
    projects.set(a, { kind: 'path', path: two });
    assert.deepEqual(state.detached, [a]);
  } finally {
    try { repo.close(); } catch {}
    await rm(root, { recursive: true, force: true });
  }
});

test('what was said without a project goes along into the first one, and never from one project into another', async () => {
  const { root, repo, projects } = await setup();
  try {
    const one = path.join(root, 'one'), two = path.join(root, 'two');
    await mkdir(one);
    await mkdir(two);
    const id = repo.createChat('Sky').id;
    const waits = () => repo.setting<{ handoffId: string } | null>(`chat.pendingContext/${id}/opencode`, null);
    repo.saveSetting(`chat.pendingContext/${id}/opencode`, { handoffId: 'h' });
    projects.set(id, { kind: 'path', path: one });
    assert.ok(waits(), 'the next agent still gets the conversation');
    projects.set(id, { kind: 'path', path: two });
    assert.equal(waits(), null);
  } finally {
    repo.close();
    await rm(root, { recursive: true, force: true });
  }
});

test('conversations from before v0.10.6 keep the folder their agent ran in; a missing folder is reported, not replaced', async () => {
  const { root, repo, projects } = await setup();
  try {
    const old = path.join(root, 'old');
    await mkdir(old);
    const a = repo.createChat('Old').id;
    repo.saveRuntimeSession({ chatId: a, runtime: 'claude-code', route: 'subscription', nativeId: 's1', workspaceId: 'w1', directory: old, model: null, effort: null });
    const inferred = projects.get(a);
    assert.equal(inferred.kind === 'folder' && inferred.source, 'inferred');
    await rm(old, { recursive: true });
    const gone = projects.get(a);
    assert.equal(gone.kind === 'folder' && gone.available, false);
    assert.match(gone.kind === 'folder' ? gone.error : '', /missing/);
    assert.throws(() => projects.root(a), /missing/);
    // Chat-only sessions (no workspace) are not a project.
    const b = repo.createChat('Chat').id;
    repo.saveRuntimeSession({ chatId: b, runtime: 'codex', route: 'subscription', nativeId: 't', workspaceId: null, directory: path.join(root, 'data', 'chat-only'), model: null, effort: null });
    assert.equal(projects.get(b).kind, 'none');
  } finally {
    try { repo.close(); } catch {}
    await rm(root, { recursive: true, force: true });
  }
});

test('Workspace Hub: Git of each conversation’s own repository, never the folder open in the tools; No project shows none', async () => {
  const { root, repo, projects, state } = await setup();
  try {
    const one = path.join(root, 'alpha');
    const two = path.join(root, 'beta');
    await repoAt(one, 'alpha-main', 'a.py');
    await repoAt(two, 'beta-main', 'b.py');
    state.tools = two;
    const a = repo.createChat('A').id;
    const b = repo.createChat('B').id;
    const c = repo.createChat('C').id;
    projects.set(a, { kind: 'path', path: one });
    projects.set(b, { kind: 'path', path: two });
    const hub = new HubService(repo, {
      workspace: () => (state.tools ? { id: 'w1', name: path.basename(state.tools), path: state.tools } : null),
      cli: { activeRuns: () => [], state: async () => ({}) as never },
      openCode: () => null,
      browserTabs: () => [],
      terminals: () => [],
      intel: { profile: () => null, freshness: async () => ({ status: 'missing' }) as never, user: () => [] } as never,
      telemetry: { summary: () => ({ recent: [] }) } as never,
      accounts: () => null,
      unsaved: () => 0,
      project: (chatId) => {
        const p = projects.get(chatId);
        return { ...p, key: projectKey(p) };
      },
    });
    const sa = await hub.state(a, true);
    const sb = await hub.state(b, true);
    const sc = await hub.state(c, true);
    assert.equal(sa.git?.branch, 'alpha-main', 'A sees its own repository although the tools show beta');
    assert.equal(sa.scope?.inTools, false);
    assert.equal(sb.git?.branch, 'beta-main');
    assert.equal(sb.scope?.inTools, true);
    assert.equal(sc.scope?.kind, 'none');
    assert.equal(sc.git, null, 'no project: no Git at all');
    assert.notEqual(sa.scope?.key, sb.scope?.key);
    // A project that is a subfolder of a repository says so.
    const sub = path.join(one, 'pkg');
    await mkdir(sub);
    projects.set(c, { kind: 'path', path: sub });
    const sub1 = await hub.state(c, true);
    assert.equal(sub1.git?.subfolder, 'pkg');
    assert.equal(path.resolve(sub1.git!.root).toLowerCase(), path.resolve(one).toLowerCase());
    // A diff never leaves the repository.
    await assert.rejects(hub.diff(one, '../beta/b.py'), /not available/);
    await writeFile(path.join(one, 'a.py'), 'x = 2\n');
    assert.match(await hub.diff(one, 'a.py'), /\+x = 2/);
  } finally {
    try { repo.close(); } catch {}
    await rm(root, { recursive: true, force: true });
  }
});

test('Git states: a merge with conflicts, a detached HEAD and repositories inside a plain folder', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-gitstates-'));
  try {
    const work = path.join(root, 'work');
    await repoAt(work, 'main', 'f.txt');
    git(work, 'checkout', '-q', '-b', 'other');
    await writeFile(path.join(work, 'f.txt'), 'other\n');
    git(work, 'commit', '-q', '-am', 'Other');
    git(work, 'checkout', '-q', 'main');
    await writeFile(path.join(work, 'f.txt'), 'main\n');
    git(work, 'commit', '-q', '-am', 'Main');
    try {
      git(work, 'merge', 'other');
    } catch {
      /* the conflict is the point */
    }
    const hub = new HubService({} as never, {} as never);
    const merging = await hub.gitState(work);
    assert.equal(merging.operation, 'merge');
    assert.equal(merging.conflicts, 1);
    git(work, 'merge', '--abort');
    git(work, 'checkout', '-q', '--detach', 'HEAD~1');
    const detached = await hub.gitState(work);
    assert.equal(detached.branch, 'detached');
    assert.equal(detached.operation, null);
    const plain = path.join(root, 'plain');
    await repoAt(path.join(plain, 'inner'), 'main', 'i.txt');
    const outer = await hub.gitState(plain);
    assert.equal(outer.repository, false);
    assert.deepEqual(outer.nested, ['inner']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('agents run in the conversation’s project: no project → its own empty folder; Work mode without a choice uses the open folder, visibly', async () => {
  const { cliServiceFixture } = await import('../support/cliServiceFixture');
  let projects: ConversationProjects | null = null;
  const f = await cliServiceFixture({ projects: () => projects });
  try {
    projects = new ConversationProjects(f.repo, {
      dataRoot: path.join(f.root, 'cli'),
      recent: () => [{ id: 'ws', path: f.root, name: 'root' }],
      toolsPath: () => f.root,
      busy: (chatId) => f.service.busy(chatId),
      detach: (chatId) => f.repo.forgetRuntimeSessions(chatId),
    });
    const finish = async () => {
      const turn = f.claudes.at(-1)!;
      turn.event({ type: 'result', ok: true, error: '', usage: { input: 1, output: 1, contextWindow: null } });
      turn.exit(0, true);
      for (let i = 0; i < 50 && f.service.busy(chatId); i++) await new Promise((r) => setTimeout(r, 10));
    };
    // Chat mode, no project: an isolated folder even though a folder is open in the tools.
    const chatId = f.chat();
    await f.service.send('claude-code', chatId, 'ws', 'What is a derivative?');
    const isolated = f.claudes.at(-1)!.cwd!;
    assert.ok(isolated.startsWith(path.join(f.root, 'cli', 'sessions')), isolated);
    assert.equal(projects.get(chatId).kind, 'none');
    await finish();
    // Work mode in a conversation that never chose: the open folder becomes its project, with a note,
    // and a new native session starts there (the chat-mode one belonged to the empty folder).
    f.repo.saveSetting(`chat.mode/${chatId}`, 'work');
    await f.service.send('claude-code', chatId, 'ws', 'Now fix the tests.');
    assert.equal(path.resolve(f.claudes.at(-1)!.cwd!).toLowerCase(), path.resolve(f.root).toLowerCase());
    const p = projects.get(chatId);
    assert.equal(p.kind === 'folder' && p.source, 'explicit');
    assert.ok(f.repo.chat(chatId).messages.some((m) => m.role === 'system' && m.content.startsWith('Project: ')));
    // Changing project while the agent works is refused.
    assert.throws(() => projects!.set(chatId, { kind: 'none' }), /Let it finish or stop it/);
    await finish();
    // Explicit No project in Work mode: the isolated folder again (a new session).
    projects.set(chatId, { kind: 'none' });
    await f.service.send('claude-code', chatId, 'ws', 'Write notes.');
    assert.ok(f.claudes.at(-1)!.cwd!.startsWith(path.join(f.root, 'cli', 'sessions')));
    await finish();
  } finally {
    await f.close();
  }
});

test('a new project gets a folder of its own; nothing existing is taken over, and a refusal leaves nothing behind', async () => {
  const { root, repo, projects, state } = await setup();
  try {
    const place = path.join(root, 'Milo Projects');
    const a = repo.createChat('A').id;
    const made = projects.create(a, 'Budget: 2027?', place);
    assert.equal(made.kind === 'folder' && made.name, 'Budget: 2027?');
    assert.deepEqual(readdirSync(place), ['Budget 2027']);
    assert.equal(repo.chat(a).chat.projectId, made.kind === 'folder' && made.projectId);
    // A folder with something in it stays as it is.
    await writeFile(path.join(place, 'Budget 2027', 'mine.txt'), 'x');
    const b = repo.createChat('B').id;
    assert.throws(() => projects.create(b, 'Budget 2027', place), /already exists.*not empty/);
    assert.equal(projects.get(b).kind, 'none');
    // Refused while an agent works: no folder and no project appear.
    state.busy = 'Codex is still working on this conversation.';
    assert.throws(() => projects.create(b, 'Later', place), /still working/);
    state.busy = null;
    assert.throws(() => projects.create(b, '???', place), /letters or numbers/);
    assert.deepEqual(readdirSync(place), ['Budget 2027']);
    assert.equal(repo.snapshot().projects.length, 1);
    // An empty folder may be used, and never makes a second project of the same folder.
    await mkdir(path.join(place, 'Empty'));
    projects.create(b, 'Empty', place);
    projects.create(a, 'Empty', place);
    assert.equal(repo.snapshot().projects.filter((p) => p.name === 'Empty').length, 1);
  } finally {
    try { repo.close(); } catch {}
    await rm(root, { recursive: true, force: true });
  }
});

test('a chat started from a project works in its folder; an explicit choice is kept', async () => {
  const { root, repo, projects } = await setup();
  try {
    const one = path.join(root, 'one');
    await mkdir(one);
    const linked = repo.createProject('One', '', one).id;
    const bare = repo.createProject('Idea', '', null).id;
    const a = repo.createChat('A', linked).id;
    projects.adopt(a, linked);
    const now = projects.get(a);
    assert.equal(now.kind === 'folder' && now.projectId, linked);
    const b = repo.createChat('B', bare).id;
    projects.adopt(b, bare);
    assert.deepEqual(projects.get(b), { kind: 'none', source: 'default' });
    const c = repo.createChat('C').id;
    projects.set(c, { kind: 'none' });
    projects.adopt(c, linked);
    assert.equal(projects.get(c).kind, 'none');
  } finally {
    try { repo.close(); } catch {}
    await rm(root, { recursive: true, force: true });
  }
});

test('work without a chosen folder gets one with the name of the task; a chat keeps its private one, and nobody’s folder is taken over', async () => {
  const { root, repo, projects, state } = await setup();
  try {
    const place = path.join(root, 'Documents', 'Milo Projects');
    const told: string[] = [];
    // Without a place for them nothing is made.
    assert.throws(() => projects.place(repo.createChat('Nowhere').id, 'work'), /Choose a project folder first/);
    Object.assign((projects as any).deps, { ownPlace: () => place, placed: (id: string) => told.push(id) });
    const chat = repo.createChat('New chat').id;
    assert.equal(existsSync(place), false, 'looking around makes no folder');
    const project = projects.place(chat, 'work', '@Codex Build a tip calculator\nwith three buttons');
    assert.equal(project.kind === 'folder' && project.path, path.join(place, 'Build a tip calculator'));
    assert.deepEqual(told, [chat]);
    // The same one again, whoever asks.
    assert.deepEqual(projects.place(chat, 'chat', 'Something else'), project);
    assert.equal(readdirSync(place).length, 1);
    const same = projects.place(repo.createChat('New chat').id, 'work', 'Build a tip calculator');
    assert.equal(same.kind === 'folder' && path.basename(same.path), 'Build a tip calculator 2');
    const unnamed = projects.place(repo.createChat('Untitled conversation').id, 'chat');
    assert.match(unnamed.kind === 'folder' ? path.basename(unnamed.path) : '', /^Chat \d{4}-\d\d-\d\d$/);
    // Milo's folder for a chat is a project for nobody else, until that chat turns into work.
    assert.equal(projects.forChatOnly((unnamed as { path: string }).path), true);
    assert.equal(projects.forChatOnly((same as { path: string }).path), false);
    const turned = repo.createChat('New chat').id;
    const its = projects.place(turned, 'chat', 'Ideas') as { path: string };
    projects.asProject(turned);
    assert.equal(projects.forChatOnly(its.path), false);
    // A folder that is open in the tools is the one for work, as it says on the screen.
    state.tools = path.join(root, 'open');
    await mkdir(state.tools);
    const open = projects.place(repo.createChat('New chat').id, 'work', 'Fix it');
    assert.equal(open.kind === 'folder' && open.path, state.tools);
    state.tools = null;
    // What an agent made in its private folder stays in its reach.
    const busy = repo.createChat('Notes').id;
    await writeFile(path.join(projects.root(busy).root, 'notes.md'), 'x');
    assert.equal(projects.placeForWork(busy, 'Go on'), null);
    assert.equal(projects.placeForWork(repo.createChat('New chat').id, 'A list')?.kind, 'folder');
  } finally {
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('folder names that Windows accepts', () => {
  assert.equal(projectFolderName('  My   app  '), 'My app');
  assert.equal(projectFolderName('a/b\\c:d*'), 'a b c d');
  assert.equal(projectFolderName('..'), '');
  assert.equal(projectFolderName('../../etc'), 'etc');
  assert.equal(projectFolderName('Notes...'), 'Notes');
  assert.equal(projectFolderName('con'), 'con project');
  assert.equal(projectFolderName('AUX.txt'), 'AUX project');
  assert.equal(projectFolderName('पैसा 💰'), 'पैसा 💰');
  assert.ok(projectFolderName('x'.repeat(79) + ' y').length <= 80);
});

test('the hidden conversation of “Ask Milo” has a folder, without which no model can be asked', async () => {
  const { root, repo, projects } = await setup();
  try {
    const project = projects.get(guideRoom(repo, projects, path.join(root, 'guide')));
    assert.ok(project.kind === 'folder' && project.available);
    assert.ok(!repo.snapshot().chats.some((c) => c.title === 'Ask Milo'));
  } finally {
    repo.close();
    await rm(root, { recursive: true, force: true });
  }
});
