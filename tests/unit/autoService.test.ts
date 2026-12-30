// Auto Mode's engine: the real service, database and checks; the agents are scripted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { handoff } from '../../src/main/autoPrompts';
import { autoFixture, json, step, type Turn } from '../support/autoFixture';
import type { AutoRun } from '../../src/shared/auto';
import type { ConnectionIssue } from '../../src/shared/connections';

const good = (t: Turn, name = 'a') => writeFile(path.join(t.folder, `${name}.test.js`), `require('node:test')('${name}', () => {});`).then(() => 'Built and tested.');
const bad = (t: Turn, name = 'a') => writeFile(path.join(t.folder, `${name}.test.js`), `require('node:test')('${name}', () => { throw Error('boom-${name}') });`).then(() => 'All done!');
const plan = (...titles: string[]) => json({ summary: 'A small tool.', assumptions: ['English only'], howToRun: 'node index.js', steps: titles.map((t) => step(t)), prompt: `PROMPT ${titles[0]}` });
const works = json({ works: true, summary: 'Tried it, it works.', issues: [] });
const issue = (kind: ConnectionIssue['kind'], message = kind as string, resetAt: string | null = null): ConnectionIssue => ({ kind, title: kind, message, status: null, retryAfterSeconds: null, resetAt });
const isPlan = (t: Turn) => /# Now: plan/.test(t.text);

test('a statement becomes a finished prototype without the user', async () => {
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return works;
    if (t.role === 'worker') return good(t);
    return isPlan(t) ? plan('one', 'two') : json({ verdict: 'accept', reason: 'Good.', prompt: 'PROMPT two' });
  });
  try {
    f.auto.start(f.chatId, 'Make a tool', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.deepEqual(f.turns.map((t) => t.role), ['lead', 'worker', 'lead', 'worker', 'lead', 'tester']);
    assert.match(f.turns[1].text, /^PROMPT one/);
    assert.match(f.turns[3].text, /^PROMPT two/);
    assert.ok(f.turns[0].text.includes('Make a tool') && !f.turns[2].text.includes('# Project statement'), 'the brief is given once');
    assert.equal(f.turns[0].chatId, f.turns[4].chatId, 'one lead conversation');
    assert.notEqual(f.turns[1].chatId, f.turns[3].chatId, 'each step has its own');
    assert.notEqual(`${f.turns[5].runtime}/${f.turns[5].model}`, `${f.turns[3].runtime}/${f.turns[3].model}`, 'someone else tests');
    assert.match(f.said().at(-1)!, /ready for you to try[\s\S]*node index\.js/);
    assert.match(run.recap!.full, /node --test/);
    assert.deepEqual([f.active[0], f.active.at(-1)], [true, false]);
    // The agents' conversations stay out of the sidebar.
    assert.deepEqual(f.repo.snapshot().chats.map((c) => c.id), [f.chatId]);
    assert.ok(!f.repo.snapshot().activity.some((a) => /Auto ·/.test(JSON.stringify(a))));
  } finally {
    await f.close();
  }
});

test('a claim does not count: failing checks lead to a fix, and the lead cannot accept them', async () => {
  let reviews = 0;
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return works;
    if (t.role === 'worker') return /FIXPROMPT/.test(t.text) ? good(t) : bad(t);
    if (isPlan(t)) return plan('one');
    reviews++;
    if (reviews === 1) assert.match(t.text, /boom-a/, 'the lead sees the real output');
    return reviews === 2 ? json({ verdict: 'fix', reason: 'It throws.', prompt: 'FIXPROMPT' }) : json({ verdict: 'accept', reason: 'Fine.' });
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.ok(f.turns.some((t) => /Milo did not accept the step/.test(t.text)));
    assert.deepEqual(f.turns.slice(0, 4).map((t) => t.role), ['lead', 'worker', 'worker', 'lead'], 'the first failure goes straight back, without a turn of the lead');
    assert.match(f.turns[2].text, /not finished[\s\S]*boom-a/);
    assert.equal(run.steps[0].attempts.length, 3);
  } finally {
    await f.close();
  }
});

test('a later step that breaks an earlier one is not accepted, although its own check passes', async () => {
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return works;
    if (t.role === 'worker') return /not finished|^PROMPT one/.test(t.text) ? good(t) : bad(t).then(() => good(t, 'b'));
    if (isPlan(t)) return json({ summary: 'S', steps: [step('one', 'node --test a.test.js'), step('two', 'node --test b.test.js')], prompt: 'PROMPT one' });
    return /boom-a/.test(t.text) ? json({ verdict: 'fix', reason: 'It broke step one.', prompt: 'FIXPROMPT' }) : json({ verdict: 'accept', reason: 'Fine.', prompt: 'PROMPT two' });
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.deepEqual(run.steps.slice(0, 2).map((s) => s.attempts.length), [1, 2]);
    assert.match(f.turns[3].text, /node --test b\.test\.js[\s\S]*node --test a\.test\.js/, 'the worker knows both');
  } finally {
    await f.close();
  }
});

test('a quick look is no final test, and a page that scrolls sideways on a phone goes back', async () => {
  let looks = 0;
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return /not a full test yet/.test(t.text) ? json({ works: true, summary: 'All tried.', checked: ['adds: typed it', 'keeps: reloaded'] }) : works;
    if (t.role === 'worker') return Promise.all([good(t), writeFile(path.join(t.folder, 'index.html'), '<p>x</p>')]).then(() => 'Built.');
    if (isPlan(t)) return json({ summary: 'S', acceptance: ['adds', 'keeps'], steps: [step('one')], prompt: 'PROMPT' });
    return /look at the whole product/.test(t.text) ? json({ verdict: 'good', reason: 'Fine.' }) : json({ verdict: 'accept', reason: 'Fine.' });
  }, null, { look: async () => ({ text: 'seen', pictures: [], faults: ++looks === 3 ? ['At a phone width of 390 the page is 394 wide, so it scrolls sideways.'] : [] }) });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.ok(f.turns.some((t) => t.role === 'tester' && /- adds\n- keeps/.test(t.text)), 'asked to go through the list');
    assert.ok(f.turns.some((t) => isPlan(t) && /394 wide/.test(t.text)), 'the measured fault is planned as a fix');
    assert.deepEqual(run.issues, []);
  } finally {
    await f.close();
  }
});

test('a fault that Milo measured in the page: the lead cannot accept it, and problems without a plan still get a step', async () => {
  let looks = 0;
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return works;
    if (t.role === 'worker') return Promise.all([good(t), writeFile(path.join(t.folder, 'index.html'), '<p>x</p>')]).then(() => 'Built.');
    if (isPlan(t)) return /gone after a reload/.test(t.text) ? json({ summary: 'I would fix it.' }) : plan('one');
    if (/look at the whole product/.test(t.text)) return json({ verdict: 'good', reason: 'Fine.' });
    return /Milo did not accept/.test(t.text) ? json({ verdict: 'fix', reason: 'Colon.', prompt: 'FIX' }) : json({ verdict: 'accept', reason: 'Fine.' });
  }, null, { look: async () => ({ text: 'seen', pictures: [], faults: { 1: ['a colon is missing'], 3: ['nothing moves'], 5: ['gone after a reload'] }[++looks] || [] }) });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.equal(run.steps[0].attempts.length, 2);
    const workers = f.turns.filter((t) => t.role === 'worker').map((t) => t.text);
    assert.match(workers[1], /a colon is missing/, 'the next agent reads the fault');
    assert.deepEqual(run.steps.map((s) => s.title), ['one', 'Repair what Milo found in the page', 'Test the finished prototype', 'Repair what the final test found', 'Test the finished prototype']);
    assert.match(workers.at(-1)!, /gone after a reload/);
    assert.deepEqual(run.issues, []);
  } finally {
    await f.close();
  }
});

test('a fault that stays whatever the agents do holds up nothing: the user reads about it', async () => {
  let minute = 10;
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return works;
    if (t.role === 'worker') return Promise.all([good(t), writeFile(path.join(t.folder, 'index.html'), '<p>x</p>')]).then(() => 'Built.');
    if (isPlan(t)) return plan('one');
    if (/look at the whole product/.test(t.text)) return json({ verdict: 'good', reason: 'Fine.' });
    return /Milo opens and uses the page: failed/.test(t.text) ? json({ verdict: 'fix', reason: 'Again.', prompt: 'FIX' }) : json({ verdict: 'accept', reason: 'Fine.' });
  }, null, { look: async () => ({ text: 'seen', pictures: [], faults: [`a false alarm at 09:${++minute}`] }) });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.ok(f.turns.filter((t) => t.role === 'worker').length <= 4);
    assert.match(run.issues.join(), /still measures this[\s\S]*a false alarm/);
  } finally {
    await f.close();
  }
});

test('two fixes, a new plan with a new lead, then the user is asked', async () => {
  const f = await autoFixture((t) => {
    if (t.role === 'worker') return bad(t);
    if (isPlan(t)) return plan('one');
    return /"fix" is not possible/.test(t.text) ? json({ verdict: 'replan', reason: 'Another way.', steps: [step('other')], prompt: 'P' }) : json({ verdict: 'fix', reason: 'Broken.', prompt: 'FIX' });
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'needs-you', run.note);
    assert.match(run.note, /“other” could not be finished/);
    assert.equal(f.turns.filter((t) => t.role === 'worker').length, 6);
    assert.ok(new Set(f.turns.filter((t) => t.role === 'lead').map((t) => t.chatId)).size >= 2, 'a new lead looked at it');
    // The user's answer goes on from there.
    const before = f.turns.length;
    f.auto.say(f.chatId, 'Leave that part out');
    await f.until('needs-you');
    assert.match(f.turns[before].text, /Leave that part out/);
  } finally {
    await f.close();
  }
});

test('blockers from the final test are fixed and tested again; feedback starts another round', async () => {
  let tests = 0;
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return ++tests === 1 ? json({ works: false, summary: 'No.', issues: [{ title: 'Button does nothing', detail: 'Click it', severity: 'blocker' }] }) : json({ works: true, summary: 'Tried it, it works.', checked: ['adds', 'blue'], issues: [] });
    if (t.role === 'worker') return good(t);
    if (isPlan(t) && /Button does nothing/.test(t.text)) return plan(`step ${tests}`).replace('A small tool.', 'Repairs the button.').replace('node index.js', 'node --test').replace('"steps"', '"acceptance":["The title is large"],"steps"');
    return isPlan(t) ? plan(`step ${tests}`).replace('"steps"', `"acceptance":["${/Make it blue/.test(t.text) ? 'It is blue' : 'It adds'}"],"steps"`) : json({ verdict: 'accept', reason: 'ok' });
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    await f.until('finished');
    assert.equal(tests, 2);
    assert.deepEqual([f.run().summary, f.run().howToRun], ['A small tool.', 'node index.js'], 'a repair does not replace what the user reads about the whole result');
    assert.ok(f.turns.some((t) => isPlan(t) && /Button does nothing/.test(t.text)));
    assert.deepEqual(f.run().acceptance, ['It adds'], 'a repair makes no new conditions out of small things');
    // Work after a failed test is a repair, from its plan to its last step.
    const way = () => f.run().way!.map((w) => [w.part, w.why].filter(Boolean).join(': '));
    assert.deepEqual(way(), ['plan', 'build', 'test', 'repair: The final test found 1 problem', 'test']);
    assert.deepEqual(f.run().steps.filter((x) => x.kind === 'build').map((x) => x.part), ['build', 'repair']);
    assert.ok(f.run().way!.every((w) => w.to), 'a finished project is not under way');
    f.auto.say(f.chatId, 'Make it blue');
    await f.until('working');
    await f.until('finished');
    assert.equal(tests, 3);
    assert.deepEqual(f.run().acceptance, ['It adds', 'It is blue']);
    assert.deepEqual(way().slice(-3), ['plan: You asked for changes', 'build: You asked for changes', 'test']);
    assert.ok(f.turns.some((t) => t.role === 'worker' && /Make it blue/.test(t.text)), 'workers hear what the user said');
  } finally {
    await f.close();
  }
});

test('a used-up plan moves the work to the other service, never to a second account of the same one', async () => {
  const reset = new Date(Date.now() + 3600_000).toISOString();
  let hit: Turn | null = null;
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return works;
    if (t.role === 'worker') {
      if (!hit) {
        hit = t;
        return { outcome: 'error', issue: issue('quota', 'limit', reset) };
      }
      return good(t);
    }
    return isPlan(t) ? plan('one') : json({ verdict: 'accept', reason: 'ok' });
  });
  try {
    f.state.accounts = { codex: ['subscription', 'account-0000000a'], 'claude-code': ['subscription', 'account-0000000b'] };
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'waiting', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    const after = f.turns.slice(f.turns.indexOf(hit!) + 1);
    assert.ok(after.length >= 3 && after.every((t) => t.runtime !== hit!.runtime));
    assert.match(after.find((t) => t.role === 'worker')!.text, /was interrupted/);
    assert.equal(run.log.filter((l) => /is left out for now\. Its plan limit is reached/.test(l.text)).length, 1, 'said once');
  } finally {
    await f.close();
  }
});

test('with every plan used up it waits for the reset; the user may choose another account', async () => {
  const reset = new Date(Date.now() + 3600_000).toISOString();
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return works;
    if (t.role === 'worker') return good(t);
    return isPlan(t) ? plan('one') : json({ verdict: 'accept', reason: 'ok' });
  });
  try {
    f.state.accounts.codex = ['subscription', 'account-0000000a'];
    f.state.limits = { 'codex:subscription': [{ label: '5h', usedPercent: 100, resetsAt: reset }], 'claude-code:subscription': [{ label: '5h', usedPercent: 99, resetsAt: reset }] };
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('waiting', 'finished', 'needs-you', 'paused');
    assert.equal(run.status, 'waiting');
    assert.equal(run.until, reset);
    assert.equal(f.turns.length, 0, 'nothing was sent');
    assert.match(run.note, /choose another account yourself/);
    // Waiting survives a restart.
    f.reopen();
    assert.equal(f.run().status, 'waiting');
    f.auto.account(f.chatId, 'codex', 'account-0000000a');
    await f.until('finished');
    assert.ok(f.turns.every((t) => t.runtime === 'codex' && t.route === 'account-0000000a'));
  } finally {
    await f.close();
  }
});

test('a project that waits hours for a limit holds up nobody, and goes on only when the other one is done', async () => {
  let release = () => {}, first = '';
  const held = new Promise<void>((r) => (release = r));
  const f = await autoFixture(async (t) => {
    if (t.role === 'tester') return works;
    if (t.role === 'worker') return t.text.includes('SECOND') ? (await held, good(t)) : good(t);
    return isPlan(t) ? plan('one') : json({ verdict: 'accept', reason: 'ok' });
  });
  try {
    const limits = (at: number) => ({ 'codex:subscription': [{ label: '5h', usedPercent: 100, resetsAt: new Date(at).toISOString() }], 'claude-code:subscription': [{ label: '5h', usedPercent: 100, resetsAt: new Date(at).toISOString() }] });
    f.state.limits = limits(Date.now() + 3_600_000);
    f.auto.start(f.chatId, 'x', { installs: false });
    await f.until('waiting');
    first = f.run().until!;
    assert.deepEqual(f.auto.busy(), []);
    const other = f.repo.createChat('Other').id;
    const folder = path.join(f.root, 'other');
    await mkdir(folder);
    f.projects.set(other, { kind: 'path', path: folder });
    f.state.limits = {};
    f.auto.start(other, 'SECOND', { installs: false });
    assert.deepEqual(f.auto.busy(), [other]);
    // The first one's time comes while the second is at work.
    const waiting = f.auto.run(f.chatId)!;
    waiting.until = new Date(Date.now() - 1).toISOString();
    (f.auto as unknown as { arm: (r: AutoRun, least?: number) => void }).arm(waiting, 1);
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(f.run().status, 'waiting');
    release();
    for (let i = 0; i < 3000 && f.auto.run(other)!.status !== 'finished'; i++) await new Promise((r) => setTimeout(r, 10));
    (f.auto as unknown as { arm: (r: AutoRun, least?: number) => void }).arm(waiting, 1);
    await f.until('finished');
    assert.ok(first);
  } finally {
    release();
    await f.close();
  }
});

test('a waiting run goes on by itself after the reset', async () => {
  const f = await autoFixture((t) => (t.role === 'tester' ? works : t.role === 'worker' ? good(t) : isPlan(t) ? plan('one') : json({ verdict: 'accept', reason: 'ok' })));
  try {
    const soon = new Date(Date.now() + 1200).toISOString();
    f.state.signedIn['claude-code'] = false;
    f.state.limits = { 'codex:subscription': [{ label: '5h', usedPercent: 100, resetsAt: soon }] };
    f.auto.start(f.chatId, 'x', { installs: false });
    await f.until('waiting');
    await f.until('finished');
  } finally {
    await f.close();
  }
});

test('Jev sees every signed-in account, and its choice is used', async () => {
  const seen: string[][] = [];
  const f = await autoFixture(
    (t) => (t.role === 'tester' ? works : t.role === 'worker' ? good(t) : isPlan(t) ? plan('one') : json({ verdict: 'accept', reason: 'ok' })),
    async ({ questions }) => {
      const options = (questions.agent as { criteria: Record<string, string> }).criteria;
      seen.push(Object.values(options));
const choice = Object.keys(options).find((k) => /Terra/.test(options[k]) && /Account 2/.test(options[k])) || Object.keys(options).find((k) => /Sol/.test(options[k]) && /Account 2/.test(options[k]))!;
      return { answers: { agent: { type: 'choice', choice, confidence: 1, probabilities: { [choice]: 1 } }, thinking: { type: 'choice', choice: 'light', confidence: 1, probabilities: { light: 1 } } }, validation: { ok: true, errors: [] } } as never;
    },
  );
  try {
    f.state.accounts.codex = ['subscription', 'account-0000000a'];
    f.state.models = (runtime) => (runtime === 'codex' ? ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-sol'].map((id) => ({ id, name: id.replace(/-(\w)(\w+)$/, (_m, a: string, b: string) => `-${a.toUpperCase()}${b}`), efforts: ['low', 'high', 'xhigh'] })) : null);
    f.auto.start(f.chatId, 'x', { installs: false });
    await f.until('finished');
    assert.equal(seen[0].length, 6, 'Terra and the newest Sol on two accounts, Opus, and no preference; the costliest and the smallest do not lead');
    assert.ok(f.turns.filter((t) => t.role === 'lead').every((t) => t.route === 'account-0000000a' && t.model === 'gpt-6.1-terra' && t.effort === 'low'));
    assert.equal(seen[1].length, 4, 'the lead does not build: Sol on two accounts, Opus, and no preference');
    assert.equal(f.turns.find((t) => t.role === 'worker')!.model, 'gpt-6.2-sol');
    assert.ok(!seen.at(-1)!.some((d) => /Sol/.test(d)), 'the builder is not offered for the final test, on either account');
    assert.ok(!seen.flat().some((d) => /Astra|GPT-6-Sol/i.test(d)));
    assert.ok(!seen.flat().some((d) => /Main account/.test(d)), 'account names stay in Milo');
  } finally {
    await f.close();
  }
});

test('the lead asks only what truly needs the user', async () => {
  let n = 0;
  const f = await autoFixture((t) => {
    if (t.role !== 'lead') return t.role === 'tester' ? works : good(t);
    if (!isPlan(t) && /The user is not there/.test(t.text)) return plan('one');
    if (isPlan(t)) return json({ ask: ++n === 1 ? { reason: 'unclear', question: 'Which colour?' } : { reason: 'secret', question: 'I need the bank key.' } });
    return json({ verdict: 'accept', reason: 'ok' });
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    await f.until('finished');
    f.auto.say(f.chatId, 'now connect the bank');
    const run = await f.until('needs-you', 'finished');
    assert.equal(run.status, 'needs-you');
    assert.match(run.note, /bank key[\s\S]*Do not write the key in this chat/);
  } finally {
    await f.close();
  }
});

test('an unreadable lead is corrected, then replaced', async () => {
  const first: string[] = [];
  const f = await autoFixture((t) => {
    if (t.role !== 'lead') return t.role === 'tester' ? works : good(t);
    if (!first.length) first.push(t.chatId);
    if (t.chatId === first[0]) return 'I think we should build it.';
    return isPlan(t) ? plan('one') : json({ verdict: 'accept', reason: 'ok' });
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    await f.until('finished');
    assert.equal(f.turns.filter((t) => t.chatId === first[0]).length, 3);
    const second = f.turns.find((t) => t.role === 'lead' && t.chatId !== first[0])!;
    assert.match(second.text, /# Project statement/, 'the new lead gets the whole brief');
  } finally {
    await f.close();
  }
});

test('pause ends the turn, continuing repeats the step, and closing Milo pauses', async () => {
  let hold = true;
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return works;
    if (t.role === 'worker') return hold ? new Promise<string>(() => {}) : good(t);
    return isPlan(t) ? plan('one') : json({ verdict: 'accept', reason: 'ok' });
  });
  const working = async (n: number) => {
    for (let i = 0; f.turns.filter((t) => t.role === 'worker').length < n; i++) {
      assert.ok(i < 1000, 'the worker never started');
      await new Promise((r) => setTimeout(r, 5));
    }
  };
  try {
    f.auto.start(f.chatId, 'x', { installs: true });
    await working(1);
    const worker = f.turns.at(-1)!.chatId;
    assert.equal(f.auto.unattended(worker)?.installs, true);
    assert.equal(f.auto.unattended(f.chatId), null, 'only the agent that works now');
    await f.auto.pause(f.chatId);
    assert.equal(f.run().status, 'paused');
    assert.deepEqual(f.stops, [worker]);
    assert.equal(f.auto.unattended(worker), null);
    f.auto.say(f.chatId, 'Use tabs');
    assert.equal(f.run().status, 'paused', 'a paused run waits for Continue');
    // Only work counts: the clocks stand while it is paused.
    const worked = f.run().clock!.ms;
    assert.deepEqual([f.run().clock!.since, f.run().way!.at(-1)!.clock!.since, f.run().steps.find((s) => s.clock)!.clock!.since], [null, null, null]);
    await new Promise((r) => setTimeout(r, 60));
    f.auto.resume(f.chatId);
    await working(2);
    assert.ok(f.run().clock!.since);
    assert.ok(Date.parse(f.run().clock!.since!) - Date.parse(f.run().startedAt) >= worked + 55, 'the pause is not counted');
    assert.match(f.turns.at(-1)!.text, /was interrupted/);
    f.reopen();
    assert.equal(f.run().status, 'paused');
    assert.match(f.run().note, /Milo was closed/);
    assert.equal(f.run().clock!.since, null);
    hold = false;
    f.auto.resume(f.chatId);
    await f.until('finished');
    assert.ok(f.turns.some((t) => t.role === 'lead' && /Use tabs/.test(t.text)));
  } finally {
    await f.close();
  }
});

test('signed out everywhere: the user is told, and nothing loops', async () => {
  const f = await autoFixture((t) => ({ outcome: 'error', issue: issue('runtime', `odd ${t.model}`) }));
  try {
    f.state.signedIn = { codex: false, 'claude-code': false };
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('needs-you');
    assert.match(run.note, /Not signed in/);
    f.state.signedIn = { codex: true, 'claude-code': true };
    f.auto.resume(f.chatId);
    await f.until('needs-you');
    assert.equal(f.turns.length, 3, 'three leads, then the user');
    assert.throws(() => f.auto.start(f.chatId, 'y', { installs: false }), /already has a project/);
    await f.auto.stop(f.chatId);
    const children = await f.auto.forget(f.chatId);
    assert.equal(children.length, 3);
    assert.equal(f.auto.view(f.chatId).run, null);
  } finally {
    await f.close();
  }
});

test('an agent whose sign-in fails is not offered again, until the user continues', async () => {
  let broken = true;
  const f = await autoFixture((t) => {
    if (broken && t.runtime === 'claude-code') return { outcome: 'error', issue: issue('authentication', 'not logged in') };
    if (broken && f.turns.length > 2) return { outcome: 'error', issue: issue('authentication', 'not logged in') };
    return t.role === 'tester' ? works : t.role === 'worker' ? good(t) : isPlan(t) ? plan('one') : json({ verdict: 'accept', reason: 'ok' });
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('needs-you');
    assert.match(run.note, /Sign in again/);
    for (const r of ['codex', 'claude-code']) assert.ok(f.turns.filter((t) => t.runtime === r).length <= 3);
    assert.ok(f.turns.filter((t) => t.runtime === 'claude-code').length <= 1, 'one failed sign-in is enough');
    broken = false;
    f.auto.resume(f.chatId);
    await f.until('finished');
  } finally {
    await f.close();
  }
});

test('the next agent hears from Milo what the last one did; an agent that comes back hears only what is new', async () => {
  let reviews = 0;
  const picks = ['Codex GPT Big', 'Codex GPT Big', 'Claude Code Haiku'];
  let worked = 0;
  const f = await autoFixture(
    (t) => {
      if (t.role === 'tester') return works;
      if (t.role === 'worker') return ++worked < 3 ? { ...(bad(t) as object), outcome: 'complete', text: `REPORT-${worked}` } : good(t);
      if (isPlan(t)) return plan('one');
      return ++reviews < 3 ? json({ verdict: 'fix', reason: 'It throws.', prompt: `FIX-${reviews}` }) : json({ verdict: 'accept', reason: 'ok' });
    },
    async ({ questions, decisionType }) => {
      const options = (questions.agent as { criteria: Record<string, string> }).criteria;
      const want = decisionType === 'auto-worker' ? picks[worked] : 'Claude Code Opus';
      const choice = Object.keys(options).find((k) => options[k].startsWith(want))!;
      return { answers: { agent: { type: 'choice', choice, confidence: 1, probabilities: { [choice]: 1 } } }, validation: { ok: true, errors: [] } } as never;
    },
  );
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    const [first, second, third] = f.turns.filter((t) => t.role === 'worker');
    assert.doesNotMatch(first.text, /# Handoff/);
    assert.equal(second.chatId, first.chatId, 'the first repair goes on in the same conversation');
    assert.match(second.text, /not finished[\s\S]*boom-/);
    assert.doesNotMatch(second.text, /# Handoff|REPORT-1|Build one\./, 'what it already knows is not sent again');
    assert.equal(third.model, 'haiku', 'after a repair that did not help someone else takes over');
    assert.match(third.text, /FIX-1[\s\S]*# Handoff[\s\S]*Build one\.[\s\S]*Codex GPT Big[\s\S]*REPORT-1[\s\S]*REPORT-2[\s\S]*did not pass[\s\S]*boom-/);
    const back = handoff(run, { ...run.steps[0], attempts: run.steps[0].attempts.slice(0, 2) }, 1, () => 'Agent');
    assert.match(back, /Since your last turn[\s\S]*REPORT-2/);
    assert.doesNotMatch(back, /REPORT-1|Build one\./);
    const long = structuredClone(run.steps[0]);
    for (const a of long.attempts) Object.assign(a, { report: 'r'.repeat(20_000), problem: 'p'.repeat(5000), files: Array.from({ length: 200 }, (_, i) => `src/file-${i}.ts`) });
    assert.ok(handoff(run, long, 0, () => 'Agent').length < 9000, 'short, however much happened');
  } finally {
    await f.close();
  }
});

test('OpenCode does steps only when it is allowed, never leads, and one failing model leaves the others in', async () => {
  for (const openCode of [true, false]) {
    const f = await autoFixture((t) => {
      if (t.role === 'tester') return works;
      if (t.role === 'worker') return t.model === 'free/a' ? { outcome: 'error', issue: issue('unavailable') } : good(t);
      return isPlan(t) ? plan('one') : json({ verdict: 'accept', reason: 'ok' });
    });
    try {
      f.state.signedIn = { codex: true, 'claude-code': false, opencode: true };
      f.state.accounts.opencode = ['subscription'];
      // Codex can lead, but its models are out of the way for the steps.
      f.state.models = (runtime) => (runtime === 'opencode' ? [{ id: 'free/a', name: 'A', efforts: [] }, { id: 'free/b', name: 'B', efforts: [] }] : f.run()?.phase === 'work' && f.run().steps[0].phase !== 'review' && openCode ? [] : null);
      f.auto.start(f.chatId, 'x', { installs: false, openCode });
      const run = await f.until('finished', 'needs-you', 'paused', 'waiting');
      assert.equal(run.status, 'finished', run.note);
      assert.ok(f.turns.filter((t) => t.role === 'lead').every((t) => t.runtime === 'codex'));
      const workers = f.turns.filter((t) => t.role === 'worker').map((t) => `${t.runtime} ${t.model}`);
      if (openCode) assert.equal(workers.at(-1), 'opencode free/b', workers.join());
      else assert.ok(f.turns.every((t) => t.runtime === 'codex'));
    } finally {
      await f.close();
    }
  }
});

test('what a tester could not try is said, but starts no new round', async () => {
  const f = await autoFixture((t) => {
    if (t.role === 'tester') return json({ works: false, summary: 'I had no browser.', issues: [], untested: ['Dragging cards: no browser'] });
    return t.role === 'worker' ? good(t) : isPlan(t) ? plan('one') : json({ verdict: 'accept', reason: 'ok' });
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.equal(f.turns.filter((t) => t.role === 'tester').length, 1);
    assert.deepEqual(run.issues, []);
    assert.match(f.said().at(-1)!, /\*\*Not checked\*\*\n- Dragging cards/);
    assert.doesNotMatch(f.said().at(-1)!, /Known problems/);
  } finally {
    await f.close();
  }
});
