import path from 'node:path';
import { LEGACY_CONNECTION } from '../shared/connections';
import { connectionIssue } from './connectionErrors';
import type { ConnectionProfiles } from './connectionProfiles';
import type { Repository } from './database';
import type { WorkspaceService } from './workspace';
import { AntigravityAdapter, activityUpdate } from './antigravityAdapter';
import { detectAntigravity, findAgy, validateAgyExecutable } from './antigravityDiscovery';
import { prepareGeminiProfile } from './antigravityProfile';
import type { AcpOption, AntigravityDetection, AntigravityState, CodingRuntime } from '../shared/antigravity';

type SavedSession = {
  profileId?: string;
  credentialVersion?:number;
  workspaceId: string;
  directory: string;
  remoteId: string;
  authentication?: 'gemini-api-key';
  profileVersion?: 1;
  values?: Record<string, string>;
};
class SavedConfigurationError extends Error {}
class NoModelsError extends Error {
  constructor() { super('The API key was acknowledged, but the CLI advertised no selectable models. Refresh models or check this API project’s model access.'); }
}
const hasModels = (options: AcpOption[]) => options.some((option) => option.category === 'model' && option.values.length > 0);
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
    private discover = (configuredPath?: string | null) =>
      detectAntigravity(() => findAgy(process.env, configuredPath, undefined, this.repo.setting<string | null>('antigravity.discoveredExecutable', null))),
    private makeAdapter = (
      cwd: string,
      hooks: ConstructorParameters<typeof AntigravityAdapter>[1],
      geminiDir?: string,
      environment?: NodeJS.ProcessEnv,
    ) =>
      new AntigravityAdapter(
        cwd,
        hooks,
        undefined,
        geminiDir ? { geminiDir, authentication: 'gemini-api-key', environment } : undefined,
      ),
    private native?: { profileRoot: string; environment?: NodeJS.ProcessEnv;
      environmentFor?: (id:string)=>NodeJS.ProcessEnv; profiles?:ConnectionProfiles; redact?:(text:string)=>string },
  ) {}
  profileId(chatId:string) {
    this.repo.chat(chatId);
    return this.saved(chatId)?.profileId || (this.saved(chatId)?LEGACY_CONNECTION:this.repo.setting<string>('chat.connection/'+chatId,'') || this.native?.profiles?.defaultId() || LEGACY_CONNECTION);
  }
  bind(chatId:string,profileId:string) {
    if (this.busy.has(chatId)) throw Error('Wait for the current Antigravity connection check.');
    const detail=this.repo.chat(chatId);this.native?.profiles?.get(profileId);
    if(this.saved(chatId)||detail.messages.length||detail.chat.agentSessionId)throw Error('This conversation keeps its connection and native session. Start a new chat or review a context handoff.');
    this.repo.saveSetting('chat.connection/'+chatId,profileId);return true;
  }
  disconnectProfile(profileId:string) {for(const id of this.clients.keys())if(this.profileId(id)===profileId)this.disconnect(id);}
  private environment(profileId:string) {return this.native?.environmentFor?.(profileId)||this.native?.environment||process.env;}
  private credentialVersion(profileId: string) { return this.native?.profiles?.get(profileId).credentialVersion || 0; }
  private sameCredential(profileId: string, version: number) {
    try { return this.credentialVersion(profileId) === version; } catch { return false; }
  }
  private profileRoot(profileId:string) {
    if(!this.native)throw Error('An owned native profile is required.');
    return profileId===LEGACY_CONNECTION?this.native.profileRoot:path.join(this.native.profileRoot,'profiles',profileId);
  }
  runtime(chatId: string): CodingRuntime {
    const chat = this.repo.chat(chatId).chat;
    if (chat.agentSessionId) return 'opencode';
    return this.repo.setting<CodingRuntime>(`chat.runtime/${chatId}`, 'opencode');
  }
  select(chatId: string, runtime: CodingRuntime) {
    const detail = this.repo.chat(chatId);
    if (
      runtime !== this.runtime(chatId) &&
      (this.busy.has(chatId) || detail.messages.length || detail.chat.agentSessionId || this.saved(chatId))
    )
      throw Error(
        'This conversation keeps its original runtime and native session. Start a new chat to use another runtime; history will not be transferred.',
      );
    this.repo.saveSetting(`chat.runtime/${chatId}`, runtime);
    if(runtime==='antigravity'&&!this.repo.setting('chat.connection/'+chatId,null)&&!this.saved(chatId))this.repo.saveSetting('chat.connection/'+chatId,this.native?.profiles?.defaultId()||LEGACY_CONNECTION);
    return runtime;
  }
  async detect() {
    const configuredPath = this.repo.setting<string | null>('antigravity.executable', null);
    this.detection = {
      ...(await this.discover(configuredPath)),
      configuredPath,
      apiKeyPresent: Boolean((this.native?.environment || process.env).GEMINI_API_KEY?.trim()),
      consumerSignInEnabled: false,
    };
    if (configuredPath && !this.detection.installed)
      this.detection.error =
        'The configured Antigravity executable is unavailable. Choose it again or use automatic discovery; another binary was not substituted.';
    if (this.detection.path && this.repo.setting('antigravity.discoveredExecutable', '') !== this.detection.path)
      this.repo.saveSetting('antigravity.discoveredExecutable', this.detection.path);
    return this.detection;
  }
  async setExecutable(file: string | null) {
    if (this.busy.size)
      throw Error('Wait for the current Antigravity operation before changing its executable.');
    if (file) {
      file = await validateAgyExecutable(file);
      const result = await this.discover(file);
      if (!result.compatible) throw Error(result.error);
    }
    this.close();
    this.states.clear();
    this.repo.saveSetting('antigravity.executable', file);
    return this.detect();
  }
  async inspect(workspaceId: string, profileId= this.native?.profiles?.defaultId() || LEGACY_CONNECTION) {
    const version = this.credentialVersion(profileId);
    const root = this.workspace.root(workspaceId);
    const detection = {...await this.detect(),apiKeyPresent:Boolean(this.environment(profileId).GEMINI_API_KEY?.trim())};
    const result: import('../shared/antigravity').AntigravityOperations['antigravity.inspect']['output'] = {
      detection, protocolVersion: null, server: '', options: [], authentication: 'missing', error: '', executionSupported: false,
    };
    if (!detection.path || !detection.compatible || !detection.isolationSupported) { result.error = detection.error || 'An isolated-profile compatible CLI is required.'; return result; }
    if (!detection.apiKeyPresent || !this.native?.profileRoot) { result.error = 'Configure an approved Gemini API key first. Consumer sign-in is disabled.'; return result; }
    const profile = await prepareGeminiProfile(this.profileRoot(profileId));
    const adapter = this.makeAdapter(root, { update: () => {}, permission: () => {}, closed: () => {} }, profile, this.environment(profileId));
    try {
      await adapter.start(detection.path);
      result.protocolVersion = adapter.initialized!.protocolVersion;
      result.server = adapter.initialized!.agentInfo?.name || 'ACP server';
      await adapter.authenticate('gemini-api-key');
      result.authentication = 'acknowledged';
      await adapter.session();
      result.options = structuredClone(adapter.options);
      if (!hasModels(result.options)) throw new NoModelsError();
    } catch (error) { result.issue=connectionIssue(error,this.native?.redact);result.error=result.issue.message; }
    finally { adapter.close(); }
    if (!this.sameCredential(profileId, version)) {
      result.authentication = 'missing';
      result.options = [];
      result.error = 'The connection changed during verification. Refresh using the current API key.';
      result.issue = connectionIssue(Error(result.error));
      return result;
    }
    this.native?.profiles?.verified(profileId,result.options,result.issue);
    return result;
  }
  manualModel(workspaceId: string) {
    this.workspace.root(workspaceId);
    return this.repo.setting<string | null>(`antigravity.manualModel/${workspaceId}`,null);
  }
  manualEffort(workspaceId: string) {
    this.workspace.root(workspaceId);
    return this.repo.setting<string | null>(`antigravity.manualEffort/${workspaceId}`,null);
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
    this.native?.profiles?.get(this.profileId(chatId));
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
    const profileId=this.profileId(chatId);
    return structuredClone(
      existing
        ? { ...existing, detection: {...this.detection,apiKeyPresent:Boolean(this.environment(profileId).GEMINI_API_KEY)}, connectionId:profileId,connectionName:this.native?.profiles?.get(profileId).name }
        : {
            connectionId:profileId,connectionName:this.native?.profiles?.get(profileId).name,
            detection: {...this.detection,apiKeyPresent:Boolean(this.environment(profileId).GEMINI_API_KEY)},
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
            authentication: 'gemini-api-key',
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
      const profileId=this.profileId(chatId);
      const version = this.credentialVersion(profileId);
      const state = this.state(workspaceId, chatId);
      this.states.set(chatId, state);
      if (!this.detection.installed || !this.detection.compatible || !this.detection.path) {
        state.phase = this.detection.installed ? 'setup-required' : 'missing';
        state.error = this.detection.error;
        return this.state(workspaceId, chatId);
      }
      if (
        !state.detection.apiKeyPresent ||
        !this.detection.isolationSupported ||
        !this.native?.profileRoot
      ) {
        state.phase = 'setup-required';
        state.error = !state.detection.apiKeyPresent
          ? 'Start Milo with GEMINI_API_KEY in its environment. Consumer Google sign-in is disabled.'
          : 'This installation cannot use Milo’s isolated API-key profile. Agent connection remains disabled.';
        return this.state(workspaceId, chatId);
      }
      const saved = this.saved(chatId);
      if(saved&&this.native?.profiles&&(saved.credentialVersion||0)!==version) {state.phase='setup-required';state.error='This connection’s credential was replaced. The original native session is preserved and will not be rebound to another identity. Start a new conversation or review a context handoff.';return this.state(workspaceId,chatId);}
      if (saved && (saved.authentication !== 'gemini-api-key' || saved.profileVersion !== 1)) {
        state.phase = 'setup-required';
        state.error =
          'This older session has no verified API-key authentication route. Its history is preserved; start a new API-key conversation.';
        return this.state(workspaceId, chatId);
      }
      const geminiDir = await prepareGeminiProfile(this.profileRoot(profileId));
      if (!this.sameCredential(profileId, version)) throw Error('The connection changed. Connect using the current API key.');
      state.phase = 'connecting';
      state.error = '';
      const adapter = this.makeAdapter(
        root,
        {
          update: ({ update }) => {
            if (this.clients.get(chatId) !== adapter) return;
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
            if(state.phase==='connected')state.issue=connectionIssue(Error('Native runtime connection closed. Reconnect the original session; no prompt was replayed.'));
            state.phase = 'disconnected';
            state.permissions = [];
          },
        },
        geminiDir,
        this.environment(profileId),
      );
      this.clients.set(chatId, adapter);
      try {
        await adapter.start(this.detection.path);
        state.protocolVersion = adapter.initialized!.protocolVersion;
        state.server = adapter.initialized!.agentInfo?.name || 'ACP server';
        state.authMethods = (adapter.initialized!.authMethods || [])
          .filter((m) => m.id === 'gemini-api-key' && !('type' in m && m.type === 'terminal'))
          .map((m) => ({ id: m.id, name: m.name }));
        await adapter.authenticate('gemini-api-key');
        await this.openSession(workspaceId, chatId, root, adapter, state, profileId, version);
      } catch (e) {
        const stillCurrent = this.clients.get(chatId) === adapter && this.sameCredential(profileId, version);
        if ((e as { code?: number }).code !== -32000) adapter.close();
        if (stillCurrent) this.failure(e, state);
        else {
          state.phase = 'disconnected';
          state.options = [];
          state.error = 'The connection changed. Reconnect using the current API key.';
        }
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
    profileId: string,
    version: number,
  ) {
    const saved = this.saved(chatId);
    const remoteId = await adapter.session(saved?.remoteId);
    if (!hasModels(adapter.options)) throw new NoModelsError();
    const configured=saved?.values || this.native?.profiles?.get(profileId).defaults;
    if (configured && Object.keys(configured).length) {
      // Native resume can reset the model. Restore it before model-dependent thinking options.
      const modelIds = new Set(
        adapter.options.filter((o) => o.category === 'model').map((o) => o.id),
      );
      const entries = Object.entries(configured).sort(
        ([a], [b]) => Number(modelIds.has(b)) - Number(modelIds.has(a)),
      );
      try {
        for (const [id, value] of entries) {
          if (
            adapter.options.some(
              (o) =>
                o.id === id && o.currentValue === value && o.values.some((v) => v.value === value),
            )
          )
            continue;
          await adapter.configure({ [id]: value });
        }
      } catch {
        throw new SavedConfigurationError();
      }
    }
    if (this.clients.get(chatId) !== adapter || !this.sameCredential(profileId, version))
      throw Error('The connection changed during model discovery.');
    this.repo.saveSetting(`antigravity.session/${chatId}`, {
      profileId,
      credentialVersion:version,
      workspaceId,
      directory,
      remoteId,
      authentication: 'gemini-api-key',
      profileVersion: 1,
      ...(configured
        ? { values: Object.fromEntries(adapter.options.map((o) => [o.id, o.currentValue])) }
        : {}),
    });
    state.sessionId = remoteId;
    state.options = adapter.options;
    state.phase = 'connected';
    state.error = '';state.issue=null;
    this.native?.profiles?.verified(profileId,adapter.options);
  }
  private failure(error: unknown, state: AntigravityState) {
    state.issue=connectionIssue(error,this.native?.redact);
    if(state.connectionId)this.native?.profiles?.verified(state.connectionId,[],state.issue);
    if (error instanceof NoModelsError) {
      state.phase = 'error';
      state.options = [];
      state.error = error.message;
      return;
    }
    if (error instanceof SavedConfigurationError) {
      state.phase = 'error';
      state.error =
        'The saved model or session options could not be restored. No default was accepted. The original session and choices are preserved; check CLI compatibility or start a new conversation.';
      return;
    }
    const auth = (error as { code?: number }).code === -32000;
    state.phase = auth ? 'setup-required' : 'error';
    state.error = auth
      ? 'The API-key route requires attention. Consumer Google sign-in is disabled; check GEMINI_API_KEY and the official API-key setup guide.'
      : 'Antigravity could not complete this operation. Check the CLI compatibility and original session; no replacement session or model was substituted.';
  }
  async authenticate(workspaceId: string, chatId: string, methodId: string) {
    if (methodId !== 'gemini-api-key')
      throw Error(
        'Consumer sign-in and unapproved authentication routes are disabled in Milo. Use the configured Gemini API key.',
      );
    const root = this.validate(workspaceId, chatId);
    const adapter = this.clients.get(chatId),
      state = this.states.get(chatId);
    if (!adapter || !state || this.busy.has(chatId)) throw Error('Connect Antigravity first.');
    const profileId = this.profileId(chatId);
    const version = this.credentialVersion(profileId);
    this.busy.add(chatId);
    try {
      await adapter.authenticate(methodId);
      await this.openSession(workspaceId, chatId, root, adapter, state, profileId, version);
    } catch (e) {
      if (this.clients.get(chatId) === adapter && this.sameCredential(profileId, version)) this.failure(e, state);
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
      if (this.clients.get(chatId) !== adapter) throw Error('The connection changed. Reconnect before choosing a model.');
      state.options = adapter.options;
      const model = adapter.options.find(o=>o.category==='model');
      if (model && model.values.some(v => v.value === model.currentValue)) {
        this.repo.saveSetting(`antigravity.manualModel/${workspaceId}`, model.currentValue);
        if (Object.hasOwn(values, model.id)) {
          const prior = this.repo.preferences().antigravityRecent || [];
          this.repo.updatePreferences({antigravityRecent: [
            {id: model.currentValue, at: new Date().toISOString()},
            ...prior.filter(item => item.id !== model.currentValue),
          ].slice(0, 100)});
        }
      }
      const effort = adapter.options.find(o=>o.category==='thought_level');
      if(effort)this.repo.saveSetting(`antigravity.manualEffort/${workspaceId}`,effort.currentValue);
      const saved = this.saved(chatId);
      if (saved)
        this.repo.saveSetting(`antigravity.session/${chatId}`, {
          ...saved,
          values: Object.fromEntries(adapter.options.map((o) => [o.id, o.currentValue])),
        });
      state.error = '';
      state.issue = null;
    } catch (error) {
      if (this.clients.get(chatId) !== adapter) throw error;
      this.failure(error, state);
      throw Error(state.issue?.message || state.error);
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
    const state=this.states.get(chatId);if(state){state.phase='disconnected';state.issue=null;state.options=[];}
    this.clients.get(chatId)?.close();
    this.clients.delete(chatId);
    return true;
  }
  forget(chatId: string) {
    this.repo.saveSetting('chat.connection/'+chatId,null);
    this.disconnect(chatId);
    this.states.delete(chatId);
    this.repo.saveSetting(`antigravity.session/${chatId}`, null);
    this.repo.saveSetting(`chat.runtime/${chatId}`, 'opencode');
  }
  close() {
    for (const id of this.clients.keys()) this.disconnect(id);
  }
}
