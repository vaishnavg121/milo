import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  encryptWindowsSecret,
  decryptWindowsSecret,
  isWindowsSecret,
} from '../../src/main/windowsSecrets';
test('Windows user-bound secret protection survives independent processes and rejects corruption', async () => {
  const value = 'MILO-SYNTHETIC-WINDOWS-CREDENTIAL';
  const encrypted = await encryptWindowsSecret(value);
  assert(isWindowsSecret(encrypted));
  assert(!encrypted.includes(Buffer.from(value)));
  assert.equal(await decryptWindowsSecret(encrypted), value);
  const damaged = Buffer.from(encrypted);
  damaged[damaged.length - 1] ^= 255;
  await assert.rejects(decryptWindowsSecret(damaged), /protection did not complete/);
  await assert.rejects(decryptWindowsSecret(Buffer.from('invalid')), /format/);
});
