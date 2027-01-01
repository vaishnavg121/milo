import path from 'node:path';
import { contextUsage } from './contextUsage';
import type { AttachmentService } from './attachments';
import type {
  PermissionRuleset,
  AgentInfo,
  OpenCodeClient,
  PermissionRequest,
  SessionInfo,
  SessionMessageInfo,
} from '@opencode/client';
import type {
  AgentSnapshot,
  AgentSession,
  AgentActivity,
  AgentCatalogue,
  AgentTool,
  AgentPermission,
  RunConfiguration,
  ModelVerification,
} from '../shared/agent';
import { permissionTitle } from '../shared/agent';
import type { Message } from '../shared/contracts';
import { OpenCodeConnection } from './opencodeConnection';
import { AgentRepository, agentMessageId } from './agentRepository';
import { pluginRules, providerError, readableRules, safeDetail, sessionRules } from './agentPolicy';
import { redactArgs, redactPluginText, type PluginService } from './pluginService';
import { noPermission, refusesWeb, sitesIn } from '../shared/miloPlugins';
import { ModelCatalogue, loadModelSeed, classifyProviderError } from './modelCatalogue';
import { limitIssue, limitOf, needsPlan, serviceName } from './freeRests';
import { FREE_ON, FREE_PLANS, ONLINE_SOURCES, freeKind, serviceOn, type FreeOn } from '../shared/freeSources';
import { privacyOf } from '../shared/workModels';
import { modelTitle } from '../shared/modelNames';
import { circling } from '../shared/oneReply';
import { plainly } from '../shared/doing';
import type { ConnectionIssue } from '../shared/connections';
import type { LocalCard } from './localCard';
import { localModels } from './localModels';
import { LEAST_CONTEXT, type LocalState } from '../shared/freeSources';
import { launchNativeAuth } from './nativeAuth';
import { relativePath } from '../shared/validation';
import { PROJECT_HOME } from './conversationProjects';
import { formatPlanText, normalizePlanSteps, settlePlanSteps } from '../shared/agentEvents';
import { deriveTaskList, replySteps } from '../shared/agentSteps';
import type { WorkspaceService } from './workspace';
import type { AgentNewsKind } from './agentNews';
import type { Repository } from './database';
import { STOP_CONFIRM_MS } from '../shared/turnLifecycle';
import { HandoffService } from './handoffService';
import { withContext, withoutContext } from '../shared/handoff';
import { PLAN_TOOL } from '../shared/planNote';
import { splitMemory, withoutMemory, type MemoryReport } from '../shared/projectMemory';
import { declinedInAuto, mayInstall, openCodeActions, reviewAction } from './approvalPolicy';
import type { Unattended } from './cliRuntimeService';

/** What a model said to a small test. `limited`: its service was at a limit, which says nothing about the model. */
type Tried = { text: string; seconds: number; error: string; limited?: boolean };

/** OpenCode's own tools for the web. */
const WEB_TOOLS = ['webfetch', 'websearch'];

const emptyCatalogue = (): AgentCatalogue => ({
  providers: [],
  models: [],
  agents: [],
  revision: 0,
  source: '',
  retrievedAt: '',
});
const answerText = (m: { content?: unknown }) =>
  (Array.isArray(m.content) ? m.content : [])
    .filter((p) => p.type === 'text')
    .map((p) => p.text)
    .join('\n');
export function normalizeMessages(
  session: AgentSession,
  input: readonly SessionMessageInfo[],
  submissions: Record<string, RunConfiguration> = {},
  existing: Message[] = [],
): Message[] {
  let submitted: RunConfiguration | undefined;
  return input
    .filter((m) => m && typeof m.id === 'string' && ['user', 'assistant'].includes(m.type))
    .slice(-200)
    .map((m) => {
      const assistant = m.type === 'assistant' ? m : null;
      if (m.type === 'user') submitted = submissions[m.id];
      const frozen = existing.find((old) => old.id === agentMessageId(session.id, m.id))?.execution;
      const execution: RunConfiguration | null =
        frozen ||
        (assistant?.model && assistant.agent
          ? {
              providerId: assistant.model.providerID,
              modelId: assistant.model.id,
              variantId:
                assistant.model.variant && assistant.model.variant !== 'default'
                  ? assistant.model.variant
                  : null,
              agentId: assistant.agent,
              profileAtSubmission:
                submitted?.providerId === assistant.model.providerID
                  ? submitted.profileAtSubmission
                  : null,
              source: 'provider',
            }
          : m.type === 'user'
            ? submissions[m.id] || null
            : null);
      const msgState = assistant?.error
        ? 'error'
        : assistant && !assistant.time?.completed
          ? 'streaming'
          : 'complete';
      // Stop ends OpenCode's message with an error of this type. That is not a failure.
      const stopped = assistant?.error?.type === 'aborted';
      const timestamp = Number.isFinite(m.time?.created) ? m.time.created : Date.now();
      const completedAt = assistant && Number.isFinite(assistant.time?.completed) ? assistant.time.completed : undefined;
      let planTool: AgentTool | null = null;
      const tools: AgentTool[] = [];
      if (assistant && Array.isArray(assistant.content)) {
        for (const p of assistant.content) {
          if (p.type !== 'tool') continue;
          const state = p.state,
            data =
              'input' in state && typeof state.input === 'object' && state.input !== null
                ? (state.input as Record<string, unknown>)
                : {};
          const toolName = String(p.name || '');
          if (/^(?:todowrite|todo_write)$/i.test(toolName)) {
            const parsed = normalizePlanSteps(data.todos);
            if (parsed) {
              if (!parsed.length) planTool = null;
              else {
                // The reply goes on after this message; its list is settled where the whole reply is known.
                const steps = msgState === 'error' ? settlePlanSteps(parsed, stopped ? 'stopped' : 'failed') : parsed;
                planTool = {
                  id: 'plan',
                  name: 'Plan',
                  kind: 'plan',
                  status: msgState === 'streaming' ? 'running' : msgState === 'error' ? 'failed' : 'completed',
                  target: '',
                  detail: formatPlanText(steps),
                  steps,
                  startedAt: timestamp,
                  ...(completedAt ? { endedAt: completedAt } : {}),
                };
              }
            }
            continue;
          }
          if (/^(?:todoread|todo_read)$/i.test(toolName)) continue;
          const target = ['filePath', 'path', 'file', 'command', 'pattern']
            .map((key) => data[key])
            .find((v) => typeof v === 'string');
          const detail =
            state.status === 'error'
              ? state.error.message
              : state.status === 'completed'
                ? state.content
                    .filter((c) => c.type === 'text')
                    .map((c) => c.text)
                    .join('\n')
                : '';
          const kind = /^(?:bash|shell|powershell)$/i.test(toolName)
            ? 'command'
            : /^(?:edit|multiedit|write|patch|apply_patch|notebookedit)$/i.test(toolName)
              ? 'file-change'
              : 'tool';
          const filePath = ['filePath', 'path', 'file'].map((key) => data[key]).find((v) => typeof v === 'string' && v.trim()) as string | undefined;
          const rawStatus = String(state.status);
          const status =
            msgState !== 'streaming' && (rawStatus === 'running' || rawStatus === 'pending')
              ? msgState === 'error' && !stopped
                ? 'failed'
                : 'stopped'
              : state.status === 'error' && state.error.type === 'aborted'
                ? 'stopped'
                : state.status;
          tools.push({
            id: p.id,
            name: safeDetail(toolName, 120),
            kind,
            status,
            target: safeDetail(target, 3000),
            detail: safeDetail(detail, 20_000),
            ...(kind === 'command' && typeof data.command === 'string' ? { command: safeDetail(data.command, 2000) } : {}),
            ...(filePath ? { paths: [filePath] } : {}),
            startedAt: timestamp,
            ...(completedAt ? { endedAt: completedAt } : {}),
          });
        }
        if (planTool) tools.unshift(planTool);
      }
      const content =
        m.type === 'user'
          ? withoutContext(m.text).message
          : assistant
            ? withoutMemory(answerText(assistant))
            : '';
      return {
        id: agentMessageId(session.id, m.id),
        chatId: session.chatId,
        content: content.slice(0, 100000),
        role: m.type === 'user' ? 'user' : 'assistant',
        execution,
        agentId: execution?.agentId || assistant?.agent || session.agentId,
        modelId: execution?.modelId || assistant?.model?.id || session.modelId,
        accountId: null,
        state: msgState,
        toolEvents: tools,
        contextRefs: [],
        createdAt: new Date(timestamp).toISOString(),
      };
    });
}
/** OpenCode sends the whole conversation each time, so notes that went to another model would go along to the next. */
export function holdsNotes(repo: Pick<Repository, 'setting'>, chatId: string) {
  const sent = repo.setting<{ user?: string; given?: string[] } | string | null>(`chat.memorySent/${chatId}/opencode`, null);
  return repo.setting(`chat.notesIn/${chatId}`, false) || (typeof sent === 'string' ? sent !== '' : Boolean(sent?.user || sent?.given?.length));
}
/** Milo's files with notes from all projects and conversations. */
const NOTE_FILES = /[\\/](?:memory|notebook)\.md$/;
/** An ended turn is told after this long, when it has not turned out to go on. */
const TURN_ENDED_MS = 700;
/** So often a service may refuse because of its limit per minute before the turn ends. */
const REFUSED_MOST = 3;
export class AgentService {
  /** Why a waiting request still asks, by request id. */
  private approvalWhy = new Map<string, string>();
  private store: AgentRepository;
  private client: OpenCodeClient | null = null;
  private agents: AgentInfo[] = [];
  private configuredDenials: PermissionRuleset = [];
  readonly modelCatalogue: ModelCatalogue;
  private testing = false;
  private testAbort: AbortController | null = null;
  private testTask: Promise<ModelVerification> | null = null;
  private catalogueDirty = false;
  /** Short questions and small tests that run beside the user's own conversation. */
  private asking = 0;
  /** Why a request of a small test or a sign of life was refused, by its session. */
  private refusals = new Map<string, string>();
  private phase: AgentSnapshot['phase'] = 'disconnected';
  private error = '';
  private catalogue = emptyCatalogue();
  private selected: AgentSession | null = null;
  private messages: Message[] = [];
  private permissions: AgentPermission[] = [];
  private activity: AgentActivity[] = [];
  private changes: AgentSnapshot['changes'] = [];
  private seen = new Set<string>();
  private revision = 0;
  private filesRevision = 0;
  private stream: AbortController | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;
  private scheduled: ReturnType<typeof setTimeout> | null = null;
  private syncing: Promise<void> | null = null;
  private lastSaved = 0;
  private lastSerialized = '';
  private workspaceId: string | null = null;
  private busy = false;
  private promptPreparation: AbortController | null = null;
  /** A model of this computer is on its way into memory. OpenCode has nothing of the message yet. */
  private loading: AbortController | null = null;
  private reconnecting = false;
  private reconnectAttempts = 0;
  private wanted = false;
  private providerNotice = '';
  private roomNotice = '';
  /** The service said that its limit is used up, so Milo ended the turn: OpenCode would ask it again and again. */
  private limited: { id: string; issue: ConnectionIssue } | null = null;
  /** How often this turn was refused for a limit that lasts only a moment. */
  private refusedNow = 0;
  constructor(
    private repo: Repository,
    private workspaces: WorkspaceService,
    readonly connection = new OpenCodeConnection(),
    seed = loadModelSeed(),
    private authLauncher = launchNativeAuth,
    private attachments?: Pick<AttachmentService, 'promptFiles' | 'submitted'>,
    /** Plugins (MCP servers) this conversation hands to OpenCode. */
    private plugins?: () => Pick<PluginService, 'forRuntime' | 'pluginForServer' | 'recordCall'> | null,
    /** What OpenCode needs to hear again: instructions after its session was summarised, new project notes. */
    private remind?: (chatId: string, workspaceId: string | undefined, queued: string | null, /** The user's message. */ asked: string, /** The service may learn from what it gets. */ learns?: boolean) => ReturnType<HandoffService['remind']>,
    /** Auto Mode's own OpenCode: nobody is there to approve, and the user's recent models stay as they are. */
    private background?: { unattended: (chatId: string) => Unattended | null },
    /** An answer ended: what it reports for the project's memory, and the files it changed. */
    private learn?: (chatId: string, report: MemoryReport | null, files: string[]) => void,
    /** A turn started, waits for the user, goes on after the answer, or ended. */
    private turn?: (n: { chatId: string; runtime: 'opencode'; kind: AgentNewsKind; title: string; text: string }) => void,
  ) {
    this.store = new AgentRepository(repo);
    this.modelCatalogue = new ModelCatalogue(repo, seed);
  }
  /** True while this conversation's OpenCode session is working (no runtime switch meanwhile). */
  /** The context window OpenCode reports for the model this conversation's session uses, or null. */
  contextWindowFor(chatId: string, /** “service/model”, when the user picked another one. */ picked?: string): { tokens: number; model: string; name: string; source: string } | null {
    const session = this.selected?.chatId === chatId ? this.selected : this.store.byChat(chatId);
    // Before its first session here: the model OpenCode was last used with, which a new session offers.
    const last = session || this.selected || (this.workspaceId ? this.store.list(this.workspaceId)[0] : null);
    if (!last && !picked) return null;
    const model = this.catalogue.models.find((m) => (picked ? `${m.providerId}/${m.id}` === picked : m.providerId === last!.providerId && m.id === last!.modelId));
    return model?.contextLimit ? { tokens: model.contextLimit, model: model.id, name: model.name, source: `reported by OpenCode for ${model.id}` } : null;
  }

  /** The OpenCode turn that is running or waiting, for the Workspace Hub. */
  activeTurn() {
    const s = this.selected;
    if (!s || !['running', 'permission', 'stopping'].includes(s.state)) return null;
    let title = 'OpenCode conversation';
    try {
      title = this.repo.chat(s.chatId).chat.title;
    } catch {}
    return { chatId: s.chatId, state: s.state, model: s.modelId ? `${s.providerId}/${s.modelId}` : null, title };
  }
  /** The unfinished reply in this conversation, for its Side Chat, Team cards and Milo mode. */
  live(chatId: string) {
    if (!this.busyFor(chatId)) return null;
    const writing = this.messages.filter((m) => m.role === 'assistant').at(-1);
    const tools = writing?.state === 'streaming' ? (writing.toolEvents as AgentTool[]) : [];
    const step = tools.filter((t) => t.kind !== 'plan').at(-1) || null;
    const startedAt = writing?.createdAt ? Date.parse(writing.createdAt) : null;
    const reply = [...replySteps(this.messages, true).values()].at(-1);
    const taskList = reply ? deriveTaskList(reply.steps, { live: true, startedAt: reply.startedAt ?? (Number.isFinite(startedAt) ? startedAt : null) }) : null;
    return {
      runtime: 'opencode',
      text: writing?.state === 'streaming' ? writing.content : '',
      doing: this.selected?.state === 'permission' ? 'It is waiting for the user to approve a step.' : step ? `Its latest step: ${step.name} ${String(step.target || '').replaceAll(this.selected!.directory + path.sep, '').slice(0, 300)} [${step.status}]` : null,
      ...(taskList ? { tasks: taskList.steps, taskSource: taskList.source, taskStartedAt: taskList.startedAt } : {}),
    };
  }
  /** The conversation the selected session belongs to, when `id` is the selected session. */
  sessionChat(id: string) {
    return this.selected?.id === id ? this.selected.chatId : null;
  }
  busyFor(chatId: string) {
    return Boolean(this.selected?.chatId === chatId && this.running);
  }
  get running() {
    return (
      this.testing || this.promptPreparation !== null ||
      Boolean(this.selected && ['running', 'permission', 'stopping'].includes(this.selected.state))
    );
  }
  get version() {
    return this.revision;
  }
  async detect() {
    const result = await this.connection.inspect();
    this.connection.checked = true;
    return { installed: result.installed, version: result.version, compatible: result.compatible };
  }
  /** Installed, not installed, or not checked yet (the first request starts a background check). */
  private installationState(): boolean | null {
    if (this.connection.connected) return true;
    if (this.connection.checked) return this.connection.installation.installed;
    if (!this.installCheck)
      this.installCheck = this.connection
        .inspect()
        .then(() => {
          this.connection.checked = true;
          this.bump();
        })
        .catch(() => {})
        .finally(() => {
          this.installCheck = null;
        });
    return null;
  }
  private installCheck: Promise<void> | null = null;
  snapshot(workspaceId: string, chatId?: string): AgentSnapshot {
    this.workspaces.root(workspaceId);
    const sessions = this.store.list(workspaceId);
    const mapped = chatId ? this.store.byChat(chatId) : null;
    const lastId = this.repo.setting<string | null>(`agent.active/${workspaceId}`, null);
    const last = sessions.find((s) => s.id === lastId) || null;
    const selected = chatId
      ? mapped && mapped.workspaceId === workspaceId
        ? mapped.id === this.selected?.id
          ? this.selected
          : mapped
        : null
      : this.selected?.workspaceId === workspaceId
        ? this.selected
        : last;
    const current = selected?.id === this.selected?.id;
    return structuredClone({
      phase: this.workspaceId === workspaceId ? this.phase : 'disconnected',
      installed: this.installationState(),
      version: this.connection.installation.version,
      error: this.error,
      catalogue: this.workspaceId === workspaceId ? this.catalogue : emptyCatalogue(),
      sessions: sessions.map((s) => (s.id === this.selected?.id ? this.selected! : s)),
      selected,
      messages: current ? this.messages : selected ? this.store.messages(selected) : [],
      permissions: current ? this.permissions : [],
      activity: current ? this.activity : selected ? this.store.events(selected.id) : [],
      changes: current ? this.changes : [],
      revision: this.revision,
      filesRevision: this.filesRevision,
      reconciled: Boolean(
        current &&
        this.client &&
        this.connection.connected &&
        this.phase === 'ready' &&
        selected?.state !== 'missing' &&
        selected?.state !== 'disconnected',
      ),
    });
  }
  /** Which models are free changed, so lists are read again. */
  touch() {
    this.modelCatalogue.touch();
    this.catalogue = { ...this.catalogue, revision: this.catalogue.revision + 1 };
    this.bump();
  }
  private bump() {
    this.revision++;
    if (this.turn) this.tellTurn();
  }
  /** What was told about the turn at work. */
  private told: { id: string; chatId: string; asks: string; stopping: boolean } | null = null;
  private ending: ReturnType<typeof setTimeout> | null = null;
  /** The limit that ended this conversation's last turn, if one did. */
  limitFor(chatId: string): ConnectionIssue | null {
    const s = this.selected;
    if (s?.chatId !== chatId || this.running) return null;
    if (this.limited?.id === s.id) return this.limited.issue;
    const limit = s.state === 'error' ? limitOf(s.error, Date.now(), s.providerId) : null;
    return limit && limitIssue(s.error, limit);
  }
  /** A refused request of the user's own turn. A short pause is OpenCode's to wait for; a used-up limit ends the turn. */
  private refusedTurn(s: AgentSession, message: string) {
    if (this.background || this.limited || s.state !== 'running' || this.modelCatalogue.get(s.providerId, s.modelId)?.local) return;
    const limit = limitOf(message, Date.now(), s.providerId);
    const model = this.modelCatalogue.get(s.providerId, s.modelId);
    const free = model && freeKind(model, this.repo.setting<string[]>(FREE_PLANS, []), this.repo.setting<FreeOn>(FREE_ON, {}));
    // A paid service that is only busy for a minute goes on by itself.
    if (!limit || (limit.kind === 'rate-limit' && (!free || ++this.refusedNow < REFUSED_MOST))) return;
    this.limited = { id: s.id, issue: limitIssue(message, limit) };
    void this.stop(s.workspaceId, s.id).catch(() => {});
  }
  /** Switched off in Settings: also a conversation that already has such a model gets nothing from it any more. */
  private allowedService(s: Pick<AgentSession, 'providerId' | 'modelId'>) {
    const on = this.repo.setting<FreeOn>(FREE_ON, {});
    const model = this.modelCatalogue.get(s.providerId, s.modelId);
    if (!model || serviceOn(s.providerId, on) || !freeKind(model, this.repo.setting<string[]>(FREE_PLANS, []), { ...on, [s.providerId]: true })) return;
    throw Error(`You switched ${serviceName(s.providerId)} off in Settings > AI & Agents > Free models. Choose another model, or switch it on again.`);
  }
  /** OpenCode reads its services when it starts, so it starts again after one was added or taken away. */
  get mayRestart() {
    return !this.running && !this.busy;
  }
  async restart() {
    const id = this.workspaceId;
    if (!id || !this.connection.connected) return;
    const session = this.selected;
    await this.disconnect();
    await this.connect(id);
    if (session && this.phase === 'ready') await this.resume(id, session.id).catch(() => {});
  }
  private tellTurn() {
    const s = this.selected;
    const working = s && ['running', 'permission', 'stopping'].includes(s.state);
    const tell = (chatId: string, kind: AgentNewsKind, title: string, text = '') => this.turn!({ chatId, runtime: 'opencode', kind, title, text });
    if (working) {
      if (this.told?.id === s.id && this.ending) clearTimeout(this.ending);
      if (this.told?.id === s.id) this.ending = null;
      else {
        this.told = { id: s.id, chatId: s.chatId, asks: '', stopping: false };
        tell(s.chatId, 'started', 'OpenCode started');
      }
      const told = this.told!;
      told.stopping = s.state === 'stopping';
      const asks = s.state === 'permission' ? this.permissions[0] : undefined;
      if (asks && told.asks !== asks.id) tell(s.chatId, 'asks', 'OpenCode needs your approval', [permissionTitle(asks.action), ...asks.resources].join(' '));
      if (!asks && told.asks && s.state === 'running') tell(s.chatId, 'answered', 'OpenCode goes on');
      told.asks = asks?.id || '';
      return;
    }
    if (!this.told || this.ending) return;
    const told = this.told;
    // Right after a prompt OpenCode may not list the run yet. Only a turn that stays ended has ended.
    this.ending = setTimeout(() => {
      this.ending = null;
      this.told = null;
      const now = this.selected?.id === told.id ? this.selected : null;
      const answer = this.messages.filter((m) => m.chatId === told.chatId && m.role === 'assistant').at(-1)?.content || '';
      if (now && this.limited?.id === told.id) tell(told.chatId, 'failed', 'OpenCode’s model reached its limit', this.limited.issue.message);
      else if (now?.state === 'idle' && !told.stopping) tell(told.chatId, 'finished', 'OpenCode is done', answer);
      else if (now && !told.stopping && (now.state === 'error' || now.state === 'missing' || (now.state === 'disconnected' && this.wanted))) tell(told.chatId, 'failed', 'OpenCode stopped with a problem', now.error);
      else tell(told.chatId, 'stopped', 'OpenCode stopped');
    }, TURN_ENDED_MS);
    this.ending.unref?.();
  }
  /** The session this conversation can be sent to right now, for a message that waited. */
  sessionFor(chatId: string) {
    return this.selected?.chatId === chatId && this.workspaceId ? this.selected : null;
  }
  /** One connection at a time: Milo also reads the models again, or reconnects, by itself in the background. */
  connect(workspaceId: string, requiredModel?: Pick<AgentSession, 'providerId' | 'modelId'>) {
    const next = this.connecting.then(() => this.open(workspaceId, requiredModel));
    this.connecting = next.then(() => {}, () => {});
    return next;
  }
  private connecting: Promise<void> = Promise.resolve();
  private async open(workspaceId: string, requiredModel?: Pick<AgentSession, 'providerId' | 'modelId'>) {
    const directory = this.workspaces.root(workspaceId);
    this.wanted = true;
    if (this.workspaceId !== workspaceId && this.running)
      throw new Error('Stop the current OpenCode task before connecting another workspace.');
    if (this.workspaceId !== workspaceId) {
      if (this.selected) this.store.save(this.selected, this.messages);
      this.selected = null;
      this.messages = [];
      this.permissions = [];
      this.activity = [];
      this.changes = [];
      this.providerNotice = this.roomNotice = '';
      this.seen.clear();
    }
    this.phase = 'connecting';
    this.error = '';
    this.bump();
    try {
      const client = await this.connection.connect(directory);
      if (this.client !== client) {
        // A new OpenCode process knows none of the servers or requests of the last one.
        this.servers.clear();
        this.asked.clear();
      }
      this.client = client;
      this.workspaceId = workspaceId;
      // Location hydration is required by v2 before listing projected configuration.
      await client.location.get({ location: { directory } });
      // A restarted v2 service can briefly return empty projected catalogues after hydration.
      // Retry discovery only; never submit a prompt or substitute the saved model.
      const discover = async () => {
        const [providers, models, agents] = await Promise.all([
          client.provider.list({ location: { directory } }),
          client.model.list({ location: { directory } }),
          client.agent.list({ location: { directory } }),
        ]);
        return { providers, models, agents };
      };
      let discovery = await discover();
      for (let attempt = 0; attempt < 10; attempt++) {
        const usable = discovery.models.data.filter(
          (model) =>
            model.enabled &&
            model.status !== 'deprecated' &&
            discovery.providers.data.some(
              (provider) => provider.id === model.providerID && provider.activation !== 'disabled',
            ),
        );
        if (
          discovery.agents.data.length &&
          usable.length &&
          (!requiredModel ||
            usable.some(
              (model) =>
                model.id === requiredModel.modelId && model.providerID === requiredModel.providerId,
            ))
        )
          break;
        if (!this.wanted) throw new Error('OpenCode connection cancelled.');
        await new Promise((resolve) => setTimeout(resolve, 500));
        await client.location.get({ location: { directory } });
        discovery = await discover();
      }
      const { providers, models, agents } = discovery;
      // AgentInfo carries effective global + agent permissions. Never fetch credential-bearing config.
      this.configuredDenials = [];
      this.agents = agents.data.filter((agent) => !agent.hidden && agent.mode !== 'subagent');
      const integrations = client.integration
        ? await client.integration
            .list({ location: { directory } })
            .then((r) => r.data)
            .catch(() => null)
        : null;
      this.catalogue = this.modelCatalogue.build(
        workspaceId,
        providers.data,
        models.data,
        agents.data,
        integrations,
      );
      this.phase =
        this.catalogue.models.some((model) => model.inProject) && this.agents.length
          ? 'ready'
          : 'setup-required';
      if (this.phase === 'setup-required')
        this.error =
          'No usable model/agent configuration is exposed. Connect a provider in OpenCode, then retry.';
      this.startEvents();
    } catch (error) {
      this.client = null;
      const installation = this.connection.installation;
      this.phase = !installation.installed
        ? 'missing'
        : !installation.compatible
          ? 'incompatible'
          : 'error';
      this.error = safeDetail(
        error instanceof Error ? error.message : 'OpenCode could not connect.',
      );
    }
    this.bump();
    return this.snapshot(workspaceId);
  }
  private scope(workspaceId: string, id: string) {
    const directory = this.workspaces.root(workspaceId),
      session = this.store.get(id);
    if (session.workspaceId.startsWith('auto-') && path.resolve(session.directory).toLowerCase() === path.resolve(directory).toLowerCase()) {
      this.store.move(id, workspaceId);
      session.workspaceId = workspaceId;
    }
    if (
      session.workspaceId !== workspaceId ||
      path.resolve(session.directory).toLowerCase() !== path.resolve(directory).toLowerCase()
    )
      throw new Error('Open the original workspace before using this agent session.');
    return session;
  }
  /** False as well when the OpenCode program ended after it was connected. */
  isReady(workspaceId: string) {
    return Boolean(this.client && this.connection.connected && this.phase === 'ready' && this.workspaceId === workspaceId);
  }
  /** A task that starts during such a background connection waits for it instead of failing. */
  private async settled() {
    await this.connecting;
    return this.ready();
  }
  private ready() {
    if (!this.client || !this.connection.connected || this.phase !== 'ready')
      throw new Error('Reconnect OpenCode to this workspace before continuing.');
    return this.client;
  }
  private model(
    providerId: string,
    modelId: string,
    agentId: string,
    variantId: string | null = null,
    verificationOnly = false,
  ) {
    if (
      !this.catalogue.models.some(
        (m) =>
          m.providerId === providerId &&
          m.id === modelId &&
          m.inProject &&
          m.auth !== 'required' &&
          (verificationOnly ||
            !['AUTH_REQUIRED', 'DISABLED', 'UNAVAILABLE', 'UNKNOWN'].includes(m.readiness)),
      )
    )
      throw new Error(
        'The selected model is unavailable. Choose a discovered model explicitly; Milo will not substitute one.',
      );
    const chosen = this.modelCatalogue.get(providerId, modelId);
    if (variantId && !chosen?.variants.includes(variantId))
      throw new Error('Unsupported reasoning variant for this model.');
    const agent = this.agents.find((a) => a.id === agentId);
    if (!agent) throw new Error('The selected OpenCode agent is unavailable.');
    return agent;
  }
  /** A free service that may learn from what it gets, or does not say. */
  private learns(m: { providerId: string; modelId: string }) {
    const model = this.modelCatalogue.get(m.providerId, m.modelId);
    return !model?.local && privacyOf(`${m.providerId}/${m.modelId}`) === 'shared' && (Boolean(model?.free) || ONLINE_SOURCES.some((s) => s.id === m.providerId));
  }
  /** The agent went round in circles, and Milo stopped it. */
  private round: { sessionId: string; text: string } | null = null;
  private rulesFor(sessionId: string, rules: PermissionRuleset): PermissionRuleset {
    const mode = this.repo.setting<string>(`agent.uiMode/${sessionId}`, 'work') === 'chat' ? 'chat' : 'work';
    const chatId = this.store.get(sessionId).chatId;
    const auto = this.background?.unattended(chatId);
    return [
      ...sessionRules(rules),
      ...(mode === 'chat' ? [{ action: '*', resource: '*', effect: 'deny' as const }] : []),
      // A primary agent that only reads does not even see the other tools: free models kept trying them instead of answering.
      ...(auto?.readOnly ? (auto.noTools ? ['*'] : ['edit', 'shell']).map((action) => ({ action, resource: '*', effect: 'deny' as const })) : []),
      // Each one is looked at before it leaves this computer.
      ...(auto?.web ? WEB_TOOLS.map((action) => ({ action, resource: '*', effect: 'ask' as const })) : []),
      ...pluginRules(this.offered.get(sessionId) || [], mode),
      // Its own list of steps. In Milo mode the project has a plan already, and Chat only answers.
      ...(mode === 'work' && (!auto || auto.plan) ? [{ action: PLAN_TOOL, resource: '*', effect: 'allow' as const }] : []),
      ...readableRules(this.repo.setting<string[]>(`chat.readableFiles/${chatId}`, []).filter((f) => !this.learns(this.store.get(sessionId)) || !NOTE_FILES.test(f)).slice(-60)),
    ];
  }
  /** The plugin servers each session may use, as prepared for its latest message. */
  private offered = new Map<string, { server: string; readOnly: string[] | null; disabled: string[] }[]>();
  /** Servers added to the running OpenCode, with the configuration they were added with. */
  private servers = new Map<string, string>();

  /**
   * Give OpenCode this conversation's plugins: new or changed servers are added, others removed.
   * Returns the names of plugins that did not start; the message still goes, without them.
   */
  private async preparePlugins(client: OpenCodeClient, session: AgentSession, signal: AbortSignal): Promise<string[]> {
    const service = this.plugins?.();
    if (!service) return [];
    const mode = this.repo.setting<string>(`agent.uiMode/${session.id}`, 'work') === 'chat' ? 'chat' : 'work';
    const wanted = await service.forRuntime(session.chatId, 'opencode', mode, session.directory);
    signal.throwIfAborted();
    const location = { directory: session.directory };
    for (const server of [...this.servers.keys()])
      if (this.servers.get(server) !== JSON.stringify([session.directory, wanted.opencode[server]])) {
        const [directory] = JSON.parse(this.servers.get(server)!) as [string];
        await client.mcp.remove({ location: { directory }, server }).catch(() => {});
        this.servers.delete(server);
      }
    let added = false;
    for (const [server, config] of Object.entries(wanted.opencode))
      if (!this.servers.has(server)) {
        added = true;
        await client.mcp.add({ location, server, config });
        this.servers.set(server, JSON.stringify([session.directory, config]));
      }
    const names = new Set(Object.keys(wanted.opencode));
    let ready = new Set<string>();
    for (const end = Date.now() + 35_000; names.size; await new Promise((r) => setTimeout(r, 200))) {
      signal.throwIfAborted();
      const mine = (await client.mcp.list({ location })).data.filter((s) => names.has(s.name));
      ready = new Set(mine.filter((s) => s.status.status === 'connected').map((s) => s.name));
      if (Date.now() > end || (mine.length === names.size && mine.every((s) => s.status.status !== 'pending'))) break;
    }
    // OpenCode reports a server as connected about 100 ms before its tools reach the model.
    if (added && ready.size) await new Promise((r) => setTimeout(r, 750));
    // One that did not start is tried again with the next message.
    for (const server of names) if (!ready.has(server)) this.servers.set(server, JSON.stringify([session.directory, 'failed']));
    this.offered.set(session.id, wanted.included.filter((p) => ready.has(p.server)).map((p) => ({ server: p.server, readOnly: p.tools, disabled: service.pluginForServer(p.server)?.disabledTools || [] })));
    return [...names].filter((s) => !ready.has(s)).map((s) => service.pluginForServer(s)?.name || s);
  }

  /** The plugin and tool behind an OpenCode tool name such as milo-docs_search, or null. */
  private pluginTool(sessionId: string, name: string) {
    const server = (this.offered.get(sessionId) || []).map((p) => p.server).sort((a, b) => b.length - a.length).find((s) => name.startsWith(`${s}_`));
    if (!server) return null;
    const plugin = this.plugins?.()?.pluginForServer(server);
    return { server, id: plugin?.id || server, name: plugin?.name || server, trust: plugin?.trust, publisher: plugin?.publisher, tool: name.slice(server.length + 1) };
  }

  /**
   * Requests waiting for a decision. OpenCode 2.0.32 cannot list a search request that names no
   * folder (its own answer fails its check), which would leave the agent waiting for ever, so Milo
   * also keeps the requests announced on the event stream.
   */
  private asked = new Map<string, PermissionRequest>();
  private async pendingRequests(client: OpenCodeClient, sessionID: string): Promise<readonly PermissionRequest[]> {
    try {
      const listed = await client.permission.list({ sessionID });
      const ids = new Set(listed.map((p) => p.id));
      for (const [id, p] of this.asked) if (p.sessionID === sessionID && !ids.has(id)) this.asked.delete(id);
      return listed;
    } catch (error) {
      if (!/Expected JSON value/.test((error as Error)?.message || '')) throw error;
      const active = await client.session.active();
      return active[sessionID] ? [...this.asked.values()].filter((p) => p.sessionID === sessionID) : [];
    }
  }
  async interfaceMode(workspaceId: string, id: string, mode: 'chat' | 'work') {
    const session = this.scope(workspaceId, id),
      client = this.ready();
    if (this.running || this.busy)
      throw Error('Stop the current run before changing Chat/Work permissions.');
    this.assertRemoteDirectory(
      await client.session.get({ sessionID: session.remoteId }),
      session.directory,
    );
    const agent = this.agents.find((a) => a.id === session.agentId);
    if (!agent) throw Error('Agent unavailable');
    const previous = this.repo.setting(`agent.uiMode/${id}`, 'work');
    this.repo.saveSetting(`agent.uiMode/${id}`, mode);
    try {
      await client.session.update({
        sessionID: session.remoteId,
        permissions: this.rulesFor(id, agent.permissions),
      });
    } catch (error) {
      this.repo.saveSetting(`agent.uiMode/${id}`, previous);
      throw error;
    }
    this.bump();
    return true;
  }
  async create(input: {
    workspaceId: string;
    projectId: string | null;
    providerId: string;
    modelId: string;
    agentId: string;
    title: string;
    variantId?: string | null;
    interfaceMode?: 'chat' | 'work';
    chatId?: string;
  }) {
    const directory = this.workspaces.root(input.workspaceId),
      client = await this.settled();
    if (this.busy || this.running)
      throw new Error('Stop the current task before creating another session.');
    if (this.workspaceId !== input.workspaceId)
      throw new Error('Connect the selected workspace first.');
    const original = input.chatId ? this.repo.chat(input.chatId) : null;
    if (original && !this.store.connectable(original))
      throw Error(
        'Only an empty conversation, or one switched to OpenCode in the model picker, can be connected. Existing history was preserved.',
      );
    if (original && input.projectId && input.projectId !== original.chat.projectId)
      throw Error('Change this conversation’s project before connecting OpenCode.');
    const requestedProjectId = original ? original.chat.projectId : input.projectId;
    const agent = this.model(
      input.providerId,
      input.modelId,
      input.agentId,
      input.variantId || null,
    );
    if (requestedProjectId) {
      const project = this.repo.project(requestedProjectId);
      // An agent beside others works in a copy of the project, which Milo made and noted for this conversation.
      const home = input.chatId ? this.repo.setting<string | null>(PROJECT_HOME(input.chatId), null) : null;
      if (
        project.directory &&
        ![directory, home].some((d) => d && path.resolve(project.directory!).toLowerCase() === path.resolve(d).toLowerCase())
      )
        throw new Error(
          'The selected Milo project points to another directory. Select matching project context.',
        );
    }
    this.busy = true;
    try {
      const remote = await client.session.create({
        title: input.title,
        location: { directory },
        agent: input.agentId,
        model: {
          providerID: input.providerId,
          id: input.modelId,
          ...(input.variantId ? { variant: input.variantId } : {}),
        },
        permissions:
          input.interfaceMode === 'chat'
            ? [{ action: '*', resource: '*', effect: 'deny' }]
            : sessionRules([...this.configuredDenials, ...agent.permissions]),
      });
      try {
        await this.confirmConfiguration(
          client,
          remote.id,
          { ...input, variantId: input.variantId || null },
          directory,
        );
      } catch (error) {
        await client.session.remove({ sessionID: remote.id }).catch(() => {});
        throw error;
      }
      const projectId = original
        ? original.chat.projectId
        : input.projectId ||
          this.repo
            .snapshot()
            .projects.find((p) => p.directory?.toLowerCase() === directory.toLowerCase())?.id ||
          this.repo.createProject(path.basename(directory), 'OpenCode workspace', directory).id;
      this.selected = this.store.create({
        ...input,
        variantId: input.variantId || null,
        projectId,
        directory,
        remoteId: remote.id,
      });
      this.repo.saveSetting(`agent.uiMode/${this.selected.id}`, input.interfaceMode || 'work');
      if (!this.background) this.modelCatalogue.used(input.providerId, input.modelId);
      this.repo.saveSetting(`agent.active/${input.workspaceId}`, this.selected.id);
      this.repo.saveSetting(`chat.mode/${this.selected.chatId}`, input.interfaceMode || 'work');
      this.providerNotice = this.roomNotice = '';
      this.messages = [];
      this.activity = [];
      this.permissions = [];
      this.changes = [];
      this.seen.clear();
      this.lastSerialized = '';
      await this.reconcile(true);
      this.bump();
      return this.selected;
    } finally {
      this.busy = false;
    }
  }
  async resume(workspaceId: string, id: string) {
    const session = this.scope(workspaceId, id);
    if (this.promptPreparation) throw new Error('Wait for the current prompt preparation, or stop it first.');
    if (this.running && session.id !== this.selected?.id)
      throw new Error('Stop the current task before changing sessions.');
    await this.connecting;
    if (!this.connection.connected || this.workspaceId !== workspaceId || this.phase !== 'ready')
      await this.connect(workspaceId, session);
    const client = this.ready();
    this.selected = session;
    this.messages = this.store.messages(session);
    this.activity = this.store.events(id);
    this.permissions = [];
    this.changes = [];
    this.seen = new Set(this.activity.map((event) => event.id));
    this.lastSerialized = '';
    this.repo.saveSetting(`agent.active/${workspaceId}`, id);
    let originalFound = false;
    try {
      const info = await client.session.get({ sessionID: session.remoteId });
      this.assertRemoteDirectory(info, session.directory);
      this.adoptConfiguration(session, info);
      originalFound = true;
      const agent = this.model(
        session.providerId,
        session.modelId,
        session.agentId,
        session.variantId,
      );
      await client.session.update({
        sessionID: session.remoteId,
        permissions: this.rulesFor(session.id, [...this.configuredDenials, ...agent.permissions]),
      });
      await this.reconcile(true);
    } catch (error) {
      const detail = error instanceof Error ? error.message : '';
      const missing = /not found|unavailable|404/i.test(detail);
      session.state = originalFound ? 'error' : missing ? 'missing' : 'disconnected';
      session.error = originalFound
        ? 'The original session exists but its model, mode or variant needs configuration. Choose a supported configuration in this session; no prompt was resubmitted.'
        : missing
          ? 'The original provider session or selected model is unavailable. Nothing was recreated or substituted. Reconnect and retry, or explicitly create a new session.'
          : 'The original session could not be reached. Reconnect and retry; no prompt was resubmitted.';
      this.store.save(session, []);
      this.selected = session;
      this.bump();
    }
    return this.snapshot(workspaceId);
  }
  async prompt(
    workspaceId: string,
    id: string,
    text: string,
    expected?: { providerId: string; modelId: string; agentId: string; variantId: string | null },
    attachmentIds: string[] = [],
  ) {
    const session = this.scope(workspaceId, id);
    if (session.id !== this.selected?.id)
      throw new Error('Resume this session before sending a prompt.');
    if (this.running || this.busy) throw new Error('Wait for the current task, or stop it first.');
    const preparation = new AbortController();
    this.promptPreparation = preparation;
    try {
      return await this.submitPrompt(await this.settled(), session, text, expected || session, attachmentIds, preparation);
    } finally {
      if (this.promptPreparation === preparation) this.promptPreparation = null;
    }
  }

  private async submitPrompt(
    client: OpenCodeClient,
    session: AgentSession,
    text: string,
    requested: Pick<AgentSession, 'providerId' | 'modelId' | 'agentId' | 'variantId'>,
    attachmentIds: string[],
    preparation: AbortController,
  ) {
    this.allowedService(requested);
    const actual = await client.session.get({ sessionID: session.remoteId });
    preparation.signal.throwIfAborted();
    this.assertRemoteDirectory(actual, session.directory);
    if (!this.sameConfiguration(actual, requested)) {
      this.adoptConfiguration(this.selected!, actual);
      this.store.save(this.selected!, this.messages);
      this.bump();
      throw Error(
        'Session configuration changed in OpenCode. Review the actual model, mode and effort before submitting again. No prompt was resubmitted.',
      );
    }
    this.adoptConfiguration(session, actual);
    this.adoptConfiguration(this.selected!, actual);
    this.model(session.providerId, session.modelId, session.agentId, session.variantId);
    const failed = await this.preparePlugins(client, session, preparation.signal);
    preparation.signal.throwIfAborted();
    if (attachmentIds.length && !this.attachments) throw Error('Attachments are unavailable.');
    const able = this.modelCatalogue.get(session.providerId, session.modelId)?.capabilities;
    const attached = (attachmentIds.length && (await this.attachments?.promptFiles(session.chatId, attachmentIds, able?.input || [], able?.tools !== false))) || { files: [], refs: [], allowed: [] };
    preparation.signal.throwIfAborted();
    this.guard?.(session.chatId, { providerId: session.providerId, modelId: session.modelId, local: Boolean(this.modelCatalogue.get(session.providerId, session.modelId)?.local) });
    const learns = this.learns(session);
    if (learns && !this.background && this.repo.setting(`chat.fromShare/${session.chatId}`, false))
      throw Error(`${modelTitle(session.modelId)} may learn from what it gets, and this chat goes on from one that is shared with other people. Choose a model marked “Private”. Nothing was sent.`);
    // In Milo mode and for helpers the project decides, and they get no more than its own notes there.
    if (learns && !this.background && holdsNotes(this.repo, session.chatId))
      throw Error(`${modelTitle(session.modelId)} may learn from what it gets, and this conversation already holds Milo’s notes about your projects. Start a new conversation for it, or choose a model marked “Private”. Nothing was sent.`);
    const reminder = (await this.remind?.(session.chatId, session.workspaceId, HandoffService.consume(this.repo, session.chatId, 'opencode'), text, learns).catch((e) => {
      if (learns) throw e; // Whether the notes are out of its reach is not known.
      return null;
    })) || null;
    preparation.signal.throwIfAborted();
    // Before the rules are sent: they let the agent open Milo's copies.
    HandoffService.readable(this.repo, session.chatId, [...attached.allowed, ...(reminder?.files || [])]);
    await client.session.update({
      sessionID: session.remoteId,
      permissions: this.rulesFor(session.id, [
        ...this.configuredDenials,
        ...this.agents.find((a) => a.id === session.agentId)!.permissions,
      ]),
    });
    preparation.signal.throwIfAborted();
    if (this.selected?.id !== session.id || this.client !== client)
      throw Error('The OpenCode session changed during preparation. No prompt was submitted.');
    this.promptPreparation = null;
    this.providerNotice = failed.length ? `${failed.join(', ')} did not start, so OpenCode works without ${failed.length === 1 ? 'it' : 'them'} this time. Check it on the Plugins page.` : '';
    this.selected!.state = 'running';
    this.selected!.lastEventAt = Date.now();
    this.selected!.lastWordAt = null;
    this.selected!.stopRequestedAt = null;
    this.selected!.error = this.providerNotice;
    this.error = '';
    this.bump();
    this.roomNotice = '';
    this.round = null;
    this.limited = null;
    this.refusedNow = 0;
    const local = this.modelCatalogue.get(session.providerId, session.modelId);
    if (local?.local && this.card) {
      const now = this.selected!;
      const wait = `Loading ${local.name} on this computer…`;
      now.error = [this.providerNotice, wait].filter(Boolean).join(' ');
      this.bump();
      const loading = (this.loading = new AbortController());
      try {
        const held = this.card.hold(session.providerId, session.modelId, () => !loading.signal.aborted && this.running && this.selected === now);
        const stopped = new Promise<never>((_, no) => loading.signal.addEventListener('abort', () => no(Error('Stopped.')), { once: true }));
        await Promise.race([held, stopped]);
      } catch (error) {
        if (this.loading === loading) this.loading = null;
        if (loading.signal.aborted) return false;
        now.state = 'error';
        now.error = `${(error as Error).message} Nothing was sent.`;
        this.store.save(now, this.messages);
        this.bump();
        return false;
      }
      this.loading = null;
      if (this.selected !== now || (now.state as string) !== 'running') return false;
      now.error = this.providerNotice;
      this.bump();
    }
    // A chat needs no files or commands.
    if (local?.local && this.repo.setting<string>(`agent.uiMode/${this.selected!.id}`, 'work') !== 'chat') void this.checkRoom(this.selected!);
    // An approved handoff rides along with this message.
    const handoff = HandoffService.consume(this.repo, session.chatId, 'opencode');
    const context = [handoff, reminder?.text].filter(Boolean).join('\n\n');
    try {
      const submitted = await client.session.prompt({
        sessionID: session.remoteId,
        text: context ? withContext(context, text) : text,
        ...(attached.files.length ? { files: attached.files } : {}),
      });
      if (submitted?.id) this.repo.saveSetting(`chat.draft/${session.chatId}`, '');
      if (submitted?.id) {
        reminder?.delivered();
        if (reminder?.text && !learns) this.repo.saveSetting(`chat.notesIn/${session.chatId}`, true);
        if (handoff) HandoffService.delivered(this.repo, session.chatId, 'opencode');
        this.repo.saveSetting(`chat.syncedAt/${session.chatId}/opencode`, new Date().toISOString());
      }
      if (submitted?.id && attached.refs.length)
        this.attachments?.submitted(session.chatId, submitted.id, attached.refs);
      if (submitted?.id)
        this.store.submission(session.id, submitted.id, this.configuration(session, 'submission'));
      await this.reconcile(true);
      return true;
    } catch {
      this.selected!.state = 'error';
      this.selected!.error =
        'OpenCode rejected the prompt. Check provider authentication/model setup and retry. No model was substituted.';
      this.store.save(this.selected!, this.messages);
      this.bump();
      return false;
    }
  }
  /** Loads local models when they are needed, and takes them out again. */
  card: LocalCard | null = null;
  /** The same for a model that is only asked something. */
  private held(m: { providerId: string; id: string }) {
    return this.card && this.modelCatalogue.get(m.providerId, m.id)?.local ? this.card.hold(m.providerId, m.id) : Promise.resolve(() => {});
  }
  /** Asked for what local models really read at once. */
  localModels: () => Promise<LocalState[]> = localModels;
  /** A local model often reads too little to use files and commands, and only shows it by poor answers. It has to be loaded to tell. */
  private async checkRoom(session: AgentSession) {
    for (let tries = 0; tries < 40; tries++) {
      const model = (await this.localModels().catch(() => [])).find((s) => s.id === session.providerId)?.models.find((m) => m.id === session.modelId);
      if (this.selected !== session || !model) return;
      if (model.context !== null) {
        if (model.context >= LEAST_CONTEXT) return;
        this.roomNotice = `${model.name} reads only ${model.context.toLocaleString('en-US')} tokens at once here, which is too little for files and commands. Settings > AI & Agents > Free models can set it up to read more.`;
        this.providerNotice = [this.providerNotice, this.roomNotice].filter(Boolean).join(' ');
        if (!session.error) session.error = this.providerNotice;
        this.bump();
        return;
      }
      await new Promise((r) => setTimeout(r, 3000).unref());
    }
  }
  /** Waits until OpenCode lists a new local model: it looks for them by itself, about every 30 seconds. A session at work is left alone. */
  async expectModel(providerId: string, modelId: string) {
    for (const end = Date.now() + 70_000; Date.now() < end; await new Promise((r) => setTimeout(r, 5000).unref())) {
      if (!this.workspaceId || !this.connection.connected) return;
      if (!this.running && !this.busy) await this.connect(this.workspaceId, this.selected || undefined).catch(() => {});
      if (this.modelCatalogue.get(providerId, modelId)?.inProject) return;
    }
  }
  async stop(workspaceId: string, id: string) {
    const session = this.scope(workspaceId, id),
      client = this.ready();
    if (this.selected?.id !== id) throw new Error('Select the running session before stopping it.');
    if (this.promptPreparation) {
      this.promptPreparation.abort(new Error('OpenCode stopped while preparing the prompt. Nothing was submitted.'));
      return true;
    }
    if (this.loading) {
      this.loading.abort();
      this.selected.state = 'idle';
      this.selected.error = 'Stopped before anything was sent.';
      this.bump();
      return true;
    }
    if (this.selected.state === 'stopping') return false; // Already stopping: no second interrupt.
    this.selected.state = 'stopping';
    this.selected.stopRequestedAt = Date.now();
    this.bump();
    let result: { interrupted?: boolean } | null = null;
    try {
      result = await client.session.interrupt(
        { sessionID: session.remoteId, resume: false },
        { signal: AbortSignal.timeout(STOP_CONFIRM_MS.opencode) },
      );
    } catch {
      result = null;
    }
    await this.reconcile(true).catch(() => {});
    const selected = this.selected;
    if (!selected || selected.id !== id) return false;
    if (this.running) {
      // Never leave "Stopping…" up forever: OpenCode still reports the run as active, so say
      // so and let the user press Stop again.
      selected.state = 'running';
      selected.stopRequestedAt = null;
      selected.error = result
        ? 'Stop was requested, but OpenCode still reports this run as active. Press Stop again, or wait for it to finish.'
        : 'OpenCode did not confirm the stop in time. It may still be running: press Stop again, or reconnect and check the session.';
      this.bump();
      return false;
    }
    selected.stopRequestedAt = null;
    this.bump();
    return Boolean(result?.interrupted) || !this.running;
  }
  async permission(
    workspaceId: string,
    id: string,
    requestId: string,
    decision: 'once' | 'always' | 'reject',
  ) {
    const session = this.scope(workspaceId, id),
      client = this.ready();
    if (this.selected?.id !== id)
      throw new Error('Permission does not belong to the selected session.');
    const pending = (await this.pendingRequests(client, session.remoteId)).find(
      (p) => p.id === requestId && p.sessionID === session.remoteId,
    );
    if (!pending)
      throw new Error('This permission request is no longer pending. Refresh the session.');
    if (decision !== 'reject')
      this.assertRemoteDirectory(
        await client.session.get({ sessionID: session.remoteId }),
        session.directory,
      );
    if (
      decision !== 'reject' &&
      this.repo.setting<string>(`agent.uiMode/${session.id}`, 'work') === 'chat'
    )
      throw Error(
        'Tools are denied in Chat mode. Enter Work explicitly before a permitted workflow.',
      );
    if (decision !== 'reject' && (await this.blocked(session, pending)))
      throw new Error(
        'This request is outside the selected workspace or its supported operations. Deny it.',
      );
    if (decision === 'always' && !(await this.canRemember(session, pending)))
      throw new Error('OpenCode did not expose a persistent approval pattern for this request.');
    await client.permission.reply({ sessionID: session.remoteId, requestID: requestId, decision });
    this.asked.delete(requestId);
    await this.reconcile(true);
    return true;
  }
  /**
   * Answer the requests that the approval level in Settings lets through, and return the ones that
   * wait for the user. Each still passes the same workspace checks as a click on Allow once.
   */
  private async withoutAutomatic(session: AgentSession, client: NonNullable<AgentService['client']>, pending: readonly PermissionRequest[]) {
    this.approvalWhy.clear();
    const auto = this.background?.unattended(session.chatId) || null;
    const level = auto ? 'serious' : this.repo.preferences().approvalLevel || 'ask';
    if (this.repo.setting<string>(`agent.uiMode/${session.id}`, 'work') === 'chat') return [...pending];
    const waiting: PermissionRequest[] = [];
    for (const request of pending) {
      let why = '';
      const actions = openCodeActions(request);
      const working = () => session.state !== 'stopping' && this.selected?.id === session.id && this.client === client;
      if (auto?.web && WEB_TOOLS.includes(request.action) && request.sessionID === session.remoteId && working()) {
        const refused = request.resources.length ? request.resources.map((r) => {
          const foreign = request.action === 'webfetch' && auto.onlySkill?.({ sites: sitesIn(r) });
          return refusesWeb(r, request.action === 'webfetch', auto.web!.secret) || (foreign && noPermission(foreign));
        }).find(Boolean) : 'Milo cannot see what it asks for';
        await client.permission.reply({ sessionID: session.remoteId, requestID: request.id, ...(refused ? { decision: 'reject' as const, message: `Refused by Milo: ${refused}. Go on without it, or ask in another way.` } : { decision: 'once' as const }) });
        this.asked.delete(request.id);
        if (refused) auto.refused(`${request.action}: ${request.resources.join(', ')}`.slice(0, 300), refused);
        continue;
      }
      if (request.sessionID === session.remoteId && !(await this.blocked(session, request))) {
        for (const action of actions) {
          const verdict = await reviewAction(level, session.directory, action, auto?.onlySkill);
          const install = verdict.ask && action.kind === 'command' ? await mayInstall(auto, session.directory, action.command, action.shell) : { yes: false, why: '' };
          if (verdict.ask && !install.yes) why = install.why || verdict.why || (level === 'ask' ? ' ' : 'This tool always asks.');
          if (auto?.readOnly && action.kind !== 'read') why = 'You only read here, and another agent makes the changes. Your written answer is all that is needed: give it now, without a tool';
        }
        if (!why && working()) {
          await client.permission.reply({ sessionID: session.remoteId, requestID: request.id, decision: 'once' });
          this.asked.delete(request.id);
          continue;
        }
      }
      if (auto && request.sessionID === session.remoteId && working()) {
        const reason = why || 'This may reach outside the project or a protected file.';
        // With a message OpenCode goes on with its turn; without one it would end here.
        await client.permission.reply({ sessionID: session.remoteId, requestID: request.id, decision: 'reject', message: declinedInAuto(reason) });
        this.asked.delete(request.id);
        auto.refused(`${request.action}: ${request.resources.join(', ')}`.slice(0, 300), reason);
        continue;
      }
      if (why.trim()) this.approvalWhy.set(request.id, why);
      waiting.push(request);
    }
    return waiting;
  }
  /** Show plugin calls under the plugin's name, and keep them in the plugin's call list. */
  private calls = new Map<string, { status: string; at: number }>();
  private labelPlugins(session: AgentSession) {
    for (const message of this.messages)
      for (const tool of message.toolEvents as AgentTool[]) {
        const plugin = this.pluginTool(session.id, tool.name);
        if (!plugin) continue;
        tool.name = `${plugin.name} · ${plugin.tool}`;
        tool.detail = redactPluginText(tool.detail);
        const known = this.calls.get(tool.id);
        const status = tool.status === 'completed' ? 'ok' : ['error', 'failed', 'stopped'].includes(tool.status) ? 'error' : 'running';
        // Only calls seen running count: old ones are already in the list.
        if (known ? known.status === status : status !== 'running' && session.state !== 'running') continue;
        const at = known?.at || Date.now();
        this.calls.set(tool.id, { status, at });
        this.plugins?.()?.recordCall({ id: tool.id, pluginId: plugin.id, tool: plugin.tool, runtime: 'opencode', chatId: session.chatId, at: new Date(at).toISOString(), durationMs: known && status !== 'running' ? Date.now() - at : null, status, error: status === 'error' ? tool.detail.slice(0, 300) : '' });
      }
  }
  /** What a request card says: for a plugin its name, tool and what it was given. */
  private described(sessionId: string, p: PermissionRequest) {
    const plugin = this.pluginTool(sessionId, p.action);
    if (!plugin) return { action: safeDetail(p.action, 100), resources: p.resources.map((r) => safeDetail(r, 3000)).slice(0, 30) };
    return { action: safeDetail(`${plugin.name}: ${plugin.tool}`, 100), resources: [safeDetail(JSON.stringify(redactArgs((p.metadata?.input as Record<string, unknown>) || {})), 600)] };
  }
  private async canRemember(session: AgentSession, permission: PermissionRequest) {
    if (
      !['read', 'edit'].includes(permission.action) ||
      !permission.save?.length ||
      permission.save.some((p) => /[*?]/.test(p))
    )
      return false;
    return !(await this.blocked(session, { ...permission, resources: permission.save }));
  }
  private async recover() {
    if (!this.wanted || this.reconnecting || this.reconnectAttempts >= 3 || !this.workspaceId)
      return;
    this.reconnecting = true;
    this.reconnectAttempts++;
    const id = this.selected?.id,
      workspaceId = this.workspaceId;
    try {
      await this.connect(workspaceId, this.selected || undefined);
      if (this.wanted && this.phase === 'ready' && id) await this.resume(workspaceId, id);
      if (this.phase === 'ready') this.reconnectAttempts = 0;
    } catch {
    } finally {
      this.reconnecting = false;
    }
  }
  private async blocked(session: AgentSession, permission: PermissionRequest) {
    if (this.pluginTool(session.id, permission.action)) return false;
    if (
      permission.resources.length === 0 ||
      permission.resources.length > 30 ||
      permission.resources.some((resource) => resource.length > 3000)
    )
      return true;
    if (
      ['glob', 'grep'].includes(permission.action) &&
      permission.resources.some(
        (resource) =>
          /(^|[\\/])\.\.([\\/]|$)/.test(resource) ||
          (path.isAbsolute(resource) &&
            path.relative(session.directory, resource).startsWith('..')),
      )
    )
      return true;
    if (!['read', 'glob', 'grep', 'edit', 'shell'].includes(permission.action)) return true;
    if (['read', 'edit'].includes(permission.action))
      for (const resource of permission.resources) {
        const relative = path.isAbsolute(resource)
          ? path.relative(session.directory, resource).split(path.sep).join('/')
          : resource.replaceAll('\\', '/');
        // The project folder itself: that only lists its files.
        if (permission.action === 'read' && (relative === '' || relative === '.')) continue;
        if (
          !relativePath.safeParse(relative).success ||
          !relative ||
          relative.split('/').some((p) => p.toLowerCase() === '.git' || /^\.env(?:\.|$)/i.test(p))
        )
          return true;
        try {
          // A new file often comes with its folder, and a file that is not there is the agent's own mistake to hear about.
          await this.workspaces.resolve(session.workspaceId, relative, 'folders');
        } catch {
          return true;
        }
      }
    return false;
  }
  private startEvents() {
    this.stream?.abort();
    if (this.poll) clearInterval(this.poll);
    const controller = new AbortController();
    this.stream = controller;
    const client = this.client!;
    void (async () => {
      try {
        for await (const raw of client.event.subscribe({ signal: controller.signal })) {
          if (controller.signal.aborted) break;
          if (
            !raw ||
            typeof raw !== 'object' ||
            typeof raw.id !== 'string' ||
            raw.id.length > 256 ||
            typeof raw.type !== 'string' ||
            raw.type.length > 128 ||
            !raw.data ||
            typeof raw.data !== 'object' ||
            Array.isArray(raw.data) ||
            this.seen.has(raw.id)
          )
            continue;
          this.seen.add(raw.id);
          if (this.seen.size > 2000) this.seen.delete(this.seen.values().next().value!);
          if (raw.type === 'server.connected') this.schedule();
          if (raw.type === 'permission.asked') this.asked.set(raw.data.id, raw.data);
          if (raw.type === 'permission.replied') this.asked.delete(raw.data.requestID);
          if (
            [
              'config.updated',
              'credential.updated',
              'credential.switched',
              'integration.updated',
              'provider.updated',
              'model.updated',
              'agent.updated',
              'models-dev.refreshed',
            ].includes(raw.type)
          ) {
            this.catalogueDirty = true;
            if (
              [
                'config.updated',
                'credential.updated',
                'credential.switched',
                'integration.updated',
              ].includes(raw.type)
            )
              this.modelCatalogue.invalidateConnections();
          }
          const sessionID = 'sessionID' in raw.data ? raw.data.sessionID : null;
          const selected = this.selected;
          // OpenCode repeats a refused request by itself and tells only here why it was refused.
          if (sessionID && this.asking && raw.type === 'session.retry.scheduled') this.refusals.set(sessionID, 'error' in raw.data ? providerError(raw.data.error) : '');
          if (sessionID && selected && sessionID === selected.remoteId) {
            if (raw.type === 'session.retry.scheduled') {
              this.providerNotice = safeDetail(
                'error' in raw.data
                  ? providerError(raw.data.error)
                  : 'Provider is retrying. Check connection and authentication.',
              );
              selected.error = this.providerNotice;
              this.bump();
              this.refusedTurn(selected, this.providerNotice);
            } else if (/tool.*completed/.test(raw.type)) this.refusedNow = 0;
            selected.lastEventId = raw.id;
            selected.lastEventAt = Date.now();
            if (/\.delta$/.test(raw.type)) selected.lastWordAt = selected.lastEventAt;
            if (!/\.(delta|streamed|progress)$/.test(raw.type)) {
              const event: AgentActivity = {
                id: raw.id,
                type: raw.type,
                at: 'created' in raw && typeof raw.created === 'number' ? raw.created : Date.now(),
                detail: safeDetail(
                  'message' in raw.data
                    ? raw.data.message
                    : 'error' in raw.data
                      ? providerError(raw.data.error)
                      : '',
                  1000,
                ),
              };
              this.activity = [event, ...this.activity].slice(0, 50);
              this.store.event(selected.id, event);
            }
            this.schedule();
          }
          if (
            raw.type === 'filesystem.changed' ||
            (sessionID === this.selected?.remoteId &&
              /tool.*(completed|failed)|session\.execution\.(succeeded|failed|interrupted)/.test(
                raw.type,
              ))
          ) {
            this.filesRevision++;
            this.schedule();
            this.bump();
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          this.error =
            'OpenCode event stream disconnected. Reconciliation continues; reconnect if the service is unavailable.';
          this.bump();
        }
      }
    })();
    this.poll = setInterval(() => {
      if (!this.connection.connected || this.phase === 'error') void this.recover();
      else if (this.catalogueDirty && !this.running && !this.busy && !this.asking && this.workspaceId) {
        this.catalogueDirty = false;
        // OpenCode told about a change, so it knows it already: its lists are only read again. A reload would restart
        // every open folder, cancel what works there and send the same events, for ever.
        void this.connect(this.workspaceId, this.selected || undefined).catch(() => {});
      } else if (this.selected?.state !== 'missing') void this.reconcile().catch(() => {});
    }, 2000);
  }
  private schedule() {
    if (this.scheduled) return;
    this.scheduled = setTimeout(() => {
      this.scheduled = null;
      void this.reconcile().catch(() => {});
    }, 120);
  }
  /** The turn that just ended, for the project's memory. `newest`: OpenCode's messages, newest first. */
  private learned(session: AgentSession, newest: readonly SessionMessageInfo[]) {
    const end = newest.findIndex((m) => m.type === 'user');
    const turn = newest.slice(0, end < 0 ? newest.length : end).filter((m) => m.type === 'assistant');
    const ids = new Set(turn.map((m) => agentMessageId(session.id, m.id)));
    const files = this.messages
      .filter((m) => ids.has(m.id))
      .flatMap((m) => m.toolEvents as AgentTool[])
      .filter((t) => /^(edit|write|patch|multiedit)$/i.test(t.name) && t.status === 'completed' && t.target)
      .map((t) => (path.isAbsolute(t.target!) ? path.relative(session.directory, t.target!) : t.target!));
    try {
      this.learn!(session.chatId, turn.map((m) => splitMemory(answerText(m)).report).find(Boolean) || null, [...new Set(files)]);
    } catch {}
  }
  async reconcile(force = false): Promise<void> {
    if (this.syncing) {
      const pending = this.syncing;
      await pending;
      if (this.syncing === pending) this.syncing = null;
      if (force) return this.reconcile(true);
      return;
    }
    const client = this.client,
      selected = this.selected;
    if (!client || !selected || this.loading) return;
    if (
      !this.catalogue.models.some(
        (model) => model.providerId === selected.providerId && model.id === selected.modelId,
      )
    ) {
      selected.state = 'missing';
      selected.error = 'The selected model is unavailable. No fallback was selected.';
      this.bump();
      return;
    }
    this.syncing = (async () => {
      try {
        const read = async () => {
          const info = await client.session.get({ sessionID: selected.remoteId });
          this.assertRemoteDirectory(info, selected.directory);
          return { info, messages: await client.message.list({ sessionID: selected.remoteId, limit: 200, order: 'desc' }) };
        };
        let { info, messages } = await read();
        const pending = await this.withoutAutomatic(selected, client, await this.pendingRequests(client, selected.remoteId));
        const active = await client.session.active();
        // It may have ended since the messages were read. OpenCode only stores a text when it is complete, so the whole answer would be missing.
        if (!active[selected.remoteId] && ['running', 'permission', 'stopping'].includes(selected.state)) ({ info, messages } = await read());
        if (this.selected?.id !== selected.id || this.client !== client) return;
        this.adoptConfiguration(selected, info);
        selected.contextUsage = contextUsage(messages.data);
        // OpenCode summarised the older part of its session: its next message repeats what is binding.
        const summary = messages.data.filter((m) => m.type === 'compaction' && m.status === 'completed').sort((x, y) => x.time.created - y.time.created).at(-1)?.id;
        const seen = `chat.summarySeen/${selected.chatId}/opencode`;
        if (summary && this.repo.setting<string | null>(seen, null) !== summary) {
          HandoffService.compacted(this.repo, selected.chatId, 'opencode');
          this.repo.saveSetting(seen, summary);
        }
        this.messages = normalizeMessages(
          selected,
          [...messages.data].reverse(),
          this.store.submissions(selected.id),
          this.store.messages(selected),
        );
        for (const remote of messages.data) {
          const refs = this.repo.setting<unknown[]>(`attachments.message/${remote.id}`, []);
          if (refs.length) {
            const local = this.messages.find(
              (m) => m.id === agentMessageId(selected.id, remote.id),
            );
            if (local) local.contextRefs = refs;
          }
        }
        this.labelPlugins(selected);
        const wasWorking = ['running', 'permission', 'stopping'].includes(selected.state);
        this.permissions = await Promise.all(
          pending
            .filter((p) => p.sessionID === selected.remoteId)
            .map(async (p) => ({
              id: p.id,
              sessionId: selected.id,
              ...this.described(selected.id, p),
              remember: await this.canRemember(selected, p),
              message: [safeDetail(p.message), this.approvalWhy.get(p.id)].filter(Boolean).join(' '),
              blocked: await this.blocked(selected, p),
            })),
        );
        // Read before a model began to load: OpenCode knows nothing of that message.
        if (this.loading) return;
        selected.state = this.permissions.length
          ? 'permission'
          : active[selected.remoteId]
            ? selected.state === 'stopping'
              ? 'stopping'
              : 'running'
            : info.outcome === 'interrupted'
              ? 'interrupted'
              : info.outcome === 'failed'
                ? 'error'
                : 'idle';
        // OpenCode has seen the conversation up to the end of its own turn, not only to its start.
        if (wasWorking && ['idle', 'interrupted', 'error'].includes(selected.state) && this.repo.setting<string | null>(`chat.syncedAt/${selected.chatId}/opencode`, null))
          this.repo.saveSetting(`chat.syncedAt/${selected.chatId}/opencode`, new Date().toISOString());
        const round = !this.background && selected.state === 'running' ? circling(this.messages) : null;
        if (round) {
          this.round = { sessionId: selected.id, text: `${modelTitle(selected.modelId)} did the same step ${round.times} times in a row and got nowhere (${plainly(`${round.name.toLowerCase()}: ${round.target}`).words}), so Milo stopped it. Ask again in other words, or choose another model.` };
          void this.stop(selected.workspaceId, selected.id).catch(() => {});
        }
        // A message cannot still be "receiving" once OpenCode reports the run inactive.
        if (!active[selected.remoteId])
          for (const m of this.messages)
            if (m.state === 'streaming') m.state = info.outcome === 'failed' ? 'error' : 'complete';
        // How little a local model reads stays true after its answer.
        if (info.outcome === 'succeeded' && !active[selected.remoteId]) this.providerNotice = this.roomNotice;
        if (wasWorking && selected.state === 'idle' && this.learn) this.learned(selected, messages.data);
        const failure = [...messages.data].find((m) => m.type === 'assistant');
        selected.error =
          failure?.type === 'assistant' && failure.error
            ? safeDetail(failure.error.message)
            : this.providerNotice;
        if (!this.running && this.round?.sessionId === selected.id) selected.error = this.round.text;
        if (
          info.outcome === 'failed' &&
          !active[selected.remoteId] &&
          failure?.type === 'assistant' &&
          failure.error &&
          failure.model
        ) {
          const at = new Date(failure.time.completed || info.time.updated).toISOString(),
            previous = this.modelCatalogue.verification(
              selected.workspaceId,
              failure.model.providerID,
              failure.model.id,
            );
          if (!previous || Date.parse(at) > Date.parse(previous.at)) {
            const classified = classifyProviderError(providerError(failure.error));
            // Reading an old conversation again says nothing about the key of today.
            if (classified.kind === 'credentials' && Date.now() - Date.parse(at) < 10 * 60_000) this.keyNews?.(failure.model.providerID, false);
            this.modelCatalogue.saveVerification(
              selected.workspaceId,
              failure.model.providerID,
              failure.model.id,
              {
                ...classified,
                at,
                variantId:
                  failure.model.variant && failure.model.variant !== 'default'
                    ? failure.model.variant
                    : null,
                diagnostic:
                  classified.kind === 'quota'
                    ? /429|\brate.?limit|too many requests/i.test(providerError(failure.error))
                      ? 'rate_limit'
                      : 'credits'
                    : (classified.kind as ModelVerification['diagnostic']),
              },
            );
            this.catalogue.revision++;
          }
        }
        if (
          info.outcome === 'succeeded' &&
          !active[selected.remoteId] &&
          failure?.type === 'assistant' &&
          !failure.error &&
          failure.time.completed &&
          failure.model
        ) {
          const at = new Date(failure.time.completed).toISOString();
          const previous = this.modelCatalogue.verification(
            selected.workspaceId,
            failure.model.providerID,
            failure.model.id,
          );
          // Re-reading old history must not erase a later failed test or revalidate changed credentials.
          if (
            !previous ||
            (Date.parse(at) > Date.parse(previous.at) && previous.lastVerifiedAt !== at)
          ) {
            if (Date.now() - Date.parse(at) < 10 * 60_000) this.keyNews?.(failure.model.providerID, true);
            this.modelCatalogue.saveVerification(
              selected.workspaceId,
              failure.model.providerID,
              failure.model.id,
              {
                state: 'VERIFIED',
                kind: 'success',
                error: '',
                at,
                variantId:
                  failure.model.variant && failure.model.variant !== 'default'
                    ? failure.model.variant
                    : null,
              },
            );
            this.catalogue.revision++;
          }
        }
        selected.usage = info.tokens
          ? {
              input: info.tokens.input,
              output: info.tokens.output,
              reasoning: info.tokens.reasoning,
              cacheRead: info.tokens.cache.read,
              cacheWrite: info.tokens.cache.write,
              cost: Number.isFinite(info.cost) ? info.cost : null,
            }
          : null;
        selected.updatedAt = new Date(info.time.updated).toISOString();
        const diff = await client.session.diff({ sessionID: selected.remoteId }).catch(() => []);
        const changes = diff
          .map((d) => ({
            file: d.file,
            additions: d.additions,
            deletions: d.deletions,
            status: d.status,
          }))
          .filter((d) => relativePath.safeParse(d.file).success)
          .slice(0, 200);
        if (JSON.stringify(changes) !== JSON.stringify(this.changes)) {
          this.filesRevision++;
          this.changes = changes;
        }
        const serialized = JSON.stringify([
          selected,
          this.messages,
          this.permissions,
          this.changes,
        ]);
        if (force || serialized !== this.lastSerialized) {
          this.lastSerialized = serialized;
          this.bump();
          if (force || Date.now() - this.lastSaved >= 1000 || !this.running) {
            this.store.save(selected, this.messages);
            this.lastSaved = Date.now();
          }
        }
      } catch {
        if (this.selected?.id !== selected.id || this.client !== client) return;
        selected.state = 'disconnected';
        this.permissions = [];
        selected.error =
          'Session reconciliation failed. Reconnect to recover the original session; no task was resubmitted.';
        this.phase = 'error';
        this.error = selected.error;
        this.bump();
      }
    })();
    const pending = this.syncing;
    try {
      await pending;
    } finally {
      if (this.syncing === pending) this.syncing = null;
    }
  }
  private assertRemoteDirectory(info: SessionInfo, directory: string) {
    const reported = info.location?.directory;
    if (
      typeof reported !== 'string' ||
      path.resolve(reported).toLowerCase() !== path.resolve(directory).toLowerCase()
    )
      throw Error(
        'The provider session is outside its original workspace. No prompt or approval is permitted here.',
      );
  }
  private sameConfiguration(
    info: SessionInfo,
    expected: { providerId: string; modelId: string; agentId: string; variantId: string | null },
  ) {
    return (
      info.agent === expected.agentId &&
      info.model?.providerID === expected.providerId &&
      info.model?.id === expected.modelId &&
      (info.model.variant && info.model.variant !== 'default' ? info.model.variant : null) ===
        expected.variantId
    );
  }
  private async confirmConfiguration(
    client: OpenCodeClient,
    id: string,
    expected: { providerId: string; modelId: string; agentId: string; variantId: string | null },
    directory: string,
    signal?: AbortSignal,
  ) {
    let info = await client.session.get({ sessionID: id }, signal ? { signal } : undefined);
    this.assertRemoteDirectory(info, directory);
    for (let attempt = 0; attempt < 20 && !this.sameConfiguration(info, expected); attempt++) {
      await new Promise((r) => setTimeout(r, 150));
      info = await client.session.get({ sessionID: id }, signal ? { signal } : undefined);
      this.assertRemoteDirectory(info, directory);
    }
    if (!this.sameConfiguration(info, expected))
      throw Error(
        'Requested model configuration unavailable; no inference was submitted and no replacement model was selected.',
      );
    return info;
  }
  private adoptConfiguration(session: AgentSession, info: SessionInfo) {
    if (info.agent) session.agentId = info.agent;
    if (info.model) {
      session.providerId = info.model.providerID;
      session.modelId = info.model.id;
      session.variantId =
        info.model.variant && info.model.variant !== 'default' ? info.model.variant : null;
    }
  }
  private configuration(
    session: AgentSession,
    source: RunConfiguration['source'],
  ): RunConfiguration {
    const profiles =
      this.modelCatalogue.provider(session.providerId)?.profiles.filter((p) => !p.needsAuth) || [];
    return {
      providerId: session.providerId,
      modelId: session.modelId,
      agentId: session.agentId,
      variantId: session.variantId,
      profileAtSubmission: profiles.length === 1 ? profiles[0].id : null,
      source,
    };
  }
  searchModels(input: {
    workspaceId: string;
    query: string;
    providerId: string;
    filter: string;
    offset: number;
  }) {
    this.workspaces.root(input.workspaceId);
    if (input.workspaceId !== this.workspaceId)
      throw Error('Connect this workspace before browsing its project catalogue.');
    return this.modelCatalogue.search(input);
  }
  favorite(workspaceId: string, p: string, m: string, value: boolean) {
    this.workspaces.root(workspaceId);
    if (workspaceId !== this.workspaceId) throw Error('Connect this workspace first.');
    this.modelCatalogue.favorite(p, m, value);
    this.catalogue.revision++;
    this.bump();
    return true;
  }
  async refresh(
    workspaceId: string,
    broader = false,
    requested?: Pick<AgentSession, 'providerId' | 'modelId'>,
  ) {
    this.workspaces.root(workspaceId);
    if (this.workspaceId !== workspaceId || !this.client || !this.connection.connected)
      throw Error('Connect this workspace first.');
    await this.client.location.reload();
    let warning = '';
    if (broader)
      try {
        await this.modelCatalogue.refreshOfficial();
      } catch (error) {
        warning = `Broader catalogue refresh failed: ${classifyProviderError(error).error} The previous public snapshot was retained.`;
      }
    if (requested && !this.modelCatalogue.get(requested.providerId, requested.modelId))
      throw Error('Requested model is not discoverable.');
    await this.connect(workspaceId, requested || this.selected || undefined);
    if (warning) {
      this.error = warning;
      this.bump();
    }
    return this.snapshot(workspaceId);
  }
  /** The connected OpenCode client and this provider's integration, for sign-in from the picker. */
  private integrationFor(workspaceId: string, providerId: string) {
    const directory = this.workspaces.root(workspaceId);
    if (this.workspaceId !== workspaceId || !this.client || !this.connection.connected) throw Error('Connect this workspace first.');
    if (this.running || this.busy) throw Error('Stop active execution before changing provider authentication.');
    const provider = this.modelCatalogue.provider(providerId);
    if (!provider?.integrationId) throw Error('OpenCode offers no sign-in for this provider.');
    return { client: this.client, directory, provider, integrationID: provider.integrationId };
  }

  /** API key: handed straight to OpenCode, which stores it in its own credential store. Milo keeps nothing. */
  async connectKey(workspaceId: string, providerId: string, key: string, fields: Record<string, string> = {}) {
    const { client, directory, provider, integrationID } = this.integrationFor(workspaceId, providerId);
    if (!provider.methods.some((m) => m.type === 'key')) throw Error(`${provider.name} does not take an API key in OpenCode.`);
    const asked = provider.methods.find((m) => m.type === 'key')!.fields || [];
    const missing = asked.find((f) => !fields[f.key]);
    if (missing) throw Error(`${provider.name} also needs this: ${missing.title}.`);
    const answer = Object.fromEntries(asked.map((f) => [f.key, fields[f.key]]));
    try {
      await client.integration.connect.key({ integrationID, location: { directory }, key, ...(asked.length ? { answer } : {}), label: 'Added in Milo' });
    } catch (error) {
      throw Error(`OpenCode did not accept the key for ${provider.name}: ${classifyProviderError(error).error}`);
    }
    return this.refresh(workspaceId);
  }

  /** Told when a service refuses its key while an agent works, and when it takes it again. */
  keyNews?: (providerId: string, works: boolean) => void;
  /** Before a message goes out: throws when this conversation may not go to this service. */
  guard?: (chatId: string, model: { providerId: string; modelId: string; local: boolean }) => void;
  private oauthAttempts = new Map<string, { integrationID: string; directory: string }>();
  /** OpenCode's browser sign-in. Milo opens OpenCode's authorization URL in the system browser; OpenCode stores the result. */
  async oauth(
    input:
      | { workspaceId: string; providerId: string; action: 'start'; methodId: string }
      | { workspaceId: string; providerId: string; action: 'status' | 'cancel'; attemptId: string }
      | { workspaceId: string; providerId: string; action: 'complete'; attemptId: string; code?: string },
    openUrl: (url: string) => Promise<void>,
  ) {
    const { client, directory, provider, integrationID } = this.integrationFor(input.workspaceId, input.providerId);
    if (input.action === 'start') {
      if (!provider.methods.some((m) => m.type === 'oauth' && m.id === input.methodId)) throw Error(`${provider.name} has no such sign-in method.`);
      const started = await client.integration.oauth.connect({ integrationID, location: { directory }, methodID: input.methodId } as never);
      const attempt = (started as any).data;
      const url = String(attempt.url || '');
      if (!/^https:\/\//i.test(url)) throw Error('OpenCode returned a sign-in address Milo will not open (not https).');
      this.oauthAttempts.set(attempt.attemptID, { integrationID, directory });
      await openUrl(url);
      return { attemptId: attempt.attemptID as string, status: 'pending' as const, url, instructions: String(attempt.instructions || ''), mode: attempt.mode === 'code' ? ('code' as const) : ('auto' as const) };
    }
    const known = this.oauthAttempts.get(input.attemptId);
    if (!known || known.integrationID !== integrationID) throw Error('This sign-in attempt is not active any more. Start again.');
    const ids = { integrationID, attemptID: input.attemptId, location: { directory } } as never;
    if (input.action === 'cancel') {
      this.oauthAttempts.delete(input.attemptId);
      await client.integration.oauth.cancel(ids).catch(() => {});
      return { attemptId: input.attemptId, status: 'cancelled' as const };
    }
    if (input.action === 'complete') await client.integration.oauth.complete({ ...(ids as object), ...(input.code ? { code: input.code } : {}) } as never);
    const status = ((await client.integration.oauth.status(ids)) as any).data;
    if (status.status !== 'pending') this.oauthAttempts.delete(input.attemptId);
    if (status.status === 'complete') await this.refresh(input.workspaceId);
    return { attemptId: input.attemptId, status: status.status as 'pending' | 'complete' | 'failed' | 'expired', ...(status.message ? { message: String(status.message) } : {}) };
  }

  async authenticate(workspaceId: string, providerId: string, action: 'login' | 'profiles') {
    const directory = this.workspaces.root(workspaceId);
    if (this.workspaceId !== workspaceId || !this.client || !this.connection.connected)
      throw Error('Connect this workspace first.');
    if (this.running || this.busy)
      throw Error('Stop active execution before changing provider authentication.');
    const provider = this.modelCatalogue.provider(providerId);
    if (!provider?.integrationId)
      throw Error(
        'No supported native authentication integration was discovered for this provider.',
      );
    const install = await this.connection.inspect();
    if (!install.executable) throw Error('OpenCode executable is unavailable.');
    await this.authLauncher(install.executable, directory, provider.integrationId, action);
    return {
      launched: true,
      message:
        'OpenCode owns the interactive terminal and credentials. Complete or close it, then choose Refresh & select in Milo. Cancel preserves your previous model.',
    };
  }
  async configure(input: {
    workspaceId: string;
    id: string;
    providerId: string;
    modelId: string;
    agentId: string;
    variantId: string | null;
  }) {
    const stored = this.scope(input.workspaceId, input.id),
      client = this.ready();
    if (this.selected?.id !== stored.id) throw Error('Resume the original session first.');
    if (this.running || this.busy)
      throw Error('Stop execution before changing model, mode or reasoning.');
    const agent = this.model(input.providerId, input.modelId, input.agentId, input.variantId);
    this.assertRemoteDirectory(
      await client.session.get({ sessionID: stored.remoteId }),
      stored.directory,
    );
    this.busy = true;
    try {
      if (stored.agentId !== input.agentId)
        await client.session.switchAgent({ sessionID: stored.remoteId, agent: input.agentId });
      if (
        stored.providerId !== input.providerId ||
        stored.modelId !== input.modelId ||
        stored.variantId !== input.variantId
      )
        await client.session.switchModel({
          sessionID: stored.remoteId,
          model: {
            providerID: input.providerId,
            id: input.modelId,
            ...(input.variantId ? { variant: input.variantId } : {}),
          },
        });
      await client.session.update({
        sessionID: stored.remoteId,
        permissions: this.rulesFor(stored.id, agent.permissions),
      });
      const matches = (info: SessionInfo) =>
        info.agent === input.agentId &&
        info.model?.providerID === input.providerId &&
        info.model?.id === input.modelId &&
        (info.model.variant && info.model.variant !== 'default' ? info.model.variant : null) ===
          input.variantId;
      let actual = await client.session.get({ sessionID: stored.remoteId });
      for (let attempt = 0; attempt < 20 && !matches(actual); attempt++) {
        await new Promise((r) => setTimeout(r, 150));
        actual = await client.session.get({ sessionID: stored.remoteId });
      }
      this.assertRemoteDirectory(actual, stored.directory);
      this.adoptConfiguration(this.selected, actual);
      this.store.save(this.selected, this.messages);
      if (!matches(actual))
        throw Error(
          'OpenCode did not confirm the requested configuration. Its actual settings are shown; no replacement session was created.',
        );
      if (!this.background) this.modelCatalogue.used(input.providerId, input.modelId);
      this.store.save(this.selected, this.messages);
      await this.reconcile(true);
      return this.snapshot(input.workspaceId);
    } catch {
      try {
        const actual = await client.session.get({ sessionID: stored.remoteId });
        this.assertRemoteDirectory(actual, stored.directory);
        this.adoptConfiguration(this.selected!, actual);
        const resolved = this.agents.find((a) => a.id === this.selected!.agentId);
        if (!resolved) throw Error('Agent configuration unavailable');
        await client.session.update({
          sessionID: stored.remoteId,
          permissions: this.rulesFor(stored.id, resolved.permissions),
        });
        this.store.save(this.selected!, this.messages);
        await this.reconcile(true);
      } catch {
        this.phase = 'error';
        if (this.selected) {
          this.selected.state = 'disconnected';
          this.selected.error =
            'Configuration could not be confirmed. Resume the original session before continuing.';
          this.store.save(this.selected, this.messages);
        }
      }
      throw Error(
        'Configuration update was not confirmed. The original session was retained; inspect its actual settings and retry.',
      );
    } finally {
      this.busy = false;
      this.bump();
    }
  }
  audit(workspaceId: string) {
    if (workspaceId !== this.workspaceId) throw Error('Connect the audit workspace first.');
    const models = [];
    for (let offset = 0; ; offset += 60) {
      const page = this.searchModels({
        workspaceId,
        query: '',
        providerId: '',
        filter: 'all',
        offset,
      });
      models.push(...page.items);
      if (models.length >= page.total) break;
    }
    return {
      models,
      providers: this.catalogue.providers,
      at: new Date().toISOString(),
      source: this.catalogue.source,
    };
  }
  private batchCancelled = false;
  private batchActive = false;
  async verifyBatch(input: {
    workspaceId: string;
    models: { providerId: string; modelId: string }[];
    timeoutMs: number;
    budgetMs: number;
    acknowledgeUsage: true;
  }) {
    if (this.batchActive || this.running || this.busy)
      throw Error('Another task or audit is active.');
    if (
      new Set(input.models.map((m) => `${m.providerId}/${m.modelId}`)).size !== input.models.length
    )
      throw Error('Duplicate model in verification batch.');
    const choices = input.models.map((m) => this.modelCatalogue.get(m.providerId, m.modelId));
    if (
      choices.some(
        (m) =>
          !m ||
          !m.inProject ||
          m.auth !== 'configured' ||
          m.inputCost !== 0 ||
          m.outputCost !== 0 ||
          !m.capabilities.input.includes('text') ||
          !m.capabilities.output.includes('text'),
      )
    )
      throw Error(
        'This audit is restricted to configured, enabled text models reporting zero input/output price. No paid or unknown-price test was started.',
      );
    this.batchActive = true;
    this.batchCancelled = false;
    const deadline = Date.now() + input.budgetMs,
      results: ModelVerification[] = [];
    try {
      for (const m of choices) {
        if (this.batchCancelled || Date.now() + 1000 >= deadline) break;
        results.push(
          await this.testConnection({
            workspaceId: input.workspaceId,
            providerId: m!.providerId,
            modelId: m!.id,
            variantId: m!.variants.includes('none') ? 'none' : null,
            acknowledgeUsage: true,
            timeoutMs: Math.min(input.timeoutMs, deadline - Date.now()),
          }),
        );
        if (!this.connection.connected) break;
      }
      return results;
    } finally {
      this.batchActive = false;
    }
  }
  cancelConnectionTest(workspaceId: string) {
    this.workspaces.root(workspaceId);
    if (workspaceId !== this.workspaceId || !this.testAbort) return false;
    this.batchCancelled = true;
    this.testAbort.abort();
    return true;
  }
  async testConnection(input: {
    workspaceId: string;
    providerId: string;
    modelId: string;
    variantId: string | null;
    acknowledgeUsage: true;
    timeoutMs?: number;
  }): Promise<ModelVerification> {
    if (input.workspaceId !== this.workspaceId) throw Error('Connect this workspace first.');
    const directory = this.workspaces.root(input.workspaceId),
      client = this.ready();
    if (this.running || this.busy)
      throw Error('Stop the current task before testing another model.');
    this.model(
      input.providerId,
      input.modelId,
      this.agents.find((a) => a.id === 'build')?.id || this.agents[0]?.id,
      input.variantId,
      true,
    );
    const controller = new AbortController();
    this.testAbort = controller;
    this.testing = true;
    const run = async () => {
      let remoteId = '';
      let fault = '';
      let retryCount = 0;
      let verified = false;
      const started = Date.now(),
        deadline = started + Math.max(1000, Math.min(input.timeoutMs || 45000, 90000));
      const deadlineSignal = AbortSignal.timeout(
          Math.max(1000, Math.min(input.timeoutMs || 45000, 90000)),
        ),
        requestSignal = AbortSignal.any([controller.signal, deadlineSignal]);
      let firstResponseMs: number | null = null,
        completionMs: number | null = null;
      let tokens: ModelVerification['tokens'],
        cost: number | null = null;
      const cancelled = (): ModelVerification => ({
        state: 'UNKNOWN',
        kind: 'cancelled',
        error:
          'Connection-test cancellation requested. No new inference result was recorded; the previous model selection is unchanged.',
        at: new Date().toISOString(),
        variantId: input.variantId,
      });
      let stream: AbortController | null = null;
      let release = () => {};
      try {
        release = await this.held({ providerId: input.providerId, id: input.modelId });
        const remote = await client.session.create(
          {
            location: { directory },
            title: 'Milo explicit connection test',
            agent: this.agents.find((a) => a.id === 'build')?.id || this.agents[0].id,
            model: {
              providerID: input.providerId,
              id: input.modelId,
              ...(input.variantId ? { variant: input.variantId } : {}),
            },
            permissions: [{ action: '*', resource: '*', effect: 'deny' }],
          },
          { signal: requestSignal },
        );
        remoteId = remote.id;
        await this.confirmConfiguration(
          client,
          remoteId,
          {
            providerId: input.providerId,
            modelId: input.modelId,
            variantId: input.variantId,
            agentId: this.agents.find((a) => a.id === 'build')?.id || this.agents[0].id,
          },
          directory,
          requestSignal,
        );
        stream = new AbortController();
        const signal = stream.signal;
        void (async () => {
          try {
            for await (const event of client.event.subscribe({ signal })) {
              if (
                event.data &&
                'sessionID' in event.data &&
                event.data.sessionID === remoteId &&
                event.type === 'session.retry.scheduled'
              )
                // A native retry is progress, not a final provider outcome. Observe
                // the original request within the existing budget; never replay it.
                retryCount++;
            }
          } catch {}
        })();
        if (controller.signal.aborted) return cancelled();
        await client.session.prompt(
          {
            sessionID: remoteId,
            text: 'Reply with exactly OK. Do not use tools or access files.',
          },
          { signal: requestSignal },
        );
        const until = deadline;
        while (Date.now() < until && !controller.signal.aborted && !fault) {
          const list = await client.message.list(
            { sessionID: remoteId, limit: 10, order: 'desc' },
            { signal: requestSignal },
          );
          const assistant = list.data.find((m) => m.type === 'assistant');
          if (assistant?.type === 'assistant') {
            if (
              firstResponseMs === null &&
              assistant.content.some((p) => p.type === 'text' && p.text.trim())
            )
              firstResponseMs = Date.now() - started;
            if (assistant.error) {
              fault = assistant.error.message;
              break;
            }
            if (
              assistant.time.completed &&
              this.sameConfiguration(
                { agent: assistant.agent, model: assistant.model } as SessionInfo,
                {
                  providerId: input.providerId,
                  modelId: input.modelId,
                  variantId: input.variantId,
                  agentId: this.agents.find((a) => a.id === 'build')?.id || this.agents[0].id,
                },
              ) &&
              assistant.content.some((p) => p.type === 'text' && p.text.trim().length > 0)
            ) {
              verified = true;
              completionMs = Date.now() - started;
              if (assistant.tokens)
                tokens = {
                  input: assistant.tokens.input,
                  output: assistant.tokens.output,
                  reasoning: assistant.tokens.reasoning,
                };
              cost = typeof assistant.cost === 'number' ? assistant.cost : null;
              break;
            }
          }
          await new Promise((r) => setTimeout(r, 300));
        }
        if (controller.signal.aborted) return cancelled();
        const result: ModelVerification = {
          ...(verified
            ? { state: 'VERIFIED' as const, kind: 'success' as const, error: '' }
            : classifyProviderError(fault || 'Connection test timed out')),
          at: new Date().toISOString(),
          variantId: input.variantId,
          firstResponseMs,
          completionMs,
          retryCount,
          tokens,
          cost,
          diagnostic: verified
            ? undefined
            : !fault
              ? firstResponseMs === null
                ? 'request_timeout'
                : 'stream_timeout'
              : classifyProviderError(fault).kind === 'quota'
                ? /429|rate/i.test(fault)
                  ? 'rate_limit'
                  : 'credits'
                : (classifyProviderError(fault).kind as ModelVerification['diagnostic']),
        };
        if (!verified && !fault)
          result.error =
            'The connection-test budget elapsed. The provider outcome was not established; OpenCode may have been waiting or retrying. No replacement prompt was submitted.';
        const saved = this.modelCatalogue.saveVerification(
          input.workspaceId,
          input.providerId,
          input.modelId,
          result,
        );
        this.catalogue.revision++;
        this.bump();
        return saved;
      } catch (error) {
        if (controller.signal.aborted) return cancelled();
        const result: ModelVerification = {
          ...classifyProviderError(deadlineSignal.aborted ? 'request timed out' : error),
          firstResponseMs,
          completionMs,
          retryCount,
          cost,
          diagnostic: deadlineSignal.aborted
            ? firstResponseMs === null
              ? 'request_timeout'
              : 'stream_timeout'
            : !this.connection.connected
              ? 'service'
              : (classifyProviderError(error).kind as ModelVerification['diagnostic']),
          at: new Date().toISOString(),
          variantId: input.variantId,
        };
        if (deadlineSignal.aborted)
          result.error =
            'The connection-test budget elapsed. The provider outcome was not established; OpenCode may have been waiting or retrying. No replacement prompt was submitted.';
        const saved = this.modelCatalogue.saveVerification(
          input.workspaceId,
          input.providerId,
          input.modelId,
          result,
        );
        this.catalogue.revision++;
        this.bump();
        return saved;
      } finally {
        stream?.abort();
        if (remoteId) {
          await client.session.interrupt({ sessionID: remoteId, resume: false }).catch(() => {});
          const active = await client.session.active().catch(() => null);
          if (!active || active[remoteId]) {
            await this.connection.close();
            this.client = null;
            this.phase = 'disconnected';
            this.error =
              'Test cancellation was not confirmed. Milo closed only its managed service. Resume the original session before continuing.';
            this.bump();
          } else await client.session.remove({ sessionID: remoteId }).catch(() => {});
        }
        release();
        this.testing = false;
        this.testAbort = null;
      }
    };
    this.testTask = run();
    try {
      return await this.testTask;
    } finally {
      this.testTask = null;
    }
  }
  /**
   * Asks several models at once to list the project folder, and returns the ones that called the tool in
   * time, with how long it took. Free models are often listed but silent, or cannot use tools after all.
   */
  async answering(workspaceId: string, models: { providerId: string; id: string }[], limitMs: number, refused?: (key: string, message: string) => void, /** Told at once, while slower ones are still being asked. */ heard?: (key: string) => void): Promise<Map<string, number>> {
    const directory = this.workspaces.root(workspaceId),
      client = this.ready(),
      agent = this.agents.find((a) => a.id === 'build')?.id || this.agents[0]?.id;
    const quick = new Map<string, number>();
    this.asking++;
    await Promise.all(
      models.map(async (m) => {
        const release = await this.held(m).catch(() => null);
        if (!release) return;
        const started = Date.now(),
          signal = AbortSignal.timeout(limitMs);
        let sessionID = '';
        try {
          const remote = await client.session.create({ location: { directory }, title: 'Milo availability check', agent, model: { providerID: m.providerId, id: m.id }, permissions: [{ action: '*', resource: '*', effect: 'deny' }, { action: 'glob', resource: '*', effect: 'allow' }] });
          sessionID = remote.id;
          await client.session.prompt({ sessionID, text: 'Call the glob tool once with the pattern "*". Then answer with exactly OK.' }, { signal });
          while (!signal.aborted) {
            const list = await client.message.list({ sessionID, limit: 10, order: 'desc' }, { signal });
            const said = list.data.filter((x) => x.type === 'assistant');
            if (said.some((x) => x.content.some((p) => p.type === 'tool'))) {
              quick.set(`${m.providerId}/${m.id}`, Date.now() - started);
              return void heard?.(`${m.providerId}/${m.id}`);
            }
            const why = this.refusals.get(sessionID) || (said.find((x) => x.error) ? providerError(said.find((x) => x.error)!.error) : '');
            if (why && (limitOf(why, Date.now(), m.providerId) || needsPlan(why))) return void refused?.(`${m.providerId}/${m.id}`, why);
            // Nobody is there, such as a program on this computer that is off. OpenCode tries for almost a minute and a half more.
            if (/connection ?refused|econnrefused/i.test(why)) return;
            if (said.some((x) => x.error || x.time.completed)) return;
            await new Promise((r) => setTimeout(r, 300));
          }
        } catch {
          // It did not answer: it is not offered.
        } finally {
          if (sessionID) {
            await client.session.interrupt({ sessionID, resume: false }).catch(() => {});
            await client.session.remove({ sessionID }).catch(() => {});
            this.refusals.delete(sessionID);
          }
          release();
        }
      }),
    ).finally(() => this.asking--);
    return quick;
  }
  /**
   * Gives several models the same small task at once, each in a folder of its own. They may read and write there and
   * nothing else: no commands, no other folder, no network tools. Returns what each one said, and how long it took.
   */
  async tryout(jobs: { providerId: string; id: string; folder: string }[], text: string, limitMs: number, stop?: AbortSignal, each?: (key: string, result: Tried) => void, /** What to say to a model that says it is done; empty when it is. */ remind?: (folder: string) => Promise<string>): Promise<Map<string, Tried>> {
    const client = this.ready();
    const agent = this.agents.find((a) => a.id === 'build')?.id || this.agents[0]?.id;
    const results = new Map<string, Tried>();
    /** Services whose limit is used up: their other models are tried another time. */
    const used = new Set<string>();
    const allow = ['read', 'glob', 'grep', 'edit'].map((action) => ({ action, resource: '*', effect: 'allow' as const }));
    const outside = ['read', 'edit'].flatMap((action) => ['../*', '*/../*', '/*', '?:/*', '.git/*', '*.env', '*.env.*', 'opencode.json*', '.opencode/*'].map((resource) => ({ action, resource, effect: 'deny' as const })));
    const one = async (job: (typeof jobs)[number]) => {
      let release = () => {};
      try {
        // Loading it does not count: the task measures the model.
        release = await this.held(job);
      } catch (e) {
        const result: Tried = { text: '', seconds: 0, error: safeDetail((e as Error).message, 300) };
        results.set(`${job.providerId}/${job.id}`, result);
        return void (!stop?.aborted && each?.(`${job.providerId}/${job.id}`, result));
      }
      const started = Date.now();
      const signal = AbortSignal.any([AbortSignal.timeout(limitMs), ...(stop ? [stop] : [])]);
      const end = (said: string, error: string, limited = false) => {
        if (limited) used.add(job.providerId);
        const result: Tried = { text: said, seconds: (Date.now() - started) / 1000, error: safeDetail(error, 300), ...(limited ? { limited } : {}) };
        results.set(`${job.providerId}/${job.id}`, result);
        if (!stop?.aborted) each?.(`${job.providerId}/${job.id}`, result);
      };
      let sessionID = '';
      try {
        const remote = await client.session.create({ location: { directory: job.folder }, title: 'Milo model test', agent, model: { providerID: job.providerId, id: job.id }, permissions: [{ action: '*', resource: '*', effect: 'deny' }, ...allow, { action: 'external_directory', resource: '*', effect: 'deny' }, ...outside] });
        sessionID = remote.id;
        await client.session.prompt({ sessionID, text }, { signal });
        const go = async (words: string) => {
          await client.session.prompt({ sessionID, text: words }, { signal });
          quiet = 0;
          known = seen;
        };
        let quiet = 0;
        let known = 0;
        let seen = 0;
        let waited = false;
        let reminded = false;
        for (;;) {
          await new Promise((r) => setTimeout(r, 500));
          signal.throwIfAborted();
          // More than the limit of a minute: OpenCode would repeat the request until the time is over.
          const refusal = this.refusals.get(sessionID);
          if (refusal && ['quota', 'billing'].includes(limitOf(refusal, Date.now(), job.providerId)?.kind || '')) return end('', refusal, true);
          const active = await client.session.active({ signal });
          // Just after the prompt it is not listed yet, and between two answers it can be missing for a moment.
          quiet = active[sessionID] ? 0 : quiet + 1;
          if (quiet < 4) continue;
          const list = await client.message.list({ sessionID, limit: 100, order: 'desc' }, { signal });
          const said = list.data.filter((x) => x.type === 'assistant');
          seen = said.length;
          if (seen === known && quiet < 20) continue;
          const failed = said[0]?.error as { message?: string } | undefined;
          // A tool that did not work explains a missing file better than the model does.
          const broken = said.flatMap((x) => x.content).flatMap((p) => (p.type === 'tool' && p.state.status === 'error' ? [`${p.name}: ${p.state.error.message}`] : []));
          // Free plans count tokens per minute: that says nothing about the model, so it gets one more chance.
          if (failed && classifyProviderError(failed).kind === 'credentials') this.keyNews?.(job.providerId, false);
          if (failed && classifyProviderError(failed).kind === 'quota') {
            if (['quota', 'billing'].includes(limitOf(failed.message || '', Date.now(), job.providerId)?.kind || '')) return end('', failed.message || '', true);
            if (waited) return end('', `Its free plan allows too little per minute for an agent: ${failed.message || 'limit reached'}`);
            waited = true;
            const wait = Math.min(90, Number(/(?:retry|again) (?:in|after) (\d+)/i.exec(failed.message || '')?.[1] || 60) + 2);
            for (const until = Date.now() + wait * 1000; Date.now() < until; await new Promise((r) => setTimeout(r, 300))) signal.throwIfAborted();
            await go('Go on with the task from where you are.');
            continue;
          }
          const missing = !failed && !reminded && remind ? await remind(job.folder) : '';
          if (missing) {
            reminded = true;
            await go(missing);
            continue;
          }
          const used = new Map<string, number>();
          for (const x of said) for (const p of x.content) if (p.type === 'tool') used.set(p.name, (used.get(p.name) || 0) + 1);
          const did = `${reminded ? 'It said it was done before it was, and was reminded once. ' : ''}${used.size ? `It used ${[...used].map(([n, times]) => `${n} ${times}×`).join(', ')}.` : 'It used no tool.'}`;
          const words = said.map((x) => x.content.map((p) => (p.type === 'text' ? p.text : '')).join('')).find((t) => t.trim()) || '';
          return end(words, [failed?.message || (words ? '' : 'It gave no answer.'), broken.length ? `Tools that failed: ${[...new Set(broken)].join('; ')}.` : '', did].filter(Boolean).join(' '));
        }
      } catch (e) {
        end('', signal.aborted ? 'It did not finish in time.' : (e as Error).message);
      } finally {
        release();
        if (sessionID) {
          await client.session.interrupt({ sessionID, resume: false }).catch(() => {});
          await client.session.remove({ sessionID }).catch(() => {});
          this.refusals.delete(sessionID);
        }
      }
    };
    // Free services count requests per minute, so only a few of one service work at the same time.
    const services = new Map<string, typeof jobs>();
    for (const j of jobs) services.set(j.providerId, [...(services.get(j.providerId) || []), j]);
    this.asking++;
    await Promise.all([...services.values()].flatMap((queue) => [0, 1, 2].map(async () => {
      for (let job = queue.shift(); job && !stop?.aborted && !used.has(job.providerId); job = queue.shift()) await one(job);
    }))).finally(() => this.asking--);
    return results;
  }
  async forgetChat(chatId: string) {
    if (this.selected?.chatId !== chatId) return;
    await this.disconnect();
    this.selected = null;
    this.messages = [];
    this.permissions = [];
    this.activity = [];
    this.changes = [];
    this.bump();
  }
  /** Deletes a session in OpenCode itself. False: OpenCode does not run. */
  async eraseSession(sessionID: string) {
    const client = this.client;
    if (!client || !this.connection.connected) return false;
    await client.session.interrupt({ sessionID, resume: false }).catch(() => {});
    await client.session.remove({ sessionID });
    return true;
  }
  async disconnect() {
    this.batchCancelled = true;
    this.testAbort?.abort();
    if (this.testTask) await this.testTask.catch(() => {});
    this.wanted = false;
    this.reconnectAttempts = 0;
    if (this.selected && this.running && this.workspaceId)
      await this.stop(this.workspaceId, this.selected.id);
    this.stream?.abort();
    if (this.poll) clearInterval(this.poll);
    if (this.scheduled) clearTimeout(this.scheduled);
    this.poll = null;
    this.scheduled = null;
    this.client = null;
    if (this.selected) {
      this.store.save(this.selected, this.messages);
      this.selected.state = 'disconnected';
    }
    await this.connection.close();
    this.phase = 'disconnected';
    this.error = '';
    this.bump();
    return true;
  }
}
