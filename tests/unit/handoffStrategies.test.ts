import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HEADROOM, HandoffService, UNKNOWN_WINDOW_BUDGET, handoffBudget } from '../../src/main/handoffService';
import { HANDOFF_MARKER } from '../../src/shared/handoff';
import type { CodingRuntime } from '../../src/shared/antigravity';
import { cliServiceFixture } from '../support/cliServiceFixture';

/** Real CLI and handoff services on one database, STUB runtimes; the destination window is configurable. */
async function setup(window: { tokens: number | null } = { tokens: null }) {
  const f = await cliServiceFixture();
  const handoffs = new HandoffService(
    f.repo,
    { root: () => 'C:\\work\\demo', git: async () => ({ available: true, repository: true, root: 'C:\\work\\demo', branch: 'main', files: [{ path: 'app.py', status: 'M' }] }) } as never,
    {
      runtimeOf: (chatId) => f.repo.chat(chatId).runtime as CodingRuntime,
      busy: (chatId) => f.service.busy(chatId),
      unsaved: () => 0,
      destination: async () => ({ blocked: null, contextWindow: window.tokens, windowSource: 'reported by Claude Code for test-model', mode: null }),
      openCodeSession: () => null,
      gitHead: async () => 'abc1234 Start',
    },
  );
  const chat = (messages: [string, string][]) => {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    for (const [role, text] of messages) f.repo.addRuntimeMessage(id, role as 'user' | 'assistant', text, { runtime: 'codex' });
    return id;
  };
  return { f, handoffs, chat, window };
}

const long = (n: number, words = 40): [string, string][] =>
  Array.from({ length: n }, (_, i) => [
    [`user`, `Step ${i}: ${'detail '.repeat(words)}`],
    [`assistant`, `Done step ${i}. ${'output '.repeat(words * 2)}`],
  ] as [string, string][]).flat();

test('budget: from the destination’s real window with headroom; unknown windows are labelled and conservative', () => {
  const s = { smart: 16_000, unknown: UNKNOWN_WINDOW_BUDGET, headroom: DEFAULT_HEADROOM };
  const big = handoffBudget('maximum', 200_000, 'reported by Codex for gpt-x', s);
  assert.equal(big.tokens, 130_000);
  assert.equal(big.contextWindow, 200_000);
  assert.match(big.source, /reported by Codex/);
  const unknown = handoffBudget('maximum', null, '', s);
  assert.equal(unknown.tokens, UNKNOWN_WINDOW_BUDGET);
  assert.match(unknown.source, /has not reported its context window/);
  assert.equal(handoffBudget('smart', 200_000, '', s).tokens, 16_000, 'Smart stays compact');
  assert.equal(handoffBudget('smart', 10_000, '', s).tokens, 6_500, 'never above the usable window');
  assert.equal(handoffBudget('custom', 50_000, '', { ...s, custom: 900_000 }).tokens, 32_500, 'Custom is capped at the usable window');
  assert.equal(handoffBudget('maximum', 2_000, '', s).tokens, 2_000, 'a floor so instructions can always be shown');
});

test('Maximum: a conversation that fits is sent whole and verbatim, nothing summarized', async () => {
  const { f, handoffs, chat } = await setup({ tokens: 200_000 });
  try {
    const id = chat([['user', 'Build a CSV importer. Never drop rows silently.'], ['assistant', 'Created importer.py. 4 passed.'], ['user', 'Actually, use UTF-8 with BOM detection instead.'], ['assistant', 'Updated importer.py; 5 passed.']]);
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.equal(p.strategy, 'maximum');
    assert.equal(p.checkpoint.recent.length, 4);
    assert.ok(p.checkpoint.recent.every((m) => m.form === 'verbatim'));
    assert.deepEqual(p.checkpoint.compression, { verbatim: 4, shortened: 0, listed: 0, omitted: 0, duplicates: 0 });
    assert.equal(p.omitted.length, 0, 'nothing left out');
    assert.match(p.text, /Latest request \(newer instructions win/);
    assert.match(p.text, /Actually, use UTF-8 with BOM detection instead\./);
    assert.ok(p.checkpoint.constraints.includes('Never drop rows silently.'));
    assert.ok(p.checkpoint.evidence.some((e) => /5 passed/.test(e.text)), 'reported results are kept as evidence');
    assert.match(p.text, /claims, not re-verified by Milo/);
  } finally {
    await f.close();
  }
});

test('Maximum on a smaller window: newest messages stay original, older ones are shortened visibly, early instructions survive', async () => {
  const { f, handoffs, chat } = await setup({ tokens: 12_000 });
  try {
    const id = chat([['user', 'Build a parser. Never use regular expressions for parsing.'], ...long(60)]);
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.equal(p.budget.tokens, Math.floor(12_000 * (1 - DEFAULT_HEADROOM)));
    assert.ok(p.estimate.tokens <= p.budget.tokens, `${p.estimate.tokens} ≤ ${p.budget.tokens}`);
    assert.ok(p.checkpoint.constraints.includes('Never use regular expressions for parsing.'));
    assert.equal(p.checkpoint.recent.at(-1)!.form, 'verbatim', 'the newest message is original');
    assert.ok(p.checkpoint.recent.at(-1)!.text.startsWith('Done step 59.'));
    assert.ok(p.checkpoint.compression.shortened > 0, 'older ones are shortened, not dropped first');
    const firstShort = p.checkpoint.recent.findIndex((m) => m.form === 'shortened');
    const lastShort = p.checkpoint.recent.map((m) => m.form).lastIndexOf('shortened');
    assert.ok(p.checkpoint.recent.slice(lastShort + 1).every((m) => m.form === 'verbatim'), 'shortening only applies to the older part');
    assert.ok(firstShort >= 0);
    assert.match(p.text, /· shortened\]/);
    assert.ok(p.omitted.some((o) => /shortened/.test(o)));
    assert.ok(p.omitted.some((o) => /earlier message\(s\) are not sent in full/.test(o)), 'what did not fit is counted');
    const c = p.checkpoint.compression;
    assert.equal(c.verbatim + c.shortened + c.listed + c.omitted >= 100, true, 'every message is accounted for');
  } finally {
    await f.close();
  }
});

test('Maximum: a very long message goes whole when it fits, and is cut with an explicit marker when it does not', async () => {
  const { f, handoffs, chat, window } = await setup({ tokens: 400_000 });
  try {
    const id = chat([['user', 'Analyse this log.'], ['assistant', `Line\n${'x'.repeat(50_000)}`]]);
    assert.ok((await handoffs.prepare(id, undefined, 'claude-code')).text.includes('x'.repeat(50_000)));
    window.tokens = 18_000;
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.match(p.text, /more characters not included; the full text stays in Milo/);
  } finally {
    await f.close();
  }
});

test('Smart: duplicates sent once, repeated log lines collapsed, your words verbatim, replies shortened to results', async () => {
  const { f, handoffs, chat } = await setup({ tokens: 200_000 });
  try {
    const log = Array.from({ length: 30 }, () => 'WARN retrying connection').join('\n');
    const id = chat([
      ['user', 'Fix the flaky upload test. Do not change the public API.'],
      ['assistant', `Investigated.\n\n${log}\nerror: timeout after 30s`],
      ['user', 'Try again.'],
      ['user', 'Try again.'],
      ['assistant', `Second attempt.\n\nDetails ${'blah '.repeat(300)}\n12 passed, 1 failed`],
      ['assistant', 'Fixed the retry; 13 passed.'],
    ]);
    const p = await handoffs.prepare(id, undefined, 'claude-code', { strategy: 'smart' });
    assert.equal(p.checkpoint.compression.duplicates, 1);
    assert.ok(p.omitted.some((o) => /repeated message/.test(o)));
    assert.ok(p.checkpoint.recent.find((m) => m.role === 'user')!.form === 'verbatim');
    assert.equal(p.checkpoint.recent.at(-1)!.form, 'verbatim', 'the latest reply stays original');
    const second = p.checkpoint.recent.find((m) => m.text.startsWith('Second attempt'))!;
    assert.equal(second.form, 'shortened');
    assert.match(second.text, /12 passed, 1 failed/, 'results survive shortening');
    assert.ok(!second.text.includes('blah blah'));
    assert.ok(p.checkpoint.constraints.includes('Do not change the public API.'));
  } finally {
    await f.close();
  }
});

test('Maximum collapses repeated log lines and says so', async () => {
  const { f, handoffs, chat } = await setup({ tokens: 200_000 });
  try {
    const id = chat([['user', 'Run it.'], ['assistant', Array.from({ length: 50 }, () => 'polling…').join('\n')]]);
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.match(p.text, /previous line repeated 49 more times/);
    assert.ok(p.omitted.some((o) => /49 repeated log line/.test(o)));
  } finally {
    await f.close();
  }
});

test('Incremental: suggested when the destination has a synchronized session; only what it has not seen', async () => {
  const { f, handoffs, chat } = await setup({ tokens: 200_000 });
  try {
    const id = chat([['user', 'Old request one.'], ['assistant', 'Old answer one.']]);
    // Claude Code worked on this conversation before; its session saw everything so far.
    f.repo.saveRuntimeSession({ chatId: id, runtime: 'claude-code', route: 'subscription', nativeId: 'claude-session-1', workspaceId: null, directory: null, model: null, effort: null, syncedAt: null } as never);
    await new Promise((r) => setTimeout(r, 5));
    f.repo.markRuntimeSynced(id, 'claude-code');
    await new Promise((r) => setTimeout(r, 5));
    f.repo.addRuntimeMessage(id, 'user', 'New request since then.', { runtime: 'codex' });
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.equal(p.suggested, 'incremental');
    assert.equal(p.strategy, 'incremental');
    assert.equal(p.incremental, true);
    assert.deepEqual(p.checkpoint.recent.map((m) => m.text), ['New request since then.']);
    assert.equal(p.checkpoint.destination.resumeNativeSessionId, 'claude-session-1');
    assert.ok(p.omitted.some((o) => /already in Claude Code’s own session/.test(o)));
    // The user can override: Maximum without sync sends the whole conversation again.
    const custom = await handoffs.prepare(id, undefined, 'claude-code', { strategy: 'custom', layers: ['objective', 'history'] });
    assert.equal(custom.checkpoint.recent.length, 3);
  } finally {
    await f.close();
  }
});

test('Incremental without an earlier session falls back to the whole conversation and says so', async () => {
  const { f, handoffs, chat } = await setup();
  try {
    const id = chat([['user', 'Do the thing.'], ['assistant', 'Did it.']]);
    const p = await handoffs.prepare(id, undefined, 'cursor', { strategy: 'incremental' });
    assert.equal(p.checkpoint.recent.length, 2);
    assert.ok(p.checkpoint.warnings.some((w) => /no earlier session/.test(w)));
  } finally {
    await f.close();
  }
});

test('Custom: only picked messages and layers; excluded instructions warn; nothing excluded sneaks in', async () => {
  const { f, handoffs, chat } = await setup({ tokens: 200_000 });
  try {
    const id = chat([['user', 'Write a CLI. Never print secrets.'], ['assistant', 'Wrote cli.py. 2 passed.'], ['user', 'Add a --json flag.'], ['assistant', 'Added it.']]);
    const ids = f.repo.chat(id).messages.map((m) => m.id);
    const p = await handoffs.prepare(id, undefined, 'claude-code', { strategy: 'custom', layers: ['history', 'project'], messageIds: [ids[2], ids[3]], note: 'Focus on the JSON output only.' });
    assert.deepEqual(p.checkpoint.recent.map((m) => m.text), ['Add a --json flag.', 'Added it.']);
    assert.deepEqual(p.checkpoint.constraints, ['Focus on the JSON output only.'], 'layer A off: only the note you typed');
    assert.ok(!p.text.includes('Never print secrets.'), 'excluded material is not included');
    assert.ok(p.checkpoint.warnings.some((w) => /left out contain your instructions/.test(w)));
    assert.ok(p.checkpoint.warnings.some((w) => /left out the objective/.test(w)));
    assert.ok(p.omitted.some((o) => /did not pick/.test(o)));
    assert.ok(p.omitted.some((o) => /E · Evidence/.test(o)));
    assert.equal(p.checkpoint.evidence.length, 0);
    // The excluded message must not come back as the "latest request" either (found in the live run).
    const lastOut = await handoffs.prepare(id, undefined, 'claude-code', { strategy: 'custom', messageIds: [ids[0], ids[1]] });
    assert.ok(!lastOut.text.includes('Add a --json flag.'), 'an excluded latest request is not sent');
    assert.equal(lastOut.checkpoint.objective.latest, null);
    const withNote = await handoffs.prepare(id, undefined, 'claude-code', { strategy: 'custom', note: 'Focus on the JSON output only.' });
    assert.ok(withNote.checkpoint.constraints.includes('Focus on the JSON output only.'));
  } finally {
    await f.close();
  }
});

test('Critical instructions are never cut to fit: an over-budget package warns instead', async () => {
  const { f, handoffs, chat } = await setup({ tokens: 3000 });
  try {
    const rules = Array.from({ length: 60 }, (_, i) => `Rule ${i}: you must never touch module ${i} without asking first.`).join('\n');
    const id = chat([['user', rules], ['assistant', 'Understood.']]);
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.ok(p.checkpoint.constraints.length >= 60);
    assert.ok(p.checkpoint.warnings.some((w) => /exceed the .*budget\. Nothing essential was cut/.test(w)));
  } finally {
    await f.close();
  }
});

test('Secrets are removed in every strategy', async () => {
  const { f, handoffs, chat } = await setup({ tokens: 200_000 });
  try {
    const id = chat([['user', 'Deploy with token ghp_abcdefghijklmnopqrstuvwxyz0123456789 please.'], ['assistant', 'Using sk-abcdefghijklmnopqrstuvwx1234 now.']]);
    for (const strategy of ['maximum', 'smart', 'incremental', 'custom'] as const) {
      const p = await handoffs.prepare(id, undefined, 'claude-code', { strategy });
      assert.ok(!/ghp_abcdefghijklmnopqrstuvwxyz0123456789|sk-abcdefghijklmnopqrstuvwx1234/.test(p.text), strategy);
    }
  } finally {
    await f.close();
  }
});

test('Delivery: a turn the runtime refused keeps the context queued and the sync marker unchanged; accepted turns deliver once', async () => {
  const { f, handoffs } = await setup();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    (f.service as any).root = () => ({ root: 'C:\\work\\demo', workspaceId: 'ws' });
    await f.service.send('codex', id, 'ws', 'Start the work.');
    f.codex.events!.notification('item/agentMessage/delta', { itemId: 'm1', delta: 'Started.', turnId: 'turn-1' });
    f.codex.events!.notification('turn/completed', { turnId: 'turn-1', turn: { status: 'completed' } });
    const p = await handoffs.prepare(id, 'ws', 'claude-code');
    await handoffs.approve(p.id, p.text);

    // 1. Claude Code refuses the first turn before doing anything (e.g. an authentication error).
    await f.service.send('claude-code', id, 'ws', 'Continue.');
    assert.ok(f.claudes[0].sent!.includes(HANDOFF_MARKER));
    f.claudes[0].event({ type: 'result', ok: false, error: 'Invalid API key', usage: { input: null, output: null, contextWindow: null } });
    f.claudes[0].exit(1, false);
    await new Promise((r) => setTimeout(r, 20));
    assert.notEqual(f.repo.setting(`chat.pendingContext/${id}/claude-code`, null), null, 'still queued: not accepted');
    assert.equal(f.repo.runtimeSession(id, 'claude-code')?.syncedAt ?? null, null, 'the sync marker did not advance');

    // 2. The next message carries the same context once; this time the turn is accepted.
    await f.service.send('claude-code', id, 'ws', 'Continue, please.');
    const second = f.claudes.at(-1)!;
    assert.ok(second.sent!.includes(HANDOFF_MARKER), 'the context rides again because it was never accepted');
    second.event({ type: 'text', delta: 'Continuing.' });
    second.event({ type: 'result', ok: true, error: '', usage: { input: 1, output: 1, contextWindow: 200_000 } });
    second.exit(0, true);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(f.repo.setting(`chat.pendingContext/${id}/claude-code`, null), null, 'delivered');
    assert.ok(f.repo.runtimeSession(id, 'claude-code')?.syncedAt, 'synchronized after acceptance');
    // The reported window is remembered for the next handoff budget.
    assert.equal(f.service.contextWindow(id, 'claude-code')?.tokens, 200_000);

    // 3. No duplicate injection afterwards.
    await f.service.send('claude-code', id, 'ws', 'Thanks.');
    assert.equal(f.claudes.at(-1)!.sent, 'Thanks.');
  } finally {
    await f.close();
  }
});

test('Queued context survives a restart (it is stored, not held in memory)', async () => {
  const { f, handoffs, chat } = await setup();
  try {
    const id = chat([['user', 'Task.'], ['assistant', 'Done.']]);
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    await handoffs.approve(p.id, p.text);
    assert.ok(HandoffService.consume(f.repo, id, 'claude-code'), 'a fresh reader finds it');
    assert.equal(f.repo.chat(id).runtime, 'claude-code');
  } finally {
    await f.close();
  }
});

test('Active execution: switching is blocked with a choice while a turn runs; pending permissions never move', async () => {
  const { f, handoffs } = await setup();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    (f.service as any).root = () => ({ root: 'C:\\work\\demo', workspaceId: 'ws' });
    await f.service.send('codex', id, 'ws', 'Long task.');
    const p = await handoffs.prepare(id, 'ws', 'claude-code');
    assert.match(String(p.blocked), /still working/);
    assert.equal(p.busy, p.blocked, 'the panel can offer Stop and switch / Switch when finished');
    await assert.rejects(handoffs.approve(p.id, p.text), /expired/, 'a blocked preview cannot be approved');
  } finally {
    await f.close();
  }
});
