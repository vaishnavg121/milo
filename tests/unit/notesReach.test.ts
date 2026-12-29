import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ContextArchive } from '../../src/main/contextArchive';
import { Repository } from '../../src/main/database';
import { isGreeting } from '../../src/main/memoryMatch';
import { ProjectMemory } from '../../src/main/projectMemory';
import { conversationTitle } from '../../src/shared/conversationTitle';
import { withContext, withoutContext } from '../../src/shared/handoff';
import { modelTitle } from '../../src/shared/modelNames';

const NOTES = '[Milo project memory: what earlier agents noted.]\n- Database: SQLite\n\n[Milo notebook: from earlier conversations.]\n- hello';

test('the user sees only their own words, whichever notes Milo put before them', () => {
  for (const start of ['[Milo project memory: x]', '[Milo notebook: x]', '[Milo: x]', '[Milo context: x]', '[Milo main notebook: x]', '[Milo recipe “A”: x]', '[From Milo: x]'])
    assert.deepEqual(withoutContext(withContext(start, 'hello')), { message: 'hello', hadContext: true }, start);
  // An earlier message that is quoted in the notes has the same line in it.
  assert.equal(withoutContext(withContext(withContext(NOTES, 'first'), 'second')).message, 'second');
  // What the user wrote themselves is never cut.
  const own = withContext('What does this mean?', 'x');
  assert.deepEqual(withoutContext(own), { message: own, hadContext: false });
});

test('conversations from before: the notes go out of the user’s messages and out of the title, once', () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'milo-own-words-'));
  const file = path.join(folder, 'milo.sqlite3');
  try {
    let repo = new Repository(file);
    const sent = withContext(NOTES, 'hello');
    const chat = repo.createChat(conversationTitle(sent), null).id;
    const named = repo.createChat('My own name', null).id;
    const codex = repo.createChat('Codex', null).id;
    const add = (id: string, chatId: string, content: string, role = 'user') => repo.db.prepare('INSERT INTO messages(id,chatId,content,role,createdAt) VALUES(?,?,?,?,?)').run(id, chatId, content, role, new Date().toISOString());
    for (const c of [chat, named])
      repo.db.prepare("INSERT INTO agent_sessions(id,chatId,projectId,workspaceId,directory,providerId,modelId,agentId,remoteId,title,state,createdAt,updatedAt) VALUES(?,?,NULL,'w','d','zai','glm','build',?,'t','idle','a','a')").run(`s-${c}`, c, `r-${c}`);
    add('pending', chat, 'hello');
    repo.saveSetting(`chat.pendingFirst/${chat}`, 'pending');
    add('u1', chat, sent);
    add('a1', chat, sent, 'assistant');
    add('u2', named, sent);
    add('u3', codex, sent);
    repo.close();
    repo = new Repository(file);
    assert.deepEqual(repo.chat(chat).messages.map((m) => [m.id, m.content]), [['u1', 'hello'], ['a1', sent]]);
    assert.equal(repo.chat(chat).chat.title, conversationTitle('hello'));
    assert.deepEqual([repo.chat(named).chat.title, repo.chat(named).messages[0].content], ['My own name', 'hello']);
    assert.equal(repo.chat(codex).messages[0].content, sent);
    repo.close();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('a greeting is known as one, and nothing else is', () => {
  for (const s of ['hello', 'Hi!', 'bruh hello ??', 'hey, how are you?', 'Thanks!', "what's up"]) assert.ok(isGreeting(s), s);
  for (const s of ['', '?', 'go on', 'continue', 'yes', 'hello, add a login page', 'fix it', 'good idea, build it']) assert.ok(!isGreeting(s), s);
});

test('what goes along: everything, only this project, or nothing, and a greeting waits for the real question', async () => {
  const repo = new Repository(':memory:');
  const memory = new ProjectMemory(repo, { root: () => '/work/planner', name: (r) => r.split('/').at(-1)!, redact: (t) => t, note: () => {}, notes: () => [], folders: () => ['/work/planner', '/work/recipes'] });
  const report = (o: object) => ({ facts: [], state: '', decided: [], rejected: [], open: [], done: [], worked: [], failed: [], rules: [], user: [], everywhere: [], outdated: [], ...o });
  memory.learn(repo.createChat('Earlier', null).id, 'Codex', report({ facts: [{ name: 'Database', value: 'SQLite' }] }));
  const known = { text: 'RULES', files: [], delivered: () => {} };
  const ask = (chat: string, asked: string, reach?: 'all' | 'own' | 'none') => memory.remind(chat, undefined, 'opencode', Promise.resolve(known), asked, reach);
  const a = repo.createChat('A', null).id;
  assert.equal((await ask(a, 'Hello'))!.text, 'RULES');
  const real = (await ask(a, 'Add a login page'))!;
  assert.match(real.text!, /SQLite/);
  const b = repo.createChat('B', null).id;
  assert.equal(await ask(b, 'Add a login page', 'none'), known);
  const own = (await ask(b, 'Add a login page', 'own'))!;
  assert.match(own.text!, /SQLite/);
  assert.deepEqual(own.files, []);
  own.delivered();
  assert.equal((await ask(b, 'And a logout', 'own'))!.text, 'RULES');
  // Nothing says that this conversation holds more than the project's own notes.
  assert.equal(repo.setting(`chat.memorySent/${b}/opencode`, null), null);
  repo.close();
});

test('files with notes are taken back from one conversation only', async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'milo-notes-files-'));
  const repo = new Repository(':memory:');
  try {
    const records = new ContextArchive(folder);
    const files = ['memory', 'notebook', 'context'].map((n) => records.file('one', n));
    const other = records.file('two', 'memory');
    for (const f of [...files, other]) await records.write(f, 'x');
    repo.saveSetting('chat.readableFiles/one', files);
    repo.saveSetting('chat.readableFiles/two', [other]);
    await records.drop('one', ['memory', 'notebook'], repo);
    assert.deepEqual(repo.setting('chat.readableFiles/one', []), [files[2]]);
    assert.deepEqual([...files, other].map((f) => existsSync(f)), [false, false, true, true]);
  } finally {
    repo.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test('names of models that a person can read', () => {
  for (const [id, name] of [['glm-4.5-flash', 'GLM 4.5 Flash'], ['qwen/qwen3.8-27b', 'Qwen3.8 27B'], ['scaledown/toolcall:free', 'Toolcall'], ['google/gemma-4-e4b', 'Gemma 4 E4B'], ['', '']]) assert.equal(modelTitle(id), name);
});
