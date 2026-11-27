import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cliModelReadiness, openCodeModelReadiness, readinessTitle, runtimeReadiness } from '../../src/shared/readiness';
import type { AccountStatus } from '../../src/shared/accounts';
import type { AgentModel } from '../../src/shared/agent';

const acct = (state: AccountStatus['state'], extra: Partial<AccountStatus> = {}): AccountStatus => ({
  runtime: 'codex', route: 'subscription', state, installed: true, version: '0.172.0', accountType: 'ChatGPT Plus', email: null, checkedAt: null, error: '', keyPresent: false, runtimeBlocked: '', busy: null, ...extra,
});
const listed = { id: 'gpt-x', verified: true };

test('CLI readiness separates installed, signed in, allowed, listed and answered', () => {
  assert.equal(cliModelReadiness([acct('signed-in')], listed).level, 'ready', 'listed but not used yet');
  assert.equal(cliModelReadiness([acct('signed-in')], listed, { answered: true }).level, 'verified');
  assert.equal(cliModelReadiness([acct('signed-in')], { id: 'alias', verified: false }).level, 'pending', 'a connected provider does not prove every model');
  assert.equal(cliModelReadiness([acct('signed-out')], listed).level, 'auth');
  const expired = cliModelReadiness([acct('expired')], listed);
  assert.equal(expired.level, 'auth');
  assert.match(expired.label, /Reconnect/);
  assert.equal(cliModelReadiness([acct('signed-in', { runtimeBlocked: 'Not verified for 9.9' })], listed).level, 'restricted');
  assert.equal(cliModelReadiness([acct('unchecked', { installed: false })], listed).level, 'not-installed');
  assert.equal(cliModelReadiness([acct('checking', { busy: 'checking' })], listed).level, 'connecting', 'a restart re-check is not a logout');
  assert.equal(cliModelReadiness([acct('signed-in')], listed, { answered: true, unavailable: true }).level, 'unavailable');
  assert.equal(cliModelReadiness([acct('error')], listed).level, 'auth', 'no evidence of sign-in: not shown as ready');
  const unchecked = cliModelReadiness([acct('unchecked')], listed);
  assert.deepEqual([unchecked.level, unchecked.label], ['pending', 'Not checked yet'], 'not asked yet is not signed out');
  // An API-key route counts as connected even when the subscription route is signed out.
  assert.equal(cliModelReadiness([acct('signed-out'), acct('unchecked', { route: 'api-key', keyPresent: true })], listed).level, 'ready');
  const title = readinessTitle(cliModelReadiness([acct('signed-in')], listed));
  assert.match(title, /✓ Installed: 0\.172\.0/);
  assert.match(title, /✓ Account: ChatGPT Plus/);
  assert.match(title, /· Answered in Milo: not yet/);
  assert.equal(runtimeReadiness([acct('signed-in')]).level, 'ready');
});

test('OpenCode readiness follows OpenCode’s own provider state and Milo’s model test', () => {
  const model = (fields: Partial<AgentModel>) => ({ id: 'm', providerId: 'p', name: 'M', inProject: true, enabled: true, auth: 'configured', readiness: 'CONFIGURED', variants: [], ...fields }) as AgentModel;
  assert.equal(openCodeModelReadiness(model({}), true).level, 'ready');
  assert.equal(openCodeModelReadiness(model({}), false).level, 'connecting');
  assert.equal(openCodeModelReadiness(model({ auth: 'required', readiness: 'AUTH_REQUIRED' }), true).level, 'auth');
  assert.equal(openCodeModelReadiness(model({ readiness: 'VERIFIED', verification: { state: 'VERIFIED', at: new Date().toISOString() } as never }), true).level, 'verified');
  assert.equal(openCodeModelReadiness(model({ readiness: 'UNAVAILABLE', verification: { state: 'UNAVAILABLE', at: new Date().toISOString() } as never }), true).level, 'unavailable');
  assert.equal(openCodeModelReadiness(model({ readiness: 'DISABLED' }), true).level, 'restricted');
});
