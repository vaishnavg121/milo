import assert from 'node:assert/strict';
import test from 'node:test';
import { withoutSent } from '../../src/shared/sentText';

test('a sent message leaves the box, and what was written meanwhile stays', () => {
  assert.equal(withoutSent('Thank you')('Thank you'), '');
  assert.equal(withoutSent('Thank you\n')(' Thank you '), '');
  assert.equal(withoutSent('Thank you')('Thank you @'), '@');
  assert.equal(withoutSent('Thank you')('Something new'), 'Something new');
  assert.equal(withoutSent('Thank you')(''), '');
});
