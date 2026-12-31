import type { ConnectionIssue } from './connections';
import type { AgentQuestion, QuestionAnswers } from './questions';
import type { PlanStep } from './agentEvents';
import type { TurnClock, TurnNotice, TurnPhase } from './turnLifecycle';

/** Coding runtimes that drive an official, user-installed CLI. */
export type CliRuntimeId = 'codex' | 'claude-code' | 'cursor';
export const CLI_RUNTIMES: readonly CliRuntimeId[] = ['codex', 'claude-code', 'cursor'];
export const runtimeLabel: Record<CliRuntimeId, string> = { codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor' };

/** How a runtime is billed: the CLI's own subscription sign-in, or a key Milo stores with DPAPI. */
export type CliRoute = 'subscription' | 'api-key' | AccountRoute;
/**
 * A further account for Codex or Claude Code. Each has its own folder, where that CLI keeps its sign-in and
 * sessions (CODEX_HOME, CLAUDE_CONFIG_DIR); 'subscription' stays the account the CLI itself uses here.
 */
export type AccountRoute = `account-${string}`;
export const isAccountRoute = (route: string): route is AccountRoute => /^account-[0-9a-f]{8}$/.test(route);
/** CLIs that keep everything of one account in a folder they can be pointed at. */
export const hasAccounts = (runtime: string): runtime is 'codex' | 'claude-code' => runtime === 'codex' || runtime === 'claude-code';
/** Routes that use the CLI's own sign-in: the main account or a further one. */
export const isPlanRoute = (route: CliRoute) => route !== 'api-key';
export type RuntimeAccount = { route: CliRoute; name: string; /** The CLI's own account on this computer; it cannot be removed. */ main: boolean; /** Used by new conversations. */ isDefault: boolean };
export const MAX_ACCOUNTS = 8;

export type CliDetection = {
  installed: boolean;
  path: string | null;
  version: string;
  error: string;
  /** Where the executable was found; a configured path never falls back to another. */
  source: 'configured' | 'process-path' | 'user-path' | 'system-path' | 'default' | null;
  configuredPath: string | null;
  /**
   * How to start it when `path` is not itself the program (Cursor: its bundled node.exe runs
   * index.js from the newest version folder, exactly as Cursor's own launcher does).
   */
  launch?: { file: string; args: string[] } | null;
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
  /** Only when the CLI's official status interface reports it. */
  email?: string | null;
  /** A run failed with an authentication error after this status said signed in. */
  expired?: boolean;
};

export type CliModel = {
  id: string;
  name: string;
  efforts: string[];
  defaultEffort: string | null;
  /** False when the list is a documented alias rather than reported by the runtime itself. */
  verified: boolean;
  images: boolean;
  /** The runtime's own default, used when no model is chosen. */
  isDefault?: boolean;
  /** What the provider says about this model. */
  description?: string;
  /** The thinking level the runtime fixes for this model when it cannot be changed (Cursor). */
  fixedEffort?: string | null;
  contextWindow?: number | null;
  /** Who runs a free model: the same one is often offered by several. */
  service?: string;
  /** Who sees what a free model is given. */
  privacy?: import('./workModels').Privacy;
};

export type CliActivity = {
  id: string;
  kind: 'reasoning' | 'command' | 'file' | 'plan' | 'tool' | 'notice' | 'question' | 'image';
  title: string;
  /** A plugin (MCP) tool call: which plugin and tool, as Milo attributed it. */
  plugin?: { id: string; name: string; tool: string };
  /** Structured facts as the runtime reported them (see shared/agentEvents.ts). */
  command?: string;
  exitCode?: number | null;
  paths?: string[];
  steps?: PlanStep[];
  image?: { path: string };
  startedAt?: number;
  endedAt?: number;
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
  /** Why this one still asks, when the approval level lets other actions run. */
  why?: string;
  /** What this runtime supports for this request. */
  choices: ('accept' | 'acceptForSession' | 'decline')[];
};

export type CliUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  /** What the agent's context held at its last request. */
  contextTokens?: number | null;
  contextWindow: number | null;
};

export type CliRateLimit = { label: string; usedPercent: number | null; resetsAt: string | null; /** The provider refuses more use, or would bill it as extra usage. */ reached?: boolean; /** When it was said, where that is not just now. */ readAt?: string };

export type CliGate = {
  executionEnabled: boolean;
  reason: string;
  /** Work mode (edits and commands) can be blocked while read-only Chat mode runs. */
  workEnabled: boolean;
  workReason: string;
};

export type CliRuntimeState = {
  runtime: CliRuntimeId;
  chatId: string;
  detection: CliDetection;
  account: CliAccount;
  route: CliRoute;
  /** Which account this conversation uses, when there is more than one to choose from. */
  accountName: string | null;
  keyPresent: boolean;
  models: CliModel[];
  model: string | null;
  effort: string | null;
  mode: 'chat' | 'work';
  gate: CliGate;
  /** Model list for this route: loading, loaded, or failed (with the reason). */
  modelsStatus: 'idle' | 'loading' | 'ready' | 'error';
  modelsError: string;
  favorites: string[];
  /** Most recent first. */
  recents: string[];
  /** A chosen model the runtime no longer offers (the chip says so; Send is refused). */
  modelUnavailable: boolean;
  /** The runtime's own status is being checked now (e.g. after a restart); nothing to connect yet. */
  accountChecking: boolean;
  /** Last verified sign-in from an earlier app session (non-secret metadata), shown while re-checking. */
  lastSignedIn: { method: string; plan: string | null; checkedAt: string } | null;
  /** Models that completed an answer in Milo ("default" for the runtime's own default). */
  answeredModels: string[];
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
  /** Questions the runtime asked through its documented interface, awaiting an answer. */
  questions: AgentQuestion[];
  usage: CliUsage | null;
  rateLimits: CliRateLimit[];
  error: string;
  issue: ConnectionIssue | null;
};

export type CliChatRequest = { runtime: CliRuntimeId; chatId: string; workspaceId?: string };

export interface CliRuntimeOperations {
  /** Reload a runtime's model list (Settings "Refresh models", picker Retry). */
  'cliRuntime.refreshModels': { input: { runtime: CliRuntimeId }; output: { status: 'ready' | 'error'; count: number; error: string } };
  'cliRuntime.favorite': { input: { runtime: CliRuntimeId; model: string; favorite: boolean }; output: string[] };
  /** Cached model lists of the CLI runtimes, for search across runtimes. Starts nothing. */
  'cliRuntime.catalog': { input: undefined; output: { runtime: CliRuntimeId; models: CliModel[]; ready: boolean }[] };
  /** The models of one account, before a conversation uses it. Changes nothing. */
  'cliRuntime.offer': { input: { runtime: CliRuntimeId; route: CliRoute }; output: { signedIn: boolean; error: string; models: CliModel[] } };
  'cliRuntime.status': {
    input: { runtime: CliRuntimeId; refresh?: boolean; route?: CliRoute };
    output: { detection: CliDetection; account: CliAccount; keyPresent: boolean; gate: CliGate; rateLimits: CliRateLimit[] };
  };
  'cliRuntime.state': { input: CliChatRequest; output: CliRuntimeState };
  'cliRuntime.configure': {
    input: CliChatRequest & { model?: string; effort?: string; route?: CliRoute };
    output: CliRuntimeState;
  };
  'cliRuntime.send': { input: CliChatRequest & { text: string; attachments?: string[] }; output: CliRuntimeState };
  'cliRuntime.stop': { input: CliChatRequest; output: CliRuntimeState };
  /** Answer (or dismiss, with `answers: null`) a native question; only the runtime and session that asked it. */
  'cliRuntime.answer': { input: CliChatRequest & { questionId: string; answers: QuestionAnswers | null }; output: CliRuntimeState };
  'cliRuntime.approve': {
    input: CliChatRequest & { approvalId: string; decision: 'accept' | 'acceptForSession' | 'decline' };
    output: CliRuntimeState;
  };
  /** Start the CLI's own sign-in (Codex: browser via app-server; Claude Code: terminal tab). */
  /** `cancel` ends a browser sign-in that is still waiting; both calls then answer with the account as it is. */
  'cliRuntime.login': { input: { runtime: CliRuntimeId; workspaceId?: string; route?: CliRoute; cancel?: true; /** Do not open the browser: the user takes the link with `cliRuntime.signInLink`. */ linkOnly?: true }; output: CliAccount };
  /** Copy the link of a sign-in that is waiting, to open it in any browser. Main copies it; the window never sees it. */
  'cliRuntime.signInLink': { input: { runtime: CliRuntimeId; route?: CliRoute }; output: true };
  'cliRuntime.logout': { input: { runtime: CliRuntimeId; intent?: 'sign-out' | 'change-account'; route?: CliRoute }; output: CliAccount };
  /** Codex or Claude Code accounts: list, add, rename, choose the one for new conversations, or remove. Answers with the list. */
  'cliRuntime.accounts': {
    input: { runtime: 'codex' | 'claude-code' } & (
      | { action: 'list' }
      | { action: 'add'; name: string }
      | { action: 'rename'; route: CliRoute; name: string }
      | { action: 'default' | 'remove'; route: CliRoute }
    );
    output: RuntimeAccount[];
  };
  'cliRuntime.saveKey': { input: { runtime: CliRuntimeId; key: string }; output: boolean };
  'cliRuntime.removeKey': { input: { runtime: CliRuntimeId }; output: boolean };
  /** Open the CLI (or its own sign-in) as a Work tools terminal tab. */
  /** Run the runtime's official installer (fixed command) in a visible Work terminal tab, after confirmation. */
  'cliRuntime.install': { input: { runtime: CliRuntimeId }; output: { status: 'started' | 'running' | 'cancelled'; tabId: string | null } };
  'cliRuntime.terminal': {
    input: { runtime: CliRuntimeId; purpose: 'interactive' | 'login'; /** Which account signs in (Claude Code). */ route?: CliRoute; workspaceId?: string; tabId?: string };
    output: { status: 'opened' | 'focused'; tabId: string; terminal: { id: string; pid: number; cwd: string } };
  };
  'cliRuntime.executable': {
    input: { runtime: CliRuntimeId; action: 'choose' | 'automatic' };
    output: CliDetection;
  };
}
