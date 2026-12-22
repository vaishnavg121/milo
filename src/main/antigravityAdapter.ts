import * as acp from '@agentclientprotocol/sdk';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { Readable, Writable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { realpath } from 'node:fs/promises';
import { version } from '../../package.json';
import type { AcpActivity, AcpOption, AcpPermission } from '../shared/antigravity';

export function sessionOptions(options: acp.SessionConfigOption[] = []): AcpOption[] {
  return options
    .filter((o) => o.type === 'select')
    .map((o) => ({
      id: o.id,
      name: o.name,
      category: o.category || '',
      currentValue: o.currentValue,
      values: o.options
        .flatMap((v) => ('options' in v ? v.options : [v]))
        .map((v) => ({ value: v.value, name: v.name })),
    }));
}
export type AcpHooks = {
  update: (update: acp.SessionNotification) => void;
  permission: (request: AcpPermission) => void;
  closed: () => void;
};
export async function acpResourceAllowed(root: string, resource: string): Promise<boolean> {
  if (
    !resource ||
    resource.includes('\0') ||
    /(^|[\\/])(\.git|\.env(?:\.[^\\/]*)?|\.aws|\.codex|\.agents)([\\/]|$)/i.test(resource)
  )
    return false;
  const target = path.resolve(root, resource);
  const within = (candidate: string) => {
    const r = path.relative(root, candidate);
    return r !== '..' && !r.startsWith(`..${path.sep}`) && !path.isAbsolute(r);
  };
  if (!within(target) || path.relative(root, target).includes(':')) return false;
  // Check the closest existing ancestor too, so a new file beneath a junction cannot escape.
  let ancestor = target;
  while (within(ancestor)) {
    try {
      return within(await realpath(ancestor));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') return false;
    }
    const parent = path.dirname(ancestor);
    if (parent === ancestor) return false;
    ancestor = parent;
  }
  return false;
}
import type { ConnectionAuthentication } from '../shared/connections';
export type AcpLaunchOptions = {
  geminiDir: string;
  authentication: ConnectionAuthentication;
  environment?: NodeJS.ProcessEnv;
};
/** Thrown when the installed ACP server does not advertise the official logout method. */
export class LogoutUnsupportedError extends Error {}
/** JSON-RPC code the official server returns when no usable sign-in exists. */
export const AUTHENTICATION_REQUIRED = -32000;
/**
 * Environment for any Antigravity process Milo starts on behalf of the official CLI's own
 * sign-in (setup terminal, sign-out, verification). Milo's own API keys and ADC settings
 * never reach these processes, so they cannot mask or replace the CLI's Google sign-in.
 */
export function scrubbedCliEnvironment(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env = { ...source };
  for (const key of Object.keys(env))
    if (
      /^(?:MILO_.*|JEV.*|ELECTRON_RUN_AS_NODE|GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GEMINI_BASE_URL|GOOGLE_GENAI_USE_VERTEXAI|AGY_ADC_AUTH|GOOGLE_APPLICATION_CREDENTIALS|GOOGLE_CLOUD_PROJECT|GOOGLE_CLOUD_LOCATION|OPENCODE_(?:SERVER_)?PASSWORD)$/i.test(
        key,
      )
    )
      delete env[key];
  env.AGY_CLI_DISABLE_AUTO_UPDATE = 'true';
  return env;
}
export function acpLaunchArguments(options?: AcpLaunchOptions): string[] {
  if (!options) return ['acp'];
  if (!path.isAbsolute(options.geminiDir))
    throw Error('An absolute Milo-owned CLI profile is required.');
  return [
    'acp',
    '--gemini-dir',
    options.geminiDir,
    '--include-default-customizations=false',
    '--disable-telemetry',
  ];
}
const launchAcp = (
  file: string,
  cwd: string,
  options?: AcpLaunchOptions,
): ChildProcessWithoutNullStreams => {
  const env = { ...(options?.environment || process.env) };
  env.AGY_CLI_DISABLE_AUTO_UPDATE = 'true';
  if (options) {
    delete env.AGY_ADC_AUTH;
    delete env.GOOGLE_GENAI_USE_VERTEXAI;
    // A Gemini Enterprise connection must never be satisfied by a stray API key.
    if (options.authentication !== 'gemini-api-key') delete env.GEMINI_API_KEY;
  }
  return spawn(file, acpLaunchArguments(options), {
    cwd,
    env,
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
};
export class AntigravityAdapter {
  connection: acp.ClientConnection | null = null;
  initialized: acp.InitializeResponse | null = null;
  sessionId: string | null = null;
  options: AcpOption[] = [];
  private child: ChildProcessWithoutNullStreams | null = null;
  private pending = new Map<
    string,
    { request: AcpPermission; resolve: (reply: acp.RequestPermissionResponse) => void }
  >();
  private loading = false;
  private running = false;
  private cancelling = false;
  private stopped = false;
  private turnId = 0;
  constructor(
    private cwd: string,
    private hooks: AcpHooks,
    private launchProcess = launchAcp,
    private launchOptions?: AcpLaunchOptions,
  ) {}
  async start(file: string) {
    if (!path.isAbsolute(file)) throw Error('An absolute native CLI path is required.');
    this.child = this.launchProcess(file, this.cwd, this.launchOptions);
    // Drain stderr without persisting credentials, auth URLs, prompts, or protocol payloads.
    this.child.stderr.on('data', () => {});
    this.child.stdin.on('error', () => this.close());
    this.child.on('error', () => this.close());
    this.child.on('exit', () => this.close());
    await this.connect(
      acp.ndJsonStream(
        Writable.toWeb(this.child.stdin) as WritableStream<Uint8Array>,
        Readable.toWeb(this.child.stdout) as ReadableStream<Uint8Array>,
        { maxMessageBytes: 2 * 1024 * 1024 },
      ),
    );
  }
  async connect(target: acp.Stream | acp.AgentApp) {
    const client = acp
      .client({ name: 'milo' })
      .onNotification(acp.methods.client.session.update, ({ params }) => {
        if (params.sessionId !== this.sessionId || this.loading) return;
        if (params.update.sessionUpdate === 'config_option_update')
          this.options = sessionOptions(params.update.configOptions);
        this.hooks.update(params);
      })
      .onRequest(acp.methods.client.session.requestPermission, ({ params }) =>
        this.permission(params),
      );
    this.connection = 'readable' in target ? client.connect(target) : client.connect(target);
    void this.connection.closed.then(() => this.close());
    try {
      this.initialized = await this.connection.agent.request(
        acp.methods.agent.initialize,
        {
          protocolVersion: 1,
          clientInfo: { name: 'milo', title: 'Milo', version },
          // Native file/terminal tools are not delegated to untrusted renderer content.
          clientCapabilities: {
            fs: { readTextFile: false, writeTextFile: false },
            terminal: false,
          },
        },
        { stopWaitingOnCancel: true, cancellationSignal: AbortSignal.timeout(15000) },
      );
      if (this.initialized.protocolVersion !== 1)
        throw Error('Unsupported ACP protocol version. Milo requires version 1.');
      return this.initialized;
    } catch (e) {
      this.close();
      throw e;
    }
  }
  async authenticate(methodId: string) {
    // Google's FAQ forbids third-party apps from using personal Antigravity sign-in.
    // Only the route configured for this connection is ever requested.
    if (
      methodId === 'oauth-personal' ||
      methodId === 'terminal-login' ||
      !this.launchOptions ||
      methodId !== this.launchOptions.authentication
    )
      throw Error(
        'Milo uses only the Gemini API key or Gemini Enterprise route configured for this connection. Personal Google sign-in is not used by Milo.',
      );
    if (
      !this.initialized?.authMethods?.some(
        (m) => m.id === methodId && !('type' in m && m.type === 'terminal'),
      )
    )
      throw Error('This authentication method is not offered by the native ACP server.');
    await this.peer().request(
      acp.methods.agent.authenticate,
      { methodId },
      { stopWaitingOnCancel: true, cancellationSignal: AbortSignal.timeout(methodId === 'oauth-business' ? 600000 : 180000) },
    );
  }
  /** Official ACP sign-out. Removes the CLI's stored Google sign-in for this Windows user. */
  async logout() {
    if (!this.initialized?.agentCapabilities?.auth?.logout) throw new LogoutUnsupportedError();
    await this.peer().request(
      acp.methods.agent.logout,
      {},
      { stopWaitingOnCancel: true, cancellationSignal: AbortSignal.timeout(20000) },
    );
  }
  /**
   * Verification only: asks a fresh, unauthenticated server for a session. The documented
   * response without a sign-in is "Authentication required" (-32000). If a session is
   * created instead, it is discarded without any prompt or configuration.
   */
  async requiresAuthentication(): Promise<boolean> {
    try {
      await this.peer().request(
        acp.methods.agent.session.new,
        { cwd: this.cwd, mcpServers: [] },
        { stopWaitingOnCancel: true, cancellationSignal: AbortSignal.timeout(20000) },
      );
      return false;
    } catch (error) {
      if ((error as { code?: number }).code === AUTHENTICATION_REQUIRED) return true;
      throw error;
    }
  }
  async session(remoteId?: string) {
    if (this.running) throw Error('Stop the current turn first.');
    const peer = this.peer();
    this.loading = true;
    this.sessionId = remoteId || null;
    try {
      const capabilities = this.initialized?.agentCapabilities;
      let result: acp.NewSessionResponse | acp.LoadSessionResponse | acp.ResumeSessionResponse;
      if (!remoteId)
        result = await peer.request(
          acp.methods.agent.session.new,
          { cwd: this.cwd, mcpServers: [] },
          { stopWaitingOnCancel: true, cancellationSignal: AbortSignal.timeout(20000) },
        );
      else if (capabilities?.sessionCapabilities?.resume)
        result = await peer.request(
          acp.methods.agent.session.resume,
          { sessionId: remoteId, cwd: this.cwd, mcpServers: [] },
          { stopWaitingOnCancel: true, cancellationSignal: AbortSignal.timeout(20000) },
        );
      else if (capabilities?.loadSession)
        result = await peer.request(
          acp.methods.agent.session.load,
          { sessionId: remoteId, cwd: this.cwd, mcpServers: [] },
          { stopWaitingOnCancel: true, cancellationSignal: AbortSignal.timeout(20000) },
        );
      else
        throw Error(
          'This server cannot resume the saved session. Its history is preserved. Start a new conversation.',
        );
      this.sessionId = 'sessionId' in result ? result.sessionId : remoteId!;
      this.options = sessionOptions(result.configOptions || []);
      return this.sessionId;
    } finally {
      this.loading = false;
    }
  }
  async listSessions() {
    if (!this.initialized?.agentCapabilities?.sessionCapabilities?.list)
      throw Error('The installed ACP server does not advertise session listing.');
    return this.peer().request(acp.methods.agent.session.list, { cwd: this.cwd },
      { stopWaitingOnCancel:true,cancellationSignal:AbortSignal.timeout(15000) });
  }
  async configure(values: Record<string, string>) {
    if (this.running || !this.sessionId) throw Error('Connect an idle session first.');
    for (const [id, value] of Object.entries(values))
      if (!this.options.some((o) => o.id === id && o.values.some((v) => v.value === value)))
        throw Error('The selected option is not offered by this session.');
    const before = this.options.map((o) => ({ ...o }));
    try {
      for (const [configId, value] of Object.entries(values)) {
        if (!this.options.some((o) => o.id === configId && o.values.some((v) => v.value === value)))
          throw Error('The model changed the available session options. Select again.');
        const r = await this.peer().request(
          acp.methods.agent.session.setConfigOption,
          { sessionId: this.sessionId, configId, value },
          { stopWaitingOnCancel: true, cancellationSignal: AbortSignal.timeout(15000) },
        );
        this.options = sessionOptions(r.configOptions);
      }
    } catch (e) {
      // Roll back staged selections; never report a partially applied choice as success.
      try {
        for (const o of before)
          if (this.options.some((n) => n.id === o.id && n.currentValue !== o.currentValue)) {
            const r = await this.peer().request(
              acp.methods.agent.session.setConfigOption,
              { sessionId: this.sessionId, configId: o.id, value: o.currentValue },
              { stopWaitingOnCancel: true, cancellationSignal: AbortSignal.timeout(5000) },
            );
            this.options = sessionOptions(r.configOptions);
          }
      } catch {
        this.close();
      }
      throw e;
    }
  }
  async prompt(text: string) {
    if (!this.sessionId || this.running) throw Error('Connect an idle ACP session first.');
    this.running = true;
    this.cancelling = false;
    this.turnId++;
    try {
      return await this.peer().request(
        acp.methods.agent.session.prompt,
        { sessionId: this.sessionId, prompt: [{ type: 'text', text }] },
        { stopWaitingOnCancel: true, cancellationSignal: AbortSignal.timeout(120000) },
      );
    } catch (e) {
      this.close();
      throw e;
    } finally {
      this.running = false;
      this.denyPending();
    }
  }
  private async permission(
    params: acp.RequestPermissionRequest,
  ): Promise<acp.RequestPermissionResponse> {
    // Requests during metadata discovery, resume, or an unknown session are always denied.
    if (!this.running || this.cancelling || this.loading || params.sessionId !== this.sessionId)
      return Promise.resolve({ outcome: { outcome: 'cancelled' } });
    const turnId = this.turnId;
    const request: AcpPermission = {
      id: randomUUID(),
      sessionId: params.sessionId,
      title: params.toolCall.title || 'Tool permission',
      resources: (params.toolCall.locations || []).map((l) => l.path),
      choices: params.options
        .filter((o) => ['allow_once', 'reject_once'].includes(o.kind))
        .map((o) => ({ id: o.optionId, name: o.name, kind: o.kind })),
    };
    // Unknown tools, agents and outside-root locations cannot be approved.
    const kind = params.toolCall.kind;
    const safe = await Promise.all(request.resources.map((p) => acpResourceAllowed(this.cwd, p)));
    if (
      !this.running ||
      this.cancelling ||
      turnId !== this.turnId ||
      params.sessionId !== this.sessionId ||
      safe.some((v) => !v) ||
      !kind ||
      !['read', 'search', 'edit', 'execute', 'delete', 'move', 'think'].includes(kind) ||
      (['edit', 'delete', 'move'].includes(kind) && !request.resources.length) ||
      !request.choices.length
    )
      return { outcome: { outcome: 'cancelled' } };
    return new Promise((resolve) => {
      this.pending.set(request.id, { request, resolve });
      this.hooks.permission(request);
    });
  }
  reply(id: string, optionId: string | null) {
    const item = this.pending.get(id);
    if (!item) throw Error('This permission request has expired.');
    const option = item.request.choices.find((o) => o.id === optionId);
    if (optionId && !option) throw Error('Invalid permission choice.');
    this.pending.delete(id);
    item.resolve(
      option
        ? { outcome: { outcome: 'selected', optionId: option.id } }
        : { outcome: { outcome: 'cancelled' } },
    );
  }
  async cancel() {
    this.cancelling = true;
    this.denyPending();
    if (this.sessionId && this.running) {
      await this.peer().notify(acp.methods.agent.session.cancel, { sessionId: this.sessionId });
      // A non-cooperating agent cannot keep running tools after cancellation.
      const turnId = this.turnId;
      const timer = setTimeout(() => {
        if (this.running && this.turnId === turnId) this.close();
      }, 2000);
      timer.unref();
    }
  }
  private denyPending() {
    for (const p of this.pending.values()) p.resolve({ outcome: { outcome: 'cancelled' } });
    this.pending.clear();
  }
  private peer() {
    if (!this.connection || this.stopped) throw Error('Connect Antigravity first.');
    return this.connection.agent;
  }
  close() {
    if (this.stopped) return;
    this.stopped = true;
    this.denyPending();
    this.connection?.close();
    this.child?.stdin.destroy();
    this.child?.kill();
    this.child = null;
    this.hooks.closed();
  }
}

export function activityUpdate(update: acp.SessionUpdate): AcpActivity | null {
  if (
    update.sessionUpdate === 'agent_message_chunk' ||
    update.sessionUpdate === 'agent_thought_chunk'
  )
    return update.content.type === 'text'
      ? { id: randomUUID(), type: update.sessionUpdate, text: update.content.text }
      : null;
  if (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') {
    const diff = update.content?.find((c) => c.type === 'diff');
    return {
      id: update.toolCallId,
      type: 'tool',
      text:
        (update.title || '') +
        (update.content || [])
          .filter((c) => c.type === 'content' && c.content.type === 'text')
          .map((c) =>
            c.type === 'content' && c.content.type === 'text' ? '\n' + c.content.text : '',
          )
          .join(''),
      status: update.status || undefined,
      ...(diff?.type === 'diff'
        ? { file: diff.path, oldText: diff.oldText || '', newText: diff.newText }
        : {}),
    };
  }
  if (update.sessionUpdate === 'plan')
    return {
      id: 'plan',
      type: 'plan',
      text: update.entries.map((e) => `${e.status}: ${e.content}`).join('\n'),
    };
  return null;
}
