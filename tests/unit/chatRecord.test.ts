import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Repository } from '../../src/main/database';
import { Notebook } from '../../src/main/notebook';
import { Recipes } from '../../src/main/recipes';
import { splitMemory, type MemoryReport } from '../../src/shared/projectMemory';
import { handoffFixture } from '../support/handoffFixture';

const report = (o: Partial<MemoryReport>): MemoryReport => ({ facts: [], state: '', decided: [], rejected: [], open: [], done: [], worked: [], failed: [], rules: [], user: [], everywhere: [], outdated: [], ...o });
const tool = (o: object) => ({ id: Math.random().toString(36), name: 'x', status: 'completed', target: '', detail: '', ...o });
function make() {
  const repo = new Repository(':memory:');
  const book = new Notebook(repo, { redact: (s) => s.replaceAll('hunter2', '[redacted]'), place: () => 'p', own: () => true });
  const id = repo.createChat('Weekly timetable for college', null).id;
  const say = (role: 'user' | 'assistant', text: string, tools: object[] = [], state?: 'error') => repo.addRuntimeMessage(id, role, text, { runtime: 'codex', toolEvents: tools, ...(state ? { state } : {}) } as never);
  const texts = (kind: string, state = 'holds') => book.record.points(id).filter((p) => p.kind === kind && p.state === state).map((p) => p.text);
  return { repo, book, id, say, texts };
}

test('the record: corrections, refusals and answers of the user, without an agent', () => {
  const { book, id, say, texts } = make();
  say('user', 'Build a timetable. It should be simple.');
  say('assistant', 'Which base?', [tool({ kind: 'question', detail: 'Which database? Answer: SQLite.' })]);
  say('user', 'No, the week starts on Monday. The rows should be 30 minutes. I don’t want a sidebar. Is this wrong?');
  say('assistant', 'Changed.');
  book.sync(id);
  assert.deepEqual(texts('corrected'), ['The rows should be 30 minutes.', 'No, the week starts on Monday.']);
  assert.deepEqual(texts('rejected'), ['I don’t want a sidebar.']);
  assert.deepEqual(texts('decided'), ['Which database? Answer: SQLite.']);
  // An agent cannot declare the user's words outdated; the user can, and it stays that way.
  book.learn(id, report({ outdated: ['No, the week', 'I don’t want'] }));
  assert.equal(texts('corrected').length, 2);
  const p = book.record.points(id).find((x) => x.text.startsWith('The rows'))!;
  book.record.change(id, { action: 'state', id: p.id, state: 'outdated' });
  say('user', 'Go on.');
  book.sync(id);
  assert.deepEqual(texts('corrected', 'outdated'), ['The rows should be 30 minutes.']);
  assert.ok(book.record.lines(id, { most: 2000 }).join('\n').includes('No longer true:\n- The rows should be 30 minutes.'));
});

test('open work: from the plan, failed commands and answers that broke off, and gone when it is done', () => {
  const { book, id, say, texts } = make();
  say('user', 'Build it.');
  say('assistant', 'Half way.', [
    tool({ kind: 'plan', steps: [{ text: 'Week view', status: 'completed' }, { text: 'Print it', status: 'pending' }] }),
    tool({ kind: 'command', command: 'npm test', exitCode: 1 }),
    tool({ kind: 'command', command: 'rg nothing', exitCode: 1 }),
  ]);
  book.learn(id, report({ open: ['The login with hunter2 is missing'], failed: ['sql.js was too slow'], rejected: ['A sidebar, because it takes room'] }));
  assert.deepEqual(texts('open').sort(), ['Print it', 'The login with [redacted] is missing', '“npm test” still fails.'].sort());
  assert.deepEqual(texts('rejected').sort(), ['A sidebar, because it takes room', 'sql.js was too slow']);
  say('user', 'Go on.');
  say('assistant', 'Tests pass.', [tool({ kind: 'command', command: 'npm test', exitCode: 0 }), tool({ kind: 'plan', steps: [{ text: 'Print it', status: 'completed' }] })]);
  book.learn(id, report({ done: ['The login with'] }));
  assert.deepEqual(texts('open'), []);
  assert.equal(texts('open', 'done').length, 1);
  say('user', 'Now the colours.');
  say('assistant', 'I started', [], 'error');
  book.sync(id);
  assert.deepEqual(texts('open'), ['The answer to “Now the colours.” ended early.']);
  // The user took it out: it does not come back with the next look.
  book.record.change(id, { action: 'remove', id: book.record.points(id).find((p) => p.kind === 'open' && p.state === 'holds')!.id });
  say('user', 'x');
  book.sync(id);
  assert.deepEqual(texts('open'), []);
});

test('coming back: what is open is shown after a while, until the user closes it', () => {
  const { repo, book, id, say } = make();
  say('user', 'Build it.');
  const last = say('assistant', 'Half way.');
  book.learn(id, report({ open: ['Print the week'] }));
  assert.equal(book.record.unfinished(id), null, 'not while the user is at it');
  repo.db.prepare('UPDATE messages SET createdAt=?').run(new Date(Date.now() - 3 * 3600_000).toISOString());
  assert.deepEqual(book.record.unfinished(id)!.points.map((p) => p.text), ['Print the week']);
  book.record.close(id, last.id);
  assert.equal(book.record.unfinished(id), null);
});

test('the record goes with a switch in every form, and to a new conversation that is asked to go on', async () => {
  const x = await handoffFixture(200_000, false, [], true);
  try {
    const id = x.chat([['user', 'Build the shop.'], ['assistant', 'Built half.'], ['user', 'Go on.'], ['assistant', 'Done.']]);
    x.notebook.learn(id, report({ rejected: ['A sidebar, because it takes room'], open: ['The invoice page has no print button'], decided: ['Prices without tax, as the client asked'] }));
    for (const strategy of ['maximum', 'smart', 'notebook'] as const) {
      const { text } = await x.handoffs.prepare(id, undefined, 'claude-code', { strategy });
      for (const s of ['## The record of this conversation', 'Still open:\n- The invoice page has no print button (#3)', 'do not suggest it again without a new reason:\n- A sidebar', 'Decided:\n- Prices without tax']) assert.ok(text.includes(s), `${strategy}: ${s}`);
    }
    // Custom without the message it comes from: nothing of it goes along.
    const p = await x.handoffs.prepare(id, undefined, 'claude-code', { strategy: 'custom', messageIds: [x.f.repo.chat(id).messages[0].id] });
    assert.ok(!p.text.includes('sidebar'));
    const fresh = x.chat([], 'claude-code');
    await x.f.service.send('claude-code', fresh, undefined, 'What is left to do?');
    assert.match(x.f.claudes.at(-1)!.sent!, /Still open in other conversations[^\n]*\n- \(“[^”]+” #3, [\d-]+\) The invoice page has no print button/);
  } finally {
    await x.f.close();
  }
});

test('recipes: from the records at once, better with the agent’s words, and only for something similar', () => {
  const { repo, book, id, say } = make();
  const apart = new Set<string>();
  const recipes = new Recipes(repo, { clean: (s) => s.replaceAll('hunter2', '[redacted]'), project: () => ({ id: 'p', name: 'College' }), apart: (p) => apart.has(p), run: () => null, record: (c) => book.record.points(c) });
  assert.throws(() => recipes.make(id), /nothing to keep/);
  say('user', 'Make a weekly timetable for my college courses that finds clashes. Login hunter2.');
  say('assistant', 'Done.', [tool({ kind: 'file', paths: ['week.js'] }), tool({ kind: 'command', command: 'npm test', exitCode: 0 }), tool({ kind: 'command', command: 'ls', exitCode: 0 })]);
  say('user', 'No, the week starts on Monday.');
  say('assistant', 'Changed.');
  book.sync(id);
  const made = recipes.make(id);
  assert.equal(made.title, 'Weekly timetable for college');
  for (const s of ['Goal:\n- Make a weekly timetable', '[redacted]', 'What the user corrected:\n- No, the week starts on Monday.', 'Files:\n- week.js', 'Commands that worked:\n- npm test']) assert.ok(made.text.includes(s), s);
  assert.ok(!made.text.includes('- ls'));
  // Asked for once, with a message that goes out anyway.
  const ask = recipes.ask(id)!;
  assert.match(ask.text, /keeps it as a recipe/);
  ask.delivered();
  assert.equal(recipes.ask(id), null);
  const said = splitMemory('Ok.\n```milo-memory\n{"recipe":{"goal":"A timetable that finds clashes","settings":["Rows of 30 minutes"],"steps":"Read the PDF first"}}\n```').report!;
  recipes.learn(id, 'Codex', said.recipe!);
  assert.match(recipes.list()[0].text, /^Goal:\n- A timetable that finds clashes\n\nSettings:\n- Rows of 30 minutes\n\nSteps:\n- Read the PDF first\n\nWhat the user asked|^Goal:[\s\S]*Rows of 30 minutes[\s\S]*Files:/);
  assert.ok(recipes.fit('Build a weekly timetable for my sister’s college', 'q', []));
  assert.equal(recipes.fit('Fix the login page of the shop', 'q', []), null);
  assert.equal(recipes.fit('Change the title', 'p', []), null);
  assert.equal(recipes.fit('A weekly timetable for college', 'q', [`r:${made.id}`]), null, 'said once');
  apart.add('p');
  assert.equal(recipes.fit('A weekly timetable for college', 'q', []), null, 'a project that keeps to itself');
  assert.ok(recipes.fit('A weekly timetable for college', 'p', []));
  // What the user wrote stays.
  recipes.change({ action: 'edit', id: made.id, title: 'My timetable', text: 'Goal:\n- Mine' });
  recipes.make(id);
  recipes.learn(id, 'Claude Code', said.recipe!);
  assert.deepEqual([recipes.list()[0].title, recipes.list()[0].text], ['My timetable', 'Goal:\n- Mine']);
  assert.deepEqual(recipes.change({ action: 'remove', id: made.id }), []);
});
