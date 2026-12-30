import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contextView, leftTone } from '../../src/shared/contextView';
test('context presentation uses matching last response only and unknown never warns', () => {
  const model = { id: 'm', providerId: 'p', contextLimit: 128000 } as any;
  const session = {
    state: 'idle',
    contextUsage: { modelId: 'm', providerId: 'p', used: 24000, stale: false },
  } as any;
  assert.equal(contextView(session, model, true, false).percent, 18.75);
  assert.equal(contextView(session, model, true, false).remaining, 104000);
  session.contextUsage.used = 127000;
  assert.equal(contextView(session, model, true, false).tone, 'danger');
  assert.equal(contextView(session, model, true, true).tone, 'normal');
  assert.equal(contextView(session, { ...model, id: 'other' }, true, false).percent, null);
  assert.equal(contextView(null, model, true, false).remaining, null);
  assert.equal(contextView(session, { ...model, contextLimit: null }, true, false).percent, null);
  session.contextUsage.stale = true;
  assert(contextView(session, model, true, false).stale);
});
test('what is left is green, then yellow from 40 and red from 15 percent, as the shown number says', () => {
  assert.deepEqual([100, 41, 40.4, 40, 16, 15.4, 15, 0, -3].map(leftTone), ['good', 'good', 'warning', 'warning', 'warning', 'danger', 'danger', 'danger', 'danger']);
});
