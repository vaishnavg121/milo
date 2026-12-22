import { test } from 'node:test';
import assert from 'node:assert/strict';
import { executionSummary, normalizeToolEvent, parsePlanSteps } from '../../src/shared/agentEvents';
import { HandoffService } from '../../src/main/handoffService';
import type { CodingRuntime } from '../../src/shared/antigravity';
import { cliServiceFixture } from '../support/cliServiceFixture';

const saved = [
  { id: 'p', name: 'Plan', status: 'plan', target: '', detail: '', kind: 'plan', steps: [{ text: 'Read', status: 'completed' as const }, { text: 'Fix', status: 'in_progress' as const }] },
  { id: 'c', name: 'npm test', status: 'failed', target: '', detail: 'FAIL', kind: 'command', command: 'npm test', exitCode: 1 },
  { id: 'f', name: 'parser.js', status: 'completed', target: '', detail: '@@ -1 +1 @@\n-a\n+b', kind: 'file', paths: ['C:\\w\\parser.js'] },
  { id: 'q', name: 'Answered: Database', status: 'answered', target: '', detail: 'Which database? → PostgreSQL\nPaste the token → (answer hidden)', kind: 'question' },
  { id: 'i', name: 'Viewed an image', status: 'completed', target: '', detail: '', kind: 'image', image: { path: 'C:\\w\\shot.png' } },
  { id: 'old', name: 'legacy tool', status: 'completed', target: '', detail: 'output' },
];

test('normalized events: kinds, diffs, exit codes, plan steps; legacy rows stay generic', () => {
  const events = saved.map((t) => normalizeToolEvent(t, 'codex'));
  assert.deepEqual(events.map((e) => e.kind), ['plan', 'command', 'file-change', 'question', 'image', 'tool']);
  assert.equal(events[1].exitCode, 1);
  assert.match(events[2].diff!, /\+b/);
  const summary = executionSummary(events);
  assert.deepEqual(summary.filesChanged, ['C:\\w\\parser.js']);
  assert.equal(summary.failedCommands, 1);
  assert.deepEqual(summary.planProgress, { done: 1, total: 2 });
  assert.equal(summary.decisions.length, 1);
  assert.deepEqual(summary.images, ['C:\\w\\shot.png']);
  assert.deepEqual(parsePlanSteps('completed: a\ninProgress: b'), [{ text: 'a', status: 'completed' }, { text: 'b', status: 'in_progress' }]);
  assert.equal(parsePlanSteps('just prose that mentions completed: things\nand more'), undefined, 'prose is never turned into a plan');
});

test('handoff: decisions, plan, commands with exit codes, changed files and images travel; secrets stay hidden; layers respected', async () => {
  const f = await cliServiceFixture();
  const handoffs = new HandoffService(f.repo, { root: () => 'C:\\w', git: async () => ({ available: true, repository: false, root: 'C:\\w', branch: '', files: [] }) } as never, {
    runtimeOf: (chatId) => f.repo.chat(chatId).runtime as CodingRuntime,
    busy: () => null,
    unsaved: () => 0,
    destination: async () => ({ blocked: null, contextWindow: 200_000, mode: null }),
    openCodeSession: () => null,
  });
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    f.repo.addRuntimeMessage(id, 'user', 'Build the parser.', { runtime: 'codex' });
    f.repo.addRuntimeMessage(id, 'assistant', 'Working on it.', { runtime: 'codex', toolEvents: saved as never });
    const p = await handoffs.prepare(id, undefined, 'claude-code');
    assert.deepEqual(p.checkpoint.decisions, ['Which database? → PostgreSQL\nPaste the token → (answer hidden)']);
    assert.match(p.text, /## Decisions the user made when an agent asked \(binding\)\n- Which database\? → PostgreSQL/);
    assert.match(p.text, /- \[x\] Read\n- \[~\] Fix/);
    assert.match(p.text, /`npm test` → exit 1/);
    assert.match(p.text, /a command’s exit code is not the task’s success/);
    assert.match(p.text, /## Files the agents reported changing\n- C:\\w\\parser\.js/);
    assert.match(p.text, /## Images the agents viewed or produced/);
    assert.doesNotMatch(p.text, /token → [^(]/, 'secret answers never travel');
    // Custom without layers A and E: no decisions, no commands.
    const custom = await handoffs.prepare(id, undefined, 'claude-code', { strategy: 'custom', layers: ['history', 'checkpoint'] });
    assert.deepEqual(custom.checkpoint.decisions, []);
    assert.deepEqual(custom.checkpoint.commands, []);
    assert.doesNotMatch(custom.text, /Decisions the user made/);
    assert.match(custom.text, /Latest plan/);
  } finally {
    await f.close();
  }
});

test('Claude Code: a tool result keeps its call’s kind (an edit stays an edit); a viewed workspace image becomes an image event', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'claude-code');
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    (f.service as any).root = () => ({ root: 'C:\\w', workspaceId: 'ws' });
    await f.service.send('claude-code', id, 'ws', 'Edit it.');
    const turn = f.claudes[0];
    turn.event({ type: 'tool', id: 't1', name: 'Edit', input: { file_path: 'C:\\w\\a.js', old_string: 'a', new_string: 'b' } });
    turn.event({ type: 'toolResult', id: 't1', text: 'ok', isError: false });
    turn.event({ type: 'tool', id: 't2', name: 'Read', input: { file_path: 'C:\\w\\shot.png' } });
    turn.event({ type: 'toolResult', id: 't2', text: '', isError: false });
    turn.event({ type: 'tool', id: 't3', name: 'TodoWrite', input: { todos: [{ content: 'Step one', status: 'completed', activeForm: 'Doing' }, { content: 'Step two', status: 'pending', activeForm: 'Doing' }] } });
    const s = await f.service.state('claude-code', id);
    const edit = s.activity.find((a) => a.id === 't1')!;
    assert.equal(edit.kind, 'file');
    assert.deepEqual(edit.paths, ['C:\\w\\a.js']);
    assert.equal(edit.status, 'completed');
    assert.match(edit.diff || '', /\+ b/);
    const image = s.activity.find((a) => a.id === 't2')!;
    assert.equal(image.kind, 'image');
    assert.deepEqual(image.image, { path: 'C:\\w\\shot.png' });
    assert.deepEqual(s.activity.find((a) => a.id === 'plan')?.steps, [{ text: 'Step one', status: 'completed' }, { text: 'Step two', status: 'pending' }]);
  } finally {
    await f.close();
  }
});

test('history: an old question is a record, never an open request (questions live only while their turn runs)', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    f.repo.addRuntimeMessage(id, 'assistant', 'Earlier.', { runtime: 'codex', toolEvents: [saved[3]] as never });
    const s = await f.service.state('codex', id);
    assert.deepEqual(s.questions, []);
    assert.throws(() => f.service.answer('codex', id, '00000000-0000-4000-8000-000000000000', { x: ['y'] }), /no longer waiting/);
  } finally {
    await f.close();
  }
});
