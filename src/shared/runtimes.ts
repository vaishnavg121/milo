import type { ConnectionIssue } from './connections';
import type { TurnClock, TurnNotice, TurnPhase } from './turnLifecycle';

/** Coding runtimes that drive an official, user-installed CLI. */
export type CliRuntimeId = 'codex' | 'claude-code';
export const CLI_RUNTIMES: readonly CliRuntimeId[] = ['codex', 'claude-code'];
export const runtimeLabel: Record<CliRuntimeId, string> = { codex: 'Codex', 'claude-code': 'Claude Code' };

/** How a runtime is billed: the CLI's own subscription sign-in, or a key Milo stores with DPAPI. */
export type CliRoute = 'subscription' | 'api-key';

export type CliDetection = {
  installed: boolean;
  path: string | null;
  version: string;
  error: string;
  /** Where the executable was found; a configured path never falls back to another. */
  source: 'configured' | 'process-path' | 'user-path' | 'system-path' | 'default' | null;
  configuredPath: string | null;
};

/** Evidence from the CLI's documented status interface during this app session only. */
export type CliAccount = {
  checked: boolean;
  checkedAt: string | null;
  signedIn: boolean;
  /** As reported by the CLI, e.g. "chatgpt", "apiKey", "claude.ai", "api_key", "none". */
  method: string;
  plan: string | null;
  error: string;
};

export type CliModel = {
  id: string;
  name: string;
  efforts: string[];
  defaultEffort: string | null;
  /** False when the list is a documented alias rather than reported by the runtime itself. */
  verified: boolean;
  images: boolean;
};

export type CliActivity = {
  id: string;
  kind: 'reasoning' | 'command' | 'file' | 'plan' | 'tool' | 'notice';
  title: string;
  text: string;
  status?: string;
  diff?: string;
};

export type CliApproval = {
  id: string;
  kind: 'command' | 'file' | 'tool';
  title: string;
  detail: string;
  paths: string[];
  /** What this runtime supports for this request. */
  choices: ('accept' | 'acceptForSession' | 'decline')[];
};

export type CliUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  contextWindow: number | null;
};

export type CliRateLimit = { label: string; usedPercent: number | null; resetsAt: string | null };

export type CliGate = { executionEnabled: boolean; reason: string };

export type CliRuntimeState = {
  runtime: CliRuntimeId;
  chatId: string;
  detection: CliDetection;
  account: CliAccount;
  route: CliRoute;
  keyPresent: boolean;
  models: CliModel[];
  model: string | null;
  effort: string | null;
  mode: 'chat' | 'work';
  gate: CliGate;
  nativeId: string | null;
  phase: 'idle' | 'connecting' | 'ready' | 'running' | 'error';
  turn: TurnPhase;
  /** Timing of the current or last turn (main-process clock). */
  clock: TurnClock;
  /** What the status row should say right now, computed from `clock`. */
  notice: TurnNotice;
  /** Assistant text streamed during the current turn. */
  text: string;
  activity: CliActivity[];
  approvals: CliApproval[];
  usage: CliUsage | null;
  rateLimits: CliRateLimit[];
  error: string;
  issue: ConnectionIssue | null;
};

export type CliChatRequest = { runtime: CliRuntimeId; chatId: string; workspaceId?: string };

export interface CliRuntimeOperations {
  'cliRuntime.status': {
    input: { runtime: CliRuntimeId; refresh?: boolean };
    output: { detection: CliDetection; account: CliAccount; keyPresent: boolean; gate: CliGate; rateLimits: CliRateLimit[] };
  };
  'cliRuntime.state': { input: CliChatRequest; output: CliRuntimeState };
  'cliRuntime.configure': {
    input: CliChatRequest & { model?: string; effort?: string; route?: CliRoute };
    output: CliRuntimeState;
  };
  'cliRuntime.send': { input: CliChatRequest & { text: string }; output: CliRuntimeState };
  'cliRuntime.stop': { input: CliChatRequest; output: CliRuntimeState };
  'cliRuntime.approve': {
    input: CliChatRequest & { approvalId: string; decision: 'accept' | 'acceptForSession' | 'decline' };
    output: CliRuntimeState;
  };
  /** Start the CLI's own sign-in (Codex: browser via app-server; Claude Code: terminal tab). */
  'cliRuntime.login': { input: { runtime: CliRuntimeId; workspaceId?: string }; output: CliAccount };
  'cliRuntime.logout': { input: { runtime: CliRuntimeId }; output: CliAccount };
  'cliRuntime.saveKey': { input: { runtime: CliRuntimeId; key: string }; output: boolean };
  'cliRuntime.removeKey': { input: { runtime: CliRuntimeId }; output: boolean };
  /** Open the CLI (or its own sign-in) as a Work tools terminal tab. */
  'cliRuntime.terminal': {
    input: { runtime: CliRuntimeId; purpose: 'interactive' | 'login'; workspaceId?: string; tabId?: string };
    output: { status: 'opened' | 'focused'; tabId: string; terminal: { id: string; pid: number; cwd: string } };
  };
  'cliRuntime.executable': {
    input: { runtime: CliRuntimeId; action: 'choose' | 'automatic' };
    output: CliDetection;
  };
}
