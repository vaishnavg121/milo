import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Repository } from '../../src/main/database';
import { ProjectMemory } from '../../src/main/projectMemory';
import type { MemoryReport } from '../../src/shared/projectMemory';

const report = (o: Partial<MemoryReport>): MemoryReport => ({ facts: [], state: '', decided: [], rejected: [], open: [], done: [], worked: [], failed: [], rules: [], user: [], everywhere: [], outdated: [], ...o });
function make() {
  const repo = new Repository(':memory:');
  const roots = new Map<string, string | null>();
  const files: string[] = [];
  const memory = new ProjectMemory(repo, {
    root: (id) => roots.get(id) ?? null,
    name: (root) => root.split('/').at(-1)!,
    redact: (t) => t.replaceAll('hunter2', '[redacted]'),
    note: () => {},
    notes: () => [],
    folders: () => ['/work/planner', '/work/shop'],
    file: async (_c, text) => (files.push(text), '/records/memory.md'),
  });
  const chat = (root: string | null) => {
    const { id } = repo.createChat('A chat', null);
    roots.set(id, root);
    return id;
  };
  const texts = () => memory.page().main.lines.map((l) => l.text);
  const told = async (id: string, asked: string) => {
    const r = await memory.remind(id, undefined, 'codex', Promise.resolve(null), asked);
    r?.delivered();
    return r?.text || '';
  };
  const idOf = (name: string) => memory.page().projects.find((p) => p.name === name)!.id;
  return { repo, memory, chat, texts, told, files, idOf };
}
const PORT = 'Port 3000 is taken on this computer, so use 4000';

test('main notebook: agents send up what helps everywhere, and every project gets it', async () => {
  const { memory, chat, texts, told } = make();
  const a = chat('/work/planner');
  memory.learn(a, 'Codex', report({ everywhere: [PORT, 'The user studies in Hyderabad', 'Never reached, one too many'] }));
  assert.deepEqual(texts(), [PORT]);
  // About the user: only with their yes.
  assert.deepEqual(memory.page().user.proposals.map((p) => p.text), ['The user studies in Hyderabad']);
  assert.deepEqual(memory.viewOf(a).saved!.lines, [`For every project: ${PORT}`]);
  // Said again elsewhere: more certain, not twice.
  memory.learn(chat('/work/shop'), 'Claude Code', report({ everywhere: [`${PORT}.`] }));
  assert.deepEqual([texts(), memory.page().main.lines[0].seen], [[PORT], 2]);
  const b = chat('/work/shop');
  assert.match(await told(b, 'Start the server'), /\[Milo main notebook: [^\n]+\]\n- Port 3000 is taken/);
  assert.doesNotMatch(await told(b, 'Which port does this computer use?'), /Port 3000/, 'told once');
  assert.match(await told(chat(null), 'Begin'), /Port 3000 is taken/);
  // Also from a conversation without a project, and taken back.
  const c = chat(null);
  memory.learn(c, 'Codex', report({ everywhere: ['Docker is not installed on this computer'] }));
  assert.deepEqual(memory.viewOf(c).saved!.lines, ['For every project: Docker is not installed on this computer']);
  memory.saved(c, 'undo');
  memory.learn(c, 'Codex', report({ everywhere: ['Docker is not installed on this computer'] }));
  assert.deepEqual(texts(), [PORT], 'the user took it back, so it stays away');
});

test('main notebook: two projects that learn the same send it up, and one that keeps to itself does not', async () => {
  const { memory, chat, texts, told, idOf } = make();
  const same = 'Playwright needs headless mode because the window blocks the tests';
  memory.learn(chat('/work/planner'), 'Codex', report({ worked: [same] }));
  assert.deepEqual(texts(), []);
  memory.change(idOf('planner'), { action: 'share', shared: false });
  memory.learn(chat('/work/shop'), 'Codex', report({ worked: [same] }));
  assert.deepEqual(texts(), []);
  memory.learn(chat('/work/planner'), 'Codex', report({ everywhere: ['A secret trick of the planner'] }));
  assert.deepEqual(texts(), []);
  memory.change(idOf('planner'), { action: 'share', shared: true });
  memory.learn(chat('/work/shop'), 'Codex', report({ failed: ['The old parser broke on empty files in the shop'] }));
  memory.learn(chat('/work/planner'), 'Codex', report({ failed: ['The old parser broke on empty files in the shop'] }));
  assert.equal(memory.page().main.lines[0].project, 'shop and planner');
  // Shut again: nothing of it is told elsewhere, and nothing from elsewhere there.
  memory.change(idOf('planner'), { action: 'share', shared: false });
  assert.doesNotMatch(await told(chat('/work/shop'), 'parser'), /main notebook/);
  memory.main.change({ action: 'add', text: 'I use Windows' });
  assert.match(await told(chat('/work/planner'), 'x'), /main notebook[^\n]+\n- I use Windows/);
});

test('tidied out, never thrown away: outdated, replaced and unused lines can be searched and brought back', async () => {
  const { repo, memory, chat, texts, told, files, idOf } = make();
  const a = chat('/work/planner');
  memory.learn(a, 'Codex', report({ facts: [{ name: 'Database', value: 'JSON files' }], everywhere: [PORT] }));
  memory.learn(a, 'Codex', report({ facts: [{ name: 'Database', value: 'SQLite' }], outdated: ['Port 3000 is'] }));
  assert.deepEqual(texts(), []);
  assert.deepEqual(memory.page().main.past.map((p) => [p.why, p.line.text]), [['outdated', PORT]]);
  const id = idOf('planner');
  const past = () => memory.page().projects.find((p) => p.id === id)!.past;
  assert.deepEqual(past().map((p) => [p.why, p.line.text]), [['replaced', 'JSON files']]);
  const text = await told(chat('/work/planner'), 'Go on');
  assert.doesNotMatch(text, /JSON files|Port 3000/);
  assert.match(files.at(-1)!, /## This project, no longer in use\n- Database: JSON files .*replaced by a newer line/);
  memory.change(id, { action: 'restore', id: past()[0].id });
  assert.deepEqual(memory.page().projects.find((p) => p.id === id)!.entries.filter((e) => e.name === 'Database').map((e) => e.text), ['JSON files']);
  assert.deepEqual(past().map((p) => p.line.text), ['SQLite']);
  memory.main.change({ action: 'restore', id: memory.page().main.past[0].id });
  memory.learn(a, 'Codex', report({ outdated: ['Port 3000 is'] }));
  assert.deepEqual(texts(), [PORT], 'the user brought it back, so no agent takes it out');
  // Of no use for long.
  for (let i = 0; i < 70; i++) memory.main.add([`Tool number${i} needs flag${i} here`], { by: 'Codex', chatId: a, place: '', project: '' });
  assert.equal(texts().length, 60);
  assert.ok(texts().includes(PORT));
  const s = repo.setting<any>('memory.main', {});
  repo.saveSetting('memory.main', { ...s, lines: s.lines.map((l: any) => ({ ...l, at: '2020-01-01T00:00:00.000Z' })) });
  memory.main.tidy();
  assert.equal(texts().length, 11, 'the newest ten and the user’s own');
  assert.equal(memory.page().main.past.length, 60);
  // Forgotten by the user: gone.
  memory.change(id, { action: 'clear' });
  assert.deepEqual(past(), []);
});

test('projects at a glance: only when the user asks about their projects, with or without one', async () => {
  const { memory, chat, told } = make();
  memory.learn(chat('/work/planner'), 'Codex', report({ facts: [{ name: 'What it does', value: 'Plans the term' }], state: 'Printing is left' }));
  assert.match(await told(chat(null), 'What do my other projects need?'), /the user’s projects[^\n]+\n- planner: Plans the term\. Now: “A chat”: Printing is left/);
  assert.doesNotMatch(await told(chat(null), 'Begin'), /planner/);
  assert.doesNotMatch(await told(chat('/work/shop'), 'Fix the button'), /user’s projects, for/);
  assert.match(await told(chat('/work/shop'), 'Which of my projects are unfinished?'), /- planner: Plans the term/);
});
