import path from 'node:path';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { decryptWindowsSecret, encryptWindowsSecret, isWindowsSecret } from './windowsSecrets';

type Crypto = { encrypt: (v: string) => Promise<Buffer>; decrypt: (v: Buffer) => Promise<string>; valid: (v: Buffer) => boolean };
const dpapi: Crypto = { encrypt: encryptWindowsSecret, decrypt: decryptWindowsSecret, valid: isWindowsSecret };

/**
 * Plugin secrets (API keys, tokens, OAuth tokens), encrypted with Windows DPAPI for the current user,
 * one file per value. They never reach SQLite, the renderer, logs, telemetry or Jev; they go only to
 * the process or request that needs them.
 */
export class PluginSecrets {
  constructor(private folder: string, private crypto: Crypto = dpapi) {}
  private file(plugin: string, name: string) {
    return path.join(this.folder, `${plugin}.${createHash('sha256').update(name).digest('hex').slice(0, 16)}.secret`);
  }
  async set(plugin: string, name: string, value: string) {
    await mkdir(this.folder, { recursive: true });
    const target = this.file(plugin, name);
    const tmp = `${target}.${process.pid}.tmp`;
    await writeFile(tmp, await this.crypto.encrypt(value));
    await rename(tmp, target);
  }
  async get(plugin: string, name: string) {
    try {
      const raw = await readFile(this.file(plugin, name));
      return this.crypto.valid(raw) ? await this.crypto.decrypt(raw) : null;
    } catch {
      return null;
    }
  }
  async has(plugin: string, name: string) {
    return (await this.get(plugin, name)) !== null;
  }
  async remove(plugin: string, name: string) {
    await rm(this.file(plugin, name), { force: true });
  }
  /** Every secret of one plugin (on removal). */
  async removeAll(plugin: string) {
    const files = await readdir(this.folder).catch(() => [] as string[]);
    await Promise.all(files.filter((f) => f.startsWith(`${plugin}.`) && f.endsWith('.secret')).map((f) => rm(path.join(this.folder, f), { force: true })));
  }
}
