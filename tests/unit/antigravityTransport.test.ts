import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { mkdtemp, mkdir, symlink, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AntigravityAdapter, acpResourceAllowed } from '../../src/main/antigravityAdapter';
const fixture = fileURLToPath(new URL('../fixtures/antigravity-stdio.mjs', import.meta.url));
test('ACP native stdio handshake, chunks, errors and owned subprocess shutdown use a synthetic server', async () => {
  let child: ChildProcessWithoutNullStreams | null = null;
  const text: string[] = [];
  const adapter = new AntigravityAdapter(
    os.tmpdir(),
    {
      update: ({ update }) => {
        if (update.sessionUpdate === 'agent_message_chunk' && update.content.type === 'text')
          text.push(update.content.text);
      },
      permission: () => assert.fail('Unexpected permission'),
      closed: () => {},
    },
    (_file, cwd) =>
      (child = spawn(process.execPath, [fixture], {
        cwd,
        windowsHide: true,
        shell: false,
        stdio: ['pipe', 'pipe', 'pipe'],
      })),
  );
  try {
    await assert.rejects(adapter.start('relative-agy.exe'), /absolute/);
    await adapter.start(process.execPath);
    assert.equal(adapter.initialized?.protocolVersion, 1);
    assert.equal(await adapter.session(), 'stdio-fixture-session');
    assert.equal((await adapter.prompt('fixture-only')).stopReason, 'end_turn');
    assert.deepEqual(text, ['OK']);
    await assert.rejects(adapter.prompt('error'), /Synthetic error/);
  } finally {
    if (child) {
      const c = child as ChildProcessWithoutNullStreams;
      const exited =
        c.exitCode === null && c.signalCode === null ? once(c, 'exit') : Promise.resolve();
      adapter.close();
      await exited;
    }
  }
});
test('oversized native protocol input fails closed and releases the subprocess', async () => {
  let child: ChildProcessWithoutNullStreams | null = null;
  const adapter = new AntigravityAdapter(
    os.tmpdir(),
    { update: () => {}, permission: () => {}, closed: () => {} },
    (_file, cwd) =>
      (child = spawn(process.execPath, [fixture, 'oversized'], {
        cwd,
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      })),
  );
  try {
    await assert.rejects(adapter.start(process.execPath));
  } finally {
    adapter.close();
    if (child && (child as ChildProcessWithoutNullStreams).exitCode === null)
      await once(child, 'exit');
  }
});
test('ACP approval boundary rejects protected files, outside roots and junction escapes including new files', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo070-scope-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'milo070-outside-'));
  try {
    await mkdir(path.join(root, 'inside'));
    await symlink(
      outside,
      path.join(root, 'escape'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    assert.equal(await acpResourceAllowed(root, 'inside/new.txt'), true);
    for (const resource of [
      '../outside.txt',
      '.git/config',
      '.env',
      '.env.local',
      '.aws/credentials',
      '.codex/settings.json',
      'escape/new.txt',
      'inside/file:stream',
      outside,
    ])
      assert.equal(await acpResourceAllowed(root, resource), false, resource);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});
