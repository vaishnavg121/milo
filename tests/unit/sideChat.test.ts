// v0.10.4 Side Chat: independent conversation and sessions, read-only enforcement, context modes,
// incremental sync that never loses an undelivered package, concurrency with the main turn.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cliServiceFixture } from '../support/cliServiceFixture';
import { HandoffService } from '../../src/main/handoffService';
import { SideChatService } from '../../src/main/sideChatService';
import { appendToDraft, sideFinding } from '../../src/shared/sideChat';
import type { CodingRuntime } from '../../src/shared/antigravity';

async function setup() {
  const f = await cliServiceFixture();
  const handoffs = new HandoffService(
    f.repo,
    { root: () => 'C:\\work\\demo', git: async () => ({ available: true, repository: true, root: 'C:\\work\\demo', branch: 'main', files: [{ path: 'auth.py', status: 'M' }] }) } as never,
    {
      runtimeOf: (chatId) => (f.repo.setting<string>(`chat.runtime/${chatId}`, 'opencode') as CodingRuntime),
      busy: (chatId) => f.service.busy(chatId),
      unsaved: () => 0,
      destination: async () => ({ blocked: null, contextWindow: null, mode: null }),
      openCodeSession: () => null,
      gitHead: async () => 'abc1234 Start',
    },
  );
  const side = new SideChatService(f.repo, {
    handoffs,
    runtimeOf: (chatId) => f.repo.setting<string>(`chat.runtime/${chatId}`, 'opencode') as CodingRuntime,
    busy: (chatId) => f.service.busy(chatId),
    window: () => null,
  });
  const main = f.repo.createChat('Auth work').id;
  f.repo.saveSetting(`chat.runtime/${main}`, 'codex');
  f.repo.saveSetting(`chat.mode/${main}`, 'work');
  f.repo.addRuntimeMessage(main, 'user', 'Implement token refresh in auth.py. Never log tokens.', { runtime: 'codex' });
  f.repo.addRuntimeMessage(main, 'assistant', 'Added refresh_token() and a retry on 401.', { runtime: 'codex' });
  return { f, side, main };
}

test('a side conversation is its own conversation: own id, runtime, Chat mode only, hidden from the sidebar and search', async () => {
  const { f, side, main } = await setup();
  try {
    const s = side.create(main, 'claude-code');
    assert.notEqual(s.id, main);
    assert.equal(s.parentId, main);
    assert.equal(s.runtime, 'claude-code');
    assert.equal(f.repo.setting(`chat.mode/${s.id}`, ''), 'chat');
    // Even if something writes Work mode, the runtime service treats a side conversation as Chat mode.
    f.repo.saveSetting(`chat.mode/${s.id}`, 'work');
    assert.equal((f.service as any).mode(s.id), 'chat');
    assert.ok(!f.repo.snapshot().chats.some((c) => c.id === s.id), 'not in the sidebar');
    assert.ok(f.repo.snapshot().chats.some((c) => c.id === main));
    assert.ok(!f.repo.search('Side chat').some((r) => r.id === s.id), 'not in search');
    assert.deepEqual(side.list(main).map((x) => x.id), [s.id]);
    assert.throws(() => side.create(s.id, 'codex'), /cannot have its own side/);
    // Same project as the parent, never another one.
    assert.equal(f.repo.chat(s.id).chat.projectId, f.repo.chat(main).chat.projectId);
  } finally {
    await f.close();
  }
});

test('Follow: the first question carries the main conversation; later ones only what is new; an undelivered package is rebuilt, not lost', async () => {
  const { f, side, main } = await setup();
  try {
    const s = side.create(main, 'claude-code');
    const first = await side.prepare(s.id);
    assert.match(first.text!, /^\[Milo Side Chat context: you are a separate advisor/);
    assert.match(first.text!, /Implement token refresh in auth\.py\. Never log tokens\./);
    assert.match(first.text!, /Added refresh_token\(\)/);
    assert.match(first.text!, /## How to answer/);
    assert.doesNotMatch(first.text!, /## How to continue/);
    assert.ok(f.repo.setting(`chat.pendingContext/${s.id}/claude-code`, null), 'queued for the side runtime only');
    assert.equal(f.repo.setting(`chat.pendingContext/${main}/codex`, null), null, 'the main conversation is untouched');
    // Not delivered yet (the turn was refused): preparing again rebuilds the full package.
    const again = await side.prepare(s.id);
    assert.match(again.text!, /^\[Milo Side Chat context/);
    // Delivered: the runtime took it.
    HandoffService.delivered(f.repo, s.id, 'claude-code');
    const none = await side.prepare(s.id);
    assert.equal(none.text, null);
    assert.match(none.summary, /No new messages/);
    // New main activity: only that is sent.
    f.repo.addRuntimeMessage(main, 'user', 'Also add a unit test for expiry.', { runtime: 'codex' });
    const update = await side.prepare(s.id);
    assert.match(update.text!, /^\[Milo Side Chat update/);
    assert.match(update.text!, /Also add a unit test for expiry\./);
    assert.doesNotMatch(update.text!, /Added refresh_token\(\)/, 'old messages are not repeated');
    assert.equal(update.newMessages, 1);
  } finally {
    await f.close();
  }
});

test('Snapshot and Custom are frozen and sent once; Independent sends nothing', async () => {
  const { f, side, main } = await setup();
  try {
    const s = side.create(main, 'codex');
    await side.configure(s.id, { mode: 'snapshot' });
    f.repo.addRuntimeMessage(main, 'user', 'A later message not in the snapshot.', { runtime: 'codex' });
    const snap = await side.prepare(s.id);
    assert.match(snap.text!, /Never log tokens/);
    assert.doesNotMatch(snap.text!, /A later message/);
    HandoffService.delivered(f.repo, s.id, 'codex');
    assert.equal((await side.prepare(s.id)).text, null, 'sent once');
    const first = f.repo.chat(main).messages[0].id;
    await side.configure(s.id, { mode: 'custom', custom: { messageIds: [first], layers: ['history'] } });
    const custom = await side.inspect(s.id);
    assert.match(custom.text!, /Never log tokens/);
    assert.doesNotMatch(custom.text!, /Added refresh_token/);
    await side.configure(s.id, { mode: 'independent' });
    const independent = await side.prepare(s.id);
    assert.equal(independent.text, null);
    assert.equal(f.repo.setting(`chat.pendingContext/${s.id}/codex`, null), null);
  } finally {
    await f.close();
  }
});

test('main and side turns run at the same time on independent native sessions; replies land in their own conversation', async () => {
  const { f, side, main } = await setup();
  try {
    const s = side.create(main, 'claude-code');
    await f.service.send('codex', main, 'ws', 'Keep working on refresh.');
    assert.equal(f.service.busy(main) !== null, true);
    await side.prepare(s.id, 'ws');
    await f.service.send('claude-code', s.id, 'ws', 'Is the retry on 401 safe?');
    const claude = f.claudes.at(-1)!;
    assert.match(claude.sent!, /\[Milo Side Chat context/);
    assert.match(claude.sent!, /Is the retry on 401 safe\?/);
    claude.event({ type: 'text', delta: 'It can loop; cap the retries.' });
    claude.event({ type: 'result', ok: true, error: '', usage: { input: 1, output: 1, contextWindow: null } });
    claude.exit(0, true);
    f.codex.events!.notification('item/agentMessage/delta', { itemId: 'm1', delta: 'Refresh done.', turnId: 'turn-1' });
    f.codex.events!.notification('turn/completed', { turnId: 'turn-1', turn: { status: 'completed' } });
    for (let i = 0; i < 50 && (f.service.busy(s.id) || f.service.busy(main)); i++) await new Promise((r) => setTimeout(r, 10));
    const sideMsgs = f.repo.chat(s.id).messages.map((m) => m.content);
    const mainMsgs = f.repo.chat(main).messages.map((m) => m.content);
    assert.ok(sideMsgs.some((m) => /cap the retries/.test(m)), 'the side reply is in the side conversation');
    assert.ok(!mainMsgs.some((m) => /cap the retries/.test(m)), 'and not in the main one');
    assert.ok(mainMsgs.some((m) => /Refresh done/.test(m)));
    assert.ok(!sideMsgs.some((m) => /Refresh done/.test(m)));
    assert.notEqual(f.repo.runtimeSession(s.id, 'claude-code')?.chatId, main);
  } finally {
    await f.close();
  }
});

test('promote makes it an ordinary conversation; findings are appended to a draft, never replacing it', async () => {
  const { f, side, main } = await setup();
  try {
    const s = side.create(main, 'cursor');
    side.promote(s.id);
    assert.ok(f.repo.snapshot().chats.some((c) => c.id === s.id));
    assert.equal(side.list(main).length, 0);
    const finding = sideFinding('Cap the retries at 3.\nLog the status code, not the token.', 'Claude Code · sonnet');
    assert.equal(finding, '> From Side Chat (Claude Code · sonnet):\n> Cap the retries at 3.\n> Log the status code, not the token.\n');
    assert.equal(appendToDraft('My own draft.  ', finding), `My own draft.\n\n${finding}`);
    assert.equal(appendToDraft('', finding), finding);
  } finally {
    await f.close();
  }
});
