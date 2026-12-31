import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { version as miloVersion } from '../../package.json';
import type { CliAccount, CliModel, CliRateLimit } from '../shared/runtimes';
import { JsonLineRpc } from './jsonLineRpc';
import { assertSafeArguments, assertSafeCodexPolicy, runtimeEnvironment, type RouteCredential } from './cliRuntimeEnv';
import { codexAnswerResponse } from '../shared/questions';
import { planNote } from '../shared/planNote';
import { acpResourceAllowed } from './antigravityAdapter';

export type CodexMode = 'chat' | 'work';
export type CodexApprovalDecision = 'accept' | 'acceptForSession' | 'decline' | 'cancel';
export type CodexThreadEvents = {
  notification: (method: string, params: any) => void;
  approval: (request: {
    kind: 'command' | 'file' | 'tool';
    params: any;
    paths: string[];
    /** A file change that removes or moves a file. */
    deletes?: boolean;
  }) => Promise<CodexApprovalDecision>;
  /** A documented `item/tool/requestUserInput` question; null when the user dismissed it. */
  question?: (params: any) => Promise<Record<string, string[]> | null>;
};

/** Thread and turn policies Milo sends on every call; nothing comes from ~/.codex/config.toml. */
export function codexPolicies(mode: CodexMode, cwd: string) {
  const thread = {
    cwd,
    sandbox: mode === 'work' ? 'workspace-write' : 'read-only',
    // 'untrusted': Codex asks before any command not on its trusted read-only list.
    // ('on-request' let commands run unasked inside the sandbox; check (b) failed with it.)
    approvalPolicy: 'untrusted',
    approvalsReviewer: 'user',
  } as const;
  const turn = {
    cwd,
    // 'untrusted': Codex asks before any command not on its trusted read-only list.
    // ('on-request' let commands run unasked inside the sandbox; check (b) failed with it.)
    approvalPolicy: 'untrusted',
    approvalsReviewer: 'user',
    sandboxPolicy:
      mode === 'work'
        ? { type: 'workspaceWrite', writableRoots: [], networkAccess: false }
        : { type: 'readOnly', networkAccess: false },
  } as const;
  assertSafeCodexPolicy(thread);
  assertSafeCodexPolicy(turn);
  return { thread, turn };
}

/** Codex's own web search in one conversation. Left out: as Codex does it by itself. */
type WebSearch = 'live' | 'cached' | 'disabled';

/** Codex homes that Milo owns (an API key or an added account) start without the person's own Codex settings. */
const ownHome = (route: RouteCredential['route']) => route !== 'subscription';

/**
 * Arguments for one app-server process:
 * - no app connectors and no user-configured MCP servers, so Milo sessions never silently gain
 *   external tools (mail, browser, ...);
 * - the API-key route keeps credentials in memory only.
 */
export function codexArguments(route: RouteCredential['route'], platform: NodeJS.Platform = process.platform) {
  return assertSafeArguments([
    'app-server',
    // Desktop-app features that add tools (connectors, plugins, computer and browser use).
    ...['apps', 'plugins', 'computer_use', 'browser_use', 'browser_use_external', 'in_app_browser'].flatMap((f) => ['--disable', f]),
    ...(route === 'api-key' ? ['-c', 'cli_auth_credentials_store="ephemeral"'] : []),
    // A new home has no Windows sandbox, and Codex would run approved commands without one. "unelevated" needs no
    // administrator. "elevated" must never be set up here: its setup gives the two Windows accounts that all Codex
    // homes share new passwords, which breaks the sandbox of the person's own Codex.
    ...(platform === 'win32' && ownHome(route) ? ['-c', 'windows.sandbox="unelevated"'] : []),
  ]);
}

/** Hosts the Codex CLI may send the user to for ChatGPT sign-in. */
export function validCodexLoginUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (!['auth.openai.com', 'chatgpt.com', 'auth0.openai.com'].includes(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

type Launch = (file: string, args: string[], env: NodeJS.ProcessEnv) => ChildProcessWithoutNullStreams;
const launch: Launch = (file, args, env) =>
  spawn(file, args, { env, cwd: os.tmpdir(), shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });

/** One long-lived `codex app-server` for one credential route. */
export class CodexAppServer {
  private child: ChildProcessWithoutNullStreams | null = null;
  private rpc: JsonLineRpc | null = null;
  private sandboxed = false;
  private threads = new Map<string, { root: string; events: CodexThreadEvents; files: Map<string, { paths: string[]; deletes: boolean }> }>();
  private loginWaiters = new Map<string, (ok: boolean, error: string) => void>();
  /** Thread config that turns off every MCP server the user configured for their own Codex use. */
  private isolation: { mcp_servers: Record<string, { enabled: false }> } | null = null;
  stopped = false;
  account: CliAccount | null = null;

  constructor(
    private executable: string,
    private credential: RouteCredential,
    private onClosed: (reason: string) => void,
    private spawnProcess: Launch = launch,
  ) {}

  async start() {
    const env = runtimeEnvironment('codex', this.credential);
    this.child = this.spawnProcess(this.executable, codexArguments(this.credential.route), env);
    // Diagnostics on stderr are never shown as assistant output or persisted.
    this.child.stderr.on('data', () => {});
    this.child.on('error', () => this.rpc?.close('Codex could not start.'));
    this.child.on('exit', () => this.rpc?.close('Codex stopped.'));
    this.rpc = new JsonLineRpc(this.child.stdin, this.child.stdout, {
      notification: (method, params) => this.notification(method, params),
      request: (method, params) => this.serverRequest(method, params),
      closed: (reason) => this.close(reason),
    });
    // experimentalApi: needed for item/tool/requestUserInput (Codex's structured questions).
    await this.rpc.request('initialize', { clientInfo: { name: 'milo', title: 'Milo', version: miloVersion }, capabilities: { experimentalApi: true } }, 30000);
    this.rpc.notify('initialized');
    // Fail closed: without the list of configured MCP servers, Milo cannot keep them out.
    const listed: any = await this.rpc.request('mcpServerStatus/list', {}, 30000);
    const servers: any[] = listed?.data || listed?.servers || [];
    this.isolation = { mcp_servers: Object.fromEntries(servers.map((m) => [String(m.name), { enabled: false as const }])) };
    if (this.credential.route === 'api-key')
      await this.rpc.request('account/login/start', { type: 'apiKey', apiKey: this.credential.key }, 30000);
    this.account = await this.readAccount();
    const expected = this.credential.route === 'api-key' ? 'apiKey' : 'chatgpt';
    // The route must be exactly what the user chose; never continue on another account.
    if (this.account.signedIn && this.account.method !== expected)
      throw Error(
        `Codex reports a ${this.account.method} sign-in, but this connection uses ${expected === 'chatgpt' ? 'your ChatGPT plan' : 'an OpenAI API key'}. Nothing was sent.`,
      );
    return this.account;
  }

  private peer() {
    if (!this.rpc || this.rpc.closed) throw Error('Codex is not running.');
    return this.rpc;
  }

  async readAccount(): Promise<CliAccount> {
    const result = await this.peer().request('account/read', { refreshToken: false }, 30000);
    const account = result?.account;
    return {
      checked: true,
      checkedAt: new Date().toISOString(),
      signedIn: Boolean(account),
      method: account?.type || 'none',
      plan: account?.type === 'chatgpt' ? account.planType || null : null,
      error: '',
      email: typeof account?.email === 'string' ? account.email : null,
    };
  }

  async models(): Promise<CliModel[]> {
    const models: CliModel[] = [];
    let cursor: string | null = null;
    do {
      const page: any = await this.peer().request('model/list', { cursor, includeHidden: false }, 30000);
      for (const m of page?.data || [])
        if (!m.hidden)
          models.push({
            id: String(m.model || m.id),
            name: String(m.displayName || m.model || m.id),
            efforts: (m.supportedReasoningEfforts || []).map((e: any) => String(e.reasoningEffort)),
            defaultEffort: m.defaultReasoningEffort ? String(m.defaultReasoningEffort) : null,
            verified: true,
            images: (m.inputModalities || ['text', 'image']).includes('image'),
            isDefault: Boolean(m.isDefault),
            ...(m.description ? { description: String(m.description).slice(0, 300) } : {}),
          });
      cursor = page?.nextCursor || null;
    } while (cursor && models.length < 500);
    return models;
  }

  async rateLimits(): Promise<CliRateLimit[]> {
    const result: any = await this.peer().request('account/rateLimits/read', {}, 30000);
    const snapshot = result?.rateLimits;
    const window = (label: string, w: any): CliRateLimit | null =>
      w ? { label, usedPercent: typeof w.usedPercent === 'number' ? w.usedPercent : null, resetsAt: w.resetsAt ? new Date(w.resetsAt * 1000).toISOString() : null } : null;
    return [
      window(snapshot?.primary?.windowDurationMins ? `${Math.round(snapshot.primary.windowDurationMins / 60)}-hour limit` : 'Short limit', snapshot?.primary),
      window(snapshot?.secondary?.windowDurationMins ? `${Math.round(snapshot.secondary.windowDurationMins / 1440)}-day limit` : 'Long limit', snapshot?.secondary),
    ].filter((v): v is CliRateLimit => Boolean(v));
  }

  /** Fails closed: in a home that Milo owns, no turn starts unless Codex reports its Windows sandbox as ready. */
  async requireSandbox(platform: NodeJS.Platform = process.platform) {
    if (platform !== 'win32' || !ownHome(this.credential.route) || this.sandboxed) return;
    const status = await this.sandboxReady();
    if (status !== 'ready')
      throw Error(`Codex’s Windows sandbox is not ready for this account (${status}), so nothing was sent. A rule on this computer may block it. Your main Codex account is not affected.`);
    this.sandboxed = true;
  }

  async sandboxReady() {
    const result: any = await this.peer().request('windowsSandbox/readiness', {}, 30000);
    return String(result?.status || 'unknown');
  }

  async startThread(root: string, mode: CodexMode, model: string | null, events: CodexThreadEvents, plugins: Record<string, unknown> = {}, search?: WebSearch, plan = false, /** Codex keeps no file of it. */ secret = false) {
    const { thread } = codexPolicies(mode, root);
    const result: any = await this.peer().request('thread/start', { ...thread, ...(secret ? { ephemeral: true } : {}), model, config: this.threadConfig(plugins, search, plan), ...(await this.instructions(root, plan)) }, 60000);
    const id = String(result.thread.id);
    this.threads.set(id, { root, events, files: new Map() });
    return id;
  }

  async resumeThread(id: string, root: string, mode: CodexMode, model: string | null, events: CodexThreadEvents, plugins: Record<string, unknown> = {}, search?: WebSearch, plan = false) {
    const { thread } = codexPolicies(mode, root);
    await this.peer().request('thread/resume', { ...thread, threadId: id, model, excludeTurns: true, config: this.threadConfig(plugins, search, plan), ...(await this.instructions(root, plan)) }, 60000);
    this.threads.set(id, { root, events, files: new Map() });
    return id;
  }

  /** Asks for the whole plan first. It takes the place of the user's own `developer_instructions`, so those go along; if they cannot be read, nothing is asked. */
  private async instructions(cwd: string, plan: boolean) {
    if (!plan) return {};
    try {
      const read: any = await this.peer().request('config/read', { cwd, includeLayers: false }, 15000);
      if (!read?.config) return {};
      return { developerInstructions: [read.config.developer_instructions, planNote('your update_plan tool')].filter(Boolean).join('\n\n') };
    } catch {
      return {};
    }
  }

  /**
   * Your own Codex MCP servers stay off; Milo's plugin servers for this conversation are added.
   * Since 0.152 Codex has its list of steps only when it is switched on. Older versions do not know the setting and have the list anyway.
   */
  private threadConfig(plugins: Record<string, unknown> = {}, search?: WebSearch, plan = false) {
    if (!this.isolation) throw Error('Codex tool isolation is not ready.');
    return { mcp_servers: { ...this.isolation.mcp_servers, ...plugins }, ...(search ? { web_search: search } : {}), ...(plan ? { 'tools.update_plan.enabled': true } : {}) };
  }

  /** True when this app-server already has the thread open (no resume needed). */
  hasThread(threadId: string) {
    return this.threads.has(threadId);
  }

  forget(threadId: string) {
    this.threads.delete(threadId);
  }

  async startTurn(threadId: string, text: string, mode: CodexMode, model: string | null, effort: string | null, images: string[] = []) {
    const thread = this.threads.get(threadId);
    if (!thread) throw Error('This Codex conversation is not open.');
    const { turn } = codexPolicies(mode, thread.root);
    const result: any = await this.peer().request(
      'turn/start',
      { ...turn, threadId, input: [{ type: 'text', text, text_elements: [] }, ...images.map((path) => ({ type: 'localImage', path }))], model, effort },
      60000,
    );
    return String(result.turn.id);
  }

  async interrupt(threadId: string, turnId: string) {
    await this.peer().request('turn/interrupt', { threadId, turnId }, 15000);
  }

  /** Codex's own ChatGPT sign-in. Returns the URL to open in the system browser. */
  async startChatgptLogin() {
    const result: any = await this.peer().request('account/login/start', { type: 'chatgpt' }, 30000);
    const url = validCodexLoginUrl(String(result.authUrl || ''));
    if (!url) throw Error('Codex returned an unexpected sign-in address. Nothing was opened.');
    const loginId = String(result.loginId);
    const done = new Promise<{ ok: boolean; error: string }>((resolve) =>
      this.loginWaiters.set(loginId, (ok, error) => resolve({ ok, error })),
    );
    return { url, loginId, done };
  }

  /** A sign-in with a code that works in any browser, also on another device. */
  async startCodeLogin() {
    const result: any = await this.peer().request('account/login/start', { type: 'chatgptDeviceCode' }, 30000);
    const url = validCodexLoginUrl(String(result.verificationUrl || ''));
    const code = String(result.userCode || '');
    if (!url || !/^[A-Z0-9-]{4,20}$/i.test(code)) throw Error('Codex returned an unexpected sign-in address. Nothing was opened.');
    const loginId = String(result.loginId);
    const done = new Promise<{ ok: boolean; error: string }>((resolve) =>
      this.loginWaiters.set(loginId, (ok, error) => resolve({ ok, error })),
    );
    return { url, code, loginId, done };
  }

  async cancelLogin(loginId: string) {
    await this.peer().request('account/login/cancel', { loginId }, 15000).catch(() => {});
    this.loginWaiters.get(loginId)?.(false, 'Sign-in was cancelled.');
    this.loginWaiters.delete(loginId);
  }

  async logout() {
    await this.peer().request('account/logout', {}, 30000);
    return this.readAccount();
  }

  private notification(method: string, params: any) {
    if (method === 'account/login/completed') {
      // Late news of a cancelled sign-in must not end the next one.
      const key = String(params?.loginId || (this.loginWaiters.size === 1 ? [...this.loginWaiters.keys()][0] : ''));
      this.loginWaiters.get(key)?.(Boolean(params?.success), params?.error || '');
      this.loginWaiters.delete(key);
      return;
    }
    const thread = params?.threadId ? this.threads.get(String(params.threadId)) : undefined;
    if (!thread) return; // Events for other or closed threads never cross conversations.
    if (method === 'item/started' && params.item?.type === 'fileChange')
      thread.files.set(
        String(params.item.id),
        {
          paths: (params.item.changes || []).flatMap((c: any) => [String(c.path || ''), ...(c.kind?.move_path ? [String(c.kind.move_path)] : [])]),
          // Only changes Codex names as adding or updating in place count as plain edits.
          deletes: (params.item.changes || []).some((c: any) => !/^(add|update)$/.test(String(c.kind?.type ?? c.kind ?? '')) || Boolean(c.kind?.move_path)),
        },
      );
    thread.events.notification(method, params);
  }

  private async serverRequest(method: string, params: any): Promise<unknown> {
    const thread = params?.threadId ? this.threads.get(String(params.threadId)) : undefined;
    if (method === 'item/commandExecution/requestApproval' || method === 'item/fileChange/requestApproval') {
      if (!thread) return { decision: 'decline' };
      const kind = method.includes('commandExecution') ? 'command' : 'file';
      const change = thread.files.get(String(params.itemId));
      const paths =
        kind === 'command'
          ? [String(params.cwd || thread.root)]
          : [...(change?.paths || []), ...(params.grantRoot ? [String(params.grantRoot)] : [])];
      // Anything aimed outside the open workspace is declined before the user is asked.
      const resolved = paths.filter(Boolean).map((p) => path.resolve(thread.root, p));
      // Junction-aware: the real path of the nearest existing ancestor must stay inside too.
      const allowed = await Promise.all(resolved.map((p) => acpResourceAllowed(thread.root, p)));
      if (allowed.some((ok) => !ok)) return { decision: 'decline' };
      // A file change whose targets Milo has not seen cannot be checked, so it is not offered.
      if (kind === 'file' && !resolved.length) return { decision: 'decline' };
      const decision = await thread.events.approval({ kind, params, paths: resolved, ...(kind === 'file' ? { deletes: change?.deletes ?? true } : {}) });
      return { decision };
    }
    if (method === 'item/tool/requestUserInput') {
      if (!thread) throw Error('This conversation is not active in Milo.');
      const answers = thread.events.question ? await thread.events.question(params) : null;
      if (!answers) throw Error('The user dismissed the question in Milo.');
      return codexAnswerResponse(answers);
    }
    // MCP tool approvals (default_tools_approval_mode = prompt) are shown in Milo like any other approval.
    if (/mcp/i.test(method) && /approval/i.test(method)) {
      if (!thread) return { decision: 'decline' };
      const decision = await thread.events.approval({ kind: 'tool', params, paths: [] });
      return { decision };
    }
    if (/mcp/i.test(method) && /elicit/i.test(method)) {
      if (!thread) return { action: 'decline' };
      const decision = await thread.events.approval({ kind: 'tool', params, paths: [] });
      return { action: decision === 'decline' ? 'decline' : 'accept', content: {} };
    }
    // Other interactive requests (permission profiles, dynamic tool calls, elicitation) are not supported.
    if (method.endsWith('requestApproval') || method === 'applyPatchApproval' || method === 'execCommandApproval')
      return { decision: 'denied' };
    throw Error(`Milo does not support ${method}.`);
  }

  close(reason = 'Codex stopped.') {
    if (this.stopped) return;
    this.stopped = true;
    this.rpc?.close(reason);
    try {
      this.child?.stdin.end();
      this.child?.kill();
    } catch {}
    for (const waiter of this.loginWaiters.values()) waiter(false, reason);
    this.loginWaiters.clear();
    this.onClosed(reason);
  }
}
