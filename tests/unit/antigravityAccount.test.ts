import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { detectAntigravity, findAgy } from '../../src/main/antigravityDiscovery';
import { signOutOfCli } from '../../src/main/antigravityAccount';
import { AntigravityAdapter, scrubbedCliEnvironment } from '../../src/main/antigravityAdapter';
import { installFakeAgy } from '../support/fakeAgy';

const windows = process.platform === 'win32';

async function sandbox() {
  // Spaces, an apostrophe and non-ASCII characters, as in real Windows profile paths.
  const root = await mkdtemp(path.join(os.tmpdir(), "milo-agy Ünïcode 'test' "));
  const local = path.join(root, 'AppData', 'Local');
  await mkdir(local, { recursive: true });
  return { root, local };
}

test('stale PATH: the CLI is found in the default folder without PATH or a restart, and validated by running it', { skip: !windows }, async () => {
  const { root, local } = await sandbox();
  try {
    const fake = installFakeAgy(local);
    const env = { LOCALAPPDATA: local, PATH: '' };
    // Neither the process PATH nor the registry PATHs know about it.
    const found = await findAgy(env, null, root, null, [], []);
    assert.equal(found, fake.exe);
    // Registry PATH entries are honoured, including %VARIABLE% expansion.
    assert.equal(await findAgy({ PATH: '' }, null, root, null, [path.dirname(fake.exe)], []), fake.exe);
    assert.equal(await findAgy({ PATH: '' }, null, root, null, [], [path.dirname(fake.exe)]), fake.exe);
    const detection = await detectAntigravity(async () => found);
    assert.equal(detection.installed, true);
    assert.equal(detection.version, '1.5.16');
    assert.equal(detection.compatible, true);
    assert.equal(detection.isolationSupported, true);
    assert.equal(detection.modelListingSupported, true);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 });
  }
});

test('a directory or leftover update file is never treated as a working CLI', { skip: !windows }, async () => {
  const { root, local } = await sandbox();
  try {
    await mkdir(path.join(local, 'agy', 'bin', 'agy.exe'), { recursive: true });
    assert.equal(await findAgy({ LOCALAPPDATA: local, PATH: '' }, null, root, null, [], []), null);
    const missing = await detectAntigravity(async () => null);
    assert.equal(missing.installed, false);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 });
  }
});

test('official ACP sign-out removes the CLI sign-in and a fresh server confirms it', { skip: !windows }, async () => {
  const { root, local } = await sandbox();
  try {
    const fake = installFakeAgy(local, 'consumer');
    const phases: string[] = [];
    assert.equal(await signOutOfCli(fake.exe, root, (p) => phases.push(p)), 'signed-out');
    assert.deepEqual(phases, ['signing-out', 'verifying-sign-out']);
    assert.equal(fake.state().signedIn, 'none');
    assert.deepEqual(fake.state().log, ['logout']);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 });
  }
});

test('Milo never lets the server fall back to a stored personal sign-in', { skip: !windows }, async () => {
  const { root, local } = await sandbox();
  try {
    const fake = installFakeAgy(local, 'consumer');
    const launch = (file: string, cwd: string) =>
      spawn(file, ['acp'], { cwd, env: scrubbedCliEnvironment(), shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    // An adapter without a configured route refuses every authentication method.
    const bare = new AntigravityAdapter(root, { update: () => {}, permission: () => {}, closed: () => {} }, launch);
    await bare.start(fake.exe);
    for (const method of ['oauth-personal', 'terminal-login', 'oauth-business', 'gemini-api-key'])
      await assert.rejects(bare.authenticate(method), /Personal Google sign-in is not used by Milo/);
    bare.close();
    // A Gemini Enterprise connection cannot be satisfied by the personal sign-in.
    const enterprise = new AntigravityAdapter(
      root,
      { update: () => {}, permission: () => {}, closed: () => {} },
      launch,
      { geminiDir: path.join(root, 'profile'), authentication: 'oauth-business' },
    );
    await enterprise.start(fake.exe);
    await assert.rejects(enterprise.authenticate('oauth-personal'), /Personal Google sign-in/);
    const pending = enterprise.authenticate('oauth-business');
    // The official CLI opens the browser; the user completes a work-account sign-in.
    while (!fake.state().log.includes('browser-opened')) await new Promise((r) => setTimeout(r, 50));
    fake.set('business');
    await pending;
    await enterprise.session();
    assert.ok(enterprise.options.some((o) => o.category === 'model' && o.values.length));
    enterprise.close();
    assert.ok(!fake.state().log.some((l) => l.startsWith('unauthenticated-session')));
    assert.ok(fake.state().log.includes('session:oauth-business'));
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 });
  }
});

test('the CLI environment drops Milo keys and ADC settings but keeps the user profile', () => {
  const env = scrubbedCliEnvironment({
    GEMINI_API_KEY: 'k',
    GOOGLE_API_KEY: 'k',
    AGY_ADC_AUTH: '1',
    GOOGLE_APPLICATION_CREDENTIALS: 'c',
    MILO_TEST_DATA: 'd',
    OPENCODE_SERVER_PASSWORD: 'p',
    USERPROFILE: 'C:\\Users\\Someone',
    PATH: 'C:\\bin',
  });
  assert.deepEqual(Object.keys(env).sort(), ['AGY_CLI_DISABLE_AUTO_UPDATE', 'PATH', 'USERPROFILE']);
});
