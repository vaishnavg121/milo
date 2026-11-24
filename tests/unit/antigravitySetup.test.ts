import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { AntigravitySetup, type SetupTerminal } from '../../src/main/antigravitySetup';
import { LogoutUnsupportedError } from '../../src/main/antigravityAdapter';
import { authorizationUrl, validAuthorizationUrl } from '../../src/main/antigravityAccount';
import type {
  AntigravityDetection,
  AntigravityInstallState,
  AntigravitySetupState,
} from '../../src/shared/antigravity';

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
  path: 'C:\\Program Files\\Ünïcode CLI\\agy.exe',
  version: '1.5.16',
};
const signInText =
  'Open this link in a browser to log in with Google:\r\n\r\n  https://accounts.google.com/o/oauth2/auth?client_id=fixture&redirect_uri=urn%3Aietf&state=s1\r\n\r\nThen paste the authorization code, or the full URL of the page you land on, and press Enter:\r\n';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => (resolve = complete));
  return { promise, resolve };
}

/** A fake PTY session: tests decide the printed text and the exit code. */
function fakeTerminal(args: string[]) {
  const exit = deferred<number | null>();
  let running = true;
  let text = '';
  const terminal: SetupTerminal & { args: string[]; print: (t: string) => void; exit: (c: number | null) => void } = {
    args,
    info: { id: `t-${Math.random()}`, pid: 1, cwd: 'C:\\Temp\\Milo-Antigravity-Setup-x' },
    exited: exit.promise,
    output: () => text,
    running: () => running,
    close: () => {
      if (running) {
        running = false;
        exit.resolve(null);
      }
    },
    print: (t) => (text += t),
    exit: (code) => {
      running = false;
      exit.resolve(code);
    },
  };
  return terminal;
}

function fixture(initial: AntigravityDetection = empty) {
  let detection = initial;
  let active = false;
  let download: AntigravityInstallState = { phase: 'idle', bytes: 0, version: '', error: '', signature: '', sha512: '' };
  let completion = deferred<AntigravityInstallState>();
  let approved = deferred<boolean>();
  const result = {
    approvals: 0,
    installs: 0,
    checks: 0,
    confirm: true,
    confirmations: [] as [string, number][],
    terminals: [] as ReturnType<typeof fakeTerminal>[],
    browser: [] as string[],
    browserFails: false,
    sessions: 0,
    stopped: 0,
    signOut: 'signed-out' as 'signed-out' | 'still-signed-in' | 'unsupported',
    signOuts: 0,
    approve: (value: boolean) => approved.resolve(value),
    detect: (value: AntigravityDetection) => (detection = value),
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
    confirmAccountAction: async (action, count) => {
      result.confirmations.push([action, count]);
      return result.confirm;
    },
    googleSessions: () => result.sessions,
    stopGoogleSessions: async () => {
      result.stopped += result.sessions;
      result.sessions = 0;
    },
    openTerminal: async (_executable, args) => {
      const t = fakeTerminal(args);
      result.terminals.push(t);
      return t;
    },
    openBrowser: async (url) => {
      if (result.browserFails) throw Error('no browser');
      result.browser.push(url);
    },
    signOut: async (_executable, progress) => {
      result.signOuts++;
      progress('signing-out');
      progress('verifying-sign-out');
      if (result.signOut === 'unsupported') throw new LogoutUnsupportedError();
      return result.signOut;
    },
    pollMs: 1,
    signInTimeoutMs: 2000,
  });
  return { flow, result };
}

async function observed(flow: AntigravitySetup, phase: AntigravitySetupState['phase'], ms = 1500) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const next = flow.snapshot();
    if (next.phase === phase) return next;
    await delay(2);
  }
  assert.fail(`Expected ${phase}; got ${flow.snapshot().phase} (${flow.snapshot().error})`);
}

test('authorization URL is read only from Google’s own HTTPS sign-in page, even when wrapped', () => {
  assert.equal(
    authorizationUrl(signInText),
    'https://accounts.google.com/o/oauth2/auth?client_id=fixture&redirect_uri=urn%3Aietf&state=s1',
  );
  // ConPTY wrapping and colour codes do not break the link.
  const wrapped = '\u001b[1mOpen this link\u001b[0m\r\n  https://accounts.google.com/o/oauth2/au\r\nth?client_id=a&state=b\r\n\r\nThen paste';
  assert.equal(authorizationUrl(wrapped), 'https://accounts.google.com/o/oauth2/auth?client_id=a&state=b');
  for (const bad of [
    'http://accounts.google.com/o/oauth2/auth',
    'https://accounts.google.com.evil.test/o/oauth2/auth',
    'https://evil.test/o/oauth2/auth',
    'https://user@accounts.google.com/o/oauth2/auth',
    'https://accounts.google.com:444/o/oauth2/auth',
    'https://accounts.google.com/ServiceLogin',
  ])
    assert.equal(validAuthorizationUrl(bad), null, bad);
  assert.equal(authorizationUrl('no link here'), null);
});

test('an installed CLI goes straight to Google sign-in: no download, approval or restart', async () => {
  const { flow, result } = fixture(installed);
  const first = flow.start('sign-in');
  // Duplicate clicks return the same operation.
  assert.equal(flow.start('sign-in').id, first.id);
  assert.equal(flow.start('sign-out').id, first.id);
  await observed(flow, 'awaiting-sign-in');
  assert.equal(result.installs, 0);
  assert.equal(result.approvals, 0);
  assert.equal(result.terminals.length, 1);
  assert.deepEqual(result.terminals[0].args, ['acp', '--login']);
  assert.equal(flow.snapshot().executable, installed.path);
  result.terminals[0].print(signInText);
  await delay(20);
  assert.equal(result.browser.length, 1, 'the CLI’s own sign-in page opens once in the system browser');
  assert.equal(flow.snapshot().authorizationOrigin, 'https://accounts.google.com');
  assert.equal(flow.snapshot().browserOpened, true);
  assert.equal(flow.snapshot().signIn, 'unknown', 'opening a browser is not a sign-in');
  await flow.openBrowser(first.id!);
  assert.equal(result.browser.length, 2);
  result.terminals[0].exit(0);
  const done = await observed(flow, 'signed-in');
  assert.equal(done.signIn, 'completed');
  assert.equal(done.terminalExitCode, 0);
  assert.equal(done.busy, false);
});

test('a failed, cancelled or timed-out sign-in is reported from the real exit, never as success', async () => {
  const { flow, result } = fixture(installed);
  flow.start('sign-in');
  await observed(flow, 'awaiting-sign-in');
  result.terminals[0].exit(1);
  const failed = await observed(flow, 'error');
  assert.match(failed.error, /exited with code 1/);
  assert.equal(failed.signIn, 'unknown');

  const cancel = flow.start('sign-in');
  await observed(flow, 'awaiting-sign-in');
  assert.equal(flow.snapshot().canCancel, true);
  flow.cancel('stale-operation-id');
  assert.equal(flow.snapshot().phase, 'awaiting-sign-in', 'a stale cancel is ignored');
  flow.cancel(cancel.id!);
  assert.equal((await observed(flow, 'cancelled')).signIn, 'unknown');

  result.browserFails = true;
  flow.start('sign-in');
  await observed(flow, 'awaiting-sign-in');
  result.terminals.at(-1)!.print(signInText);
  await delay(20);
  assert.equal(flow.snapshot().browserOpened, false, 'a browser failure leaves the link in the terminal');
  const timedOut = await observed(flow, 'error', 4000);
  assert.match(timedOut.error, /timed out/);
});

test('missing CLI asks once, installs, rediscovers and continues to sign-in automatically', async () => {
  const { flow, result } = fixture(empty);
  flow.start('sign-in');
  await observed(flow, 'approval');
  result.approve(true);
  await observed(flow, 'installing');
  assert.equal(result.installs, 1);
  result.detect(installed);
  result.finish('complete');
  await observed(flow, 'awaiting-sign-in');
  assert.equal(result.approvals, 1);
  assert.deepEqual(result.terminals[0].args, ['acp', '--login']);
});

test('declined, cancelled or failed installation stops safely; a parallel install is detected', async () => {
  const declined = fixture(empty);
  declined.flow.start('sign-in');
  await observed(declined.flow, 'approval');
  declined.result.approve(false);
  await observed(declined.flow, 'cancelled');
  assert.equal(declined.result.installs, 0);

  const failed = fixture(empty);
  failed.flow.start('sign-in');
  await observed(failed.flow, 'approval');
  failed.result.approve(true);
  await observed(failed.flow, 'installing');
  failed.result.finish('error', 'Not enough disk space.');
  assert.match((await observed(failed.flow, 'error')).error, /disk space/);
  assert.equal(failed.result.terminals.length, 0);

  // The installer failed but another process finished an installation meanwhile.
  const raced = fixture(empty);
  raced.flow.start('sign-in');
  await observed(raced.flow, 'approval');
  raced.result.approve(true);
  await observed(raced.flow, 'installing');
  raced.result.detect(installed);
  raced.result.finish('error', 'The executable already exists.');
  await observed(raced.flow, 'awaiting-sign-in');
});

test('incompatible or missing configured CLI blocks without installing another binary', async () => {
  const old = fixture({ ...installed, compatible: false, error: 'This CLI did not confirm ACP support.' });
  old.flow.start('sign-in');
  assert.match((await observed(old.flow, 'incompatible')).error, /ACP support/);
  const configured = fixture({ ...empty, configuredPath: 'D:\\missing\\agy.exe', error: 'The configured Antigravity executable is unavailable.' });
  configured.flow.start('sign-in');
  await observed(configured.flow, 'error');
  assert.equal(configured.result.approvals + configured.result.installs, 0);
});

test('sign-out asks first, stops only Google-backed sessions, and verifies the result', async () => {
  const { flow, result } = fixture(installed);
  result.sessions = 2;
  result.confirm = false;
  flow.start('sign-out');
  await observed(flow, 'cancelled');
  assert.deepEqual(result.confirmations, [['sign-out', 2]]);
  assert.equal(result.signOuts + result.stopped, 0, 'declining changes nothing');

  result.confirm = true;
  flow.start('sign-out');
  const done = await observed(flow, 'signed-out');
  assert.equal(result.stopped, 2);
  assert.equal(done.signIn, 'signed-out');
  assert.ok(done.signInCheckedAt);

  result.signOut = 'still-signed-in';
  flow.start('sign-out');
  assert.match((await observed(flow, 'error')).error, /still found a Google sign-in/);
  result.signOut = 'unsupported';
  flow.start('sign-out');
  assert.match((await observed(flow, 'error')).error, /\/logout/);

  const missing = fixture(empty);
  missing.flow.start('sign-out');
  assert.match((await observed(missing.flow, 'error')).error, /not installed/);
  assert.equal(missing.result.approvals, 0, 'sign-out never offers an installation');
});

test('change account signs out, verifies, then starts a fresh Google sign-in', async () => {
  const { flow, result } = fixture(installed);
  flow.start('switch-account');
  await observed(flow, 'awaiting-sign-in');
  assert.equal(result.signOuts, 1);
  assert.equal(flow.snapshot().signIn, 'signed-out');
  result.terminals[0].exit(0);
  assert.equal((await observed(flow, 'signed-in')).signIn, 'completed');

  // A failed sign-out never continues to a new sign-in.
  result.signOut = 'still-signed-in';
  flow.start('switch-account');
  await observed(flow, 'error');
  assert.equal(result.terminals.length, 1);
});

test('Open Antigravity CLI runs the interactive CLI in a setup terminal and finishes', async () => {
  const { flow, result } = fixture(installed);
  const started = flow.start('open-cli');
  const open = await observed(flow, 'cli-open');
  assert.deepEqual(result.terminals[0].args, []);
  assert.equal(open.busy, false);
  assert.equal(open.terminal?.id, result.terminals[0].info.id);
  flow.dismiss(started.id!);
  assert.equal(flow.snapshot().phase, 'idle');
});

test('shutdown cancels the sign-in terminal and installer', async () => {
  const { flow, result } = fixture(installed);
  flow.start('sign-in');
  await observed(flow, 'awaiting-sign-in');
  await flow.shutdown();
  await observed(flow, 'cancelled');
  assert.equal(result.terminals[0].running(), false);
  assert.equal(flow.start('sign-in').phase, 'cancelled', 'no new work after shutdown');
});
