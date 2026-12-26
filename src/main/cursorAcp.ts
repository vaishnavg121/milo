import os from 'node:os';
import path from 'node:path';
import { readdir, readFile, stat } from 'node:fs/promises';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { CliModel } from '../shared/runtimes';
import { JsonLineRpc } from './jsonLineRpc';
import { assertSafeArguments, runtimeEnvironment, type RouteCredential } from './cliRuntimeEnv';

/**
 * Cursor's official CLI ("Cursor Agent") over its documented ACP server (`agent acp`).
 *
 * Verified on 2026.11.22-e9042b2 (docs/RUNTIMES_CURSOR.md):
 * - `initialize` offers one auth method, `cursor_login`, which reuses the CLI's own
 *   `agent login`; Milo never sees or stores the token.
 * - Sessions expose two select options: `mode` (agent | plan | ask) and `model` (exact values,
 *   with Cursor's own parameters such as `[effort=high]`; other values are rejected).
 * - In Agent mode, shell commands ask for permission, but the edit tool writes files without
 *   asking, even outside the session folder and with `--sandbox enabled`. Milo therefore runs
 *   Cursor only in Ask mode (read-only, verified) and keeps Work mode blocked.
 */

export type CursorLaunch = { file: string; args: string[] };

const VERSION_DIR = /^(\d{4})\.(\d{1,2})\.(\d{1,2})(?:-(\d{2})-(\d{2})-(\d{2}))?-[a-f0-9]+$/;

/** Sort key for Cursor's version folders, the same rule as its own launcher. */
export function cursorVersionKey(name: string) {
  const m = name.match(VERSION_DIR);
  if (!m) return null;
  const pad = (s: string | undefined) => (s || '0').padStart(2, '0');
  return Number(`${m[1]}${pad(m[2])}${pad(m[3])}${pad(m[4])}${pad(m[5])}${pad(m[6])}`);
}

/**
 * From the folder holding `cursor-agent.cmd`: the newest version folder's bundled node.exe and
 * index.js. Milo starts that program directly (no shell), as Cursor's launcher would.
 */
export async function resolveCursorLaunch(root: string): Promise<CursorLaunch | null> {
  let names: string[];
  try {
    names = await readdir(path.join(root, 'versions'));
  } catch {
    return null;
  }
  const versions = names
    .map((name) => ({ name, key: cursorVersionKey(name) }))
    .filter((v): v is { name: string; key: number } => v.key !== null)
    .sort((a, b) => b.key - a.key);
  for (const { name } of versions) {
    const dir = path.join(root, 'versions', name);
    try {
      if ((await stat(path.join(dir, 'node.exe'))).isFile() && (await stat(path.join(dir, 'index.js'))).isFile())
        return { file: path.join(dir, 'node.exe'), args: [path.join(dir, 'index.js')] };
    } catch {
      /* Incomplete version folder: try the next. */
    }
  }
  return null;
}

/** Cursor's documented arguments that approve actions without asking. Milo never produces them. */
const CURSOR_FORBIDDEN = /^(--force|-f|--yolo|--approve-mcps|--trust|--auto-review)$/i;

export function assertSafeCursorArguments(args: string[]) {
  for (const [i, arg] of args.entries()) {
    if (CURSOR_FORBIDDEN.test(arg)) throw Error(`Refusing unsafe Cursor argument: ${arg}`);
    if (arg === '--sandbox' && args[i + 1] !== 'enabled') throw Error('Refusing to disable Cursor’s sandbox.');
  }
  return assertSafeArguments(args);
}

/** The environment for a Cursor child: allowlisted variables, the route's own key only. */
export function cursorEnvironment(credential: RouteCredential, source: NodeJS.ProcessEnv = process.env) {
  const env = runtimeEnvironment('cursor', credential, source);
  env.CURSOR_INVOKED_AS = 'agent.cmd';
  return env;
}

const effortParam = /(?:^|[[,])(?:effort|reasoning_effort|reasoning)=([\w-]+)/;

/** Cursor's model option values, as Milo models. Effort is part of the value and fixed by Cursor. */
export function cursorModels(configOptions: any[] | undefined, images = false): CliModel[] {
  const option = (configOptions || []).find((o) => o?.id === 'model' && o.type === 'select');
  return ((option?.options || []) as { value: string; name: string }[])
    .filter((o) => typeof o.value === 'string' && o.value.length > 0 && o.value.length <= 200)
    .map((o) => ({
      id: o.value,
      name: o.value === 'default[]' ? 'Auto (Cursor chooses)' : String(o.name || o.value),
      efforts: [],
      defaultEffort: null,
      fixedEffort: o.value.match(effortParam)?.[1] || null,
      verified: true,
      images,
      isDefault: o.value === 'default[]',
    }));
}

export type CursorSessionEvents = {
  update: (update: any) => void;
  /** Answer one permission request with one of the offered option ids (or null to cancel). */
  permission: (params: any) => Promise<string | null>;
};

type Launch = (file: string, args: string[], env: NodeJS.ProcessEnv) => ChildProcessWithoutNullStreams;
const launchProcess: Launch = (file, args, env) =>
  spawn(file, args, { cwd: os.tmpdir(), env, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });

/** One `agent acp` process per sign-in route; several sessions can share it. */
export class CursorAcp {
  stopped = false;
  initialized: any = null;
  private child: ChildProcessWithoutNullStreams | null = null;
  private rpc: JsonLineRpc | null = null;
  private sessions = new Map<string, CursorSessionEvents>();
  private loading = new Set<string>();

  constructor(
    private launch: CursorLaunch,
    private credential: RouteCredential,
    private closed: (reason: string) => void,
    private spawnProcess: Launch = launchProcess,
  ) {}

  private peer() {
    if (!this.rpc || this.stopped) throw Error('Cursor is not running.');
    return this.rpc;
  }

  async start() {
    const args = assertSafeCursorArguments([...this.launch.args, 'acp']);
    this.child = this.spawnProcess(this.launch.file, args, cursorEnvironment(this.credential));
    // stderr may contain account details: drained, never stored.
    this.child.stderr.on('data', () => {});
    this.child.on('error', () => this.close('Cursor could not start.'));
    this.child.on('exit', () => this.close('The Cursor process ended.'));
    this.rpc = new JsonLineRpc(this.child.stdin, this.child.stdout, {
      notification: (method, params) => {
        if (method !== 'session/update' || !params?.sessionId) return;
        if (this.loading.has(params.sessionId)) return; // Replayed history is already in Milo.
        this.sessions.get(params.sessionId)?.update(params.update);
      },
      request: async (method, params) => {
        if (method !== 'session/request_permission') throw Error(`Milo does not provide ${method}.`);
        const handler = this.sessions.get(params?.sessionId);
        const choice = handler ? await handler.permission(params) : null;
        const offered = (params?.options || []).some((o: any) => o.optionId === choice);
        return choice && offered ? { outcome: { outcome: 'selected', optionId: choice } } : { outcome: { outcome: 'cancelled' } };
      },
      closed: (reason) => this.close(reason),
    }, { jsonrpc: true });
    this.initialized = await this.peer().request('initialize', {
      protocolVersion: 1,
      clientInfo: { name: 'milo', title: 'Milo', version: '0' },
      // Cursor's own tools stay in Cursor; Milo does not offer file or terminal access to it.
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
    }, 30000);
    if (this.initialized?.protocolVersion !== 1) throw Error('Unsupported ACP protocol version from Cursor.');
    if (!(this.initialized?.authMethods || []).some((m: any) => m?.id === 'cursor_login'))
      throw Error('This Cursor CLI does not offer its own sign-in over ACP.');
    // Reuses the CLI's own sign-in (or the API key given to this child only).
    await this.peer().request('authenticate', { methodId: 'cursor_login' }, 60000);
    return this.initialized;
  }

  /**
   * Cursor's service sometimes drops a connection while setting up a session ("Internal error",
   * details "read ECONNRESET"). Setup (never a prompt) is retried once; any error keeps Cursor's
   * own details so the reason is visible.
   */
  private async withRetry<T>(work: () => Promise<T>): Promise<T> {
    const transient = (e: any) => /ECONNRESET|ETIMEDOUT|ENOTFOUND|aborted|socket hang up/i.test(String(e?.data?.details || e?.message || ''));
    const detailed = (e: any) => {
      const details = typeof e?.data?.details === 'string' ? e.data.details : '';
      return details && !String(e.message).includes(details) ? Object.assign(Error(`${e.message} (${details})`), { code: e.code, data: e.data }) : e;
    };
    try {
      return await work();
    } catch (e) {
      if (!transient(e) || this.stopped) throw detailed(e);
      await new Promise((r) => setTimeout(r, 1000));
      try {
        return await work();
      } catch (again) {
        throw detailed(again);
      }
    }
  }

  get canLoad() {
    return Boolean(this.initialized?.agentCapabilities?.loadSession);
  }

  get images() {
    return Boolean(this.initialized?.agentCapabilities?.promptCapabilities?.image);
  }

  hasSession(id: string) {
    return this.sessions.has(id);
  }

  /** `mcpServers`: Milo's plugin servers for this conversation (ACP stdio entries); empty otherwise. */
  async newSession(cwd: string, events: CursorSessionEvents, mcpServers: unknown[] = []) {
    const result = await this.withRetry(() => this.peer().request('session/new', { cwd, mcpServers }, 60000));
    const id = String(result?.sessionId || '');
    if (!id) throw Error('Cursor did not create a session.');
    this.sessions.set(id, events);
    return { sessionId: id, configOptions: result.configOptions as any[] };
  }

  async loadSession(sessionId: string, cwd: string, events: CursorSessionEvents, mcpServers: unknown[] = []) {
    if (!this.canLoad) throw Error('This Cursor CLI cannot reopen sessions.');
    this.loading.add(sessionId);
    this.sessions.set(sessionId, events);
    try {
      const result = await this.withRetry(() => this.peer().request('session/load', { sessionId, cwd, mcpServers }, 120000));
      return { sessionId, configOptions: (result?.configOptions || []) as any[] };
    } catch (e) {
      this.sessions.delete(sessionId);
      throw e;
    } finally {
      this.loading.delete(sessionId);
    }
  }

  async setOption(sessionId: string, configId: 'mode' | 'model', value: string) {
    const result = await this.peer().request('session/set_config_option', { sessionId, configId, value }, 30000);
    const current = (result?.configOptions || []).find((o: any) => o.id === configId)?.currentValue;
    if (current !== value) throw Error(`Cursor did not apply ${configId} ${value}.`);
    return result.configOptions as any[];
  }

  /** Resolves with Cursor's stop reason (end_turn, cancelled, max_tokens, refusal, …). */
  async prompt(sessionId: string, text: string, images: string[] = []): Promise<string> {
    const pictures = this.images ? await Promise.all(images.map(async (file) => ({ type: 'image', mimeType: file.endsWith('.png') ? 'image/png' : file.endsWith('.webp') ? 'image/webp' : file.endsWith('.gif') ? 'image/gif' : 'image/jpeg', data: (await readFile(file)).toString('base64') }))) : [];
    const result = await this.peer().request('session/prompt', { sessionId, prompt: [{ type: 'text', text }, ...pictures] }, 0);
    return String(result?.stopReason || 'end_turn');
  }

  cancel(sessionId: string) {
    this.rpc?.notify('session/cancel', { sessionId });
  }

  forget(sessionId: string) {
    this.sessions.delete(sessionId);
  }

  close(reason = 'Cursor was closed.') {
    if (this.stopped) return;
    this.stopped = true;
    this.rpc?.close(reason);
    try {
      this.child?.kill();
    } catch {
      /* Already gone. */
    }
    this.sessions.clear();
    this.closed(reason);
  }
}
