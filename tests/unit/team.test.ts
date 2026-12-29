// Several agents at once in an ordinary conversation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { ConversationProjects } from '../../src/main/conversationProjects';
import { TeamService } from '../../src/main/teamService';
import { addCopy, changesIn, closeCopy, openCopy, renewCopy } from '../../src/main/teamCopy';
import { freeToken, mentionAt, mentionsIn, readMentions } from '../../src/shared/team';

test('mentions: each agent gets its part, words before are for all, names in a row share', () => {
  assert.deepEqual(readMentions('@Codex fix the header. @Claude write its tests'), [{ runtime: 'codex', text: 'fix the header.' }, { runtime: 'claude-code', text: 'write its tests' }]);
  assert.deepEqual(readMentions('Look at app.js. @codex and @claude, what is slow?'), [{ runtime: 'codex', text: 'Look at app.js.\n\nwhat is slow?' }, { runtime: 'claude-code', text: 'Look at app.js.\n\nwhat is slow?' }]);
  assert.deepEqual(readMentions('@claude: one\n@claude: two')?.map((t) => t.text), ['one', 'two']);
  for (const plain of ['npm i @claude/sdk', 'mail me@codex.dev', '@codexes are nice', 'no names', 'see @codex.json', '@codex']) assert.equal(readMentions(plain), null, plain);
});

test('mentions while they are written: names without a task yet, a second agent of a kind, and the word before the cursor', () => {
  assert.deepEqual(mentionsIn('@Codex '), [{ token: '@Codex', runtime: 'codex', text: '' }]);
  assert.deepEqual(mentionsIn('@Codex a @Codex-2 b @cursor c').map((m) => [m.token, m.runtime, m.text]), [['@Codex', 'codex', 'a'], ['@Codex-2', 'codex', 'b'], ['@cursor', 'cursor', 'c']]);
  assert.equal(freeToken('', 'claude-code'), '@Claude');
  assert.equal(freeToken('@claude look, @Claude-2 too', 'claude-code'), '@Claude-3');
  assert.deepEqual(mentionAt('Hello @', 7), { start: 6, query: '' });
  assert.deepEqual(mentionAt('@Co fix', 3), { start: 0, query: 'co' });
  assert.deepEqual(mentionAt('@claude c', 9), { start: 0, query: 'claude c' });
  for (const [text, at] of [['me@co', 5], ['@codex ', 7], ['@claude ', 8], ['@Free ', 6], ['@nobody', 7], ['@codex', 3], ['no', 2]] as const) assert.equal(mentionAt(text, at), null, text);
});

async function folders() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-teams-'));
  const project = path.join(root, 'project');
  await mkdir(project);
  const put = (where: string, file: string, text: string) => mkdir(path.dirname(path.join(where, file)), { recursive: true }).then(() => writeFile(path.join(where, file), text));
  const read = (file: string) => readFileSync(path.join(project, file), 'utf8');
  return { root, project, put, read, close: () => rm(root, { recursive: true, force: true, maxRetries: 5 }) };
}

for (const withGit of [true, false])
  test(`copies: changes come back uncommitted, ${withGit ? 'in a Git project with unsaved work' : 'without any Git history'}`, async () => {
    const { root, project, put, read, close } = await folders();
    try {
      await put(project, 'a.js', 'one\ntwo\nthree\nfour\nfive\n');
      await put(project, 'old.js', 'old\n');
      if (withGit) {
        const git = (...a: string[]) => execFileSync('git', a, { cwd: project, encoding: 'utf8' });
        git('init', '-q', '-b', 'main');
        git('add', '-A');
        git('-c', 'user.name=T', '-c', 'user.email=t@example.com', 'commit', '-qm', 'first');
        await put(project, '.gitignore', 'ignored/\n');
        await put(project, 'ignored/big.bin', 'x');
      }
      await put(project, 'a.js', 'ONE\ntwo\nthree\nfour\nfive\n');
      await put(project, 'new file.js', 'unsaved\n');
      await put(project, '.env', 'KEY=secret\n');
      const copy = path.join(root, 'copies', 'x');
      await openCopy(project, copy);
      assert.equal(readFileSync(path.join(copy, 'a.js'), 'utf8').slice(0, 3), 'ONE', 'unsaved work is in the copy');
      assert.ok(existsSync(path.join(copy, 'new file.js')));
      assert.ok(!existsSync(path.join(copy, 'ignored')));
      assert.deepEqual(await changesIn(copy), { files: [], removed: [] });

      await put(copy, 'a.js', 'ONE\ntwo\nthree\nfour\nFIVE\n');
      await put(copy, 'src/b.js', 'b\n');
      await put(copy, '.env', 'KEY=stolen\n');
      await rm(path.join(copy, 'old.js'));
      assert.deepEqual(await changesIn(copy), { files: ['a.js', 'src/b.js'], removed: ['old.js'] });
      // The project went on meanwhile, in another place of the same file.
      await put(project, 'a.js', 'ONE!\ntwo\nthree\nfour\nfive\n');
      assert.deepEqual(await addCopy(project, copy), { added: ['a.js', 'src/b.js'], conflicts: [] });
      assert.equal(read('a.js'), 'ONE!\ntwo\nthree\nfour\nFIVE\n');
      assert.equal(read('src/b.js'), 'b\n');
      assert.equal(read('old.js'), 'old\n', 'Milo removes nothing');
      assert.equal(read('.env'), 'KEY=secret\n');
      if (withGit) assert.equal(execFileSync('git', ['log', '--format=%s'], { cwd: project, encoding: 'utf8' }).trim(), 'first', 'no commits');
      else assert.ok(!existsSync(path.join(project, '.git')));
      await closeCopy(copy);
      assert.ok(!existsSync(copy));
    } finally {
      await close();
    }
  });

test('the free models are called by what they are, and the older name still works', () => {
  assert.equal(freeToken('', 'opencode'), '@Free');
  assert.deepEqual(readMentions('@Free write tests. @OpenCode check them'), [{ runtime: 'opencode', text: 'write tests.' }, { runtime: 'opencode', text: 'check them' }]);
  for (const typed of ['@fr', '@free models', '@open']) assert.ok(mentionAt(typed, typed.length), typed);
  assert.equal(mentionsIn('It is @freely given').length, 0);
});

test('copies: a clash writes nothing at all; a renewed copy holds both sides with marks', async () => {
  const { root, project, put, read, close } = await folders();
  try {
    await put(project, 'a.js', 'one\n');
    await put(project, 'node_modules/pkg/index.js', 'package\n');
    const copy = path.join(root, 'x');
    await openCopy(project, copy);
    assert.ok(existsSync(path.join(copy, 'node_modules/pkg/index.js')), 'packages are shared');
    await put(copy, 'a.js', 'agent\n');
    await put(copy, 'b.js', 'b\n');
    await put(project, 'a.js', 'user\n');
    assert.deepEqual(await addCopy(project, copy), { added: [], conflicts: ['a.js'] });
    assert.equal(read('a.js'), 'user\n');
    assert.ok(!existsSync(path.join(project, 'b.js')));
    assert.deepEqual(await renewCopy(project, copy), ['a.js']);
    assert.match(readFileSync(path.join(copy, 'a.js'), 'utf8'), /<<<<<<< the project\nuser\n=======\nagent\n>>>>>>> this agent/);
    await put(copy, 'a.js', 'user and agent\n');
    assert.deepEqual((await addCopy(project, copy)).added.sort(), ['a.js', 'b.js']);
    await closeCopy(copy);
    assert.equal(read('node_modules/pkg/index.js'), 'package\n', 'the shared packages stay');
  } finally {
    await close();
  }
});

test('copies: no link leads a change outside the project', { skip: process.platform === 'win32' }, async () => {
  const { root, project, put, close } = await folders();
  try {
    await put(project, 'a.js', 'one\n');
    const copy = path.join(root, 'x');
    await openCopy(project, copy);
    await put(copy, 'out/evil.js', 'x\n');
    await mkdir(path.join(root, 'elsewhere'));
    await symlink(path.join(root, 'elsewhere'), path.join(project, 'out'));
    await assert.rejects(addCopy(project, copy), /outside the project/);
    assert.ok(!existsSync(path.join(root, 'elsewhere', 'evil.js')));
  } finally {
    await close();
  }
});

type Say = (t: { id: string; runtime: string; text: string; folder: string; n: number }) => Promise<string>;
async function fixture(say: Say, mode: 'chat' | 'work' = 'work') {
  const f = await folders();
  const repo = new Repository(path.join(f.root, 'milo.sqlite3'));
  const projects = new ConversationProjects(repo, { dataRoot: f.root, recent: () => [], toolsPath: () => null, busy: () => null, detach: () => {} });
  const stops = new Map<string, () => void>();
  let n = 0;
  const agents = {
    namedAccounts: (runtime: string) => (runtime === 'opencode' ? [] : [{ route: 'subscription', name: 'Main account' }]),
    status: async () => ({ rateLimits: [], account: { signedIn: true }, gate: { executionEnabled: true, reason: '', workEnabled: true, workReason: '' } }),
    models: async (runtime: string) => (runtime === 'codex' ? [{ id: 'gpt-sol', name: 'GPT Sol', efforts: ['low', 'high'] }, { id: 'gpt-terra', name: 'GPT Terra', efforts: ['low'] }] : [{ id: 'opus', name: 'Opus', efforts: [] }, { id: 'sonnet', name: 'Sonnet', efforts: [] }]),
    sendAndWait: async (runtime: string, id: string, text: string) => {
      const p = projects.get(id) as { path: string };
      const stopped = new Promise<object>((r) => stops.set(id, () => r({ outcome: 'stopped', text: '' })));
      const answer = await Promise.race([say({ id, runtime, text, folder: p.path, n: ++n }).then((t) => ({ outcome: 'complete', text: t })), stopped]);
      return { issue: null, usage: null, files: [], ...answer };
    },
    stop: async (id: string) => stops.get(id)?.(),
    live: () => ({ doing: 'Reads app.js' }),
  };
  const make = () => new TeamService(repo, { agents: agents as never, projects, modeOf: () => mode, context: async () => null, places: path.join(f.root, 'places') });
  const chatId = repo.createChat('Main').id;
  projects.set(chatId, { kind: 'path', path: f.project });
  const team = make();
  const until = async (ok: () => boolean) => {
    for (let i = 0; i < 1000; i++) {
      if (ok()) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw Error('still waiting: ' + JSON.stringify(team.view(chatId)));
  };
  const rest = () => until(() => team.view(chatId).helpers.every((h) => h.status !== 'working'));
  const close = async () => {
    repo.close();
    await f.close();
  };
  return { ...f, repo, team, chatId, until, rest, make, close };
}

test('two agents work at the same time in copies; their answers and changes reach the conversation', async () => {
  let now = 0;
  let most = 0;
  const f = await fixture(async (t) => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 80));
    await f.put(t.folder, `${t.runtime}.js`, 'x\n');
    now--;
    assert.notEqual(t.folder, f.project);
    assert.match(t.text, /Others work at the same time/);
    return `${t.runtime} did it.`;
  });
  try {
    await f.put(f.project, 'app.js', 'app\n');
    await f.team.start(f.chatId, readMentions('@Codex the header @Claude the tests')!, '@Codex the header @Claude the tests');
    const ids = f.team.view(f.chatId).helpers.map((h) => h.id);
    assert.deepEqual(f.team.view(f.chatId).helpers.map((h) => h.who), ['Codex GPT Terra', 'Claude Code Sonnet'], 'a moderate model unless the user picks one');
    assert.ok(f.team.unattended(ids[0]) && !f.team.unattended(ids[0])!.readOnly);
    assert.equal(f.team.unattended(f.chatId), null, 'the main agent still asks the user');
    assert.deepEqual(f.repo.snapshot().chats.map((c) => c.id), [f.chatId], 'only the main conversation is in the sidebar');
    await f.rest();
    assert.equal(most, 2);
    assert.ok(!existsSync(path.join(f.project, 'codex.js')), 'nothing reaches the project by itself');
    const messages = f.repo.chat(f.chatId).messages.filter((m) => m.role !== 'system');
    assert.equal(messages[0].content, '@Codex the header @Claude the tests');
    assert.deepEqual(messages.slice(1).map((m) => m.agentId).sort(), ['claude-code', 'codex']);
    const told = f.team.untold(f.chatId)!;
    assert.match(told.text, /codex did it[\s\S]*claude-code did it/);
    assert.match(told.text, /NOT in the project/);
    told.delivered();
    assert.equal(f.team.untold(f.chatId), null, 'told once');
    const after = await f.team.add(f.chatId, ids[0]);
    assert.ok(after.helpers[0].addedAt && existsSync(path.join(f.project, 'codex.js')));
    assert.match(f.team.untold(f.chatId)!.text, /in the project now: codex\.js/);
    assert.match(await f.team.diff(f.chatId, ids[1]), /\+x/);
    await f.team.dismiss(f.chatId, ids[1]);
    assert.deepEqual(f.team.view(f.chatId).helpers.map((h) => h.id), [ids[0]]);
  } finally {
    await f.close();
  }
});

test('an agent that was refused and gave up hears why, once, and tries again', async () => {
  const told: string[] = [];
  const f = await fixture(async (t) => {
    told.push(t.text);
    f.team.unattended(t.id)!.refused('Read C:\\wrong\\memory.md', 'This may reach outside the project or a protected file.');
    if (told.length === 2) await f.put(t.folder, 'about.html', 'x\n');
    return told.length === 2 ? 'Made it.' : 'Please allow commands.';
  });
  try {
    await f.put(f.project, 'app.js', 'app\n');
    await f.team.start(f.chatId, [{ runtime: 'codex', text: 'make about.html' }]);
    await f.rest();
    assert.equal(told.length, 2);
    assert.match(told[1], /refused:\n- Read C:\\wrong\\memory\.md \(This may reach outside/);
    assert.deepEqual(f.team.view(f.chatId).helpers.map((h) => [h.status, h.text, h.files]), [['done', 'Made it.', ['about.html']]]);
    // It stays without a change: no third round.
    await f.team.add(f.chatId, f.team.view(f.chatId).helpers[0].id);
    await f.team.tell(f.chatId, f.team.view(f.chatId).helpers[0].id, 'another');
    await f.rest();
    assert.equal(told.length, 4);
  } finally {
    await f.close();
  }
});

test('a word to an agent interrupts it, a stop ends it, and later words are its next task', async () => {
  const f = await fixture(async (t) => {
    if (/interrupts with this/.test(t.text)) return `Followed: ${/BLUE/.test(t.text)}`;
    if (/again/.test(t.text)) return 'Second task.';
    await new Promise((r) => setTimeout(r, 5000));
    return 'too late';
  }, 'chat');
  try {
    await f.team.start(f.chatId, [{ runtime: 'codex', text: 'one' }, { runtime: 'claude-code', text: 'two' }]);
    const [a, b] = f.team.view(f.chatId).helpers.map((h) => h.id);
    assert.equal(f.team.unattended(a)!.readOnly, true, 'Chat mode only reads');
    await new Promise((r) => setTimeout(r, 50));
    await f.team.tell(f.chatId, a, 'BLUE');
    await f.team.stop(f.chatId, b);
    await f.rest();
    assert.deepEqual(f.team.view(f.chatId).helpers.map((h) => [h.status, h.text]), [['done', 'Followed: true'], ['stopped', '']]);
    await f.team.tell(f.chatId, b, 'again');
    await f.rest();
    assert.equal(f.team.view(f.chatId).helpers[1].text, 'Second task.');
    await assert.rejects(f.team.start(f.chatId, Array(5).fill({ runtime: 'codex', text: 'x' })), /At most 4/);
    await assert.rejects(f.team.start(f.chatId, [{ runtime: 'opencode', text: 'x' }]), /OpenCode cannot start/);
    assert.deepEqual((await f.team.forget(f.chatId)).sort(), [a, b].sort());
  } finally {
    await f.close();
  }
});

test('the chosen model decides who goes on: the same one keeps its conversation, another one is new', async () => {
  const f = await fixture(async () => 'Done.', 'chat');
  try {
    const call = async (model: string, effort: string | null) => {
      await f.team.start(f.chatId, [{ runtime: 'codex', text: 'look', route: 'subscription', model, effort }]);
      await f.rest();
      return f.team.view(f.chatId).helpers.map((h) => h.who);
    };
    assert.deepEqual(await call('gpt-sol', 'high'), ['Codex GPT Sol (high)']);
    assert.deepEqual(await call('gpt-sol', 'high'), ['Codex GPT Sol (high)']);
    assert.deepEqual(await call('gpt-sol', 'low'), ['Codex GPT Sol (high)', 'Codex GPT Sol (low)']);
    assert.deepEqual(await call('gpt-terra', null), ['Codex GPT Sol (high)', 'Codex GPT Sol (low)', 'Codex GPT Terra']);
    await f.team.start(f.chatId, [{ runtime: 'codex', text: 'a', route: 'subscription', model: 'gpt-terra', effort: null }, { runtime: 'claude-code', text: 'b' }]);
    await f.rest();
    const { helpers } = f.team.view(f.chatId);
    assert.equal(helpers.length, 4);
    assert.equal(helpers[2].round, helpers[3].round, 'called together, shown together');
    assert.notEqual(helpers[1].round, helpers[2].round);
  } finally {
    await f.close();
  }
});

test('Cursor reads and answers in Chat mode, and is not there in Work mode', async () => {
  for (const mode of ['chat', 'work'] as const) {
    const f = await fixture(async () => 'Read it.', mode);
    try {
      const [cursor] = await f.team.agents(f.chatId, ['cursor']);
      assert.equal(cursor.ready, mode === 'chat', cursor.reason);
      const start = f.team.start(f.chatId, [{ runtime: 'cursor', text: 'look' }]);
      if (mode === 'work') await assert.rejects(start, /Cursor cannot start: .*Chat mode/);
      else {
        await start;
        await f.rest();
        assert.equal(f.team.view(f.chatId).helpers[0].text, 'Read it.');
      }
    } finally {
      await f.close();
    }
  }
});

test('both changed the same line: nothing is written until its agent brought both together', async () => {
  const f = await fixture(async (t) => {
    const clash = /conflict marks/.test(t.text);
    if (clash) assert.match(readFileSync(path.join(t.folder, 'app.js'), 'utf8'), /<<<<<<< the project\nuser/);
    await f.put(t.folder, 'app.js', clash ? 'user and agent\n' : 'agent\n');
    return 'Done.';
  });
  try {
    await f.put(f.project, 'app.js', 'app\n');
    await f.team.start(f.chatId, [{ runtime: 'codex', text: 'change it' }]);
    const id = f.team.view(f.chatId).helpers[0].id;
    await f.rest();
    await f.put(f.project, 'app.js', 'user\n');
    assert.deepEqual((await f.team.add(f.chatId, id)).helpers[0].conflicts, ['app.js']);
    assert.equal(f.read('app.js'), 'user\n');
    await f.team.add(f.chatId, id, true);
    await f.rest();
    await f.team.add(f.chatId, id);
    assert.equal(f.read('app.js'), 'user and agent\n');
  } finally {
    await f.close();
  }
});
