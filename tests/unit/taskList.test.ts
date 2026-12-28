import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTaskToolUpdate,
  normalizePlanSteps,
  normalizeToolEvent,
  parsePlanSteps,
  rebindTaskId,
  settlePlanSteps,
} from '../../src/shared/agentEvents';
import { actionsToTaskSteps, deriveTaskList, formatElapsed, isMetaTaskTool, replySteps } from '../../src/shared/agentSteps';
import { normalizeMessages } from '../../src/main/agentService';
import { cliServiceFixture } from '../support/cliServiceFixture';

test('normalizePlanSteps handles Codex, Claude Code, OpenCode, and Cursor shapes', () => {
  assert.deepEqual(
    normalizePlanSteps([
      { step: 'Read files', status: 'completed' },
      { step: 'Edit code', status: 'inProgress' },
      { step: 'Run tests', status: 'pending' },
    ]),
    [
      { text: 'Read files', status: 'completed' },
      { text: 'Edit code', status: 'in_progress' },
      { text: 'Run tests', status: 'pending' },
    ],
  );
  assert.deepEqual(
    normalizePlanSteps([
      { id: 'a', content: 'Inspect', status: 'completed', activeForm: 'Inspecting' },
      { id: 'b', content: 'Fix bug', status: 'in_progress', activeForm: 'Fixing bug' },
      { id: 'c', content: 'Old task', status: 'cancelled' },
      { id: 'd', content: 'Removed', status: 'deleted' },
    ]),
    [
      { id: 'a', text: 'Inspect', status: 'completed' },
      { id: 'b', text: 'Fix bug', status: 'in_progress', activeText: 'Fixing bug' },
      { id: 'c', text: 'Old task', status: 'skipped' },
    ],
  );
  assert.deepEqual(parsePlanSteps('completed: one\nfailed: two\nskipped: three\nstopped: four'), [
    { text: 'one', status: 'completed' },
    { text: 'two', status: 'failed' },
    { text: 'three', status: 'skipped' },
    { text: 'four', status: 'stopped' },
  ]);
});

test('Claude TaskCreate/TaskUpdate adds, renames, rebinds IDs, and deletes tasks in place', () => {
  let tasks = applyTaskToolUpdate([], 'TaskCreate', { subject: 'Read docs', activeForm: 'Reading docs' }, 'tmp-1')!.steps;
  tasks = rebindTaskId(tasks, 'tmp-1', 'Task #1 created successfully: Read docs');
  tasks = applyTaskToolUpdate(tasks, 'TaskCreate', { subject: 'Write code' }, 'tmp-2')!.steps;
  tasks = rebindTaskId(tasks, 'tmp-2', 'Task #2 created successfully: Write code');
  tasks = applyTaskToolUpdate(tasks, 'TaskCreate', { subject: 'Unused' }, 'tmp-3')!.steps;
  tasks = rebindTaskId(tasks, 'tmp-3', 'Task #3 created successfully: Unused');
  tasks = applyTaskToolUpdate(tasks, 'TaskUpdate', { taskId: '1', status: 'completed' }, 'tmp-4')!.steps;
  tasks = applyTaskToolUpdate(tasks, 'TaskUpdate', { taskId: '2', status: 'in_progress', subject: 'Implement checklist', activeForm: 'Implementing checklist' }, 'tmp-5')!.steps;
  tasks = applyTaskToolUpdate(tasks, 'TaskUpdate', { taskId: '3', status: 'deleted' }, 'tmp-6')!.steps;

  assert.deepEqual(tasks, [
    { id: '1', text: 'Read docs', status: 'completed' },
    { id: '2', text: 'Implement checklist', status: 'in_progress', activeText: 'Implementing checklist' },
  ]);
});

test('settlePlanSteps stops spinning honestly without inventing completion', () => {
  const running = [
    { text: 'Read', status: 'completed' as const },
    { text: 'Build', status: 'in_progress' as const },
    { text: 'Test', status: 'pending' as const },
  ];
  assert.deepEqual(settlePlanSteps(running, 'stopped').map((s) => s.status), ['completed', 'stopped', 'pending']);
  assert.deepEqual(settlePlanSteps(running, 'failed').map((s) => s.status), ['completed', 'failed', 'pending']);
  assert.deepEqual(settlePlanSteps(running, 'complete').map((s) => s.status), ['completed', 'pending', 'pending']);
});

test('deriveTaskList hides quick replies and 1-step plans, groups no-plan actions, and formats elapsed time', () => {
  assert.equal(deriveTaskList([], { live: true }), null);
  assert.equal(deriveTaskList([{ id: 'plan', kind: 'plan', steps: [{ text: 'Only one', status: 'in_progress' }] }], { live: true }), null);
  assert.equal(deriveTaskList([{ id: 'c1', kind: 'command', command: 'npm test', status: 'completed' }], { live: true }), null);
  assert.equal(isMetaTaskTool({ kind: 'tool', title: 'TodoWrite: update' }), true);
  assert.equal(isMetaTaskTool({ kind: 'tool', title: 'TaskUpdate: 1' }), true);
  assert.equal(isMetaTaskTool({ kind: 'tool', title: 'todowrite' }), true);

  const actions = actionsToTaskSteps(
    [
      { id: 'r1', kind: 'command', command: 'cat a.ts', status: 'completed' },
      { id: 'r2', kind: 'command', command: 'cat b.ts', status: 'completed' },
      { id: 'r3', kind: 'command', command: 'cat c.ts', status: 'completed' },
      { id: 'r4', kind: 'command', command: 'cat d.ts', status: 'completed' },
      { id: 't1', kind: 'command', command: 'npm test', status: 'running' },
    ],
    true,
  );
  assert.deepEqual(actions.map((a) => [a.text, a.status]), [
    ['Reads 4 files', 'completed'],
    ['Runs the tests', 'in_progress'],
  ]);

  const derived = deriveTaskList(
    [
      { id: 'r1', kind: 'command', command: 'cat a.ts', status: 'completed' },
      { id: 'r2', kind: 'command', command: 'cat b.ts', status: 'completed' },
      { id: 't1', kind: 'command', command: 'npm test', status: 'running' },
    ],
    { live: true, startedAt: 1000, now: 66_000 },
  )!;
  assert.equal(derived.source, 'actions');
  assert.equal(derived.done, 1);
  assert.equal(derived.total, 2);
  assert.equal(derived.current, 'Runs the tests');
  assert.equal(derived.elapsedMs, 65_000);
  assert.equal(formatElapsed(derived.elapsedMs!), '1:05');
  assert.equal(formatElapsed(3_725_000), '1:02:05');

  // Finished legacy message without endedAt must not compute a fake running elapsed time.
  const legacy = deriveTaskList(
    [{ id: 'plan', kind: 'plan', steps: [{ text: 'A', status: 'completed' }, { text: 'B', status: 'completed' }] }],
    { live: false, startedAt: 1000, now: 999_999 },
  )!;
  assert.equal(legacy.elapsedMs, null);
});

test('Claude Code TaskCreate/TaskUpdate updates plan in place and settles on stop and failure', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'claude-code');
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    (f.service as any).root = () => ({ root: 'C:\\w', workspaceId: 'ws' });
    await f.service.send('claude-code', id, 'ws', 'Plan it.');
    const turn = f.claudes[0];
    turn.event({ type: 'tool', id: 'tc1', name: 'TaskCreate', input: { subject: 'Read repo' } });
    turn.event({ type: 'toolResult', id: 'tc1', text: 'Task #1 created successfully', isError: false });
    turn.event({ type: 'tool', id: 'tc2', name: 'TaskCreate', input: { subject: 'Write patch' } });
    turn.event({ type: 'toolResult', id: 'tc2', text: 'Task #2 created successfully', isError: false });
    turn.event({ type: 'tool', id: 'tu1', name: 'TaskUpdate', input: { taskId: '1', status: 'completed' } });
    turn.event({ type: 'tool', id: 'tu2', name: 'TaskUpdate', input: { taskId: '2', status: 'in_progress', subject: 'Write live checklist' } });

    const liveState = await f.service.state('claude-code', id);
    const plan = liveState.activity.filter((a) => a.kind === 'plan');
    assert.equal(plan.length, 1, 'updates in place without duplicates');
    assert.deepEqual(plan[0].steps, [
      { id: '1', text: 'Read repo', status: 'completed' },
      { id: '2', text: 'Write live checklist', status: 'in_progress' },
    ]);
    assert.equal(typeof plan[0].startedAt, 'number');

    // No noisy duplicate meta tool rows.
    assert.equal(liveState.activity.some((a) => /TaskCreate|TaskUpdate/.test(a.title)), false);

    // live() exposes the same tasks for Team cards / Milo mode.
    const liveInfo = f.service.live(id)!;
    assert.equal(liveInfo.taskSource, 'plan');
    assert.equal(liveInfo.tasks?.length, 2);

    // Simulate failure: in_progress becomes failed and endedAt is saved.
    turn.event({ type: 'result', ok: false, text: '', error: 'boom', usage: { input: 10, output: 5, context: 10, contextWindow: 1000 } });
    turn.exit(1, true);
    const saved = f.repo.chat(id).messages.at(-1)!;
    const savedPlan = (saved.toolEvents as any[]).find((t) => t.kind === 'plan');
    assert.ok(savedPlan, 'plan event is saved with the message');
    assert.deepEqual(savedPlan.steps.map((s: any) => s.status), ['completed', 'failed']);
    assert.equal(typeof savedPlan.startedAt, 'number');
    assert.equal(typeof savedPlan.endedAt, 'number');

    // Reloading normalized event keeps timestamps and settled status (restart simulation).
    const reloaded = normalizeToolEvent(savedPlan, 'claude-code');
    assert.equal(reloaded.startedAt, savedPlan.startedAt);
    assert.equal(reloaded.endedAt, savedPlan.endedAt);
    assert.deepEqual(reloaded.steps?.map((s) => s.status), ['completed', 'failed']);
  } finally {
    await f.close();
  }
});

test('two concurrent conversations keep independent live task lists and settle stopped turns honestly', async () => {
  const f = await cliServiceFixture();
  try {
    const a = f.chat();
    const b = f.chat();
    for (const id of [a, b]) {
      f.repo.saveSetting(`chat.runtime/${id}`, 'claude-code');
      f.repo.saveSetting(`chat.mode/${id}`, 'work');
    }
    (f.service as any).root = () => ({ root: 'C:\\w', workspaceId: 'ws' });
    await f.service.send('claude-code', a, 'ws', 'Task A');
    await f.service.send('claude-code', b, 'ws', 'Task B');
    f.claudes[0].event({ type: 'tool', id: 'p1', name: 'TodoWrite', input: { todos: [{ content: 'Alpha 1', status: 'completed' }, { content: 'Alpha 2', status: 'in_progress' }] } });
    f.claudes[1].event({ type: 'tool', id: 'p2', name: 'TodoWrite', input: { todos: [{ content: 'Beta 1', status: 'in_progress' }, { content: 'Beta 2', status: 'pending' }] } });

    assert.deepEqual(f.service.live(a)?.tasks?.map((t) => t.text), ['Alpha 1', 'Alpha 2']);
    assert.deepEqual(f.service.live(b)?.tasks?.map((t) => t.text), ['Beta 1', 'Beta 2']);

    await f.service.stop(a, 'Stopped by user.');
    f.claudes[0].exit(null, false);
    const savedA = f.repo.chat(a).messages.at(-1)!;
    const planA = (savedA.toolEvents as any[]).find((t) => t.kind === 'plan');
    assert.deepEqual(planA.steps.map((s: any) => s.status), ['completed', 'stopped']);
    assert.deepEqual(f.service.live(b)?.tasks?.map((t) => t.status), ['in_progress', 'pending'], 'stopping A never affects B');
  } finally {
    await f.close();
  }
});

test('Codex turn/plan/updated updates in place without duplicates', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    f.repo.saveSetting(`chat.mode/${id}`, 'chat');
    (f.service as any).root = () => ({ root: 'C:\\w', workspaceId: 'ws' });
    await f.service.send('codex', id, 'ws', 'Plan');
    f.codex.events!.notification('turn/plan/updated', { threadId: 'thread-1', turnId: 'turn-1', plan: [{ step: 'One', status: 'completed' }, { step: 'Two', status: 'inProgress' }, { step: 'Three', status: 'pending' }] });
    f.codex.events!.notification('turn/plan/updated', { threadId: 'thread-1', turnId: 'turn-1', plan: [{ step: 'One', status: 'completed' }, { step: 'Two renamed', status: 'completed' }] });
    const state = await f.service.state('codex', id);
    const plans = state.activity.filter((a) => a.kind === 'plan');
    assert.equal(plans.length, 1);
    assert.deepEqual(plans[0].steps, [{ text: 'One', status: 'completed' }, { text: 'Two renamed', status: 'completed' }]);
  } finally {
    await f.close();
  }
});

// OpenCode 2 in the shape its real server answers: one message for each request to the model.
const openCode = (list: { id: string; at: number; tools?: [string, string, Record<string, unknown>, string?][]; text?: string; open?: boolean; error?: string }[]) =>
  normalizeMessages(
    { id: 's', chatId: 'c', agentId: 'build', modelId: 'm', providerId: 'p', directory: 'C:\\w' } as never,
    [
      { id: 'u', type: 'user', text: 'Do it', time: { created: 500 } },
      ...list.map((m) => ({
        id: m.id, type: 'assistant', agent: 'build', model: { providerID: 'p', id: 'm' },
        time: { created: m.at, ...(m.open ? {} : { completed: m.at + 100 }) },
        ...(m.error ? { error: { type: m.error, message: 'Step interrupted' } } : {}),
        content: [
          ...(m.tools || []).map(([id, name, input, status = 'completed']) => ({ type: 'tool', id, name, state: { status, input, content: [], ...(status === 'error' ? { error: { type: m.error || 'unknown', message: 'x' } } : {}) } })),
          ...(m.text ? [{ type: 'text', text: m.text }] : []),
        ],
      })),
    ] as never,
  );
const listOf = (messages: ReturnType<typeof openCode>, working: boolean) => {
  const all = [...replySteps(messages, working)];
  return { shown: all.filter(([, r]) => r).length, at: all.at(-1)?.[0], view: deriveTaskList(all.at(-1)![1]!.steps, all.at(-1)![1]!) };
};

test('OpenCode: a reply of many messages has one list of its real actions, in plain words, at the newest message', () => {
  const first = [
    { id: 'a', at: 1000, tools: [['1', 'read', { path: 'C:\\w\\src\\a.ts' }]] },
    { id: 'b', at: 2000, tools: [['2', 'read', { path: 'C:\\w\\src\\b.ts' }], ['3', 'grep', { pattern: 'useState' }]] },
  ] as Parameters<typeof openCode>[0];
  // Between two of its messages the reply is not finished.
  const between = listOf(openCode(first), true);
  assert.equal(between.view?.live, true);
  assert.deepEqual(between.view?.steps.map((s) => [s.text, s.status]), [['Reads 2 files', 'completed'], ['Searches the files', 'completed']]);

  const working = listOf(openCode([...first, { id: 'd', at: 3000, open: true, tools: [['1', 'edit', { path: 'C:\\w\\src\\a.ts' }, 'running']] }]), true);
  assert.equal(working.shown, 1, 'one list, not one for each message');
  assert.match(working.at!, /d/);
  assert.deepEqual(working.view?.steps.map((s) => [s.text, s.status]), [['Reads 2 files', 'completed'], ['Searches the files', 'completed'], ['Edits a.ts', 'in_progress']]);
  assert.equal(working.view?.startedAt, 1000);

  const done = listOf(openCode([...first, { id: 'd', at: 3000, tools: [['4', 'shell', { command: 'npm test' }]] }, { id: 'e', at: 4000, text: 'Finished.' }]), false);
  assert.equal(done.view?.live, false);
  assert.equal(done.view?.current, 'All done');
  assert.deepEqual([done.view?.done, done.view?.total, done.view?.elapsedMs], [3, 3, 3000]);
});

test('OpenCode: a stop is not a failure, and a to-do list stays in progress between messages', () => {
  const stopped = listOf(openCode([{ id: 'a', at: 1000, tools: [['1', 'read', { path: 'a.ts' }]] }, { id: 'b', at: 2000, error: 'aborted', tools: [['2', 'shell', { command: 'npm test' }, 'error']] }]), false);
  assert.deepEqual(stopped.view?.steps.map((s) => s.status), ['completed', 'stopped']);
  const failed = listOf(openCode([{ id: 'a', at: 1000, tools: [['1', 'read', { path: 'a.ts' }]] }, { id: 'b', at: 2000, error: 'provider', tools: [['2', 'shell', { command: 'npm test' }, 'error']] }]), false);
  assert.deepEqual(failed.view?.steps.map((s) => s.status), ['completed', 'failed']);

  const todos = (a: string, b: string) => ({ todos: [{ content: 'A', status: a }, { content: 'B', status: b }] });
  const plan = openCode([{ id: 'a', at: 1000, tools: [['1', 'todowrite', todos('in_progress', 'pending')]] }, { id: 'b', at: 2000, tools: [['2', 'read', { path: 'a.ts' }]] }]);
  assert.deepEqual(listOf(plan, true).view?.steps.map((s) => s.status), ['in_progress', 'pending']);
  assert.deepEqual(listOf(plan, false).view?.steps.map((s) => s.status), ['pending', 'pending'], 'nothing spins after the reply, and nothing is called done');
});

test('messages that are a reply of their own are left alone', () => {
  const m = (id: string, agentId: string, role = 'assistant') => ({ id, role, agentId, content: '', createdAt: new Date(1000).toISOString(), toolEvents: [] });
  assert.equal(replySteps([m('1', 'codex', 'user'), m('2', 'codex'), m('3', 'codex'), m('4', 'milo:team'), m('5', 'cursor'), m('6', 'build')]).size, 0);
});

test('Claude Code goes on with its tasks in the next message, and never shows a made-up name', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'claude-code');
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    (f.service as any).root = () => ({ root: 'C:\\w', workspaceId: 'ws' });
    await f.service.send('claude-code', id, 'ws', 'Plan it.');
    const first = f.claudes[0];
    for (const [n, subject] of ['Read repo', 'Write patch', 'Run tests'].entries()) {
      first.event({ type: 'tool', id: `c${n}`, name: 'TaskCreate', input: { subject } });
      first.event({ type: 'toolResult', id: `c${n}`, text: `Task #${n + 1} created successfully`, isError: false });
    }
    first.event({ type: 'tool', id: 'u1', name: 'TaskUpdate', input: { taskId: '1', status: 'completed' } });
    first.event({ type: 'tool', id: 'u2', name: 'TaskUpdate', input: { taskId: '2', status: 'in_progress' } });
    first.event({ type: 'result', ok: true, text: 'Half way.', error: '', usage: { input: 1, output: 1, context: 1, contextWindow: 1000 } });
    first.exit(0, true);

    await f.service.send('claude-code', id, 'ws', 'Go on.');
    const next = f.claudes[1];
    next.event({ type: 'tool', id: 'x', name: 'TaskUpdate', input: { taskId: '77', status: 'completed' } });
    assert.equal(f.service.live(id)?.tasks, undefined, 'a task that nobody named is not shown');
    next.event({ type: 'tool', id: 'u3', name: 'TaskUpdate', input: { taskId: '2', status: 'completed' } });
    next.event({ type: 'tool', id: 'u4', name: 'TaskUpdate', input: { taskId: '3', status: 'in_progress' } });
    assert.deepEqual(f.service.live(id)?.tasks?.map((t) => [t.text, t.status]), [['Write patch', 'completed'], ['Run tests', 'in_progress']]);
  } finally {
    await f.close();
  }
});
