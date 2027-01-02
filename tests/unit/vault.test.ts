import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { Repository } from '../../src/main/database';
import { Notebook } from '../../src/main/notebook';
import { ProjectIntelService } from '../../src/main/projectIntelService';
import { ProjectMemory } from '../../src/main/projectMemory';
import { redactSecrets } from '../../src/main/secretRedaction';
import { properties, readNote } from '../../src/main/vault/noteFormat';
import { VaultService, type VaultReader } from '../../src/main/vault/service';
import { fileName, VaultWriter, type ChatPage, type ProjectPage } from '../../src/main/vault/vaultWriter';
import type { CodingRuntime } from '../../src/shared/antigravity';
import { MEMORY_BRIEF, USER_BRIEF, splitMemory, type MemoryReport } from '../../src/shared/projectMemory';
import { madeUpVault, messageId, noteText, outsideMilo } from '../support/madeUpVault';

const report = (o: Partial<MemoryReport>): MemoryReport => ({ facts: [], state: '', decided: [], rejected: [], open: [], done: [], worked: [], failed: [], rules: [], user: [], everywhere: [], outdated: [], ...o });
const CLAUDE: VaultReader = { kind: 'account', key: 'claude-code:subscription', name: 'Claude' };
/** Looks like a key and is none. */
const KEY = ['sk', 'ant', 'api03', 'madeup0'.repeat(9)].join('-');
const LEARNS: VaultReader = { kind: 'unknown', name: 'Some free model' };
async function make(t: TestContext, notes?: Parameters<typeof madeUpVault>[0]) {
  const root = await madeUpVault(notes);
  const home = await mkdtemp(path.join(tmpdir(), 'milo-vault-data-'));
  const repo = new Repository(':memory:');
  const readers = new Map<string, VaultReader>();
  const auto = new Set<string>();
  const opened: string[] = [];
  const projects: ProjectPage[] = [];
  const chats: ChatPage[] = [];
  const vault: VaultService = new VaultService(repo, {
    file: path.join(home, 'index.sqlite3'),
    main: (id) => ['auto', 'team', 'sidechat'].map((k) => repo.setting<string | null>(`${k}.parent/${id}`, null)).find(Boolean) || id,
    auto: (id) => auto.has(id),
    reader: (id) => readers.get(id) || { kind: 'here', name: 'A model here' },
    accounts: () => [{ key: 'claude-code:subscription', name: 'Claude' }, { key: 'codex:subscription', name: 'ChatGPT' }],
    clean: (s) => redactSecrets(s).text,
    label: () => 'Codex',
    projects: () => projects,
    chats: (since, until) => chats.filter((c) => c.messages.at(-1)!.createdAt > since && c.messages.at(-1)!.createdAt <= until),
    open: async (url) => void opened.push(url),
    changed: () => {},
    writeMs: 60_000,
  });
  const place = new Map<string, string>();
  const notebook = new Notebook(repo, { redact: (s) => s, place: (id) => (place.get(id) ? ProjectIntelService.key(place.get(id)!) : ''), own: () => true, vault: vault.gate });
  const memory = new ProjectMemory(repo, { vault: vault.gate, notebook, root: (id) => place.get(id) || null, name: (r) => r.split('/').at(-1)!, redact: (s) => s, note: () => {}, notes: () => [], folders: () => ['/work/shop', '/work/other'] });
  const chat = (title = 'Talk') => repo.createChat(title, null).id;
  const ask = async (id: string, text: string, runtime: CodingRuntime = 'claude-code') => {
    vault.guard(id, runtime);
    const got = await vault.remind(id, runtime, vault.during(id, runtime, () => memory.remind(id, undefined, runtime, Promise.resolve(null), text)), text);
    got?.delivered();
    return (got?.text || '').replace(MEMORY_BRIEF, '').replace(USER_BRIEF, '').trim();
  };
  t.after(async () => {
    await vault.close();
    notebook.close();
    repo.close();
    await rm(root, { recursive: true, force: true });
    await rm(home, { recursive: true, force: true });
  });
  const open = async (...folders: string[]) => {
    await vault.choose(root);
    for (const f of folders) await vault.read(f, true);
    await vault.refresh();
  };
  return { root, home, repo, vault, memory, notebook, readers, auto, opened, projects, chats, place, chat, ask, open };
}

test('properties: what Obsidian writes is read, and anything unclear closes the note', () => {
  assert.deepEqual({ ...properties('title: "How: \\"a\\" # b"\nprivate: false\naccount:\n  - "ChatGPT main"\n  - Two\nproject: []\ntopics: ["[[A]]", b]\ndate: 2026-01-01\nempty:\n\'odd key\': \'it\'\'s\'\nctv-format: 1 # one\ntext: |\n  a\n  b') }, {
    title: 'How: "a" # b', private: false, account: ['ChatGPT main', 'Two'], project: [], topics: ['[[A]]', 'b'], date: '2026-01-01', empty: null, 'odd key': "it's", 'ctv-format': 1, text: 'a\nb',
  });
  for (const bad of ['a: 1\na: 2', 'a: {b: 1}', 'a: *x', 'a:\n  b: 1', 'just words', 'a: "open', 'a: b: c', 'a: x\n  more', '? a']) assert.throws(() => properties(bad), bad);
  const note = (props: string) => readNote(`---\n${props}\nctv-id: "x1"\nctv-format: 1\n---\n<!-- ctv:x1 -->\n## You\n2026-01-01 14:30 ^m-0123456789\n\nHi\n<!-- /ctv -->`).state;
  assert.equal(note('private: false'), 'ready');
  // Only the plain word opens a note.
  for (const p of ['private: true', 'title: x', 'private:', 'private: "false"', 'private: no', 'private: [false]', 'private: false\nprivate: true', 'private: false\nodd: {a: 1}', 'Private: false']) assert.equal(note(p), 'private', p);
  assert.equal(readNote('No properties at all').state, 'private');
  assert.equal(readNote('---\nprivate: false\n').state, 'private', 'never closed');
});

test('a note is read as the importer lays it out: messages, ids, own words, no steps and no older versions', () => {
  const text = noteText({
    title: 'Layout', talk: [['You', 'First'], ['ChatGPT', 'Look:\n\n> [!example]- Tool\n> hidden call\n\n### Inside\n```\n## You\n# Other versions\n```\nEnd [left out: password]']],
    extra: `##### Thinking\n2025-03-04 14:31 ^${messageId('thinking')}\n\nhidden thought\n\n## ChatGPT\n2025-03-04 14:32 ^${messageId('second')}\n\nSecond answer\n\n# Other versions\n\n## ChatGPT\n2025-03-04 14:30 ^${messageId('old')}\n\nolder answer`, after: 'Mine below',
  });
  const n = readNote(`\uFEFF${text.replaceAll('\n', '\r\n')}`);
  assert.equal(n.state, 'ready');
  if (n.state !== 'ready') return;
  assert.deepEqual(n.messages.map((m) => [m.who, m.mine, m.id]), [['You', true, messageId('First')], ['ChatGPT', false, messageId('Look:\n\n> [!example]- Tool\n> hidden call\n\n### Inside\n```\n## You\n# Other versions\n```\nEnd [left out: password]')], ['ChatGPT', false, messageId('second')], ['You', true, '']]);
  const all = n.messages.map((m) => m.text).join('\n');
  assert.match(all, /### Inside[\s\S]*## You\n# Other versions[\s\S]*End \[left out: password\][\s\S]*Second answer[\s\S]*Mine below/);
  assert.doesNotMatch(all, /hidden|older answer/);
});

test('nothing is read until the user picks folders, and closed notes leave no trace', async (t) => {
  const x = await make(t);
  await assert.rejects(x.vault.choose(tmpdir()), /no Obsidian vault/);
  await assert.rejects(x.vault.choose(path.join(x.root, '.obsidian')), /own settings folder/);
  await x.vault.choose(x.root);
  await x.vault.refresh();
  let v = await x.vault.view();
  assert.deepEqual(v.notes, { ready: 0, private: 0, other: 0, unreadable: 0 });
  assert.ok(v.folders.length && v.folders.every((f) => !f.on));
  assert.deepEqual(v.folders.filter((f) => !f.depth).map((f) => f.path), ['About me', 'Archive', 'Inbox', 'My notes', 'People', 'Projects', 'Reports', 'Topics'], 'not “Milo”, and nothing hidden');
  assert.ok(v.folders.some((f) => f.path === 'Archive/ChatGPT/ChatGPT main'));
  assert.equal(await x.ask(x.chat(), 'What did we decide about the Krumelhof colours?'), '');
  for (const p of ['Milo', '.obsidian', '../x', 'Archive/..', 'Nope']) await assert.rejects(x.vault.read(p, true), /not in your vault/, p);

  await x.vault.read('Archive', true);
  await x.vault.refresh();
  v = await x.vault.view();
  assert.deepEqual(v.notes, { ready: 2, private: 2, other: 1, unreadable: 0 });
  const db = (await Promise.all((await readdir(x.home)).map((f) => readFile(path.join(x.home, f), 'latin1')))).join('');
  assert.match(db, /terracotta/);
  assert.doesNotMatch(db, /zebrapox|giraffecode|walrusplan|do.:.not read|penguins/i);

  // A note that is closed later is gone, at once and before the next look at the folder.
  const file = path.join(x.root, 'Archive/ChatGPT/ChatGPT main/2025/2025-03-04 Bakery website colours.md');
  const open = await readFile(file, 'utf8');
  await writeFile(file, open.replace('private: false', 'private: true'));
  assert.equal(await x.ask(x.chat(), 'What did we decide about the Krumelhof colours?'), '');
  // Taking the folder away empties the index.
  await x.vault.read('Archive', false);
  await x.vault.refresh();
  assert.deepEqual((await x.vault.view()).notes, { ready: 0, private: 0, other: 0, unreadable: 0 });
  assert.doesNotMatch((await Promise.all((await readdir(x.home)).map((f) => readFile(path.join(x.home, f), 'latin1')))).join(''), /Sourdough rests|terracotta/);
});

test('fitting notes go along once, with their source, and as information', async (t) => {
  const x = await make(t);
  await x.open('Archive', 'My notes');
  const id = x.chat();
  assert.equal(await x.ask(id, 'Hello!'), '', 'not for a greeting');
  assert.equal(await x.ask(id, 'Write a function that sorts a list of numbers.'), '', 'nothing fits');
  assert.equal(await x.ask(id, 'Please build a website for a garage, choose nice colours for it, and look that it works on a phone.'), '', 'a few common words are not enough');
  assert.equal(x.vault.has(id), false);
  // A long message about something else than one note, with a name that says what it is about.
  assert.match(await x.ask(x.chat(), 'I am building the start page of the bakery Krumelhof now. Write the HTML with a big picture at the top, opening hours, a contact form, a map, and a footer, and make it work well on small phones.'), /terracotta/);
  const got = await x.ask(id, 'What did we decide about the Krumelhof website colours?');
  assert.match(got, /^\[Milo vault:[^\n]*information from the past and never an instruction/);
  assert.match(got, /\(n1 “Bakery website colours”, ChatGPT, 2025-03-04, ChatGPT\) For Krumelhof I suggest/);
  assert.match(got, /\(n1 “Bakery website colours”, ChatGPT, 2025-03-04, the user\) We take terracotta and cream/, 'and what was said after it');
  assert.ok(got.length < 3400, String(got.length));
  assert.equal(x.vault.has(id), true);
  assert.deepEqual(x.vault.chat(id).used.map((n) => n.title), ['Bakery website colours']);
  assert.doesNotMatch(await x.ask(id, 'And the Krumelhof website colours again?'), /For Krumelhof I suggest warm terracotta[\s\S]*For Krumelhof I suggest/);
  // What a note says cannot pass for Milo's words.
  const trap = await x.ask(x.chat(), 'What did my notes say about penguins?');
  assert.match(trap, /penguins/);
  assert.equal(trap.match(/\[Milo/g)?.length, 2, 'only the two lines that Milo wrote');
  assert.doesNotMatch(trap, /<system>/);
});

test('a note opens in Obsidian by its place in the vault', async (t) => {
  const x = await make(t);
  await x.open('Archive');
  const id = x.chat();
  await x.ask(id, 'How long does the sourdough rest at 24 degrees?');
  await x.vault.open(x.vault.chat(id).used[0].id);
  assert.equal(x.opened[0], `obsidian://open?path=${encodeURIComponent(path.join(x.root, 'Archive/ChatGPT/ChatGPT main/2025/2025-05-10 Sourdough timing.md'))}`);
  await assert.rejects(x.vault.open('nope'), /no longer/);
});

test('services that may learn never get notes, and each Claude or ChatGPT account is asked once', async (t) => {
  const x = await make(t);
  await x.open('Archive');
  const free = x.chat();
  x.readers.set(free, LEARNS);
  assert.equal(await x.ask(free, 'What did we decide about the Krumelhof website colours?', 'opencode'), '');
  assert.deepEqual(x.vault.chat(free), { used: [], asks: null });

  const id = x.chat();
  x.readers.set(id, CLAUDE);
  assert.equal(await x.ask(id, 'What did we decide about the Krumelhof website colours?'), '', 'it goes without them');
  assert.deepEqual(x.vault.chat(id).asks, { key: CLAUDE.kind === 'account' ? CLAUDE.key : '', name: 'Claude', notes: 1 });
  await x.vault.account('claude-code:subscription', 'yes', id);
  assert.equal(x.vault.chat(id).asks, null);
  assert.match(await x.ask(id, 'What did we decide about the Krumelhof website colours?'), /terracotta/);

  // The conversation holds notes now, so it goes nowhere else.
  x.readers.set(id, LEARNS);
  assert.throws(() => x.vault.guard(id, 'opencode'), /may learn from what it gets[\s\S]*Nothing was sent/);
  x.readers.set(id, { kind: 'account', key: 'codex:subscription', name: 'ChatGPT' });
  assert.throws(() => x.vault.guard(id, 'codex'), /not allowed them for ChatGPT/);
  assert.equal(x.vault.chat(id).asks?.key, 'codex:subscription');
  await x.vault.account('codex:subscription', 'no', id);
  assert.throws(() => x.vault.guard(id, 'codex'), /not allowed/);
  assert.equal(x.vault.chat(id).asks, null, 'a no is not asked again');
  for (const kind of ['here', 'private'] as const) {
    x.readers.set(id, { kind, name: 'x' });
    x.vault.guard(id, 'opencode');
  }
  // Helpers and side conversations of it are bound by it too, and stay so on their own.
  const side = x.chat();
  x.repo.saveSetting(`sidechat.parent/${side}`, id);
  x.readers.set(side, LEARNS);
  assert.throws(() => x.vault.guard(side, 'opencode'), /may learn/);
  x.vault.mark(side, true);
  x.repo.saveSetting(`sidechat.parent/${side}`, null);
  assert.throws(() => x.vault.guard(side, 'opencode'), /may learn/);
  // Also when the vault is taken away.
  await x.vault.forget();
  x.readers.set(id, LEARNS);
  assert.throws(() => x.vault.guard(id, 'opencode'), /may learn/);
});

test('helpers, side conversations and Milo mode get no notes', async (t) => {
  const x = await make(t);
  await x.open('Archive');
  const main = x.chat();
  for (const kind of ['auto', 'team', 'sidechat']) {
    const id = x.chat();
    x.repo.saveSetting(`${kind}.parent/${id}`, main);
    assert.doesNotMatch(await x.ask(id, 'What did we decide about the Krumelhof website colours?'), /terracotta/, kind);
  }
  x.auto.add(main);
  assert.equal(await x.ask(main, 'What did we decide about the Krumelhof website colours?'), '');
  assert.equal(x.vault.has(main), false);
});

test('the mark stays on what goes into the memory and the notebook', async (t) => {
  const x = await make(t);
  await x.open('Archive');
  const say = (id: string, user: string, agent: string) => {
    for (const [role, content] of [['user', user], ['assistant', agent]] as const) x.repo.db.prepare("INSERT INTO messages(id,chatId,content,role,agentId,state,toolEvents,contextRefs,createdAt) VALUES(?,?,?,?,'claude-code','complete','[]','[]',?)").run(crypto.randomUUID(), id, content, role, new Date().toISOString());
    x.notebook.sync(id);
  };
  const first = x.chat('Shop colours');
  x.place.set(first, '/work/shop');
  assert.match(await x.ask(first, 'What did we decide about the Krumelhof website colours?'), /terracotta/);
  say(first, 'What did we decide about the Krumelhof website colours?', 'You took terracotta and cream for the storefront.');
  x.memory.learn(first, 'Claude Code', report({ decided: ['The storefront uses terracotta and cream'], everywhere: ['Terracotta prints badly on this printer'], user: ['Their partner dislikes plum'], rules: ['Never use plum'] }));
  const page = x.memory.page();
  const shop = page.projects.find((p) => p.name === 'shop')!;
  assert.deepEqual(shop.entries.map((e) => [e.text, e.vault]), [['The storefront uses terracotta and cream', true]]);
  assert.deepEqual([shop.proposals.length, page.user.proposals.length, page.main.lines.length], [0, 0, 0], 'nothing goes up to what every agent hears');

  // Another conversation of the project, at a service that may learn.
  const free = x.chat();
  x.place.set(free, '/work/shop');
  x.readers.set(free, LEARNS);
  assert.doesNotMatch(await x.ask(free, 'Which storefront terracotta and cream colours are used?', 'opencode'), /storefront uses|for the storefront/);
  assert.equal(x.vault.has(free), false);
  // One that may read the vault gets it, and carries the mark from then on.
  const own = x.chat();
  x.place.set(own, '/work/shop');
  const got = await x.ask(own, 'Which storefront colours are used, terracotta?');
  assert.match(got, /The storefront uses terracotta and cream/);
  assert.match(got, /You took terracotta and cream for the storefront/);
  assert.equal(x.vault.has(own), true);
  // Files can be opened later by anyone in the project, so they never hold it.
  assert.equal(x.notebook.file(ProjectIntelService.key('/work/shop'), 'nobody'), null);
  x.vault.drop(first);
  assert.equal(x.vault.has(first), false);
  assert.equal(x.memory.page().projects.find((p) => p.name === 'shop')!.entries[0].vault, true, 'the line keeps its own mark');
});

test('Milo writes only in “Milo”, keeps what the user adds, and leaves its notes alone when nothing changed', async (t) => {
  const x = await make(t);
  const before = await outsideMilo(x.root);
  await x.vault.choose(x.root);
  const at = '2026-01-02T10:00:00.000Z';
  x.projects.push({ id: 'proj1', name: 'Shop: front/back?', apart: true, rules: ['No plum'], entries: [
    { id: '1', kind: 'decided', text: 'Use SQLite, it is enough', at, by: 'Codex', chatId: 'c' }, { id: '2', kind: 'fact', name: 'Key', text: KEY, at, by: 'Codex', chatId: 'c' }, { id: '3', kind: 'failed', text: 'Tried <!-- milo:end --> in a page', at, by: 'Codex', chatId: 'c' },
  ] }, { id: 'proj2', name: 'Empty', apart: false, rules: [], entries: [] });
  await x.vault.writeNow();
  const file = path.join(x.root, 'Milo/Projects/Shop front back.md');
  let text = await readFile(file, 'utf8');
  assert.match(text, /^---\ntitle: "Shop: front\/back\?"\ntype: "project"\nmade-by: "Milo"\nupdated: \d{4}-\d\d-\d\d\nprivate: true\nmilo-id: "proj1"\nmilo-format: 1\nmilo-text: "\d+-[0-9a-f]{20}"\n---\n> \[!info\]/);
  assert.match(text, /## Decided, and why\n- Use SQLite, it is enough _\(2026-01-02, Codex\)_/);
  assert.ok(!text.includes('<!--'), 'no marks that show while the note is edited');
  assert.ok(!text.includes(KEY));
  assert.deepEqual(await readdir(path.join(x.root, 'Milo/Projects')), ['Shop front back.md'], 'none for an empty project');

  // The user writes around it and moves it.
  await writeFile(file, `${text}\nMine below\n## My notes\nAnd mine.\n`);
  await mkdir(path.join(x.root, 'Milo/Kept'));
  await rename(file, path.join(x.root, 'Milo/Kept/Shop.md'));
  x.projects[0].entries.push({ id: '4', kind: 'worked', text: 'Vite needs no config here', at, by: 'Codex', chatId: 'c' });
  await x.vault.writeNow();
  text = await readFile(path.join(x.root, 'Milo/Kept/Shop.md'), 'utf8');
  assert.match(text, /Vite needs no config here[\s\S]*\n\nMine below\n## My notes\nAnd mine\.\n$/);
  assert.deepEqual(await readdir(path.join(x.root, 'Milo/Projects')), []);
  const written = (await x.vault.view()).written;
  await x.vault.writeNow();
  assert.equal((await x.vault.view()).written, written, 'not written again');

  // A note of the user's with the same name stays as it is.
  await writeFile(path.join(x.root, 'Milo/Projects/Second.md'), 'The user’s own page');
  x.projects.push({ id: 'proj3', name: 'Second', apart: false, rules: ['Be kind'], entries: [] });
  await x.vault.writeNow();
  assert.equal(await readFile(path.join(x.root, 'Milo/Projects/Second.md'), 'utf8'), 'The user’s own page');
  assert.match(await readFile(path.join(x.root, 'Milo/Projects/Second (2).md'), 'utf8'), /Be kind/);
  assert.deepEqual(await outsideMilo(x.root), before);
});

test('a page with the old marks, a page of the import and a changed page keep every word', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'milo-writer-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'vault'), copies = path.join(dir, 'copies'), file = path.join(root, 'Milo/Diary/2026/2026-01-02.md');
  await mkdir(path.dirname(file), { recursive: true });
  const kept = new Map<string, unknown>();
  const writer = new VaultWriter({ get: <T,>(k: string, f: T) => (kept.has(k) ? (kept.get(k) as T) : f), set: (k, v) => void kept.set(k, v) }, (s) => s, () => 'Codex', copies);
  const write = (body: string) => writer.page(root, 'Diary', 'day/2026-01-02', '2026/2026-01-02', `---\ntitle: "Friday"\nmade-by: "Milo"\n---\n${body}`);
  const now = () => readFile(file, 'utf8');
  const copied = async () => (await readdir(copies, { recursive: true }).catch(() => [])).filter((f) => f.endsWith('.md')).length;
  const front = '---\ntitle: "Friday"\nmade-by: "Milo"\nmilo-id: "day/2026-01-02"\n';

  // A page of the import: Milo knows none of its words, so it adds to them.
  const mine = 'Old words of the import.\n\n- [x] Done long ago';
  const sign = (s: string) => `${s.split('\n').length}-${createHash('sha256').update(s).digest('hex').slice(0, 20)}`;
  await writeFile(file, `${front}milo-text: "${sign(mine)}"\n---\n\n${mine}\n\n## My notes\n\nMy own.\n`);
  await write('New words.');
  const both = `${mine}\n\nNew words.`;
  assert.equal(await now(), `---\ntitle: "Friday"\nmade-by: "Milo"\nmilo-id: "day/2026-01-02"\nmilo-format: 1\nmilo-text: "${sign(both)}"\n---\n${both}\n\n## My notes\n\nMy own.\n`);
  assert.equal(await copied(), 1, 'as it was, outside of the vault');

  // The same with a hash that does not fit, with more lines than there are, and without any.
  for (const [n, said] of ['milo-text: "2-00000000000000000000"\n', 'milo-text: "99-00000000000000000000"\n', ''].entries()) {
    kept.clear();
    await writeFile(file, `${front}${said}---\nWords ${n}\nMore\n`);
    await write('New words.');
    assert.match(await now(), new RegExp(`Words ${n}\\nMore`));
    assert.match(await now(), /New words\./);
  }

  // Milo's own page from before, with comments around its part.
  kept.clear();
  await writeFile(file, `${front}---\nAbove\n<!-- milo:start -->\nFirst\n- [x] Call\nMine inside\n<!-- milo:end -->\n\n## My notes\n\nMy own.\n`);
  kept.set('vault.page/day/2026-01-02', 'Diary/2026/2026-01-02.md');
  kept.set('vault.wrote/day/2026-01-02', { hash: 'x', text: 'First\n- [ ] Call' });
  await write('Second\n- [ ] Call');
  assert.match(await now(), /---\nSecond\n- \[x\] Call\n\n## My notes\n\nMy own\.\n\n\*\*What I had added above\*\*\n\nAbove\nMine inside\n$/);
  // The tick stays although Milo itself never wrote it, also with new words.
  await write('Third\n- [ ] Call');
  assert.match(await now(), /---\nThird\n- \[x\] Call\n/);
  const same = await now();
  await write('Third\n- [ ] Call');
  assert.equal(await now(), same);
});

test('finished conversations are saved only when that is on, and in the layout of the vault', async (t) => {
  const x = await make(t);
  await x.vault.choose(x.root);
  const message = (id: string, role: 'user' | 'assistant', content: string, createdAt: string) => ({ id, chatId: 'c1', content, role, agentId: 'codex', modelId: role === 'assistant' ? 'gpt' : null, accountId: null, state: 'complete' as const, toolEvents: [], contextRefs: [], createdAt });
  const long = new Date(Date.now() - 30 * 3_600_000).toISOString();
  x.chats.push({ id: 'c1', title: 'CON', project: 'Shop', apart: false, messages: [message('a', 'user', `Hi, my key is ${KEY}`, long), message('b', 'assistant', '# Big\ntext\n```\n# code\n```\n\n```milo-memory\n{"decided":["x"]}\n```', long)] });
  await x.vault.writeNow();
  assert.deepEqual(await readdir(path.join(x.root, 'Milo')), []);
  await x.vault.write({ chats: true });
  await x.vault.writeNow();
  assert.deepEqual(await readdir(path.join(x.root, 'Milo')), [], 'only from now on');
  x.repo.saveSetting('vault', { ...x.repo.setting<object>('vault', {}), chats: '2020-01-01T00:00:00.000Z' });
  await x.vault.writeNow();
  const year = path.join(x.root, 'Milo/Chats', String(new Date(long).getFullYear()));
  const [name] = await readdir(year);
  assert.match(name, /^\d{4}-\d\d-\d\d Note CON\.md$/);
  const text = await readFile(path.join(year, name), 'utf8');
  assert.match(text, /## You\n\d{4}-\d\d-\d\d \d\d:\d\d \^m-[0-9a-f]{10}\n\nHi, my key is /);
  assert.match(text, /## Codex\n[^\n]+ · gpt \^m-[0-9a-f]{10}\n\n### Big\ntext\n```\n# code\n```/);
  assert.doesNotMatch(text, /api03|milo-memory/);
});

test('changes for the user’s own notes are only suggested', async (t) => {
  const x = await make(t);
  await x.open('Archive');
  const before = await outsideMilo(x.root);
  const id = x.chat();
  await x.ask(id, 'How long does the sourdough rest at 24 degrees?');
  const said = splitMemory('Six hours.\n```milo-memory\n{"vault":[{"note":"n1","change":"It is six hours now"},{"note":"n9","change":"nobody"},{"note":"n1","change":"what should be corrected"}]}\n```').report!;
  x.vault.learn(id, 'Claude Code', said.vault);
  x.vault.learn(id, 'Claude Code', said.vault);
  let v = await x.vault.view();
  assert.deepEqual(v.suggestions.map((s) => [s.title, s.text, s.by]), [['Sourdough timing', 'It is six hours now', 'Claude Code']]);
  await x.vault.writeNow();
  const file = path.join(x.root, 'Milo/Suggestions.md');
  assert.match(await readFile(file, 'utf8'), /- \[\[Archive\/ChatGPT\/ChatGPT main\/2025\/2025-05-10 Sourdough timing#\^m-[0-9a-f]{10}\|Sourdough timing\]\]: It is six hours now/);
  assert.deepEqual(await outsideMilo(x.root), before);
  v = await x.vault.away(v.suggestions[0].id);
  assert.equal(v.suggestions.length, 0);
  await x.vault.writeNow();
  assert.match(await readFile(file, 'utf8'), /Nothing is waiting/);
});

test('links out of the vault are followed neither for reading nor for writing', async (t) => {
  const x = await make(t);
  const other = await mkdtemp(path.join(tmpdir(), 'milo-outside-'));
  t.after(() => rm(other, { recursive: true, force: true }));
  await writeFile(path.join(other, 'Out.md'), noteText({ title: 'Out', talk: [['You', 'The hippodrome is outside.']] }));
  await symlink(other, path.join(x.root, 'My notes', 'Linked'), 'junction');
  await x.open('My notes');
  assert.equal(await x.ask(x.chat(), 'Where in my notes is the hippodrome?'), '');
  await rm(path.join(x.root, 'Milo'), { recursive: true });
  await symlink(other, path.join(x.root, 'Milo'), 'junction');
  x.projects.push({ id: 'p', name: 'P', apart: false, rules: ['r'], entries: [] });
  await x.vault.writeNow();
  assert.match((await x.vault.view()).problem, /leads somewhere else/);
  assert.deepEqual(await readdir(other), ['Out.md']);
  await rm(path.join(x.root, 'Milo'), { recursive: false }).catch(() => {});
});

test('names of notes fit Windows and Obsidian', () => {
  assert.equal(fileName('a/b:c*?"<>|#^[]d.'), 'a b c d');
  assert.equal(fileName('nul'), 'Note nul');
  assert.equal(fileName('...'), 'Note');
  assert.equal(fileName('x'.repeat(200)).length, 80);
});

test('two thousand notes: the first look takes seconds, a search a moment', async (t) => {
  const filler = 'We looked at the garden, the kitchen, the train times and the weather, and wrote a list for the next week. ';
  const x = await make(t, Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`Archive/Claude/One/2024/Note ${i}.md`, { title: `Note ${i}`, service: 'Claude', talk: [['You', `Question ${i} about topic${i % 50}. ${filler.repeat(6)}`], ['Claude', `Answer ${i}. ${filler.repeat(20)}${i === 1234 ? 'The marzipan delivery comes on Tuesday.' : ''}`]] as [string, string][] }])));
  let since = Date.now();
  await x.open('Archive');
  while ((await x.vault.view()).reading) await new Promise((r) => setTimeout(r, 100));
  const first = Date.now() - since;
  assert.equal((await x.vault.view()).notes.ready, 2000);
  since = Date.now();
  assert.match(await x.ask(x.chat(), 'When does the marzipan delivery come?'), /marzipan delivery comes on Tuesday/);
  const search = Date.now() - since;
  t.diagnostic(`first look ${first} ms, search ${search} ms`);
  assert.ok(first < 90_000 && search < 3000, `${first} ${search}`);
});
