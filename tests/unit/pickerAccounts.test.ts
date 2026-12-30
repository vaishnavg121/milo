import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { accountsToAsk, accountSummary, accountType, antigravityAccountStatus, cliAccountStatus } from '../../src/shared/accounts';
import { AccountHub } from '../../src/main/accountHub';
import { STOP_CONFIRM_MS } from '../../src/shared/turnLifecycle';
import { schemas } from '../../src/shared/validation';
import { cliServiceFixture } from '../support/cliServiceFixture';

const base = { checked: true, checkedAt: '2026-11-26T10:00:00.000Z', signedIn: true, method: 'chatgpt', plan: 'plus', error: '' };
const detected = { installed: true, version: '1.0.0' };

// ---------- account status: evidence only ----------

test('account states come only from evidence', () => {
  assert.equal(cliAccountStatus('codex', 'subscription', { ...base, checked: false, signedIn: false }, detected, false).state, 'unchecked');
  assert.equal(cliAccountStatus('codex', 'subscription', base, detected, false, 'checking').state, 'checking');
  const signedIn = cliAccountStatus('codex', 'subscription', { ...base, email: 'a@example.invalid' }, detected, false);
  assert.deepEqual([signedIn.state, signedIn.accountType, signedIn.email], ['signed-in', 'ChatGPT Plus', 'a@example.invalid']);
  assert.equal(cliAccountStatus('codex', 'subscription', { ...base, signedIn: false, method: 'none' }, detected, false).state, 'signed-out');
  assert.equal(cliAccountStatus('codex', 'subscription', { ...base, signedIn: false, error: 'no answer' }, detected, false).state, 'error');
  // Expired only from a refused run, never inferred from a timestamp.
  assert.equal(cliAccountStatus('claude-code', 'subscription', { ...base, method: 'claude.ai', expired: true }, detected, false).state, 'expired');
  // Signed out: no account type or email is shown, even if one was reported earlier.
  const out = cliAccountStatus('codex', 'subscription', { ...base, signedIn: false, email: 'old@example.invalid' }, detected, false);
  assert.deepEqual([out.accountType, out.email], [null, null]);
  assert.equal(accountType('claude-code', { method: 'claude.ai', plan: 'pro' }), 'Claude Pro');
  assert.equal(accountType('claude-code', { method: 'api_key', plan: null }), 'Anthropic API key');
  assert.equal(accountType('codex', { method: 'apiKey', plan: null }), 'OpenAI API key');
  assert.equal(accountSummary(signedIn), 'Signed in · ChatGPT Plus · a@example.invalid');
  assert.equal(accountSummary(cliAccountStatus('codex', 'subscription', base, { installed: false, version: '' }, false)), 'Signed in · ChatGPT Plus');
  assert.equal(accountSummary(cliAccountStatus('codex', 'subscription', { ...base, signedIn: false }, { installed: false, version: '' }, false)), 'Not installed');
  assert.equal(accountSummary(null), 'Not checked yet');

  // Antigravity: no status command, so only what happened in this session.
  const agy = (signIn: 'unknown' | 'completed' | 'signed-out', extra = {}) =>
    antigravityAccountStatus({ signIn, signInCheckedAt: null, busy: false, action: null, version: '1.5.16', executable: null, error: '', ...extra });
  assert.equal(agy('unknown').state, 'unchecked');
  assert.equal(agy('completed').state, 'signed-in');
  assert.equal(agy('signed-out').state, 'signed-out');
  assert.equal(agy('completed', { busy: true, action: 'switch-account' }).busy, 'changing-account');
  assert.ok(agy('completed').runtimeBlocked, 'Antigravity coding stays blocked');
});

test('account hub: one source of truth, pushes only real changes', () => {
  const hub = new AccountHub();
  const pushes: number[] = [];
  hub.on((s) => pushes.push(s.revision));
  const status = cliAccountStatus('codex', 'subscription', base, detected, false);
  hub.set(status);
  hub.set({ ...status });
  assert.deepEqual(pushes, [1], 'an identical status is not pushed again');
  hub.set({ ...status, state: 'signed-out' });
  assert.deepEqual(pushes, [1, 2]);
  assert.equal(hub.get('codex')?.state, 'signed-out');
  assert.equal(hub.snapshot().accounts.length, 1);
});

test('IPC accepts only the documented account and picker inputs', () => {
  assert.ok(schemas['accounts.status'].safeParse(undefined).success);
  assert.ok(schemas['accounts.status'].safeParse({ refresh: 'codex' }).success);
  assert.ok(!schemas['accounts.status'].safeParse({ refresh: 'opencode' }).success);
  assert.ok(!schemas['accounts.status'].safeParse({ refresh: 'codex', token: 'x' }).success);
  assert.ok(schemas['cliRuntime.logout'].safeParse({ runtime: 'codex', intent: 'change-account' }).success);
  assert.ok(!schemas['cliRuntime.logout'].safeParse({ runtime: 'codex', intent: 'everything' }).success);
  assert.ok(schemas['cliRuntime.favorite'].safeParse({ runtime: 'codex', model: 'gpt-5.5', favorite: true }).success);
  assert.ok(!schemas['cliRuntime.favorite'].safeParse({ runtime: 'codex', model: '../x y', favorite: true }).success);
  assert.ok(schemas['cliRuntime.refreshModels'].safeParse({ runtime: 'claude-code' }).success);
});

// ---------- the service ----------

test('sign-out: confirmed by the CLI, stops live runs on that route with a note, keeps conversations and keys', async () => {
  const f = await cliServiceFixture();
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    f.keys.set('codex', 'sk-test-key-for-route-separation-only');
    const id = f.chat();
    await f.service.send('codex', id, undefined, 'Hi');
    const signingOut = f.service.logout('codex');
    // The CLI confirms the stop for this turn.
    f.codex.events!.notification('turn/completed', { turnId: 'turn-1', turn: { status: 'interrupted' } });
    mock.timers.tick(STOP_CONFIRM_MS.codex);
    const account = await signingOut;
    assert.equal(account.signedIn, false);
    assert.equal(f.stub.logoutCalls, 1);
    const s = await f.service.state('codex', id);
    assert.equal(s.turn, 'stopped');
    assert.match(f.assistant(id).at(-1)!.content, /Stopped because you signed out of Codex\. The conversation is kept\./);
    assert.equal(f.repo.chat(id).messages.length, 2, 'the conversation is kept');
    assert.ok(f.keys.has('codex'), 'the API key is not touched by sign-out');
    // Every view saw: signing out, then signed out.
    const codex = f.published.filter((p) => p.runtime === 'codex' && p.route === 'subscription');
    assert.ok(codex.some((p) => p.busy === 'signing-out'));
    assert.equal(codex.at(-1)!.state, 'signed-out');
    assert.equal(codex.at(-1)!.busy, null);
  } finally {
    mock.timers.reset();
    await f.close();
  }
});

test('sign-out: a CLI that still reports a sign-in is an error; double clicks do not sign out twice', async () => {
  const f = await cliServiceFixture();
  try {
    f.codex.logout = async () => {
      f.stub.logoutCalls++;
      return { checked: true, checkedAt: 'now', signedIn: true, method: 'chatgpt', plan: 'plus', error: '' };
    };
    const [first, second] = await Promise.allSettled([f.service.logout('codex'), f.service.logout('codex')]);
    assert.equal(first.status, 'rejected');
    assert.match(String((first as PromiseRejectedResult).reason), /still reports a sign-in/);
    assert.equal(second.status, 'rejected');
    assert.match(String((second as PromiseRejectedResult).reason), /already signing out/);
    assert.equal(f.stub.logoutCalls, 1);
    assert.equal(f.service.account('codex', 'subscription').busy, null, 'busy clears after a failure');
  } finally {
    await f.close();
  }
});

test('change account: marked as such for every view; Claude Code signs out through its own command', async () => {
  const f = await cliServiceFixture();
  try {
    let ran = '';
    f.stub.claudeSignedIn = true;
    await f.service.status('claude-code', true);
    const result = await f.service.logout('claude-code', async (exe) => {
      ran = exe;
      f.stub.claudeSignedIn = false;
    }, 'change-account');
    assert.equal(result.signedIn, false);
    assert.match(ran, /claude-code\.exe$/);
    assert.ok(f.published.some((p) => p.runtime === 'claude-code' && p.busy === 'changing-account'));
    assert.equal(f.service.account('claude-code', 'subscription').state, 'signed-out');
  } finally {
    await f.close();
  }
});

test('session expired: only after a run is refused as unauthenticated', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    await f.service.send('claude-code', id, undefined, 'Hi');
    assert.equal(f.service.account('claude-code', 'subscription').state, 'signed-in');
    f.claudes[0].event({ type: 'result', ok: false, error: 'Not logged in · Please run /login', usage: { input: 0, output: 0, contextWindow: null } });
    f.claudes[0].exit(1, true);
    assert.equal(f.service.account('claude-code', 'subscription').state, 'expired');
    // A fresh status read replaces the evidence.
    await f.service.status('claude-code', true);
    assert.equal(f.service.account('claude-code', 'subscription').state, 'signed-in');
  } finally {
    await f.close();
  }
});

test('routes stay separate: the API-key route is not checked without a key; key changes publish', async () => {
  const f = await cliServiceFixture();
  try {
    await f.service.status('codex', true, 'api-key');
    assert.equal(f.service.account('codex', 'api-key').state, 'unchecked');
    await f.service.saveKey('codex', 'sk-test-key-for-route-separation-only');
    assert.ok(f.published.some((p) => p.route === 'api-key' && p.keyPresent));
    await f.service.removeKey('codex');
    assert.equal(f.published.at(-1)!.keyPresent, false);
    assert.equal(f.service.account('codex', 'subscription').state, 'unchecked', 'the subscription route was not touched');
  } finally {
    await f.close();
  }
});

test('models: loading, failure with Retry, and refresh after a sign-in change', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    await f.service.status('codex', true);
    const first = await f.service.state('codex', id);
    assert.equal(first.modelsStatus, 'loading', 'the conversation never waits for model/list');
    const ready = await f.settled('codex', id);
    assert.deepEqual([ready.modelsStatus, ready.models.map((m) => m.id)], ['ready', ['alpha', 'beta']]);

    f.stub.modelsFail = true;
    const failed = await f.service.refreshModels('codex');
    assert.deepEqual([failed.status, failed.count], ['error', 0]);
    assert.match(failed.error, /did not return its model list: model\/list failed/);
    const shown = await f.service.state('codex', id);
    assert.equal(shown.modelsStatus, 'error');
    f.stub.modelsFail = false;
    assert.deepEqual((await f.service.refreshModels('codex')).status, 'ready', 'Retry loads again');

    // Signing in as someone else drops that route's cached models.
    const calls = f.stub.modelCalls;
    f.codex.readAccount = async () => ({ checked: true, checkedAt: 'now', signedIn: true, method: 'chatgpt', plan: 'pro', error: '', email: 'other@example.invalid' });
    await f.service.status('codex', true);
    await f.settled('codex', id);
    assert.equal(f.stub.modelCalls, calls + 1);
  } finally {
    await f.close();
  }
});

test('effort: a new model starts at its own default; unsupported efforts are dropped, never replaced', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    await f.service.status('codex', true);
    await f.settled('codex', id);
    let s = await f.service.configure('codex', id, { model: 'alpha', effort: 'high' });
    assert.deepEqual([s.model, s.effort], ['alpha', 'high']);
    s = await f.service.configure('codex', id, { model: 'beta' });
    assert.deepEqual([s.model, s.effort], ['beta', null], 'changing model resets effort');
    s = await f.service.configure('codex', id, { effort: 'high' });
    assert.equal(s.effort, null, 'beta does not offer high');
    s = await f.service.configure('codex', id, { model: 'alpha', effort: 'low' });
    assert.deepEqual([s.model, s.effort], ['alpha', 'low']);
    await assert.rejects(f.service.configure('codex', id, { model: 'gamma' }), /not offered/);
  } finally {
    await f.close();
  }
});

test('persistence: per-conversation choice, per-runtime default, favorites and recents survive and are pruned', async () => {
  const f = await cliServiceFixture();
  try {
    const a = f.chat();
    await f.service.status('codex', true);
    await f.settled('codex', a);
    await f.service.configure('codex', a, { model: 'beta' });
    f.service.favorite('codex', 'alpha', true);
    f.service.favorite('codex', 'beta', true);
    f.service.favorite('codex', 'beta', false);
    // A new conversation starts with the runtime default (the last choice).
    const b = f.chat();
    assert.equal((await f.service.state('codex', b)).model, 'beta');
    await f.service.configure('codex', b, { model: 'alpha' });
    assert.equal((await f.service.state('codex', a)).model, 'beta', 'each conversation keeps its own choice');
    const s = await f.service.state('codex', b);
    assert.deepEqual(s.favorites, ['alpha']);
    assert.deepEqual(s.recents, ['alpha', 'beta']);
    // Stored as settings, so they survive restarts.
    assert.deepEqual(f.repo.setting('cliRuntime.favorites/codex', []), ['alpha']);

    // Codex stops offering beta: recents drop it after the next list, and the chat that chose it says so.
    f.stub.models = f.stub.models.filter((m) => m.id !== 'beta');
    await f.service.refreshModels('codex');
    assert.deepEqual((await f.service.state('codex', b)).recents, ['alpha']);
    const stale = await f.service.state('codex', a);
    assert.equal(stale.modelUnavailable, true);
    await assert.rejects(f.service.send('codex', a, undefined, 'Hi'), /no longer offers beta\. Choose another model/);
  } finally {
    await f.close();
  }
});

test('each account is asked once who is signed in, also when its program is found late', () => {
  const at = (runtime: string, state: string, installed = true, route = 'subscription') => ({ runtime, route, state, installed }) as never;
  const asked = new Set<string>();
  const ask = (...accounts: never[]) => accountsToAsk(accounts, asked).map((a) => `${a.runtime}:${a.route}`);
  // A busy computer: Codex is found first, Claude Code only later.
  assert.deepEqual(ask(at('codex', 'unchecked'), at('claude-code', 'unchecked', false)), ['codex:subscription']);
  assert.deepEqual(ask(at('codex', 'unchecked'), at('claude-code', 'unchecked')), ['claude-code:subscription']);
  assert.deepEqual(ask(at('codex', 'checking'), at('claude-code', 'unchecked')), [], 'nobody is asked twice');
  assert.deepEqual(ask(at('codex', 'signed-in'), at('claude-code', 'error')), []);
  // Its program was updated, so what was known about the account is gone.
  assert.deepEqual(ask(at('codex', 'unchecked'), at('claude-code', 'error')), ['codex:subscription']);
  assert.deepEqual(ask(at('antigravity', 'unchecked'), at('claude-code', 'unchecked', true, 'api-key')), []);
});
