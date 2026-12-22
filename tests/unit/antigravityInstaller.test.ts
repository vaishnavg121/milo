import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { AntigravityInstaller, officialManifest } from '../../src/main/antigravityInstaller';
const bytes = Buffer.from('synthetic binary; never executed'),
  sha512 = createHash('sha512').update(bytes).digest('hex');
const manifest = {
  version: '1.5.14',
  url: 'https://storage.googleapis.com/antigravity-public/antigravity-cli/fixture/cli.exe',
  sha512,
};
async function settled(installer: AntigravityInstaller) {
  for (let i = 0; i < 300; i++) {
    const s = installer.snapshot();
    if (['complete', 'error', 'cancelled'].includes(s.phase)) return s;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw Error('Installer did not settle');
}
test('installer accepts only official fixed-source HTTPS manifests and published SHA-512', () => {
  assert.equal(officialManifest(manifest).version, '1.5.14');
  for (const patch of [
    { url: 'http://storage.googleapis.com/antigravity-public/antigravity-cli/a.exe' },
    { url: 'https://storage.googleapis.com/foreign/a.exe' },
    { url: 'https://user:pass@storage.googleapis.com/antigravity-public/antigravity-cli/a.exe' },
    { sha512: 'bad' },
    { version: 'x;exit' },
  ])
    assert.throws(() => officialManifest({ ...manifest, ...patch }));
});
test('missing-CLI installer verifies hash and signature before executing, and never overwrites an existing binary', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo072-install-'));
  const target = path.join(root, 'bin', 'agy.exe'),
    executed: string[] = [];
  const request = (async (url: string) =>
    url.endsWith('.json') ? new Response(JSON.stringify(manifest)) : new Response(bytes)) as any;
  const run = (async (file: string) => {
    executed.push(file);
    return {
      stdout: file.endsWith('powershell.exe')
        ? JSON.stringify({ status: 'Valid', subject: 'CN=Google LLC' })
        : '1.5.14',
      stderr: '',
    };
  }) as any;
  try {
    const installer = new AntigravityInstaller(path.join(root, 'stage'), target, request, run);
    installer.start();
    const s = await settled(installer);
    assert.equal(s.phase, 'complete');
    assert.equal(s.sha512, sha512);
    assert.equal(executed.length, 2);
    assert((await readFile(target)).equals(bytes));
    installer.start();
    assert.equal((await settled(installer)).phase, 'error');
    assert((await readFile(target)).equals(bytes));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test('download checksum failure does not execute or install anything', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo072-badhash-'));
  let calls = 0;
  try {
    const installer = new AntigravityInstaller(
      root,
      path.join(root, 'agy.exe'),
      (async (url: string) =>
        url.endsWith('.json')
          ? new Response(JSON.stringify({ ...manifest, sha512: '0'.repeat(128) }))
          : new Response(bytes)) as any,
      (async () => {
        calls++;
        throw Error('must not execute');
      }) as any,
    );
    installer.start();
    const s = await settled(installer);
    assert.equal(s.phase, 'error');
    assert.match(s.error, /SHA-512/);
    assert.equal(calls, 0);
    await assert.rejects(readFile(path.join(root, 'agy.exe')));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test('installer rejects a bad signature and supports cancellation before binary execution', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo072-cancel-'));
  try {
    const bad = new AntigravityInstaller(
      root,
      path.join(root, 'agy.exe'),
      (async (url: string) =>
        url.endsWith('.json')
          ? new Response(JSON.stringify(manifest))
          : new Response(bytes)) as any,
      (async () => ({
        stdout: JSON.stringify({ status: 'HashMismatch', subject: 'CN=Google LLC' }),
        stderr: '',
      })) as any,
    );
    bad.start();
    assert.match((await settled(bad)).error, /signature/);
    await assert.rejects(readFile(path.join(root, 'agy.exe')));
    const cancel = new AntigravityInstaller(
      root,
      path.join(root, 'agy.exe'),
      (async (_url: string, options: any) =>
        new Promise((_resolve, reject) =>
          options.signal.addEventListener('abort', () => reject(Error('Cancelled'))),
        )) as any,
    );
    cancel.start();
    cancel.cancel();
    assert.equal((await settled(cancel)).phase, 'cancelled');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
