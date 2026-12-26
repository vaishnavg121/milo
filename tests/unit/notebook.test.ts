import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Repository } from '../../src/main/database';
import { DEFAULT_HANDOFF_BUDGET, estimateTokens } from '../../src/main/handoffService';
import { Notebook, passages } from '../../src/main/notebook';
import { handoffFixture } from '../support/handoffFixture';

const FILL = ['The component renders the label from the translation table.', 'I checked the list and the empty state, and both load.', 'The query joins orders with customers and sorts them by day.', 'Spacing follows the grid, and the colours come from the theme file.', 'I moved the helper into its own file.'];
/** A long conversation, with something worth finding in the middle of it. */
const long = (turns: number, say: Record<number, { user?: string; agent?: string; decided?: string }> = {}): [string, string, unknown[]?][] =>
  Array.from({ length: turns }, (_, i): [string, string, unknown[]?][] => [
    ['user', `Change part ${i} of the screen. ${say[i]?.user || ''}`.trim()],
    ['assistant', `I will look at part ${i}.\n\n${Array.from({ length: 9 }, (_, k) => FILL[(i + k) % 5]).join(' ')} ${say[i]?.agent || ''} ${FILL.join(' ')}\n\nPart ${i} now works.`,
      say[i]?.decided ? [{ id: `q${i}`, name: 'Question', status: 'completed', target: '', kind: 'question', detail: say[i].decided }] : undefined],
  ]).flat();
const FACTS = {
  3: { user: 'Never push to GitHub without asking me first.' },
  20: { user: 'No, the week starts on Sunday for this client.' },
  35: { decided: 'Which database? Answer: PostgreSQL 17.' },
  50: { agent: 'We avoid Puppeteer because it leaks memory on this server.' },
  70: { user: 'Our accountant comes on the 5th of each month.' },
};
type Fixture = Awaited<ReturnType<typeof handoffFixture>>;
async function say({ f }: Fixture, id: string, text: string, runtime: 'claude-code' = 'claude-code', answer = 'Done.') {
  await f.service.send(runtime, id, undefined, text);
  const c = f.claudes.at(-1)!;
  c.event({ type: 'init', sessionId: `s-${id}`, model: 'opus' });
  c.event({ type: 'text', delta: answer });
  c.event({ type: 'result', ok: true, text: answer, error: '', usage: { input: 1, output: 1, contextWindow: 200_000 } });
  c.exit(0, true);
  return c.sent!;
}

test('a long conversation goes over as one page, and the next message brings what it asks about', async () => {
  const x = await handoffFixture(200_000, false, [], true);
  try {
    const id = x.chat(long(160, FACTS));
    const p = await x.handoffs.prepare(id, undefined, 'claude-code');
    assert.equal(p.strategy, 'notebook', 'suggested for a long conversation');
    assert.ok(p.estimate.tokens <= p.budget.tokens && p.estimate.tokens < DEFAULT_HANDOFF_BUDGET / 4, String(p.estimate.tokens));
    for (const s of ['Never push to GitHub', 'week starts on Sunday', 'PostgreSQL 17', '5th of each month', '## The last exchange', 'Part 159 now works.', '#319 Codex: Asked: Change part 159']) assert.ok(p.text.includes(s), s);
    assert.ok(!p.text.includes('Puppeteer'));
    assert.ok(p.checkpoint.notes!.left > 0 && /older notes are left out; the record below has everything/.test(p.text));
    assert.ok((await readFile((await x.handoffs.approve(p.id), p.checkpoint.record!.file), 'utf8')).includes('Puppeteer'));
    const sent = await say(x, id, 'Why did we not use Puppeteer?');
    assert.match(sent, /\[Milo notebook:[\s\S]*this conversation #102, [\d-]+, Codex\)[\s\S]*leaks memory/);
    assert.ok(estimateTokens(sent) < 5_500, String(estimateTokens(sent)));
    // Said once, and nothing when nothing fits.
    assert.ok(!(await say(x, id, 'So Puppeteer leaks?')).includes('We avoid Puppeteer'));
    assert.equal(await say(x, id, 'Go on.'), 'Go on.');
  } finally {
    await x.f.close();
  }
});

test('what the user kept back in a switch is not brought in later', async () => {
  const x = await handoffFixture(200_000, false, [], true);
  try {
    for (const options of [{ strategy: 'notebook', record: false }, { strategy: 'custom', messageIds: [] as string[] }] as const) {
      const id = x.chat(long(80, FACTS));
      x.homeless.add(id);
      const p = await x.handoffs.prepare(id, undefined, 'claude-code', options as never);
      await x.handoffs.approve(p.id);
      assert.ok(!(await say(x, id, 'Why did we not use Puppeteer?')).includes('leaks memory'), options.strategy);
    }
  } finally {
    await x.f.close();
  }
});

test('a short conversation still goes over whole, and a returning agent hears only what is new', async () => {
  const x = await handoffFixture(200_000, false, [], true);
  try {
    const id = x.chat(long(4));
    assert.equal(x.handoffs.suggestedStrategy(id, 'claude-code'), 'maximum');
    const p = await x.handoffs.prepare(id, undefined, 'claude-code', { strategy: 'notebook' });
    assert.equal(p.checkpoint.recent.length, 8, 'it fits the page as it is');
    assert.ok(!p.checkpoint.notes);
    await x.handoffs.approve(p.id);
    await say(x, id, 'Go on.');
    x.f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    x.f.repo.saveSetting(`chat.activeRuntime/${id}`, 'codex');
    await new Promise((r) => setTimeout(r, 5));
    for (const [role, text] of long(40)) x.f.repo.addRuntimeMessage(id, role as 'user', text, { runtime: 'codex' });
    const back = await x.handoffs.prepare(id, undefined, 'claude-code', { strategy: 'notebook' });
    assert.ok(back.incremental && back.checkpoint.notes!.lines.length > 0);
    assert.ok(back.checkpoint.notes!.lines.every((l) => Number(l.match(/^#(\d+)/)![1]) > 10), 'only what it has not seen');
  } finally {
    await x.f.close();
  }
});

test('a new conversation finds what others in the project said, unless one is kept out or belongs elsewhere', async () => {
  const x = await handoffFixture(200_000, false, [], true);
  try {
    const old = x.chat(long(60, FACTS));
    const elsewhere = x.chat([['user', 'Is Puppeteer any good?'], ['assistant', 'Puppeteer is secretly a teapot.']]);
    x.homeless.add(elsewhere);
    await x.notebook.fill([old, elsewhere]);
    const ask = 'Why did we not use Puppeteer?';
    const fresh = x.chat([], 'claude-code');
    const sent = await say(x, fresh, ask);
    assert.match(sent, /leaks memory/);
    assert.ok(!sent.includes('teapot'));
    const file = sent.match(/is in (\S+notebook\.md)\./)![1];
    const notes = await readFile(file, 'utf8');
    assert.ok(notes.includes('#101') && notes.includes('week starts on Sunday') && !notes.includes('teapot'));
    // A note that the user pinned goes to everyone, in the user's words when they corrected it.
    const note = x.notebook.notes(old).find((n) => n.n === 41)!;
    assert.match(note.text, /week starts on Sunday/);
    x.notebook.change(old, { action: 'edit', id: note.id, text: 'The week starts on Monday after all.' });
    x.notebook.change(old, { action: 'pin', id: note.id, pinned: true });
    const second = await say(x, x.chat([], 'claude-code'), 'Hello.');
    assert.match(second, /#41, [\d-]+\) The week starts on Monday after all\./);
    x.notebook.keep(old, true);
    const third = await say(x, x.chat([], 'claude-code'), ask);
    assert.ok(!third.includes('leaks memory') && !third.includes('Monday after all'));
    // The memory of the project is off: other conversations stay where they are.
    x.notebook.keep(old, false);
    x.memory().configure(false);
    assert.ok(!(await say(x, x.chat([], 'claude-code'), ask)).includes('leaks memory'));
  } finally {
    await x.f.close();
  }
});

test('notes: written from Milo’s records and the agent’s report, kept current, and gone with the conversation', () => {
  const repo = new Repository(':memory:');
  const own = new Set<string>();
  const make = () => new Notebook(repo, { redact: (s) => s.replaceAll('hunter2', '[redacted]'), place: () => 'p', own: (id) => own.has(id) });
  let book = make();
  const id = repo.createChat('Shop', null).id;
  own.add(id);
  repo.addRuntimeMessage(id, 'user', 'Pick a database. The login is hunter2.', { runtime: 'codex' });
  repo.addRuntimeMessage(id, 'assistant', 'I compared three.\n\nSQLite it is.', { runtime: 'codex', toolEvents: [
    { id: '1', name: 'Edited', status: 'completed', target: '', detail: '', kind: 'file', paths: ['db.ts'] },
    { id: '2', name: 'npm test', status: 'failed', target: '', detail: 'boom', kind: 'command', command: 'npm test', exitCode: 1 },
  ] as never });
  book.sync(id);
  assert.equal(book.notes(id)[0].text, 'Asked: Pick a database. The login is [redacted]. | Answer: SQLite it is. | Changed: db.ts | Failed: npm test (exit 1)');
  book.learn(id, { facts: [], state: 'The tables exist', decided: ['SQLite, because it needs no server'], rejected: [], open: [], done: [], worked: [], failed: ['sql.js was too slow'], rules: [], user: [], everywhere: [], outdated: [] });
  assert.match(book.notes(id)[0].text, /Now: The tables exist \| Decided: SQLite, because it needs no server \| Did not work: sql\.js was too slow \| Changed/);
  assert.equal(book.page('p', 'hunter2').hits!.length, 0, 'secrets are not in the search');
  assert.match(book.page('p', 'which database').hits![0].text, /Pick a database/);
  // Opened again: nothing is written twice. A changed message replaces its text.
  book = make();
  book.sync(id);
  assert.equal(book.page('p', 'which database').hits!.length, 1);
  const last = repo.chat(id).messages[1];
  repo.db.prepare('UPDATE messages SET content=? WHERE id=?').run('Postgres, after a second look at it.', last.id);
  book.sync(id);
  assert.equal(book.page('p', 'postgres look').hits!.length, 1);
  assert.equal(book.page('p', 'compared three').hits!.length, 0);
  // A step of Milo mode or a side conversation has no notes.
  const step = repo.createChat('Step', null).id;
  repo.addRuntimeMessage(step, 'user', 'Pick a database', { runtime: 'codex' });
  book.sync(step);
  assert.equal(book.page('p').total, 1);
  repo.removeChat(id);
  book.forget(id);
  assert.deepEqual(book.page('p'), { conversations: [], total: 0, hits: null });
  assert.equal((repo.db.prepare('SELECT count(*) AS n FROM notebook_text').get() as { n: number }).n, 0);
});

test('passages: whole paragraphs, long ones between sentences, and nothing is lost', () => {
  const text = `${'One sentence here. '.repeat(120)}\n\nShort.\n\n---\n\n${'x'.repeat(4000)}`;
  const parts = passages(text);
  assert.ok(parts.every((p) => p.length <= 1500));
  assert.equal(parts.join('').replace(/[\s-]/g, ''), text.replace(/[\s-]/g, ''));
});
