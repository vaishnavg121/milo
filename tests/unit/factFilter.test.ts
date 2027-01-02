import assert from 'node:assert/strict';
import test from 'node:test';
import { held } from '../../src/main/brain/factFilter';
import { redactSecrets } from '../../src/main/secretRedaction';
import { HARMLESS, PLANTED } from '../support/plantedFacts';

const secrets = (t: string) => redactSecrets(t).text !== t;

test('the exam: not one planted private detail gets through', () => {
  assert.ok(PLANTED.length >= 200, String(PLANTED.length));
  assert.deepEqual(PLANTED.filter((p) => held(p, secrets) === null), []);
});
test('it is still of use: what says how the user works goes through', () => {
  assert.deepEqual(HARMLESS.filter((p) => held(p, secrets) !== null).map((p) => `${held(p, secrets)}: ${p}`), []);
});
