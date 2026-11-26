import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {
  NO_EVENT_NOTICE_MS,
  STOP_CONFIRM_MS,
  idleClock,
  nextTurn,
  noticeText,
  turnNotice,
  type TurnClock,
  type TurnSignal,
} from '../../src/shared/turnLifecycle';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import type { CliDetection, CliRuntimeId } from '../../src/shared/runtimes';

const run = (signals: TurnSignal[], from: TurnClock = idleClock()) => signals.reduce(nextTurn, from);

test('turn lifecycle: every turn reaches exactly one end state', () => {
  const started = run([{ type: 'start', at: 1000 }]);
  assert.equal(started.phase, 'running');
  assert.equal(run([{ type: 'completed' }], started).phase, 'complete');
  assert.equal(run([{ type: 'failed' }], started).phase, 'error');
  // A process exit while running is a crash; after Stop it is the confirmation.
  assert.equal(run([{ type: 'exit' }], started).phase, 'error');
  assert.equal(run([{ type: 'stop', at: 2000 }, { type: 'exit' }], started).phase, 'stopped');
  // "Completed" after Stop still counts as stopped (the user asked to stop).
  assert.equal(run([{ type: 'stop', at: 2000 }, { type: 'completed' }], started).phase, 'stopped');
  assert.equal(run([{ type: 'stop', at: 2000 }, { type: 'interrupted' }], started).phase, 'stopped');
  const timedOut = run([{ type: 'stop', at: 2000 }, { type: 'stop-timeout' }], started);
  assert.equal(timedOut.phase, 'stopped');
  assert.equal(timedOut.unconfirmedStop, true);
});

test('turn lifecycle: signals after the end, and duplicate stops, change nothing', () => {
  const done = run([{ type: 'start', at: 0 }, { type: 'completed' }]);
  for (const signal of [{ type: 'completed' }, { type: 'failed' }, { type: 'exit' }, { type: 'event', at: 5 }, { type: 'stop', at: 5 }, { type: 'stop-timeout' }] as TurnSignal[])
    assert.equal(nextTurn(done, signal), done, signal.type);
  const stopping = run([{ type: 'start', at: 0 }, { type: 'stop', at: 10 }]);
  assert.equal(nextTurn(stopping, { type: 'stop', at: 20 }), stopping, 'second Stop is ignored');
  assert.equal(nextTurn(stopping, { type: 'start', at: 20 }), stopping, 'no new turn while one is live');
  // stop-timeout only applies while stopping.
  const running = run([{ type: 'start', at: 0 }]);
  assert.equal(nextTurn(running, { type: 'stop-timeout' }), running);
  // A new turn after an end starts clean.
  const again = nextTurn(timedOutClock(), { type: 'start', at: 99 });
  assert.deepEqual(again, { phase: 'running', startedAt: 99, lastEventAt: 99, stopRequestedAt: null, unconfirmedStop: false });
});
const timedOutClock = () => run([{ type: 'start', at: 0 }, { type: 'stop', at: 1 }, { type: 'stop-timeout' }]);

test('turn notice: quiet only after the documented timeout, never while an approval waits', () => {
  for (const runtime of ['opencode', 'antigravity', 'codex', 'claude-code'] as const) {
    const limit = NO_EVENT_NOTICE_MS[runtime];
    assert.ok(limit >= 30_000 && limit <= 120_000, `${runtime} timeout is in a sensible range`);
    assert.ok(STOP_CONFIRM_MS[runtime] >= 5_000 && STOP_CONFIRM_MS[runtime] <= 20_000);
    const clock = run([{ type: 'start', at: 0 }, { type: 'event', at: 1_000 }]);
    assert.equal(turnNotice(runtime, clock, 1_000 + limit - 1).kind, 'working');
    assert.equal(turnNotice(runtime, clock, 1_000 + limit).kind, 'quiet');
    assert.equal(turnNotice(runtime, clock, 1_000 + limit, true).kind, 'working', 'approval pending: silence is expected');
    // Any event resets the quiet timer.
    assert.equal(turnNotice(runtime, nextTurn(clock, { type: 'event', at: limit }), 1_000 + limit).kind, 'working');
  }
  const stopping = run([{ type: 'start', at: 0 }, { type: 'stop', at: 1_000 }]);
  assert.deepEqual(turnNotice('codex', stopping, 4_000), { kind: 'stopping', seconds: 3 });
  assert.equal(turnNotice('codex', timedOutClock(), 9e9).kind, 'unconfirmed-stop');
  assert.equal(turnNotice('codex', idleClock(), 9e9).kind, 'none');
  assert.match(noticeText('Codex', { kind: 'quiet', seconds: 75 }), /^No response from Codex yet \(1m 15s/);
  assert.match(noticeText('Claude Code', { kind: 'unconfirmed-stop' }), /did not confirm it stopped/);
});

// ---------- the service: stand-in runtimes, real lifecycle, real database ----------

type FakeClaude = { start: (t: string) => void; stop: () => void; stopped: boolean; event: (e: any) => void; exit: (code: number | null, gotResult: boolean) => void };

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-turns-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const claudes: FakeClaude[] = [];
  let codexClosed: (reason: string) => void = () => {};
  const codex = {
    stopped: false,
    interruptRefused: false,
    events: null as null | { notification: (m: string, p: any) => void },
    start: async () => ({ checked: true, checkedAt: 'now', signedIn: true, method: 'chatgpt', plan: null, error: '' }),
    readAccount: async () => ({ checked: true, checkedAt: 'now', signedIn: true, method: 'chatgpt', plan: null, error: '' }),
    models: async () => [{ id: 'stub', name: 'Stub', efforts: [], defaultEffort: null, verified: true, images: false }],
    rateLimits: async () => [],
    hasThread: () => true,
    startThread: async (_r: string, _m: string, _model: unknown, events: any) => {
      codex.events = events;
      return 'thread-1';
    },
    startTurn: async () => 'turn-1',
    interrupt: async () => {
      if (codex.interruptRefused) throw Error('no such turn');
    },
    close: () => {},
  };
  const service = new CliRuntimeService(
    repo,
    { root: () => root } as never,
    { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
    {
      approvals: { register: async () => ({ config: '{}', release: () => {} }) } as never,
      dataRoot: path.join(root, 'cli'),
      openUrl: async () => {},
      executionOverride: true,
      claudeStatus: async () => ({ checked: true, checkedAt: 'now', signedIn: true, method: 'claude.ai', plan: null, error: '' }),
      makeClaudeTurn: (_exe, _cred, _opts, _cwd, onEvent, onExit) => {
        const turn: FakeClaude = { stopped: false, start: () => {}, stop: () => {}, event: onEvent, exit: onExit };
        claudes.push(turn);
        return turn as never;
      },
      makeCodex: (_exe, _cred, closed) => {
        codexClosed = closed;
        return codex as never;
      },
    },
  );
  // Stand-in detection: no real CLI is started by these tests.
  service.detect = async (runtime: CliRuntimeId) => {
    const detection: CliDetection = { installed: true, path: `C:\\stub\\${runtime}.exe`, version: '0.0.0-stub', error: '', source: 'default', configuredPath: null };
    (service as any).detections.set(runtime, detection);
    return detection;
  };
  const chat = () => {
    const id = randomUUID();
    const at = new Date().toISOString();
    repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, 'turns', null, 0, at, at);
    return id;
  };
  const assistant = (id: string) => repo.chat(id).messages.filter((m) => m.role === 'assistant');
  return {
    service, repo, claudes, codex, chat, assistant,
    crashCodex: (reason: string) => codexClosed(reason),
    close: async () => {
      service.close();
      repo.close();
      await rm(root, { recursive: true, force: true }).catch(() => {});
    },
  };
}

test('service: a completed turn is saved once, however many end signals arrive', async () => {
  const f = await fixture();
  try {
    const id = f.chat();
    const s = await f.service.send('claude-code', id, undefined, 'Hi');
    assert.equal(s.turn, 'running');
    assert.equal(s.notice.kind, 'working');
    const turn = f.claudes[0];
    turn.event({ type: 'text', delta: 'Hello' });
    turn.event({ type: 'result', ok: true, error: '', usage: { input: 1, output: 1, contextWindow: 100 } });
    turn.exit(0, true);
    turn.exit(0, true);
    const after = await f.service.state('claude-code', id);
    assert.equal(after.turn, 'complete');
    assert.equal(after.notice.kind, 'none');
    assert.deepEqual(f.assistant(id).map((m) => m.content), ['Hello']);
  } finally {
    await f.close();
  }
});

test('service: a crash or exit without a result always ends the turn with a classified error', async () => {
  const f = await fixture();
  try {
    const id = f.chat();
    await f.service.send('claude-code', id, undefined, 'Hi');
    f.claudes[0].event({ type: 'text', delta: 'partial' });
    f.claudes[0].exit(3, false);
    const s = await f.service.state('claude-code', id);
    assert.equal(s.turn, 'error');
    assert.equal(s.issue?.kind, 'runtime');
    assert.match(s.issue!.message, /exited with code 3/);
    assert.equal(f.assistant(id)[0].state, 'error');

    // Codex: the app-server process ending mid-turn.
    const c = f.chat();
    await f.service.send('codex', c, undefined, 'Hi');
    f.codex.events!.notification('item/agentMessage/delta', { itemId: 'i', delta: 'half', turnId: 'turn-1' });
    f.crashCodex('The Codex process ended.');
    const cs = await f.service.state('codex', c);
    assert.equal(cs.turn, 'error');
    assert.equal(cs.issue?.title, 'Codex stopped unexpectedly');
    assert.deepEqual(f.assistant(c).map((m) => [m.content, m.state]), [['half\n\n_Codex stopped unexpectedly: The Codex process ended. Your conversation is saved; send again to continue._', 'error']]);
  } finally {
    await f.close();
  }
});

test('service: Stop ends the turn only when confirmed, or after the timeout with an honest note', async () => {
  const f = await fixture();
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    // Confirmed: the process exits after Stop.
    const a = f.chat();
    await f.service.send('claude-code', a, undefined, 'Hi');
    await f.service.stop(a);
    assert.equal((await f.service.state('claude-code', a)).turn, 'stopping');
    await f.service.stop(a); // A second click does nothing.
    f.claudes[0].exit(null, false);
    assert.equal((await f.service.state('claude-code', a)).turn, 'stopped');
    assert.match(f.assistant(a)[0].content, /_Stopped by you\._$/);

    // Not confirmed: nothing arrives for STOP_CONFIRM_MS.
    const b = f.chat();
    await f.service.send('claude-code', b, undefined, 'Hi');
    await f.service.stop(b);
    mock.timers.tick(STOP_CONFIRM_MS['claude-code'] - 1);
    assert.equal((await f.service.state('claude-code', b)).turn, 'stopping');
    mock.timers.tick(1);
    const s = await f.service.state('claude-code', b);
    assert.equal(s.turn, 'stopped');
    assert.equal(s.notice.kind, 'unconfirmed-stop');
    assert.match(f.assistant(b)[0].content, /did not confirm it stopped/);
    // Late output and a late exit are ignored: nothing changes, nothing is saved twice.
    f.claudes[1].event({ type: 'text', delta: 'late' });
    f.claudes[1].exit(0, true);
    assert.equal((await f.service.state('claude-code', b)).text, '');
    assert.equal(f.assistant(b).length, 1);

    // Codex refusing the interrupt: the turn ends at once, labelled as unconfirmed; later events for that turn are ignored.
    const c = f.chat();
    await f.service.send('codex', c, undefined, 'Hi');
    f.codex.interruptRefused = true;
    await f.service.stop(c);
    const cs = await f.service.state('codex', c);
    assert.equal(cs.turn, 'stopped');
    assert.equal(cs.clock.unconfirmedStop, true);
    f.codex.events!.notification('turn/completed', { turnId: 'turn-1', turn: { status: 'completed' } });
    assert.equal(f.assistant(c).length, 1);
  } finally {
    mock.timers.reset();
    await f.close();
  }
});
