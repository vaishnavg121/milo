import path from 'node:path';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import type { CliRuntimeId } from '../shared/runtimes';
import { decryptWindowsSecret, encryptWindowsSecret, isWindowsSecret } from './windowsSecrets';
import type { SecretStore } from './cliRuntimeService';

/**
 * API keys for the Codex and Claude Code API-key routes, encrypted with Windows DPAPI for the
 * current user. Keys never reach SQLite, logs, arguments, the renderer or other runtimes.
 */
export class CliRuntimeSecrets implements SecretStore {
  private present = new Set<CliRuntimeId>();
  constructor(private folder: string) {}

  private file(runtime: CliRuntimeId) {
    return path.join(this.folder, `cli-${runtime}.key`);
  }

  async load() {
    for (const runtime of ['codex', 'claude-code', 'cursor'] as const)
      try {
        if (isWindowsSecret(await readFile(this.file(runtime)))) this.present.add(runtime);
      } catch {
        /* No key saved. */
      }
  }

  has(runtime: CliRuntimeId) {
    return this.present.has(runtime);
  }

  async get(runtime: CliRuntimeId) {
    if (!this.present.has(runtime)) return null;
    try {
      return await decryptWindowsSecret(await readFile(this.file(runtime)));
    } catch {
      throw Error('The saved API key could not be decrypted for this Windows user. Add it again.');
    }
  }

  async set(runtime: CliRuntimeId, key: string) {
    if (!/^[\x21-\x7e]{20,400}$/.test(key)) throw Error('That does not look like an API key.');
    await mkdir(this.folder, { recursive: true });
    const temporary = `${this.file(runtime)}.${randomUUID()}.tmp`;
    await writeFile(temporary, await encryptWindowsSecret(key), { mode: 0o600, flag: 'wx' });
    await rename(temporary, this.file(runtime));
    this.present.add(runtime);
  }

  async remove(runtime: CliRuntimeId) {
    await unlink(this.file(runtime)).catch(() => {});
    this.present.delete(runtime);
  }
}
