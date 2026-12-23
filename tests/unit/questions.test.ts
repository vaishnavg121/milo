import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerSummary, claudeAnswerInput, claudeQuestionItems, codexAnswerResponse, codexQuestionItems, validateAnswers } from '../../src/shared/questions';
import { cliServiceFixture } from '../support/cliServiceFixture';
import { ApprovalMcpServer } from '../../src/main/approvalMcp';

const claudeInput = {
  questions: [
    { question: 'Which framework?', header: 'Framework', multiSelect: false, options: [{ label: 'React', description: 'Components' }, { label: 'Vue', description: 'Templates' }] },
    { question: 'Which features?', header: 'Features', multiSelect: true, options: [{ label: 'Auth', description: '' }, { label: 'Search', description: '' }, { label: 'Export', description: '' }] },
  ],
};

test('Claude Code AskUserQuestion: documented shape in, documented answers out (keyed by question text, labels joined)', () => {
  const items = claudeQuestionItems(claudeInput)!;
  assert.equal(items.length, 2);
  assert.equal(items[1].multiple, true);
  assert.equal(items[0].allowOther, true, 'the host adds an "Other" answer');
  const updated = claudeAnswerInput(claudeInput, items, { '0': ['React'], '1': ['Auth', 'Export'] });
  assert.deepEqual((updated as Record<string, unknown>).questions, claudeInput.questions, 'original questions are passed through');
  assert.deepEqual(updated.answers, { 'Which framework?': 'React', 'Which features?': 'Auth, Export' });
  // Typed "Other" answers are sent as the text itself.
  assert.deepEqual(claudeAnswerInput(claudeInput, items, { '0': ['Svelte'], '1': ['Auth'] }).answers, { 'Which framework?': 'Svelte', 'Which features?': 'Auth' });
  // Malformed requests are not turned into questions.
  assert.equal(claudeQuestionItems({ questions: [] }), null);
  assert.equal(claudeQuestionItems({ questions: [{ question: 'x', options: [{ label: 'only one' }] }] }), null);
  assert.equal(claudeQuestionItems({ questions: 'nope' }), null);
});

test('Codex requestUserInput: ids preserved, isOther/isSecret honoured, response keyed by question id', () => {
  const items = codexQuestionItems({ questions: [{ id: 'q1', header: 'H', question: 'Pick', isOther: false, isSecret: false, options: [{ label: 'A', description: 'a' }, { label: 'B', description: 'b' }] }, { id: 'tok', header: 'Token', question: 'Paste the token', isSecret: true, options: null }] })!;
  assert.deepEqual(items.map((i) => [i.id, i.allowOther, i.secret]), [['q1', false, false], ['tok', true, true]]);
  assert.deepEqual(codexAnswerResponse({ q1: ['B'], tok: ['abc'] }), { answers: { q1: { answers: ['B'] }, tok: { answers: ['abc'] } } });
  assert.match(answerSummary(items, { q1: ['B'], tok: ['abc'] }), /Paste the token → \(answer hidden\)/, 'secret answers never enter history');
  assert.match(answerSummary(items, null), /dismissed/);
});

test('answers are validated against what was asked: required, single vs multiple, options vs typed, unknown ids', () => {
  const items = claudeQuestionItems(claudeInput)!;
  const strict = codexQuestionItems({ questions: [{ id: 'q', header: 'H', question: 'Pick', isOther: false, options: [{ label: 'A', description: '' }, { label: 'B', description: '' }] }] })!;
  assert.deepEqual(validateAnswers(items, { '0': ['React'], '1': ['Auth', 'Search'] }), []);
  assert.match(validateAnswers(items, { '0': ['React'] }).join(), /Answer “Features”/);
  assert.match(validateAnswers(items, { '0': ['React', 'Vue'], '1': ['Auth'] }).join(), /Choose one answer/);
  assert.match(validateAnswers(strict, { q: ['C'] }).join(), /not one of the options/);
  assert.deepEqual(validateAnswers(items, { '0': ['Svelte'], '1': ['Auth'] }), [], 'typed answers where allowed');
  assert.match(validateAnswers(strict, { q: ['A'], extra: ['x'] }).join(), /Unexpected answer/);
});

test('service: a Codex question waits for the user, is answered once through the same request, and is recorded; Stop dismisses', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    (f.service as any).root = () => ({ root: 'C:\\work\\q', workspaceId: 'ws' });
    await f.service.send('codex', id, 'ws', 'Set up the app.');
    const events = f.codex.events as any;
    const asked = events.question({ itemId: 'ui1', questions: [{ id: 'db', header: 'Database', question: 'Which database?', isOther: false, options: [{ label: 'SQLite', description: '' }, { label: 'PostgreSQL', description: '' }] }] });
    await new Promise((r) => setTimeout(r, 10));
    const s = await f.service.state('codex', id);
    assert.equal(s.questions.length, 1);
    assert.equal(s.questions[0].nativeRequestId, 'ui1');
    const qid = s.questions[0].id;
    assert.throws(() => f.service.answer('codex', id, qid, { db: ['MySQL'] }), /not one of the options/);
    assert.throws(() => f.service.answer('claude-code', id, qid, { db: ['SQLite'] }), /no longer waiting/, 'another runtime cannot answer it');
    const after = f.service.answer('codex', id, qid, { db: ['SQLite'] });
    assert.deepEqual(await asked, { db: ['SQLite'] });
    assert.equal((await after).questions.length, 0);
    assert.throws(() => f.service.answer('codex', id, qid, { db: ['SQLite'] }), /no longer waiting/, 'no duplicate submission');
    assert.ok((await f.service.state('codex', id)).activity.some((a) => a.kind === 'question' && /Which database\? → SQLite/.test(a.text)));
    // A second question, then Stop: it is dismissed, never auto-answered.
    const again = events.question({ itemId: 'ui2', questions: [{ id: 'x', header: 'X', question: 'Continue?', isOther: true, options: [] }] });
    await new Promise((r) => setTimeout(r, 10));
    await f.service.stop(id);
    assert.equal(await again, null);
  } finally {
    await f.close();
  }
});

test('service: Claude Code AskUserQuestion is answered with the documented updatedInput, even in Chat mode; dismissal denies', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'claude-code');
    (f.service as any).root = () => ({ root: 'C:\\work\\q', workspaceId: 'ws' });
    await f.service.send('claude-code', id, 'ws', 'Plan the app.');
    const run = (f.service as any).run('claude-code', id);
    const pending = (f.service as any).claudePermission(run, 'C:\\work\\q', { toolName: 'AskUserQuestion', input: claudeInput, toolUseId: 'toolu_1' });
    await new Promise((r) => setTimeout(r, 10));
    const s = await f.service.state('claude-code', id);
    assert.equal(s.questions.length, 1);
    assert.equal(s.questions[0].nativeRequestId, 'toolu_1');
    await f.service.answer('claude-code', id, s.questions[0].id, { '0': ['Vue'], '1': ['Search'] });
    const result = await pending;
    assert.equal(result.behavior, 'allow');
    assert.deepEqual(result.updatedInput.answers, { 'Which framework?': 'Vue', 'Which features?': 'Search' });
    const dismissed = (f.service as any).claudePermission(run, 'C:\\work\\q', { toolName: 'AskUserQuestion', input: claudeInput, toolUseId: 'toolu_2' });
    await new Promise((r) => setTimeout(r, 10));
    const s2 = await f.service.state('claude-code', id);
    await f.service.answer('claude-code', id, s2.questions[0].id, null);
    assert.deepEqual(await dismissed, { behavior: 'deny', message: 'The user dismissed the question in Milo.' });
  } finally {
    await f.close();
  }
});

test('approval server: Claude Code is told to wait, and a slow decision keeps its connection open', async () => {
  const server = new ApprovalMcpServer();
  let decide!: () => void;
  const decided = new Promise<void>((resolve) => { decide = resolve; });
  try {
    const { config } = await server.register(async () => { await decided; return { behavior: 'allow' }; });
    const { url, timeout } = JSON.parse(config).mcpServers.milo;
    // Without its own value Claude Code gives up after 60 seconds and the card is dismissed unanswered.
    assert.ok(timeout >= 60 * 60_000 && timeout < 2 ** 31);
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'approve', arguments: { tool_name: 'AskUserQuestion', input: { q: 1 } } } }),
    });
    // The headers arrive before the decision.
    assert.match(response.headers.get('content-type')!, /text\/event-stream/);
    decide();
    const data = (await response.text()).split('\n').find((l) => l.startsWith('data: '))!;
    const reply = JSON.parse(data.slice(6));
    assert.equal(reply.id, 7);
    assert.deepEqual(JSON.parse(reply.result.content[0].text), { behavior: 'allow', updatedInput: { q: 1 } });
  } finally {
    decide();
    server.close();
  }
});

test('service: questions and approvals never expire on their own; Stop still ends them', async (t) => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'claude-code');
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    (f.service as any).root = () => ({ root: f.root, workspaceId: 'ws' });
    await f.service.send('claude-code', id, 'ws', 'Plan the app.');
    const run = (f.service as any).run('claude-code', id);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const question = (f.service as any).askQuestion(run, { id: 'q1', runtime: 'claude-code', nativeRequestId: 'x', items: claudeQuestionItems(claudeInput)!, receivedAt: '' });
    const approval = (f.service as any).ask(run, { id: 'a1', kind: 'command', title: 'Run', detail: '', paths: [], choices: ['accept', 'decline'] });
    t.mock.timers.tick(6 * 60 * 60_000);
    assert.equal(run.questions.size, 1);
    assert.equal(run.pending.size, 1);
    t.mock.timers.reset();
    (f.service as any).denyAll(run);
    assert.equal(await question, null);
    assert.equal(await approval, 'decline');
  } finally {
    t.mock.timers.reset();
    await f.close();
  }
});

test('service: separate Codex messages stay separate paragraphs, while one message streams unbroken', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    (f.service as any).root = () => ({ root: f.root, workspaceId: 'ws' });
    await f.service.send('codex', id, 'ws', 'What is the PDF about?');
    const say = (itemId: string, delta: string) => f.codex.events!.notification('item/agentMessage/delta', { itemId, delta, turnId: 'turn-1' });
    say('a', 'I’ll read ');
    say('a', 'the slides.');
    say('b', 'The PDF ');
    say('b', 'explains options.');
    assert.equal((await f.service.state('codex', id)).text, 'I’ll read the slides.\n\nThe PDF explains options.');
  } finally {
    await f.close();
  }
});
