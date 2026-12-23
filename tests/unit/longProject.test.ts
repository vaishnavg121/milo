// A long project: thousands of messages, several switches in both directions, a session that
// summarises itself. What the user decided at the start must still reach the agent at the end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fitInstructions, userInstructions } from '../../src/main/handoffService';
import { ClaudeStreamParser } from '../../src/main/claudeCodeRunner';
import { withoutContext } from '../../src/shared/handoff';
import { handoffFixture } from '../support/handoffFixture';

const TURNS = 1200;
/** Rules the user gave once, at the turn where they said them. */
const RULES: Record<number, string> = {
  0: 'Never push to GitHub without asking me first.',
  3: 'Always store prices in paise, never in rupees.',
  11: 'Do not touch the legacy folder.',
  590: 'Never use a paid API for the maps.',
  1180: 'Make sure every screen works without a mouse.',
};
/** Details only an agent mentioned, in a reply that will be shortened or left out. */
const DETAILS: Record<number, string> = {
  2: 'The webhook signature uses the header X-Orchid-Sig.',
  601: 'The import job runs at 02:40 on worker seven.',
  1150: 'The cache key prefix is tangerine-v3.',
};
const DECISIONS: Record<number, string> = { 5: 'Which database? Answer: PostgreSQL 17.', 700: 'Which payment provider? Answer: Razorpay.' };
const turn = (i: number): [string, string, unknown[]?][] => [
  ['user', `${RULES[i] ? `${RULES[i]} ` : ''}Change the label of button ${i} on the orders page.`],
  [
    'assistant',
    `I will look at button ${i}.\n\n${'The component renders the label from the translation table. '.repeat(45)}${DETAILS[i] || ''}\n\nButton ${i} now says "Order ${i}".`,
    DECISIONS[i] ? [{ id: `q${i}`, name: 'Question', status: 'completed', target: '', kind: 'question', detail: DECISIONS[i] }] : undefined,
  ],
];

test('1,200 turns and four switches: every rule and decision arrives, and every detail is in the record', async () => {
  const { f, handoffs, chat } = await handoffFixture(200_000, false);
  try {
    const id = chat(Array.from({ length: TURNS }, (_, i) => turn(i)).flat());
    assert.ok(f.repo.chat(id).messages.reduce((n, m) => n + m.content.length, 0) > 3_000_000, 'larger than any package');
    for (const to of ['claude-code', 'codex', 'claude-code', 'codex'] as const) {
      const p = await handoffs.prepare(id, undefined, to, { strategy: 'maximum' });
      assert.ok(p.estimate.tokens <= p.budget.tokens, `${p.estimate.tokens} ≤ ${p.budget.tokens}`);
      const top = p.text.slice(0, p.text.indexOf('## The whole conversation'));
      for (const rule of Object.values(RULES)) assert.ok(top.includes(`- ${rule}`), `${to}: ${rule}`);
      for (const decision of Object.values(DECISIONS)) assert.ok(top.includes(decision), `${to}: ${decision}`);
      // What does not fit is counted, never dropped in silence.
      assert.ok(p.checkpoint.unlisted! > 0 && p.omitted.some((o) => /older instructions do not fit.*conversation record/.test(o)));
      await handoffs.approve(p.id);
      const record = await readFile(p.checkpoint.record!.file, 'utf8');
      for (const detail of Object.values(DETAILS)) assert.ok(record.includes(detail), `${to}: ${detail}`);
      const lines = record.split('\n');
      assert.ok(lines.includes(`#1: ${RULES[0]}`) && lines.some((l) => l.startsWith('#1191: Change the label of button 595')), 'the record opens with every instruction and its message number');
      for (const m of p.checkpoint.recent) assert.match(lines[m.line! - 1], new RegExp(`^=== #${m.n} · `));
      f.repo.addRuntimeMessage(id, 'user', 'Go on.', { runtime: to } as never);
      f.repo.addRuntimeMessage(id, 'assistant', 'Done.', { runtime: to } as never);
    }
  } finally {
    await f.close();
  }
});

test('when room is short, standing rules go before one-off requests, oldest and newest first', () => {
  const all = userInstructions([
    ...Array.from({ length: 300 }, (_, i) => ({ n: i + 1, text: `Never remove feature number ${i} from the product.` })),
    { n: 400, text: 'Change the title of the page. never remove feature number 7 from the product!' },
  ]);
  assert.equal(all.length, 301, 'the same rule said twice counts once, as the newer one');
  assert.equal(all.at(-1)!.n, 400);
  const kept = fitInstructions(all, 300).map((i) => i.text);
  assert.ok(kept.includes('Never remove feature number 0 from the product.') && kept.includes('Never remove feature number 299 from the product.'));
  assert.ok(kept.filter((t) => t.startsWith('Never')).length >= 18, 'one-off requests only fill what is left');
  assert.ok(!kept.includes('Never remove feature number 150 from the product.'));
});

test('an agent that summarised its own session gets the instructions and decisions with the next message, once', async () => {
  const { f, chat } = await handoffFixture(200_000, false);
  try {
    assert.deepEqual(new ClaudeStreamParser().parse('{"type":"system","subtype":"compact_boundary","compact_metadata":{"trigger":"auto","pre_tokens":168000}}'), [{ type: 'compacted' }]);
    const id = chat([...turn(0), ...turn(5), ...Array.from({ length: 30 }, (_, i) => turn(20 + i)).flat()], 'claude-code');
    const say = async (text: string, during?: () => void) => {
      await f.service.send('claude-code', id, undefined, text);
      const c = f.claudes.at(-1)!;
      c.event({ type: 'init', sessionId: 's1', model: 'opus' });
      during?.();
      c.event({ type: 'text', delta: 'Done.' });
      c.event({ type: 'result', ok: true, text: 'Done.', error: '', usage: { input: 1, output: 1, contextWindow: 200_000 } });
      c.exit(0, true);
      return c.sent!;
    };
    assert.equal(await say('First.', () => f.claudes.at(-1)!.event({ type: 'compacted' })), 'First.');
    assert.ok(f.repo.chat(id).messages.at(-1)!.toolEvents!.some((e: any) => /compacted its context/.test(e.name)));
    // Summarised again while the reminder was on its way: the message after it brings another.
    const second = await say('Second.', () => f.claudes.at(-1)!.event({ type: 'compacted' }));
    assert.match(second, /^\[Milo context reminder for Claude Code/);
    assert.ok(second.includes(`- ${RULES[0]}`) && second.includes(DECISIONS[5]) && /conversation-records|records/.test(second));
    assert.ok(!/## Conversation \(oldest first\)/.test(second), 'not the whole conversation again');
    assert.equal(withoutContext(second).message, 'Second.');
    assert.equal(f.repo.chat(id).messages.filter((m) => m.role === 'user').at(-1)!.content, 'Second.', 'the saved message stays the user’s own words');
    assert.match(await say('Third.'), /^\[Milo context reminder/);
    assert.equal(await say('Fourth.'), 'Fourth.');
  } finally {
    await f.close();
  }
});

test('project notes reach every new conversation once, again when they change, and ride inside a switch', async () => {
  const notes = ['Prices are in paise.'];
  const { f, handoffs, chat } = await handoffFixture(200_000, false, notes);
  try {
    const say = async (id: string, text: string, ok = true) => {
      await f.service.send('claude-code', id, 'ws', text);
      const c = f.claudes.at(-1)!;
      if (ok) {
        c.event({ type: 'init', sessionId: 's1', model: 'opus' });
        c.event({ type: 'text', delta: 'Done.' });
      }
      c.event({ type: 'result', ok, text: '', error: ok ? '' : 'overloaded', usage: { input: 1, output: 1, contextWindow: null } });
      c.exit(ok ? 0 : 1, true);
      return c.sent!;
    };
    for (const id of [chat([], 'claude-code'), chat([], 'claude-code')]) {
      assert.match(await say(id, 'Hello.', false), /notes for this project[\s\S]*Prices are in paise\./);
      assert.match(await say(id, 'Hello.'), /Prices are in paise\./, 'a refused message did not deliver them');
      assert.equal(await say(id, 'Again.'), 'Again.');
      notes.push('The client is colour-blind.');
      assert.match(await say(id, 'And now?'), /Prices are in paise\.\n- The client is colour-blind\./);
      notes.pop();
      assert.ok(!(await say(id, 'And now?')).includes('colour-blind'));
    }
    const id = chat([['user', 'Build the shop.'], ['assistant', 'Built.']], 'codex');
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    const p = await handoffs.prepare(id, 'ws', 'claude-code');
    assert.match(p.text, /## The user’s notes for this project[^\n]*\n- Prices are in paise\./);
    await handoffs.approve(p.id);
    const sent = await say(id, 'Go on.');
    assert.equal(sent.split('Prices are in paise.').length, 2, 'said once');
    assert.equal(await say(id, 'More.'), 'More.');
  } finally {
    await f.close();
  }
});
