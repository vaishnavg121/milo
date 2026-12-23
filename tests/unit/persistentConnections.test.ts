import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cliServiceFixture } from '../support/cliServiceFixture';

test('connect once: one status check at a time, remembered (non-secret), re-checked on restart', async () => {
  const f = await cliServiceFixture();
  try {
    let reads = 0;
    const read = f.codex.readAccount;
    f.codex.readAccount = async () => {
      reads++;
      await new Promise((r) => setTimeout(r, 20));
      return read();
    };
    // Two views asking at once start one check, not two.
    await Promise.all([f.service.status('codex', true), f.service.status('codex', true)]);
    assert.equal(reads, 1);
    const saved = f.repo.setting<any>('cliRuntime.lastSignedIn/codex:subscription', null);
    assert.deepEqual(Object.keys(saved).sort(), ['checkedAt', 'method', 'plan']);
    assert.equal(saved.method, 'chatgpt');
    assert.ok(!JSON.stringify(saved).includes('@'), 'no e-mail or credential in the saved metadata');

    // "Restart": a new service on the same database re-checks only what was signed in before.
    f.stub.claudeSignedIn = true;
    await f.service.status('claude-code', true);
    const claudeSaved = f.repo.setting('cliRuntime.lastSignedIn/claude-code:subscription', null);
    assert.ok(claudeSaved);
    const [college, unused] = ['College', 'Unused'].map((name) => f.service.addAccount('claude-code', name).at(-1)!.route);
    await f.service.status('claude-code', true, college);
    (f.service as any).accounts.clear();
    reads = 0;
    f.service.restoreConnections();
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(f.service.account('codex', 'subscription').state, 'signed-in');
    assert.equal(f.service.account('claude-code', 'subscription').state, 'signed-in');
    assert.equal(f.service.account('claude-code', college).state, 'signed-in');
    assert.equal(f.service.account('claude-code', unused).state, 'unchecked', 'an account that never signed in is not started');
    assert.equal(f.service.account('cursor', 'subscription').state, 'unchecked', 'never-connected runtimes are not started');

    // A sign-out seen by the status check clears the memory, so the next start does not re-check it.
    f.stub.codexSignedIn = false;
    await f.service.status('codex', true);
    assert.equal(f.repo.setting('cliRuntime.lastSignedIn/codex:subscription', null), null);
  } finally {
    await f.close();
  }
});

test('a new conversation never asks to connect an already signed-in runtime: it checks by itself', async () => {
  const f = await cliServiceFixture();
  try {
    const id = f.chat();
    const first = await f.service.state('codex', id);
    assert.equal(first.account.checked, false);
    assert.equal(first.accountChecking, true, 'a check started on its own');
    let s = first;
    for (let i = 0; i < 50 && !s.account.checked; i++) {
      await new Promise((r) => setTimeout(r, 10));
      s = await f.service.state('codex', id);
    }
    assert.equal(s.account.signedIn, true);
    assert.equal(s.accountChecking, false);
    // A second conversation reuses the same sign-in: no second check is needed.
    const other = await f.service.state('codex', f.chat());
    assert.equal(other.account.signedIn, true);
    assert.equal(other.accountChecking, false);
  } finally {
    await f.close();
  }
});
