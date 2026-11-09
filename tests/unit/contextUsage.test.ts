import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contextUsage } from '../../src/main/contextUsage';
const response = (id: string, at: number, input: number) =>
  ({
    id,
    type: 'assistant',
    agent: 'build',
    model: { providerID: 'fixture', id: 'model' },
    time: { created: at, completed: at + 1 },
    tokens: { input, output: 20, reasoning: 5, cache: { read: 30, write: 10 } },
    content: [],
  }) as any;
test('context uses only the last completed response, never historical totals', () => {
  const usage = contextUsage([response('old', 1, 90000), response('latest', 10, 100)]);
  assert.equal(usage?.used, 160);
  assert.equal(usage?.messageId, 'latest');
  assert.equal(usage?.stale, false);
  assert.equal(contextUsage([]), null);
  assert.equal(
    contextUsage([
      {
        ...response('zero', 1, 0),
        tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
      },
    ]),
    null,
  );
});
test('new input, compaction and unfinished responses invalidate last-known footprint', () => {
  const latest = response('last', 10, 100);
  for (const next of [
    { id: 'u', type: 'user', time: { created: 20 } },
    { id: 'c', type: 'compaction', status: 'completed', time: { created: 20 } },
    { ...response('streaming', 20, 0), time: { created: 20 } },
  ])
    assert.equal(contextUsage([latest, next as any])?.stale, true);
  assert.equal(
    contextUsage([
      latest,
      { id: 'c', type: 'compaction', status: 'completed', time: { created: 20 } } as any,
    ])?.compaction,
    'completed',
  );
  assert.equal(contextUsage([{ ...latest, tokens: { ...latest.tokens, input: NaN } }]), null);
});
