import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {
  findAgy,
  validateAgyExecutable,
  detectAntigravity,
} from '../../src/main/antigravityDiscovery';
import { prepareGeminiProfile } from '../../src/main/antigravityProfile';
import { acpLaunchArguments, AntigravityAdapter } from '../../src/main/antigravityAdapter';

test('discovery finds LOCALAPPDATA agy/bin and honors an explicit path without fallback', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo071-discovery-'));
  try {
    const local = path.join(root, 'local'),
      bin = path.join(local, 'agy', 'bin');
    await mkdir(bin, { recursive: true });
    const file = path.join(bin, process.platform === 'win32' ? 'agy.exe' : 'agy');
    await writeFile(file, 'Synthetic path fixture; never executed');
    const env = { LOCALAPPDATA: local, PATH: '' };
    assert.equal(await findAgy(env, null, root, null, [], []), file);
    assert.equal(await findAgy(env, path.join(root, 'missing.exe'), root, null, [], []), null);
    assert.equal(await findAgy(env, file, root, null, [], []), file);
    await assert.rejects(validateAgyExecutable('relative.exe'), /absolute/);
    await assert.rejects(validateAgyExecutable(bin), /executable/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test('discovery runs local help only and verifies isolated-profile flags before native connection', async () => {
  const commands: string[] = [];
  const d = await detectAntigravity(
    async () => path.resolve('agy.exe'),
    async (_file, args) => {
      commands.push(args.join(' '));
      return args[0] === '--version'
        ? '1.5.7'
        : 'ACP --gemini-dir --include-default-customizations --disable-telemetry';
    },
  );
  assert.deepEqual(commands, ['--version', '--help', 'acp --help']);
  assert.equal(d.version, '1.5.7');
  assert.equal(d.isolationSupported, true);
  assert.equal(
    commands.some((c) => /models|agents|login/.test(c)),
    false,
  );
  const old = await detectAntigravity(
    async () => path.resolve('agy.exe'),
    async (_file, args) => (args[0] === '--version' ? '1.0.0' : 'ACP'),
  );
  assert.equal(old.compatible, true);
  assert.equal(old.isolationSupported, false);
});
test('Milo-owned API-key profile contains no credentials and denies metadata-time tools', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo071-profile-'));
  try {
    const profile = await prepareGeminiProfile(root);
    const s = JSON.parse(
      await readFile(path.join(profile, 'antigravity-cli', 'settings.json'), 'utf8'),
    );
    assert.equal(s.modelProvider, 'gemini');
    assert.equal(s.toolPermission, 'request-review');
    assert.deepEqual(s.permissions.allow, []);
    for (const action of ['read_file', 'write_file', 'command', 'mcp'])
      assert.ok(s.permissions.deny.includes(`${action}(*)`));
    assert.equal(JSON.stringify(s).includes('GEMINI_API_KEY'), false);
    assert.deepEqual(acpLaunchArguments({ geminiDir: profile, authentication: 'gemini-api-key' }), [
      'acp',
      '--gemini-dir',
      profile,
      '--include-default-customizations=false',
      '--disable-telemetry',
    ]);
    assert.throws(
      () => acpLaunchArguments({ geminiDir: 'relative', authentication: 'gemini-api-key' }),
      /absolute/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test('consumer and terminal sign-in cannot be invoked through the ACP adapter', async () => {
  const a = new AntigravityAdapter(os.tmpdir(), {
    update: () => {},
    permission: () => {},
    closed: () => {},
  });
  await assert.rejects(a.authenticate('oauth-personal'), /Personal Google sign-in is not used by Milo/);
  await assert.rejects(a.authenticate('terminal-login'), /Personal Google sign-in is not used by Milo/);
});
