import type { ConnectionIssue } from './connections';
export type CodingRuntime = 'opencode' | 'antigravity';
export type AcpOption = {
  id: string;
  name: string;
  category: string;
  currentValue: string;
  values: { value: string; name: string }[];
};
export type AntigravityDetection = {
  installed: boolean;
  path: string | null;
  version: string;
  compatible: boolean;
  error: string;
  checks: { command: string; success: boolean }[];
  configuredPath?: string | null;
  isolationSupported?: boolean;
  apiKeyPresent?: boolean;
  consumerSignInEnabled?: false;
  modelListingSupported?: boolean;
  agentListingSupported?: boolean;
};
export type AcpActivity = {
  id: string;
  type: string;
  text: string;
  status?: string;
  file?: string;
  oldText?: string;
  newText?: string;
};
export type AcpPermission = {
  id: string;
  sessionId: string;
  title: string;
  resources: string[];
  choices: { id: string; name: string; kind: string }[];
};
export type AntigravityState = {
  connectionId?: string;
  connectionName?: string;
  issue?: ConnectionIssue | null;
  detection: AntigravityDetection;
  phase: 'missing' | 'disconnected' | 'connecting' | 'setup-required' | 'connected' | 'error';
  error: string;
  protocolVersion: number | null;
  server: string;
  authMethods: { id: string; name: string }[];
  options: AcpOption[];
  sessionId: string | null;
  text: string;
  activity: AcpActivity[];
  permissions: AcpPermission[];
  turn: 'idle' | 'running' | 'complete' | 'cancelled' | 'error';
  executionSupported: boolean;
  executionReason: string;
  usage: null;
  authentication?: 'gemini-api-key';
};
export type AntigravityInstallState={phase:'idle'|'checking'|'downloading'|'verifying'|'installing'|'complete'|'cancelled'|'error';bytes:number;version:string;error:string;sha512:string;signature:string};
export type AntigravityCliAction = 'open' | 'sign-out' | 'switch-account';
export type AntigravitySetupState = {
  id: string | null;
  action: AntigravityCliAction | null;
  phase: 'idle' | 'checking' | 'approval' | 'installing' | 'rechecking' | 'confirmation' | 'opening' | 'console' | 'cancelled' | 'error';
  busy: boolean;
  canCancel: boolean;
  install: AntigravityInstallState | null;
  version: string;
  reusedConsole: boolean;
  error: string;
};
export interface AntigravityOperations {
  'antigravity.install': {input:{action:'start'|'cancel'|'state'};output:AntigravityInstallState};
  'antigravity.cliAccount': {
    input: { action: AntigravityCliAction | 'state' } | { action: 'cancel'; id: string };
    output: AntigravitySetupState;
  };
  'antigravity.setupCancel': { input: undefined; output: boolean };
  'antigravity.inspect': { input: { workspaceId: string; profileId?: string }; output: { detection: AntigravityDetection; protocolVersion: number | null; server: string; options: AcpOption[]; authentication: 'missing' | 'acknowledged'; error: string; issue?: ConnectionIssue | null; executionSupported: false } };
  'antigravity.credentials': { input: { profileId: string } | undefined; output: { phase: 'idle' | 'waiting' | 'saved' | 'error'; storageError?: boolean; keyPresent: boolean; encryptedStorageAvailable: boolean } };
  'antigravity.setup': { input: { workspaceId: string; action: 'terminal' | 'key'; profileId?: string }; output: boolean };
  'runtime.get': { input: { chatId: string }; output: CodingRuntime };
  'runtime.select': { input: { chatId: string; runtime: CodingRuntime }; output: CodingRuntime };
  'antigravity.detect': { input: undefined; output: AntigravityDetection };
  'antigravity.executable': {
    input: { action: 'choose' | 'automatic' };
    output: AntigravityDetection;
  };
  'antigravity.state': { input: { workspaceId: string; chatId: string }; output: AntigravityState };
  'antigravity.connect': {
    input: { workspaceId: string; chatId: string };
    output: AntigravityState;
  };
  'antigravity.authenticate': {
    input: { workspaceId: string; chatId: string; methodId: string };
    output: AntigravityState;
  };
  'antigravity.configure': {
    input: { workspaceId: string; chatId: string; values: Record<string, string> };
    output: AntigravityState;
  };
  'antigravity.prompt': {
    input: { workspaceId: string; chatId: string; text: string };
    output: boolean;
  };
  'antigravity.cancel': { input: { workspaceId: string; chatId: string }; output: boolean };
  'antigravity.permission': {
    input: { workspaceId: string; chatId: string; requestId: string; optionId: string | null };
    output: boolean;
  };
  'antigravity.disconnect': { input: { workspaceId: string; chatId: string }; output: boolean };
}
