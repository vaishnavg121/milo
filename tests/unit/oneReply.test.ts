import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answersOf, circling } from '../../src/shared/oneReply';
import { talks } from '../../src/shared/workModels';

const m = (id: string, role: string, content = '', tools: object[] = [], agentId = 'build', state = 'complete') => ({ id, role, agentId, content, toolEvents: tools, state });
const read = (id: string, target = 'a.md') => ({ id, name: 'read', kind: 'tool', status: 'completed', target });
const shape = (messages: ReturnType<typeof m>[]) => answersOf(messages).map((a) => [a.message.id, a.message.content, (a.message.toolEvents as { id: string }[]).map((t) => t.id).join(), a.first, a.last, a.also.join()]);

test('OpenCode’s messages are one answer: steps without words between them stand together', () => {
  assert.deepEqual(shape([m('u', 'user', 'Hello'), m('1', 'assistant', '', [read('a')]), m('2', 'assistant', '', [read('a')]), m('3', 'assistant', 'Done.')]), [
    ['u', 'Hello', '', true, true, ''],
    ['3', 'Done.', '1/a,2/a', true, true, '1,2'],
  ]);
  // Words before the steps they announce, and the end of the answer holds all that was said.
  const talk = [m('1', 'assistant', 'I look first.', [read('a')]), m('2', 'assistant', '', [read('b')]), m('3', 'assistant', 'Now I know.', [read('c')])];
  assert.deepEqual(shape(talk), [
    ['1', 'I look first.', '', true, false, ''],
    ['3', 'Now I know.', '1/a,2/b', false, false, '2'],
    ['3/steps', '', '3/c', false, true, ''],
  ]);
  assert.equal(answersOf(talk).at(-1)!.said, 'I look first.\n\nNow I know.');
  // Other agents write one message for each answer, and a single one stays as it is.
  assert.deepEqual(shape([m('1', 'assistant', 'A', [read('a')], 'codex'), m('2', 'assistant', 'B', [], 'codex')]).map((s) => s.slice(0, 5)), [['1', 'A', 'a', true, true], ['2', 'B', '', true, true]]);
  assert.deepEqual(shape([m('1', 'assistant', 'A', [read('a')])]), [['1', 'A', 'a', true, true, '']]);
  // An empty answer is still there, so that it can be said.
  assert.deepEqual(shape([m('1', 'assistant')]), [['1', '', '', true, true, '']]);
});

test('a model that goes round in circles is seen, one that works is not', () => {
  const user = m('u', 'user', 'Hello');
  const same = [1, 2, 3, 4].map((n) => m(String(n), 'assistant', '', [read('t')]));
  assert.deepEqual(circling([user, ...same]), { name: 'read', target: 'a.md', times: 4 });
  assert.equal(circling([user, ...same.slice(1)]), null);
  assert.equal(circling([...same, user]), null);
  assert.equal(circling([user, ...[1, 2, 3, 4, 5].map((n) => m(String(n), 'assistant', '', [read('t', `${n}.md`)]))]), null);
  // Many edits of one file, and a long file read in parts, are work.
  assert.equal(circling([user, ...[1, 2, 3, 4, 5].map((n) => m(String(n), 'assistant', '', [{ ...read('t'), name: 'edit', kind: 'file-change' }]))]), null);
  assert.equal(circling([user, ...[1, 2, 3, 4, 5].map((n) => m(String(n), 'assistant', '', [{ ...read('t'), detail: `part ${n}` }]))]), null);
  // It said something between, or the steps before were others.
  assert.equal(circling([user, same[0], same[1], m('x', 'assistant', 'Hm.', [read('t')]), same[3]]), null);
  assert.equal(circling([user, same[0], m('x', 'assistant', '', [read('t', 'b.md')]), ...same.slice(1)]), null);
  // A command can wait for something.
  const run = (n: number) => m(String(n), 'assistant', '', [{ id: 't', name: 'bash', kind: 'command', status: 'completed', target: 'npm test' }]);
  assert.equal(circling([user, ...[1, 2, 3, 4, 5, 6, 7].map(run)]), null);
  assert.equal(circling([user, ...[1, 2, 3, 4, 5, 6, 7, 8].map(run)])?.times, 8);
});

test('models that do not hold a conversation are not offered', () => {
  for (const id of ['scaledown/toolcall:free', 'nvidia/llama-guard-4', 'baai/bge-reranker', 'x/text-embedding-3', 'nvidia/content-safety', 'google/lyria-3-pro-preview', 'google/gemini-3-flash-image']) assert.equal(talks({ id }), false, id);
  for (const id of ['glm-4.5-flash', 'qwen/qwen3.8-27b', 'moonshot/kimi-k2', 'nvidia/nemotron-3.5-super-vl-120b-a12b', 'thinkingmachines/inkling-2-mini']) assert.equal(talks({ id }), true, id);
});
