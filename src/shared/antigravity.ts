import type { ConnectionIssue } from './connections';
export type CodingRuntime = 'opencode' | 'antigravity' | import('./runtimes').CliRuntimeId;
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
  authentication?: import('./connections').ConnectionAuthentication;
};
export type AntigravityInstallState={phase:'idle'|'checking'|'downloading'|'verifying'|'installing'|'complete'|'cancelled'|'error';bytes:number;version:string;error:string;sha512:string;signature:string};
/**
 * Account actions on the official Antigravity CLI's own Google sign-in.
 * - sign-in: run `agy acp --login` (official ACP terminal auth) in a Work tools terminal tab.
 * - sign-out: call the official ACP `logout` method, then verify that no sign-in remains.
 * - switch-account: sign-out followed by sign-in.
 * The interactive CLI opens through `antigravity.terminal` instead.
 */
export type AntigravityCliAction = 'sign-in' | 'sign-out' | 'switch-account';
/** Terminal profiles for Work tools tabs that run the official CLI. */
export type AntigravityTerminalProfile = 'antigravity-cli' | 'antigravity-signin';
/** Every Work tools terminal profile that runs an official CLI instead of PowerShell. */
export type TerminalProfile = 'antigravity-cli' | 'antigravity-signin' | 'codex-cli' | 'claude-code-cli' | 'claude-code-login' | 'cursor-cli' | 'cursor-login' | 'cli-install';
/**
 * The renderer chooses only what to open. Main resolves the executable, arguments and
 * working directory: the open workspace's root for the CLI, a Milo folder for sign-in.
 */
export type AntigravityTerminalRequest =
  | { kind: 'interactive'; workspaceId: string; tabId?: string }
  | { kind: 'signin' };
export type AntigravityTerminalResult = {
  status: 'opened' | 'focused' | 'started';
  tabId: string | null;
  terminal: { id: string; pid: number; cwd: string } | null;
};
export type AntigravitySetupPhase =
  | 'idle'
  | 'checking'
  | 'approval'
  | 'installing'
  | 'rechecking'
  | 'incompatible'
  | 'confirmation'
  | 'stopping-sessions'
  | 'signing-out'
  | 'verifying-sign-out'
  | 'signed-out'
  | 'awaiting-sign-in'
  | 'signed-in'
  | 'cancelled'
  | 'error';
/**
 * Evidence about the CLI's Google sign-in. Each value is set only from an actual
 * process exit code or protocol response observed during this app session.
 */
export type AntigravitySignInEvidence =
  | 'unknown' // Not checked during this app session; never restored from disk.
  | 'completed' // `agy acp --login` exited with code 0.
  | 'signed-out'; // ACP logout succeeded and a fresh ACP session reported "Authentication required".
export type AntigravitySetupState = {
  id: string | null;
  action: AntigravityCliAction | null;
  phase: AntigravitySetupPhase;
  busy: boolean;
  canCancel: boolean;
  install: AntigravityInstallState | null;
  version: string;
  executable: string | null;
  /** Setup terminal running the official CLI, embedded by the renderer. */
  terminal: { id: string; pid: number; cwd: string } | null;
  terminalExitCode: number | null;
  /** The sign-in page the official CLI printed, opened in the system browser. */
  authorizationOrigin: string | null;
  browserOpened: boolean;
  signIn: AntigravitySignInEvidence;
  signInCheckedAt: string | null;
  error: string;
};
export interface AntigravityOperations {
  'antigravity.install': {input:{action:'start'|'cancel'|'state'};output:AntigravityInstallState};
  'antigravity.cliAccount': {
    input:
      | { action: AntigravityCliAction | 'state' }
      | { action: 'cancel'; id: string }
      | { action: 'open-browser'; id: string }
      | { action: 'dismiss'; id: string };
    output: AntigravitySetupState;
  };
  'antigravity.setupCancel': { input: undefined; output: boolean };
  'antigravity.terminal': { input: AntigravityTerminalRequest; output: AntigravityTerminalResult };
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
