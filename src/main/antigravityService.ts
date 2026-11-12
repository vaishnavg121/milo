import type { Repository } from './database';
import type { WorkspaceService } from './workspace';
import { AntigravityAdapter, activityUpdate } from './antigravityAdapter';
import { detectAntigravity } from './antigravityDiscovery';
import type { AntigravityDetection, AntigravityState, CodingRuntime } from '../shared/antigravity';

type SavedSession = { workspaceId: string; directory: string; remoteId: string };
const executionReason =
  'Antigravity execution is unavailable in this release: its installed workspace and tool restrictions have not been verified. Connect to discover account models and session options. Use OpenCode for coding.';
export class AntigravityService {
  private detection: AntigravityDetection = {
    installed: false,
    path: null,
    version: '',
    compatible: false,
    error: 'Check for the official Antigravity CLI.',
    checks: [],
  };
  private clients = new Map<string, AntigravityAdapter>();
  private states = new Map<string, AntigravityState>();
  private busy = new Set<string>();
  constructor(
    private repo: Repository,
    private workspace: WorkspaceService,
    private discover = detectAntigravity,
    private makeAdapter = (
      cwd: string,
      hooks: ConstructorParameters<typeof AntigravityAdapter>[1],
    ) => new AntigravityAdapter(cwd, hooks),
  ) {}
  runtime(chatId: string): CodingRuntime {
    const chat = this.repo.chat(chatId).chat;
    if (chat.agentSessionId) return 'opencode';
    return this.repo.setting<CodingRuntime>(`chat.runtime/${chatId}`, 'opencode');
  }
  select(chatId: string, runtime: CodingRuntime) {
    const detail = this.repo.chat(chatId);
    if (
      runtime !== this.runtime(chatId) &&
      (detail.messages.length || detail.chat.agentSessionId || this.saved(chatId))
    )
      throw Error(
        'This conversation keeps its original runtime and native session. Start a new chat to use another runtime; history will not be transferred.',
      );
    this.repo.saveSetting(`chat.runtime/${chatId}`, runtime);
    return runtime;
  }
  async detect() {
    this.detection = await this.discover();
    return this.detection;
  }
  private saved(chatId: string) {
    return this.repo.setting<SavedSession | null>(`antigravity.session/${chatId}`, null);
  }
  private validate(workspaceId: string, chatId: string) {
    const root = this.workspace.root(workspaceId);
    const detail = this.repo.chat(chatId);
    if (this.runtime(chatId) !== 'antigravity')
      throw Error('Choose Antigravity for this conversation first.');
    const saved = this.saved(chatId);
    if (saved && (saved.workspaceId !== workspaceId || saved.directory !== root))
      throw Error('Open this Antigravity session’s original workspace.');
    if (detail.chat.projectId) {
      const project = this.repo.project(detail.chat.projectId);
      if (project.directory && project.directory.toLowerCase() !== root.toLowerCase())
        throw Error('Open the conversation project’s workspace.');
    }
    return root;
  }
  state(workspaceId: string, chatId: string): AntigravityState {
    this.validate(workspaceId, chatId);
    const existing = this.states.get(chatId);
    return structuredClone(
      existing
        ? { ...existing, detection: this.detection }
        : {
            detection: this.detection,
            phase: this.detection.installed ? 'disconnected' : 'missing',
            error: '',
            protocolVersion: null,
            server: '',
            authMethods: [],
            options: [],
            sessionId: this.saved(chatId)?.remoteId || null,
            text: '',
            activity: [],
            permissions: [],
            turn: 'idle',
            executionSupported: false,
            executionReason,
            usage: null,
          },
    );
  }
  async connect(workspaceId: string, chatId: string) {
    const root = this.validate(workspaceId, chatId);
    if (this.busy.has(chatId)) throw Error('Antigravity is already connecting.');
    if (this.repo.chat(chatId).messages.length && !this.saved(chatId))
      throw Error('Existing notes cannot become a native Antigravity history. Start a new chat.');
    this.busy.add(chatId);
    try {
      this.disconnect(chatId);
      await this.detect();
      const state = this.state(workspaceId, chatId);
      this.states.set(chatId, state);
      if (!this.detection.installed || !this.detection.compatible || !this.detection.path)
        return this.state(workspaceId, chatId);
      state.phase = 'connecting';
      state.error = '';
      const adapter = this.makeAdapter(root, {
        update: ({ update }) => {
          // Native metadata is rendered as data; tool updates never execute renderer commands.
          const item = activityUpdate(update);
          if (item?.type === 'agent_message_chunk')
            state.text = (state.text + item.text).slice(-100000);
          else if (item) {
            const index = state.activity.findIndex((i) => i.id === item.id);
            if (index >= 0)
              state.activity[index] = {
                ...state.activity[index],
                ...item,
                text: item.text || state.activity[index].text,
              };
            else state.activity.push(item);
            state.activity = state.activity.slice(-100);
          }
          state.options = adapter.options;
        },
        permission: (request) => {
          state.permissions.push(request);
        },
        closed: () => {
          state.phase = 'disconnected';
          state.permissions = [];
        },
      });
      this.clients.set(chatId, adapter);
      try {
        await adapter.start(this.detection.path);
        state.protocolVersion = adapter.initialized!.protocolVersion;
        state.server = adapter.initialized!.agentInfo?.name || 'ACP server';
        state.authMethods = (adapter.initialized!.authMethods || [])
          .filter((m) => !('type' in m && m.type === 'terminal'))
          .map((m) => ({ id: m.id, name: m.name }));
        await this.openSession(workspaceId, chatId, root, adapter, state);
      } catch (e) {
        if ((e as { code?: number }).code !== -32000) adapter.close();
        this.failure(e, state);
      }
      return this.state(workspaceId, chatId);
    } finally {
      this.busy.delete(chatId);
    }
  }
  private async openSession(
    workspaceId: string,
    chatId: string,
    directory: string,
    adapter: AntigravityAdapter,
    state: AntigravityState,
  ) {
    const remoteId = await adapter.session(this.saved(chatId)?.remoteId);
    this.repo.saveSetting(`antigravity.session/${chatId}`, { workspaceId, directory, remoteId });
    state.sessionId = remoteId;
    state.options = adapter.options;
    state.phase = 'connected';
    state.error = '';
  }
  private failure(error: unknown, state: AntigravityState) {
    const auth = (error as { code?: number }).code === -32000;
    state.phase = auth ? 'setup-required' : 'error';
    state.error = auth
      ? 'Connect Antigravity using a native sign-in method.'
      : 'Antigravity could not complete this operation. Check the CLI compatibility and original session; no replacement session or model was substituted.';
  }
  async authenticate(workspaceId: string, chatId: string, methodId: string) {
    const root = this.validate(workspaceId, chatId);
    const adapter = this.clients.get(chatId),
      state = this.states.get(chatId);
    if (!adapter || !state || this.busy.has(chatId)) throw Error('Connect Antigravity first.');
    this.busy.add(chatId);
    try {
      await adapter.authenticate(methodId);
      await this.openSession(workspaceId, chatId, root, adapter, state);
    } catch (e) {
      this.failure(e, state);
    } finally {
      this.busy.delete(chatId);
    }
    return this.state(workspaceId, chatId);
  }
  async configure(workspaceId: string, chatId: string, values: Record<string, string>) {
    this.validate(workspaceId, chatId);
    const adapter = this.clients.get(chatId),
      state = this.states.get(chatId);
    if (!adapter || !state || this.busy.has(chatId))
      throw Error('Connect an idle Antigravity session first.');
    this.busy.add(chatId);
    try {
      await adapter.configure(values);
      state.options = adapter.options;
      state.error = '';
    } finally {
      this.busy.delete(chatId);
    }
    return this.state(workspaceId, chatId);
  }
  prompt(workspaceId: string, chatId: string, _text: string): never {
    this.validate(workspaceId, chatId);
    // ACP capabilities do not attest to native permission rules, outside-directory access,
    // or subagent containment. Neither Chat nor Work may bypass this main-process gate.
    throw Error(executionReason);
  }
  async cancel(workspaceId: string, chatId: string) {
    this.validate(workspaceId, chatId);
    await this.clients.get(chatId)?.cancel();
    const state = this.states.get(chatId);
    if (state) {
      state.permissions = [];
      state.turn = 'cancelled';
    }
    return true;
  }
  permission(workspaceId: string, chatId: string, requestId: string, optionId: string | null) {
    this.validate(workspaceId, chatId);
    const adapter = this.clients.get(chatId);
    if (!adapter) throw Error('This native permission request has expired.');
    adapter.reply(requestId, optionId);
    const state = this.states.get(chatId);
    if (state) state.permissions = state.permissions.filter((p) => p.id !== requestId);
    return true;
  }
  disconnect(chatId: string) {
    this.clients.get(chatId)?.close();
    this.clients.delete(chatId);
    return true;
  }
  forget(chatId: string) {
    this.disconnect(chatId);
    this.states.delete(chatId);
    this.repo.saveSetting(`antigravity.session/${chatId}`, null);
    this.repo.saveSetting(`chat.runtime/${chatId}`, 'opencode');
  }
  close() {
    for (const id of this.clients.keys()) this.disconnect(id);
  }
}
