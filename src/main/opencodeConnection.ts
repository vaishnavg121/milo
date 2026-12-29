import { spawn, execFile, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { OpenCode, type OpenCodeClient } from '@opencode/client';
import { selectedDirectory } from './policy';

const execute = promisify(execFile);
export type OpenCodeInstallation = {
  installed: boolean;
  version: string;
  compatible: boolean;
  executable?: string;
};
export async function detectOpenCode(
  searchPath = process.env.PATH || '',
): Promise<OpenCodeInstallation> {
  const candidates: string[] = [];
  for (const directory of searchPath.split(path.delimiter).filter(Boolean)) {
    candidates.push(path.join(directory, 'opencode.exe'));
    // Official npm v2 shim delegates to this native executable; never shell-evaluate a shim.
    candidates.push(
      path.join(directory, 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe'),
    );
  }
  for (const executable of [...new Set(candidates)]) {
    if (!existsSync(executable)) continue;
    try {
      const result = await execute(executable, ['--version'], {
        windowsHide: true,
        timeout: 8000,
        maxBuffer: 4096,
      });
      const version = result.stdout
        .trim()
        .match(/(?:opencode\s+v?)?(\d+\.\d+\.\d+)(?:[-+][\w.-]+)?$/i)?.[1];
      if (version)
        return { installed: true, version, compatible: Number(version.split('.')[0]) >= 2, executable };
    } catch {}
  }
  return { installed: false, version: '', compatible: false };
}
/** Adds services and Milo's own plugin to the settings that OpenCode gets from its environment. What the user has there stays, and wins. */
export function withProviders(own: string | undefined, providers: Record<string, object>, plugins: string[] = []): string {
  if (!own?.trim()) return JSON.stringify({ providers, ...(plugins.length ? { plugins } : {}) });
  try {
    const config = JSON.parse(own);
    if (config && typeof config === 'object' && !Array.isArray(config)) return JSON.stringify({ ...config, providers: { ...providers, ...config.providers }, ...(plugins.length ? { plugins: [...plugins, ...(Array.isArray(config.plugins) ? config.plugins : [])] } : {}) });
  } catch {}
  return own;
}
export class OpenCodeConnection {
  installation: OpenCodeInstallation = { installed: false, version: '', compatible: false };
  /**
   * Whether `installation` reflects a real check. Before the first inspect() it is only a default,
   * and must never be reported as "not installed" (that sent every fresh session to Settings).
   */
  checked = false;
  private inspecting: Promise<OpenCodeInstallation> | null = null;
  private child: ChildProcessWithoutNullStreams | null = null;
  private starting: Promise<OpenCodeClient> | null = null;
  private current: OpenCodeClient | null = null;
  private directory = '';
  private stopping = false;
  private generation = 0;
  constructor(
    private detect = detectOpenCode,
    private options: {
      /** Added to the program's environment (Milo's own check of a new version). */
      env?: NodeJS.ProcessEnv;
      /** Why this version may not run, or an empty string. */
      blocked?: (installation: OpenCodeInstallation) => Promise<string>;
      /** Services that OpenCode does not know by itself, as they are now. */
      providers?: () => Record<string, object> | null;
      /** The folder of Milo's plugin that lets an agent show its plan (see planPlugin.ts). */
      plan?: () => string | null;
    } = {},
  ) {}
  get connected() {
    return (
      this.current !== null &&
      this.child !== null &&
      this.child.exitCode === null &&
      !this.child.killed
    );
  }
  async inspect() {
    // Single flight: views asking at once share one detection.
    this.inspecting ||= this.detect()
      .then((installation) => {
        this.installation = installation;
        this.checked = true;
        return installation;
      })
      .finally(() => {
        this.inspecting = null;
      });
    return this.inspecting;
  }
  async connect(directory: string): Promise<OpenCodeClient> {
    const canonical = selectedDirectory(directory);
    if (this.starting) {
      await this.starting;
      return this.connect(canonical);
    }
    if (this.connected && canonical === this.directory) {
      try {
        await this.current!.server.info({ signal: AbortSignal.timeout(5000) });
        return this.current!;
      } catch {
        await this.close();
      }
    }
    if (this.child) await this.close();
    this.starting = this.start(canonical);
    try {
      return await this.starting;
    } finally {
      this.starting = null;
    }
  }
  private async start(directory: string) {
    const installation = await this.inspect();
    if (!installation.installed || !installation.executable)
      throw new Error(
        'OpenCode is not installed. Install the official OpenCode v2 CLI, then retry.',
      );
    if (!installation.compatible)
      throw new Error(
        `OpenCode ${installation.version} is too old for Milo. Update it to version 2 or newer, then retry.`,
      );
    const blocked = await this.options.blocked?.(installation);
    if (blocked) throw new Error(blocked);
    this.stopping = false;
    const generation = ++this.generation;
    const password = randomBytes(32).toString('base64url');
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      OPENCODE_PASSWORD: password,
      OPENCODE_SERVER_PASSWORD: password,
      OPENCODE_CLIENT: 'Milo',
      ...this.options.env,
    };
    const providers = this.options.providers?.();
    const plan = this.options.plan?.();
    if (providers || plan) env.OPENCODE_CONFIG_CONTENT = withProviders(env.OPENCODE_CONFIG_CONTENT, providers || {}, plan ? [plan] : []);
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.MILO_TEST_DATA;
    for (const key of Object.keys(env)) if (/JEV/i.test(key)) delete env[key];
    const child = spawn(
      installation.executable,
      ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0'],
      { cwd: directory, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
    );
    this.child = child;
    this.directory = directory;
    child.stderr.on('data', () => {}); // Never relay raw provider logs, config, or credential diagnostics.
    child.on('error', () => {});
    child.on('exit', () => {
      if (this.child === child) {
        this.current = null;
        this.child = null;
      }
    });
    try {
      const baseUrl = await new Promise<string>((resolve, reject) => {
        let buffer = '';
        const timer = setTimeout(
          () =>
            finish(
              new Error('OpenCode service startup timed out. Check OpenCode setup and retry.'),
            ),
          60000,
        );
        const exited = () =>
          finish(
            new Error(
              'OpenCode service exited before it became ready. Run OpenCode setup, then retry.',
            ),
          );
        const data = (chunk: Buffer) => {
          buffer += chunk.toString();
          if (buffer.length > 65536) buffer = buffer.slice(-4096);
          let end: number;
          while ((end = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, end);
            buffer = buffer.slice(end + 1);
            try {
              const packet: unknown = JSON.parse(line);
              if (
                !packet ||
                typeof packet !== 'object' ||
                !('url' in packet) ||
                typeof packet.url !== 'string'
              )
                continue;
              const url = new URL(packet.url);
              if (
                url.protocol !== 'http:' ||
                url.hostname !== '127.0.0.1' ||
                !url.port ||
                url.username ||
                url.password ||
                url.pathname !== '/' ||
                url.search ||
                url.hash
              )
                continue;
              finish(null, url.origin);
            } catch {}
          }
        };
        const finish = (error: Error | null, url?: string) => {
          clearTimeout(timer);
          child.stdout.off('data', data);
          child.off('exit', exited);
          child.off('error', exited);
          error ? reject(error) : resolve(url!);
        };
        child.stdout.on('data', data);
        child.once('exit', exited);
        child.once('error', exited);
      });
      child.stdout.on('data', () => {});
      const client = OpenCode.make({
        baseUrl,
        headers: {
          Authorization: `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}`,
        },
        fetch: async (input, init) => {
          const target = new URL(input instanceof Request ? input.url : input.toString());
          if (target.origin !== baseUrl)
            throw new Error('OpenCode request left its managed service.');
          return fetch(input, {
            ...init,
            redirect: 'error',
            signal: init?.signal || AbortSignal.timeout(15000),
          });
        },
      });
      const info = await client.server.info({ signal: AbortSignal.timeout(15000) });
      if (!info.version || info.pid !== child.pid)
        throw new Error(
          'OpenCode service identity or API version did not match the managed process.',
        );
      // Check authentication is enforced, not merely accepted when credentials are supplied.
      const anonymous = await fetch(`${baseUrl}/api/info`, {
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
      await anonymous.body?.cancel();
      if (anonymous.status !== 401)
        throw new Error('OpenCode service did not enforce authentication. Connection refused.');
      if (generation !== this.generation || this.stopping)
        throw new Error('OpenCode connection cancelled.');
      this.current = client;
      return client;
    } catch (error) {
      await this.close();
      throw error;
    }
  }
  async close() {
    this.stopping = true;
    ++this.generation;
    this.current = null;
    const child = this.child;
    this.child = null;
    if (!child) return;
    // The documented stdio lease shuts down only this server when stdin closes.
    child.stdin.end();
    if (child.exitCode === null && !child.killed) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 4000);
        child.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
      });
      if (child.exitCode === null) child.kill();
    }
    child.stdout.removeAllListeners('data');
    child.stderr.removeAllListeners('data');
  }
}
