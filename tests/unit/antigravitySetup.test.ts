import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';
import { AntigravitySetup } from '../../src/main/antigravitySetup';
import type { AntigravityDetection, AntigravityInstallState } from '../../src/shared/antigravity';

const empty: AntigravityDetection = {
  installed: false,
  path: null,
  compatible: false,
  version: '',
  checks: [],
  error: '',
};
const installed: AntigravityDetection = {
  ...empty,
  installed: true,
  compatible: true,
  path: 'C:\\fixture\\agy.exe',
  version: '1.5.14',
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

function fixture(initial: AntigravityDetection = empty) {
  let detection = initial;
  let active = false;
  let download: AntigravityInstallState = {
    phase: 'idle',
    bytes: 0,
    version: '',
    error: '',
    signature: '',
    sha512: '',
  };
  let completion = deferred<AntigravityInstallState>();
  let approved = deferred<boolean>();
  const result = {
    approvals: 0,
    installs: 0,
    windows: 0,
    checks: 0,
    canReuse: true,
    confirm: true,
    approve: (value: boolean) => approved.resolve(value),
    allowNextApproval: () => {
      approved = deferred<boolean>();
    },
    detect: (value: AntigravityDetection) => {
      detection = value;
    },
    finish(phase: 'complete' | 'cancelled' | 'error', error = '') {
      active = false;
      download = { ...download, phase, error };
      completion.resolve(download);
    },
  };
  const flow = new AntigravitySetup({
    installer: {
      get running() {
        return active;
      },
      get canCancel() {
        return active;
      },
      snapshot: () => ({ ...download }),
      start() {
        result.installs++;
        active = true;
        completion = deferred<AntigravityInstallState>();
        download = { ...download, phase: 'downloading' };
        return download;
      },
      cancel() {
        if (!active) return false;
        result.finish('cancelled');
        return true;
      },
      settled: async () => (active ? completion.promise : download),
    },
    detect: async () => {
      result.checks++;
      return detection;
    },
    approveInstallation: async () => {
      result.approvals++;
      return approved.promise;
    },
    confirmAccountAction: async () => result.confirm,
    openConsole: async (executable) => {
      result.windows++;
      return { pid: result.windows, started: '100', executable };
    },
    reuseConsole: async () => result.canReuse,
  });
  return { flow, result };
}

async function observed(
  flow: AntigravitySetup,
  phase: ReturnType<AntigravitySetup['snapshot']>['phase'],
) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const next = flow.snapshot();
    if (next.phase === phase) return next;
    await setImmediate();
  }
  assert.fail(`Expected ${phase}; got ${flow.snapshot().phase}`);
}

test('setup shares installation approval and gives concurrent actions the same operation', async () => {
  const { flow, result } = fixture();
  const begin = flow.start('open');
  const apiWizard = flow.requestInstallation();
  assert.equal(flow.start('sign-out').id, begin.id);
  assert.equal(flow.snapshot().action, 'open');
  await observed(flow, 'approval');
  assert.equal(result.approvals, 1);
  result.approve(true);
  assert.equal((await apiWizard).phase, 'downloading');
  assert.equal((await observed(flow, 'installing')).install?.phase, 'downloading');
  assert.equal(result.installs, 1);
  result.detect(installed);
  result.finish('complete');
  const done = await observed(flow, 'console');
  assert.equal(done.busy, false);
  assert.equal(done.version, '1.5.14');
  assert.equal(result.windows, 1);
});

test('installed CLI bypasses approval, reuses a live console, and relaunches an exited console', async () => {
  const { flow, result } = fixture(installed);
  flow.start('open');
  await observed(flow, 'console');
  flow.start('open');
  assert.equal((await observed(flow, 'console')).reusedConsole, true);
  assert.equal(result.windows, 1);
  result.canReuse = false;
  flow.start('open');
  assert.equal((await observed(flow, 'console')).reusedConsole, false);
  assert.equal(result.windows, 2);
  assert.equal(result.approvals, 0);
  result.confirm = false;
  flow.start('sign-out');
  await observed(flow, 'cancelled');
  assert.equal(result.windows, 2);
});

test('stale cancellation cannot cancel a retry or open a terminal after cancellation', async () => {
  const { flow, result } = fixture();
  const first = flow.start('open');
  await observed(flow, 'approval');
  result.approve(false);
  await observed(flow, 'cancelled');
  result.allowNextApproval();
  const second = flow.start('open');
  result.approve(true);
  await observed(flow, 'installing');
  assert.equal(flow.cancel(first.id!).canCancel, true);
  flow.cancel(second.id!);
  await observed(flow, 'cancelled');
  assert.equal(result.windows, 0);
});

test('setup checks discovery again after failed installation and skips an externally completed install', async () => {
  const { flow, result } = fixture();
  flow.start('open');
  result.approve(true);
  await observed(flow, 'installing');
  result.finish('error', 'Free disk space.');
  assert.match((await observed(flow, 'error')).error, /Free disk space/);
  result.detect(installed);
  flow.start('open');
  await observed(flow, 'console');
  assert.equal(result.installs, 1);
  assert.equal(result.approvals, 1);
});

test('setup rejects unsupported or missing configured executables without installing', async () => {
  const { flow, result } = fixture({
    ...installed,
    compatible: false,
    error: 'CLI does not support ACP.',
  });
  flow.start('open');
  assert.match((await observed(flow, 'error')).error, /support ACP/);
  result.detect({
    ...empty,
    configuredPath: installed.path,
    error: 'Configured executable unavailable.',
  });
  flow.start('open');
  assert.match((await observed(flow, 'error')).error, /Configured executable unavailable/);
  assert.equal(result.approvals, 0);
});

test('shutdown declines newly accepted installation and prevents a terminal launch', async () => {
  const { flow, result } = fixture();
  flow.start('open');
  await observed(flow, 'approval');
  await flow.shutdown();
  result.approve(true);
  await observed(flow, 'cancelled');
  assert.equal(result.installs, 0);
  assert.equal(result.windows, 0);
});
