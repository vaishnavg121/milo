import type { Message } from './contracts';
import type { PlanStep } from './agentEvents';
export type AgentPhase =
  | 'disconnected'
  | 'connecting'
  | 'ready'
  | 'setup-required'
  | 'missing'
  | 'incompatible'
  | 'error';
export type ModelReadiness =
  | 'CATALOG_ONLY'
  | 'AUTH_REQUIRED'
  | 'CONFIGURED'
  | 'VERIFIED'
  | 'DISABLED'
  | 'UNAVAILABLE'
  | 'CONNECTION_ERROR'
  | 'UNKNOWN';
export type ModelVerification = {
  state: 'VERIFIED' | 'UNAVAILABLE' | 'CONNECTION_ERROR' | 'AUTH_REQUIRED' | 'UNKNOWN';
  at: string;
  firstResponseMs?: number | null;
  completionMs?: number | null;
  retryCount?: number;
  tokens?: { input: number; output: number; reasoning: number };
  cost?: number | null;
  diagnostic?:
    | 'tls'
    | 'network'
    | 'credentials'
    | 'rate_limit'
    | 'credits'
    | 'model'
    | 'service'
    | 'request_timeout'
    | 'stream_timeout'
    | 'cancelled'
    | 'unknown';
  error: string;
  kind: 'success' | 'tls' | 'network' | 'credentials' | 'quota' | 'model' | 'unknown' | 'cancelled';
  variantId: string | null;
  connectionSignature?: string;
  lastVerifiedAt?: string | null;
};
export type AgentProviderInfo = {
  id: string;
  name: string;
  integrationId: string | null;
  inProject: boolean;
  enabled: boolean | null;
  connected: boolean | null;
  auth: 'configured' | 'required' | 'unknown';
  /** Sign-in methods OpenCode offers for this provider (`id` for OAuth, external and command methods). */
  methods: { id: string | null; type: string; label: string; /** What the provider needs besides the key, such as an account ID. */ fields?: { key: string; title: string; placeholder: string }[] }[];
  profiles: { id: string; label: string; type: string; needsAuth: boolean }[];
};
export type AgentModel = {
  contextLimit?: number | null;
  id: string;
  providerId: string;
  name: string;
  apiModelId: string;
  inputCost: number | null;
  outputCost: number | null;
  enabled: boolean;
  inProject: boolean;
  readiness: ModelReadiness;
  auth: AgentProviderInfo['auth'];
  connected: boolean | null;
  variants: string[];
  capabilities: { tools: boolean | null; input: string[]; output: string[] };
  verification: ModelVerification | null;
  error: string;
  favorite: boolean;
  recentAt: string | null;
  source: 'project' | 'models.dev';
  /** It runs in Ollama or LM Studio on this computer. */
  local?: boolean;
  /** Why it costs nothing: it runs here, its price is 0, or the user's key is on the free plan. */
  free?: import('./freeSources').FreeKind | null;
  /** Its service is at its limit until then. */
  rests?: string | null;
};
export type AgentCatalogue = {
  providers: AgentProviderInfo[];
  models: AgentModel[];
  agents: {
    id: string;
    name: string;
    description: string;
    mode: string;
    modelOverride: { providerId: string; modelId: string; variantId: string | null } | null;
    permissions: string[];
  }[];
  revision: number;
  source: string;
  retrievedAt: string;
};
export type RunConfiguration = {
  providerId: string;
  modelId: string;
  agentId: string;
  variantId: string | null;
  profileAtSubmission: string | null;
  source: 'provider' | 'submission';
};
export type AgentSession = {
  contextUsage?: ContextUsage | null;
  id: string;
  chatId: string;
  projectId: string | null;
  workspaceId: string;
  directory: string;
  providerId: string;
  modelId: string;
  agentId: string;
  variantId: string | null;
  remoteId: string;
  title: string;
  state:
    | 'idle'
    | 'running'
    | 'permission'
    | 'stopping'
    | 'interrupted'
    | 'error'
    | 'missing'
    | 'disconnected';
  createdAt: string;
  updatedAt: string;
  lastEventId: string | null;
  /** Main-process time of the last OpenCode event for this session (not saved). */
  lastEventAt?: number | null;
  /** When the model last sent a piece of its thinking, its answer or a tool call. A request that is only repeated does not count (not saved). */
  lastWordAt?: number | null;
  /** When Stop was requested (not saved). */
  stopRequestedAt?: number | null;
  usage: {
    input: number;
    output: number;
    reasoning: number;
    cacheRead: number;
    cacheWrite: number;
    cost: number | null;
  } | null;
  error: string;
};
export type ContextUsage = {
  providerId: string;
  modelId: string;
  messageId: string;
  at: number;
  input: number;
  output: number;
  reasoning: number;
  cacheRead: number;
  cacheWrite: number;
  used: number;
  stale: boolean;
  compaction: 'unknown' | 'started' | 'completed' | 'failed';
  source: 'last-response';
};
export type AgentTool = {
  id: string;
  name: string;
  status: string;
  target: string;
  detail: string;
  /** v0.10.2: the activity kind and structured facts (absent in older history). */
  kind?: string;
  command?: string;
  exitCode?: number | null;
  paths?: string[];
  steps?: PlanStep[];
  image?: { path: string };
  startedAt?: number;
  endedAt?: number;
};
/** What the user is asked, in their words. Anything else is a tool of a plugin, which has its own name. */
export const permissionTitle = (action: string) =>
  ({ read: 'Read this?', glob: 'Look for these files?', grep: 'Search for this in the project?', edit: 'Change these files?', shell: 'Run this command?' })[action] || `Use ${action}?`;
export type AgentPermission = {
  id: string;
  sessionId: string;
  action: string;
  resources: string[];
  remember: boolean;
  message: string;
  blocked: boolean;
};
export type AgentActivity = { id: string; type: string; at: number; detail: string };
export type AgentSnapshot = {
  phase: AgentPhase;
  /** null until Milo has actually checked; false only when OpenCode was looked for and not found. */
  installed: boolean | null;
  version: string;
  error: string;
  catalogue: AgentCatalogue;
  sessions: AgentSession[];
  selected: AgentSession | null;
  messages: Message[];
  permissions: AgentPermission[];
  activity: AgentActivity[];
  changes: { file: string; additions: number; deletions: number; status: string }[];
  revision: number;
  filesRevision: number;
  reconciled: boolean;
};
export interface AgentOperations {
  'agent.interfaceMode': {
    input: { workspaceId: string; id: string; mode: 'chat' | 'work' };
    output: boolean;
  };
  'agent.audit': {
    input: { workspaceId: string };
    output: { models: AgentModel[]; providers: AgentProviderInfo[]; at: string; source: string };
  };
  'agent.verifyBatch': {
    input: {
      workspaceId: string;
      models: { providerId: string; modelId: string }[];
      timeoutMs: number;
      budgetMs: number;
      acknowledgeUsage: true;
    };
    output: ModelVerification[];
  };
  'agent.test.cancel': { input: { workspaceId: string }; output: boolean };
  'agent.models': {
    input: {
      workspaceId: string;
      query: string;
      providerId: string;
      filter: 'all' | 'ready' | 'setup' | 'favorites' | 'recent' | 'project' | 'connected' | 'free';
      offset: number;
    };
    output: { items: AgentModel[]; total: number; source: string; retrievedAt: string };
  };
  'agent.favorite': {
    input: { workspaceId: string; providerId: string; modelId: string; favorite: boolean };
    output: boolean;
  };
  'agent.refresh': {
    input: {
      workspaceId: string;
      broader?: boolean;
      requested?: { providerId: string; modelId: string };
    };
    output: AgentSnapshot;
  };
  'agent.configure': {
    input: {
      workspaceId: string;
      id: string;
      providerId: string;
      modelId: string;
      agentId: string;
      variantId: string | null;
    };
    output: AgentSnapshot;
  };
  /** Store an API key with OpenCode's own credential store (OpenCode `integration.connect.key`). */
  'agent.connectKey': { input: { workspaceId: string; providerId: string; key: string; fields?: Record<string, string> }; output: AgentSnapshot };
  /** OpenCode's browser sign-in (`integration.oauth.*`): start, poll, complete with a code, or cancel. */
  'agent.oauth': {
    input:
      | { workspaceId: string; providerId: string; action: 'start'; methodId: string }
      | { workspaceId: string; providerId: string; action: 'status' | 'cancel'; attemptId: string }
      | { workspaceId: string; providerId: string; action: 'complete'; attemptId: string; code?: string };
    output: { attemptId: string; status: 'pending' | 'complete' | 'failed' | 'expired' | 'cancelled'; url?: string; instructions?: string; mode?: 'auto' | 'code'; message?: string };
  };
  'agent.auth': {
    input: { workspaceId: string; providerId: string; action: 'login' | 'profiles' };
    output: { launched: boolean; message: string };
  };
  'agent.test': {
    input: {
      workspaceId: string;
      providerId: string;
      modelId: string;
      variantId: string | null;
      acknowledgeUsage: true;
    };
    output: ModelVerification;
  };

  'agent.detect': {
    input: undefined;
    output: { installed: boolean; version: string; compatible: boolean };
  };
  /** Sees to it that a folder is open where OpenCode may work for this conversation. Null: the user kept another one open. */
  'agent.place': { input: { chatId: string; quiet?: boolean; first?: string }; output: string | null };
  'agent.connect': { input: { workspaceId: string }; output: AgentSnapshot };
  'agent.disconnect': { input: undefined; output: boolean };
  'agent.state': {
    input: { workspaceId: string; afterRevision?: number };
    output: AgentSnapshot | null;
  };
  'agent.create': {
    input: {
      workspaceId: string;
      projectId: string | null;
      providerId: string;
      modelId: string;
      agentId: string;
      title: string;
      variantId?: string | null;
      interfaceMode?: 'chat' | 'work';
      chatId?: string;
      firstPrompt?: string;
    };
    output: AgentSession;
  };
  'agent.resume': { input: { workspaceId: string; id: string }; output: AgentSnapshot };
  'agent.prompt': {
    input: {
      workspaceId: string;
      id: string;
      text: string;
      attachments?: string[];
      configuration: {
        providerId: string;
        modelId: string;
        agentId: string;
        variantId: string | null;
      };
    };
    output: boolean;
  };
  'agent.stop': { input: { workspaceId: string; id: string }; output: boolean };
  'agent.permission': {
    input: {
      workspaceId: string;
      id: string;
      requestId: string;
      decision: 'once' | 'always' | 'reject';
    };
    output: boolean;
  };
}

export type ModelHealth =
  | 'VERIFIED'
  | 'CONFIGURED'
  | 'SETUP_REQUIRED'
  | 'UNAVAILABLE'
  | 'ERROR'
  | 'UNKNOWN';
export function modelHealth(m: AgentModel): ModelHealth {
  if (m.readiness === 'DISABLED' || (!m.inProject && m.readiness === 'UNAVAILABLE'))
    return 'UNAVAILABLE';
  if (m.readiness === 'CATALOG_ONLY' || m.readiness === 'AUTH_REQUIRED') return 'SETUP_REQUIRED';
  if (m.readiness === 'UNKNOWN') return 'UNKNOWN';
  if (m.verification && m.readiness !== 'CONFIGURED' && m.verification.state !== 'VERIFIED')
    return 'ERROR';
  if (
    m.readiness === 'VERIFIED' &&
    m.verification &&
    Date.now() - Date.parse(m.verification.at) < 24 * 3600000
  )
    return 'VERIFIED';
  return m.inProject ? 'CONFIGURED' : 'UNAVAILABLE';
}
export function variantLabel(id: string) {
  return (
    (
      {
        none: 'None',
        minimal: 'Minimal',
        low: 'Low',
        medium: 'Medium',
        high: 'High',
        xhigh: 'Extra High',
        max: 'Max',
        thinking: 'Thinking',
      } as Record<string, string>
    )[id] || id
  );
}
