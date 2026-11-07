import type { Message } from './contracts';
export type AgentPhase =
  | 'disconnected'
  | 'connecting'
  | 'ready'
  | 'setup-required'
  | 'missing'
  | 'incompatible'
  | 'error';
export type AgentModel = {
  id: string;
  providerId: string;
  name: string;
  inputCost: number | null;
  outputCost: number | null;
};
export type AgentCatalogue = {
  providers: { id: string; name: string }[];
  models: AgentModel[];
  agents: { id: string; name: string; description: string }[];
};
export type AgentSession = {
  id: string;
  chatId: string;
  projectId: string | null;
  workspaceId: string;
  directory: string;
  providerId: string;
  modelId: string;
  agentId: string;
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
export type AgentTool = {
  id: string;
  name: string;
  status: string;
  target: string;
  detail: string;
};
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
  installed: boolean;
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
  'agent.detect': {
    input: undefined;
    output: { installed: boolean; version: string; compatible: boolean };
  };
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
    };
    output: AgentSession;
  };
  'agent.resume': { input: { workspaceId: string; id: string }; output: AgentSnapshot };
  'agent.prompt': { input: { workspaceId: string; id: string; text: string }; output: boolean };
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
