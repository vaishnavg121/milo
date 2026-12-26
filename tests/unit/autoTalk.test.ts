// The user talks to the primary agent beside the work: it knows the project, and a question starts nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoFixture, answered, json, step, type Turn } from '../support/autoFixture';

const works = json({ works: true, summary: 'Fine.', issues: [] });
const lead = (t: Turn) => (/# Now: plan/.test(t.text) ? json({ summary: 'A term planner.', steps: [{ ...step('Calendar'), checks: [{ type: 'file', path: 'work.js' }] }], prompt: 'Go' }) : /# Now: look at/.test(t.text) ? json({ verdict: 'good', reason: 'Fine.' }) : json({ verdict: 'accept', reason: 'The week view works.' }));
const said = (f: Awaited<ReturnType<typeof autoFixture>>) => f.said().at(-1)!;

test('a question is answered from the project’s records and changes nothing; a wish starts the work', async () => {
  let reply: object = { message: 'All of it is done.', change: null };
  const f = await autoFixture((t) => (answered(t) ? json(reply) : t.role === 'lead' ? lead(t) : t.role === 'tester' ? works : 'Built.'), null, {}, true);
  try {
    f.auto.start(f.chatId, 'A planner for my classes', { installs: false });
    await f.until('finished');
    const before = f.turns.length;
    const steps = f.run().steps.length;
    f.auto.say(f.chatId, 'How far are we?');
    assert.ok(f.auto.view(f.chatId).answering);
    await f.until('finished');
    assert.equal(said(f), 'All of it is done.');
    assert.equal(f.turns.length, before + 1, 'one turn, and no work');
    assert.deepEqual([f.run().steps.length, f.run().instructions, f.run().feedback], [steps, [], []]);
    const first = f.turns.at(-1)!;
    assert.equal(`${first.runtime}/${first.model}`, `${f.run().lead!.runtime}/${f.run().lead!.model}`, 'the one that leads the project');
    assert.notEqual(first.chatId, f.run().lead!.chatId, 'in a conversation of its own');
    assert.equal(first.mode, 'chat');
    for (const fact of ['A planner for my classes', 'finished, ready to try', '1. “Calendar” (done', 'The week view works', 'Status:', 'How far are we?', 'The work rests now']) assert.ok(first.text.includes(fact), `${fact}\n${first.text}`);

    reply = { message: 'I make it dark.', change: 'Give the calendar a dark look.' };
    f.auto.say(f.chatId, 'Yes, do that');
    await f.until('working');
    await f.until('finished');
    const again = f.turns.find((t) => t.text.includes('Yes, do that'))!;
    assert.equal(again.chatId, first.chatId, 'it remembers the talk');
    assert.ok(!again.text.includes('A planner for my classes'), 'and is not told everything again');
    assert.ok(f.turns.some((t) => t.role === 'worker' && t.text.includes('Give the calendar a dark look.')), 'the builders hear what is meant, not only “Yes”');
  } finally {
    await f.close();
  }
});

test('questions during the work are answered at once, and the work goes on; a pause does not cut the answer off', async () => {
  let built = () => {};
  let answer = () => {};
  const f = await autoFixture((t) => {
    if (answered(t)) return new Promise((r) => (answer = () => r(json({ message: 'The calendar is being built.', change: 'Weeks start on Monday.' }))));
    return t.role === 'lead' ? lead(t) : t.role === 'tester' ? works : new Promise((r) => (built = () => r('Built.')));
  }, null, {}, true);
  const until = async (what: () => boolean) => {
    for (let i = 0; !what(); i++) {
      assert.ok(i < 800, 'it never happened');
      await new Promise((r) => setTimeout(r, 5));
    }
  };
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    await until(() => f.turns.some((t) => t.role === 'worker'));
    f.auto.say(f.chatId, 'What is happening? And weeks start on Monday.');
    await until(() => f.turns.some(answered));
    const asked = f.turns.find(answered)!;
    assert.match(asked.text, /At work right now:\n- .*on “Calendar”/);
    assert.equal(f.auto.unattended(asked.chatId)?.readOnly, true, 'it only reads');
    const view = f.auto.view(f.chatId);
    assert.deepEqual([view.live.length, view.live[0].role], [1, 'worker'], 'the answer is no part of the work on the stage');
    await f.auto.pause(f.chatId);
    assert.ok(!f.stops.includes(asked.chatId));
    answer();
    await f.until('paused');
    assert.equal(said(f), 'The calendar is being built.');
    assert.deepEqual(f.run().feedback, ['Weeks start on Monday.'], 'kept for the lead');
    f.auto.resume(f.chatId);
    await until(() => f.turns.filter((t) => t.role === 'worker').length === 2);
    built();
    await f.until('finished', 'needs-you');
    assert.ok(f.turns.some((t) => t.role === 'lead' && !answered(t) && /# The user just said\n- Weeks start on Monday/.test(t.text)));
  } finally {
    await f.close();
  }
});

test('when no agent can answer, Milo says where the project stands from its own records', async () => {
  const f = await autoFixture((t) => (t.role === 'lead' ? lead(t) : t.role === 'tester' ? works : 'Built.'), null, {}, true);
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    await f.until('finished');
    f.state.signedIn = { codex: false, 'claude-code': false };
    const before = f.turns.length;
    f.auto.say(f.chatId, 'How far are we?');
    const run = await f.until('finished', 'waiting', 'needs-you');
    assert.equal(run.status, 'finished', 'a question never changes where the project stands');
    assert.equal(f.turns.length, before);
    assert.match(said(f), /cannot answer right now[\s\S]*1 of 1 steps done: “Calendar”[\s\S]*send it again/);
    assert.deepEqual(run.feedback, []);
  } finally {
    await f.close();
  }
});
