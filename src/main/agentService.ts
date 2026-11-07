import path from 'node:path';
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
} from '../shared/agent';
import type { Message } from '../shared/contracts';
import { OpenCodeConnection } from './opencodeConnection';
import { AgentRepository, agentMessageId } from './agentRepository';
import { safeDetail, sessionRules, providerError } from './agentPolicy';
import { relativePath } from '../shared/validation';
import type { WorkspaceService } from './workspace';
import type { Repository } from './database';

const emptyCatalogue = (): AgentCatalogue => ({ providers: [], models: [], agents: [] });
export function normalizeMessages(
  session: AgentSession,
  input: readonly SessionMessageInfo[],
): Message[] {
  return input
    .filter((m) => m && typeof m.id === 'string' && ['user', 'assistant'].includes(m.type))
    .slice(-200)
    .map((m) => {
      const assistant = m.type === 'assistant' ? m : null;
      const tools: AgentTool[] = assistant
        ? (Array.isArray(assistant.content) ? assistant.content : [])
            .filter((p) => p.type === 'tool')
            .map((p) => {
              const state = p.state,
                data =
                  'input' in state && typeof state.input === 'object' && state.input !== null
                    ? state.input
                    : {};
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
              return {
                id: p.id,
                name: safeDetail(p.name, 120),
                status: state.status,
                target: safeDetail(target, 3000),
                detail: safeDetail(detail, 3000),
              };
            })
        : [];
      const content =
        m.type === 'user'
          ? m.text
          : assistant
            ? (Array.isArray(assistant.content) ? assistant.content : [])
                .filter((p) => p.type === 'text')
                .map((p) => p.text)
                .join('\n')
            : '';
      const timestamp = Number.isFinite(m.time?.created) ? m.time.created : Date.now();
      return {
        id: agentMessageId(session.id, m.id),
        chatId: session.chatId,
        content: content.slice(0, 100000),
        role: m.type === 'user' ? 'user' : 'assistant',
        agentId: session.agentId,
        modelId: session.modelId,
        accountId: null,
        state: assistant?.error
          ? 'error'
          : assistant && !assistant.time?.completed
            ? 'streaming'
            : 'complete',
        toolEvents: tools,
        contextRefs: [],
        createdAt: new Date(timestamp).toISOString(),
      };
    });
}
export class AgentService {
  private store: AgentRepository;
  private client: OpenCodeClient | null = null;
  private agents: AgentInfo[] = [];
  private configuredDenials: PermissionRuleset = [];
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
  private reconnecting = false;
  private reconnectAttempts = 0;
  private wanted = false;
  private providerNotice = '';
  constructor(
    private repo: Repository,
    private workspaces: WorkspaceService,
    readonly connection = new OpenCodeConnection(),
  ) {
    this.store = new AgentRepository(repo);
  }
  get running() {
    return Boolean(
      this.selected && ['running', 'permission', 'stopping'].includes(this.selected.state),
    );
  }
  get version() {
    return this.revision;
  }
  async detect() {
    const result = await this.connection.inspect();
    return { installed: result.installed, version: result.version, compatible: result.compatible };
  }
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
      installed: this.connection.installation.installed,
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
        selected?.state !== 'missing',
      ),
    });
  }
  private bump() {
    this.revision++;
  }
  async connect(workspaceId: string, requiredModel?: Pick<AgentSession, 'providerId' | 'modelId'>) {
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
      this.providerNotice = '';
      this.seen.clear();
    }
    this.phase = 'connecting';
    this.error = '';
    this.bump();
    try {
      const client = await this.connection.connect(directory);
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
      const configuration = await client.config.get({ location: { directory } });
      this.configuredDenials = configuration
        .flatMap((entry) => (entry.type === 'document' ? entry.info.permissions || [] : []))
        .filter((rule) => rule.effect === 'deny');
      this.agents = agents.data.filter((a) => !a.hidden && a.mode !== 'subagent');
      const available = models.data.filter(
        (m) =>
          m.enabled &&
          m.status !== 'deprecated' &&
          providers.data.some((p) => p.id === m.providerID && p.activation !== 'disabled'),
      );
      this.catalogue = {
        providers: providers.data
          .filter((p) => p.activation !== 'disabled')
          .map((p) => ({ id: p.id, name: p.name })),
        models: available.map((m) => ({
          id: m.id,
          providerId: m.providerID,
          name: m.name,
          inputCost: m.cost[0]?.input ?? null,
          outputCost: m.cost[0]?.output ?? null,
        })),
        agents: this.agents.map((a) => ({
          id: a.id,
          name: a.name,
          description: safeDetail(a.description, 300),
        })),
      };
      this.phase = this.catalogue.models.length && this.agents.length ? 'ready' : 'setup-required';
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
    if (
      session.workspaceId !== workspaceId ||
      path.resolve(session.directory).toLowerCase() !== path.resolve(directory).toLowerCase()
    )
      throw new Error('Open the original workspace before using this agent session.');
    return session;
  }
  private ready() {
    if (!this.client || !this.connection.connected || this.phase !== 'ready')
      throw new Error('Reconnect OpenCode to this workspace before continuing.');
    return this.client;
  }
  private model(providerId: string, modelId: string, agentId: string) {
    if (!this.catalogue.models.some((m) => m.providerId === providerId && m.id === modelId))
      throw new Error(
        'The selected model is unavailable. Choose a discovered model explicitly; Milo will not substitute one.',
      );
    const agent = this.agents.find((a) => a.id === agentId);
    if (!agent) throw new Error('The selected OpenCode agent is unavailable.');
    return agent;
  }
  async create(input: {
    workspaceId: string;
    projectId: string | null;
    providerId: string;
    modelId: string;
    agentId: string;
    title: string;
  }) {
    if (this.busy || this.running)
      throw new Error('Stop the current task before creating another session.');
    const directory = this.workspaces.root(input.workspaceId),
      client = this.ready();
    if (this.workspaceId !== input.workspaceId)
      throw new Error('Connect the selected workspace first.');
    const agent = this.model(input.providerId, input.modelId, input.agentId);
    if (input.projectId) {
      const project = this.repo.project(input.projectId);
      if (
        project.directory &&
        path.resolve(project.directory).toLowerCase() !== directory.toLowerCase()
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
        model: { providerID: input.providerId, id: input.modelId },
        permissions: sessionRules([...this.configuredDenials, ...agent.permissions]),
      });
      const projectId =
        input.projectId ||
        this.repo
          .snapshot()
          .projects.find((p) => p.directory?.toLowerCase() === directory.toLowerCase())?.id ||
        this.repo.createProject(path.basename(directory), 'OpenCode workspace', directory).id;
      this.selected = this.store.create({ ...input, projectId, directory, remoteId: remote.id });
      this.repo.saveSetting(`agent.active/${input.workspaceId}`, this.selected.id);
      this.providerNotice = '';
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
    if (this.running && session.id !== this.selected?.id)
      throw new Error('Stop the current task before changing sessions.');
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
    try {
      await client.session.get({ sessionID: session.remoteId });
      const agent = this.model(session.providerId, session.modelId, session.agentId);
      await client.session.update({
        sessionID: session.remoteId,
        permissions: sessionRules([...this.configuredDenials, ...agent.permissions]),
      });
      await this.reconcile(true);
    } catch (error) {
      const detail = error instanceof Error ? error.message : '';
      const missing = /not found|unavailable|404/i.test(detail);
      session.state = missing ? 'missing' : 'disconnected';
      session.error = missing
        ? 'The original provider session or selected model is unavailable. Nothing was recreated or substituted. Reconnect and retry, or explicitly create a new session.'
        : 'The original session could not be reached. Reconnect and retry; no prompt was resubmitted.';
      this.store.save(session, []);
      this.selected = session;
      this.bump();
    }
    return this.snapshot(workspaceId);
  }
  async prompt(workspaceId: string, id: string, text: string) {
    const session = this.scope(workspaceId, id),
      client = this.ready();
    if (session.id !== this.selected?.id)
      throw new Error('Resume this session before sending a prompt.');
    if (this.running || this.busy) throw new Error('Wait for the current task, or stop it first.');
    this.model(session.providerId, session.modelId, session.agentId);
    await client.session.update({
      sessionID: session.remoteId,
      permissions: sessionRules([
        ...this.configuredDenials,
        ...this.agents.find((a) => a.id === session.agentId)!.permissions,
      ]),
    });
    this.providerNotice = '';
    this.selected!.state = 'running';
    this.selected!.error = '';
    this.error = '';
    this.bump();
    try {
      await client.session.prompt({ sessionID: session.remoteId, text });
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
  async stop(workspaceId: string, id: string) {
    const session = this.scope(workspaceId, id),
      client = this.ready();
    if (this.selected?.id !== id) throw new Error('Select the running session before stopping it.');
    this.selected.state = 'stopping';
    this.bump();
    try {
      const result = await client.session.interrupt(
        { sessionID: session.remoteId, resume: false },
        { signal: AbortSignal.timeout(15000) },
      );
      await this.reconcile(true);
      if (this.running) {
        this.selected.error =
          'Stop requested; OpenCode has not yet confirmed that execution ended.';
        this.bump();
        return false;
      }
      return result.interrupted || !this.running;
    } catch {
      this.selected.error =
        'Abort was not confirmed. Reconnect and check the actual session before continuing.';
      this.bump();
      return false;
    }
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
    const pending = (await client.permission.list({ sessionID: session.remoteId })).find(
      (p) => p.id === requestId && p.sessionID === session.remoteId,
    );
    if (!pending)
      throw new Error('This permission request is no longer pending. Refresh the session.');
    if (decision !== 'reject' && (await this.blocked(session, pending)))
      throw new Error(
        'This request is outside the selected workspace or its supported operations. Deny it.',
      );
    if (decision === 'always' && !(await this.canRemember(session, pending)))
      throw new Error('OpenCode did not expose a persistent approval pattern for this request.');
    await client.permission.reply({ sessionID: session.remoteId, requestID: requestId, decision });
    await this.reconcile(true);
    return true;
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
        if (
          !relativePath.safeParse(relative).success ||
          !relative ||
          relative.split('/').some((p) => p.toLowerCase() === '.git' || /^\.env(?:\.|$)/i.test(p))
        )
          return true;
        try {
          await this.workspaces.resolve(
            session.workspaceId,
            relative,
            permission.action === 'edit',
          );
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
          const sessionID = 'sessionID' in raw.data ? raw.data.sessionID : null;
          const selected = this.selected;
          if (sessionID && selected && sessionID === selected.remoteId) {
            if (raw.type === 'session.retry.scheduled') {
              this.providerNotice = safeDetail(
                'error' in raw.data
                  ? providerError(raw.data.error)
                  : 'Provider is retrying. Check connection and authentication.',
              );
              selected.error = this.providerNotice;
              this.bump();
            }
            selected.lastEventId = raw.id;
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
      else if (this.selected?.state !== 'missing') void this.reconcile().catch(() => {});
    }, 2000);
  }
  private schedule() {
    if (this.scheduled) return;
    this.scheduled = setTimeout(() => {
      this.scheduled = null;
      void this.reconcile().catch(() => {});
    }, 120);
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
    if (!client || !selected) return;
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
        const info = await client.session.get({ sessionID: selected.remoteId });
        const messages = await client.message.list({
          sessionID: selected.remoteId,
          limit: 200,
          order: 'desc',
        });
        const pending = await client.permission.list({ sessionID: selected.remoteId });
        const active = await client.session.active();
        if (this.selected?.id !== selected.id || this.client !== client) return;
        this.messages = normalizeMessages(selected, [...messages.data].reverse());
        this.permissions = await Promise.all(
          pending
            .filter((p) => p.sessionID === selected.remoteId)
            .map(async (p) => ({
              id: p.id,
              sessionId: selected.id,
              action: safeDetail(p.action, 100),
              resources: p.resources.map((r) => safeDetail(r, 3000)).slice(0, 30),
              remember: await this.canRemember(selected, p),
              message: safeDetail(p.message),
              blocked: await this.blocked(selected, p),
            })),
        );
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
        if (info.outcome === 'succeeded' && !active[selected.remoteId]) this.providerNotice = '';
        const failure = [...messages.data].find((m) => m.type === 'assistant' && m.error);
        selected.error =
          failure?.type === 'assistant' && failure.error
            ? safeDetail(failure.error.message)
            : this.providerNotice;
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
  async disconnect() {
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
