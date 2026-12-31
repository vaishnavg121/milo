import path from 'node:path';
import { mkdir, rm } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { AgentNewsKind } from './agentNews';
import type { Repository } from './database';
import type { WorkspaceService } from './workspace';
import type { ConnectionIssue } from '../shared/connections';
import type {
  AccountRoute,
  CliAccount,
  CliActivity,
  CliApproval,
  CliDetection,
  CliGate,
  CliModel,
  CliRateLimit,
  CliRoute,
  CliRuntimeId,
  CliRuntimeState,
  CliUsage,
  RuntimeAccount,
} from '../shared/runtimes';
import { MAX_ACCOUNTS, hasAccounts, isAccountRoute, isPlanRoute, runtimeLabel } from '../shared/runtimes';
import { detectCli } from './cliDiscovery';
import { CodexAppServer, type CodexApprovalDecision } from './codexAppServer';
import { ClaudeTurn, claudeAccount, claudeModels, type ClaudeEvent } from './claudeCodeRunner';
import { CLAUDE_PLAN_TOOL, type ApprovalMcpServer, type PermissionRequest } from './approvalMcp';
import { answerSummary, claudeAnswerInput, claudeQuestionItems, codexQuestionItems, validateAnswers, type AgentQuestion, type QuestionAnswers } from '../shared/questions';
import type { RouteCredential } from './cliRuntimeEnv';
import { acpResourceAllowed } from './antigravityAdapter';
import type { Abilities } from './attachments';
import { claudeAction, declinedInAuto, isOwnCopy, mayInstall, readsOnly, reviewAction, type AgentAction, type Shell } from './approvalPolicy';
import { execFile } from 'node:child_process';
import os from 'node:os';
import { CursorAcp, cursorEnvironment, cursorModels, type CursorLaunch } from './cursorAcp';
import { cliAccountStatus, type AccountStatus } from '../shared/accounts';
import { HandoffService } from './handoffService';
import { ProjectIntelService } from './projectIntelService';
import { AgentVersions } from './agentVersions';
import { applyTaskToolUpdate, formatPlanText, normalizePlanSteps, parsePlanSteps, rebindTaskId, settlePlanSteps, type PlanStep } from '../shared/agentEvents';
import { deriveTaskList, TURN_DIFF } from '../shared/agentSteps';
import type { TelemetryService } from './telemetryService';
import type { ExecutionLeases } from './executionLeases';
import type { ExecutionOutcome } from '../shared/telemetry';
import { safeDetail } from './agentPolicy';
import { withContext } from '../shared/handoff';
import { planNote } from '../shared/planNote';
import { splitMemory, withoutMemory, type MemoryReport } from '../shared/projectMemory';
import { STOP_CONFIRM_MS, idleClock, isLive, nextTurn, turnNotice, type TurnSignal } from '../shared/turnLifecycle';
import { redactArgs, redactPluginText, type PluginService } from './pluginService';
import { onlyWaits } from '../shared/media';
import { noPermission, refusesWeb, sitesIn, type Asked } from '../shared/miloPlugins';
import { same, type ConversationProjects } from './conversationProjects';

/**
 * Work mode (edits and commands) stays blocked where a runtime cannot keep edits inside the open
 * folder and behind an approval. Verified on Cursor 2026.11.22-e9042b2 (docs/RUNTIMES_CURSOR.md).
 */
export const WORK_BLOCKED: Partial<Record<CliRuntimeId, string>> = {
  cursor:
    'Work mode is blocked for Cursor: in Agent mode its file-edit tool writes files without asking, even outside the open folder (checked on Cursor 2026.11.22). Chat mode works. For edits, open Cursor in a Work terminal, where it runs with its own approvals, or use another runtime.',
};

/** Cursor reports some failures as ordinary assistant text; only short, recognisable ones are errors. */
export function classifyCursorText(text: string, toolCalls: number): ConnectionIssue | null {
  const t = text.trim();
  if (!t || toolCalls > 0 || t.length > 400) return null;
  if (/upgrade your plan/i.test(t)) return issue('billing', 'Cursor plan limit', `${t} Choose Auto, or a model your Cursor plan includes.`);
  if (/usage limit|limit reached|quota/i.test(t)) return issue('quota', 'Usage limit reached', t);
  if (/rate limit|429|too many requests/i.test(t)) return issue('rate-limit', 'Rate limited', t);
  if (/not logged in|unauthori[sz]ed|authentication/i.test(t)) return issue('authentication', 'Sign-in needed', t);
  if (/^error:/i.test(t)) return issue(/ECONNRESET|ENOTFOUND|network|timed out|aborted/i.test(t) ? 'network' : 'runtime', 'Cursor error', t);
  return null;
}

type PendingApproval = CliApproval & { resolve: (decision: 'accept' | 'acceptForSession' | 'decline') => void };
/** A finished turn, for a caller that waits for it (Auto Mode). */
export type TurnResult = { outcome: 'complete' | 'error' | 'stopped'; text: string; issue: ConnectionIssue | null; usage: CliUsage | null; files: string[] };
/** Nobody is there to approve: refused actions are reported, never approved. */
/** A model that reads a skill has nothing to open or run. */
const NO_TOOL = 'You have no tools here. Everything you need is in the message: give your written answer now';
export type Unattended = { installs: boolean; /** The lead of an Auto project: it reads and thinks, and changes nothing. */ readOnly?: boolean; /** It has nothing to look at, or did not stop looking: it only answers. */ noTools?: boolean; /** Of these packages, commands and websites, one that only a skill asks for. */ onlySkill?: (asked: Asked) => string | null; /** Web search, if the user approved it for this step (`secret`: with general words only), or null. Left out: not decided by a plan. */ web?: { secret: boolean } | null; /** The user watches this agent, so it shows its whole plan. In Milo mode the project has one already. */ plan?: boolean; refused: (action: string, why: string) => void };
type TurnDispatch = { submitted: boolean };
type ChatRun = {
  state: CliRuntimeState;
  pending: Map<string, PendingApproval>;
  /** Plugin servers handed to this turn, with the tools that run without a card: read-only ones in Chat mode, approved ones in Milo mode (null = all, with approval). */
  pluginTools?: Map<string, string[] | null>;
  /** When each plugin tool call started (for its duration). */
  pluginStarted: Map<string, number>;
  /** Milo's read-only copies of PDFs and images attached in this conversation (Claude Code may Read them). */
  attachedFiles: Set<string>;
  codexTurn: { threadId: string; turnId: string; server: CodexAppServer } | null;
  claudeTurn: ClaudeTurn | null;
  cursorTurn: { acp: CursorAcp; sessionId: string; tools: number } | null;
  /** Agent-message items that already streamed, so their final text is not added twice. */
  streamed: Set<string>;
  /** The agent did something since its last words: what it says next is a new paragraph. */
  newParagraph: boolean;
  /** Codex turns Milo ended itself (Stop not confirmed); their later events are ignored. */
  abandoned: Set<string>;
  stopTimer: ReturnType<typeof setTimeout> | null;
  /** Why Milo stopped the turn, when it was not the user (e.g. signing out). */
  stopReason: string | null;
  /** Native questions waiting for the user, by Milo question id. */
  questions: Map<string, AgentQuestion & { resolve: (answers: QuestionAnswers | null) => void }>;
  /** This turn carries an approved handoff; it counts as delivered only once the runtime accepted the turn. */
  carriesHandoff?: boolean;
  /** Call when the runtime accepted a turn that carried a reminder (instructions after a summary, project notes). */
  reminded?: (() => void) | null;
  /** Local telemetry for the current turn (counts and times only). */
  metrics?: { startedAt: number; usageAtStart: CliUsage | null; firstEventAt: number | null; waiting: { permissionMs: number; inputMs: number }; approvals: { asked: number; approved: number; declined: number }; questions: number; handoffId: string | null; workspaceId: string | null };
  /** The workspace lease this work-mode turn holds. */
  lease?: string | null;
  awaitingStopConfirmation?: boolean;
  dispatch?: TurnDispatch;
  /** This turn's message as the user sent it (with attachments), without any context in front. */
  request?: { messageId: string; body: string; workspaceId?: string; /** Pictures that go with the message. */ images: string[] };
  /** Steps of a long turn that left the live list; saved with the message. */
  earlierActivity?: CliActivity[];
  /** Incremental tasks from Claude Code TaskCreate/TaskUpdate tools for this turn. */
  claudeTasks?: PlanStep[];
  /** Maps TaskCreate tool_use ID → temporary task ID so toolResult can rebind it. */
  claudeTaskCreates?: Map<string, string>;
  /** The tasks that this Claude Code session had when its last turn ended. */
  claudeKnownTasks?: PlanStep[];
};

export type SecretStore = {
  has: (runtime: CliRuntimeId) => boolean;
  get: (runtime: CliRuntimeId) => Promise<string | null>;
  set: (runtime: CliRuntimeId, key: string) => Promise<void>;
  remove: (runtime: CliRuntimeId) => Promise<void>;
};

/** How long a status waits for the check of a new version. A message always waits for its end. */
const VERSION_WAIT_MS = 10_000;

/** How much of one step's output or diff is saved with the conversation. */
const SAVED_DETAIL = 60_000;
/** Keep the start and, mostly, the end: errors and results come last. */
export const middleCut = (text: string, max: number) => {
  if (text.length <= max) return text;
  const head = Math.floor(max * 0.3);
  return `${text.slice(0, head)}\n[… ${(text.length - max).toLocaleString('en-US')} characters left out …]\n${text.slice(-(max - head))}`;
};
/** The agent refused a message because it does not fit its context window or its input limit. */
export const tooLong = (message: string) =>
  /prompt is too long|context[ _]?(window|length)[ _]?(exceeded|is full)|exceeds? (the|its|your) (model.?s )?(maximum )?(context|length)|ran out of room|maximum context length|input[ _]too[ _]large|input is too long|too many tokens|contextWindowExceeded/i.test(message);

/** Saved in the same shape as OpenCode tool events, so history renders with the existing view. */
const savedTools = (activity: CliActivity[]) =>
  activity.map((a) => ({
    id: a.id,
    name: a.title.slice(0, 300),
    status: a.status || a.kind,
    target: '',
    detail: middleCut(a.diff || a.text, SAVED_DETAIL),
    kind: a.kind,
    ...(a.command !== undefined ? { command: a.command.slice(0, 2000) } : {}),
    ...(a.exitCode !== undefined ? { exitCode: a.exitCode } : {}),
    ...(a.paths ? { paths: a.paths.slice(0, 200) } : {}),
    ...(a.steps ? { steps: a.steps.slice(0, 100) } : {}),
    ...(a.image ? { image: a.image } : {}),
    ...(typeof a.startedAt === 'number' ? { startedAt: a.startedAt } : {}),
    ...(typeof a.endedAt === 'number' ? { endedAt: a.endedAt } : {}),
  }));
const unchecked = (): CliAccount => ({ checked: false, checkedAt: null, signedIn: false, method: 'unknown', plan: null, error: '' });
const issue = (kind: ConnectionIssue['kind'], title: string, message: string, resetAt: string | null = null): ConnectionIssue => ({
  kind, title, message, status: null, retryAfterSeconds: null, resetAt,
});

/** Map Codex's typed turn errors to Milo's error classes; unknown kinds stay "runtime". */
export function classifyCodexError(error: { message?: string; codexErrorInfo?: unknown } | null | undefined): ConnectionIssue {
  const message = String(error?.message || 'Codex reported an error.');
  const info = error?.codexErrorInfo;
  const kind = typeof info === 'string' ? info : info && typeof info === 'object' ? Object.keys(info)[0] : '';
  switch (kind) {
    case 'usageLimitExceeded':
      return issue('quota', 'Usage limit reached', message);
    case 'rateLimitExceeded':
    case 'serverOverloaded':
      return issue('rate-limit', 'Rate limited', message);
    case 'apiKeySpendLimitExceeded':
    case 'projectSpendLimitExceeded':
    case 'organizationSpendLimitExceeded':
      return issue('billing', 'Spend limit reached', message);
    case 'unauthorized':
      return issue('authentication', 'Sign-in needed', message);
    case 'httpConnectionFailed':
    case 'responseStreamConnectionFailed':
    case 'responseStreamDisconnected':
      return issue('network', 'Connection problem', message);
    case 'modelNotFound':
      return issue('unavailable', 'Model unavailable', message);
    case 'sandboxError':
    case 'tooManyDenials':
      return issue('permission', 'Blocked by the sandbox or approvals', message);
    default:
      return issue('runtime', 'Codex error', message);
  }
}

/** Map Claude Code result text to Milo's error classes, only from recognisable wording. */
export function classifyClaudeError(text: string, spent?: { until: string | null }): ConnectionIssue {
  if (spent) return issue('quota', 'Usage limit reached', text, spent.until);
  if (/not logged in|please run \/login|authentication|invalid api key|401/i.test(text))
    return issue('authentication', 'Sign-in needed', text);
  if (/usage limit|limit reached|quota|hit your (?!monthly spend|fast)(\w+ )?limit|out of extra usage/i.test(text)) return issue('quota', 'Usage limit reached', text);
  if (/rate limit|429|overloaded/i.test(text)) return issue('rate-limit', 'Rate limited', text);
  if (/credit balance|billing|spend limit|usage credits/i.test(text)) return issue('billing', 'Billing', text);
  if (/ENOTFOUND|ECONNRESET|network|timed out/i.test(text)) return issue('network', 'Connection problem', text);
  return issue('runtime', 'Claude Code error', text);
}

/** Why Claude Code ended without an answer, in its own words where it gave any. */
export function claudeExit(code: number | null, why = '') {
  // Colours and the lines of a program's stack say nothing to a reader.
  const lines = safeDetail(why.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '')).split('\n').map((l) => l.trim()).filter((l) => l && !/^(at\s|node:|\^+$|Node\.js v)/.test(l));
  const said = (lines.find((l) => /error|invalid|not |cannot|could not|failed|denied|limit/i.test(l)) || lines.at(-1) || '').slice(0, 400);
  return said ? `Claude Code stopped before it answered: ${said}` : `Claude Code stopped before it answered and gave no reason${code === null ? '' : ` (code ${code})`}. Send the message again. If it stops again, open Settings > AI & Agents and check Claude Code.`;
}

type ClaudeLogout = (exe: string, credential: RouteCredential) => Promise<void>;
const removedAccount = (runtime: CliRuntimeId) => `This ${runtimeLabel[runtime]} account was removed from Milo. Choose another account for this conversation.`;

export class CliRuntimeService {
  private detections = new Map<CliRuntimeId, CliDetection>();
  private accounts = new Map<string, CliAccount>();
  private codexServers = new Map<CliRoute, CodexAppServer>();
  /** Model lists reported by a runtime, per `runtime:route`. */
  private listed = new Map<string, CliModel[]>();
  private cursorServers = new Map<CliRoute, CursorAcp>();
  private claudeVerified = new Set<string>();
  private runs = new Map<string, ChatRun>();
  private preparations = new Map<string, { runtime: CliRuntimeId; route: CliRoute; cancel: AbortController }>();
  /** The plugin list each open Codex thread was started with (a change reloads the thread). */
  private codexPlugins = new Map<string, string>();

  constructor(
    private repo: Repository,
    private workspace: WorkspaceService,
    private secrets: SecretStore,
    private deps: {
      approvals: ApprovalMcpServer;
      /** Milo-owned folders: Codex API-key profile and the neutral folder for Chat mode. */
      dataRoot: string;
      openUrl: (url: string) => Promise<void>;
      /** Test-only override (MILO_TEST_DATA profiles) used by the verification harness. */
      executionOverride?: boolean;
      /** Which versions may work; Milo tries new ones itself. Shared with OpenCode in the app. */
      versions?: AgentVersions;
      /** Test-only (MILO_TEST_DATA profiles): shorter quiet notice and stop confirmation, in ms. */
      timing?: { quietAfterMs?: number; stopConfirmMs?: number; idleAccountMs?: number };
      makeCodex?: (executable: string, credential: RouteCredential, closed: (reason: string) => void) => CodexAppServer;
      makeClaudeTurn?: (...args: ConstructorParameters<typeof ClaudeTurn>) => ClaudeTurn;
      claudeStatus?: typeof claudeAccount;
      makeCursor?: (launch: CursorLaunch, credential: RouteCredential, closed: (reason: string) => void) => CursorAcp;
      /** Test seam: Cursor's status/about/logout commands. */
      runCursor?: (args: string[], credential: RouteCredential) => Promise<string>;
      /** Every account change goes here: main pushes it to all views (one source of truth). */
      publish?: (status: AccountStatus) => void;
      /** A Codex account was removed from Milo. */
      unpublish?: (runtime: CliRuntimeId, route: CliRoute) => void;
      /** Local execution telemetry (v0.10.3); absent in tests that do not need it. */
      telemetry?: Pick<TelemetryService, 'record' | 'event'>;
      /** Workspace execution ownership: one work-mode writer per folder. */
      leases?: Pick<ExecutionLeases, 'acquire' | 'persist' | 'release'>;
      /** Plugins (v0.10.5): the servers each conversation hands to its runtime, and call attribution. */
      plugins?: () => Pick<PluginService, 'forRuntime' | 'forChat' | 'pluginForServer' | 'recordCall'> | null;
      /** Conversation projects (v0.10.6): each conversation's own folder, or none. */
      projects?: () => (Pick<ConversationProjects, 'get' | 'set' | 'root'> & Partial<Pick<ConversationProjects, 'placeForWork'>>) | null;
      /** The whole conversation, for an agent whose earlier session is gone (`exclude`: the message being sent). */
      recover?: (chatId: string, workspaceId: string | undefined, runtime: CliRuntimeId, exclude: string) => Promise<{ text: string; files: string[] } | null>;
      /** Auto Mode is running this conversation without the user: what may run by itself, and where refusals go. */
      unattended?: (chatId: string) => Unattended | null;
      /** Before a message goes out: throws when this conversation may not go to this account. */
      guard?: (chatId: string, runtime: CliRuntimeId) => void;
      /** What the agent needs to hear again: instructions after its session was summarised, new project notes. */
      remind?: (chatId: string, workspaceId: string | undefined, runtime: CliRuntimeId, queued: string | null, /** The user's message. */ asked: string) => ReturnType<HandoffService['remind']>;
      /** An answer ended: what it reports for the project's memory, and the files it changed. */
      learn?: (chatId: string, runtime: CliRuntimeId, report: MemoryReport | null, files: string[]) => void;
      /** A turn started, waits for the user, goes on after the answer, or ended. */
      turn?: (n: { chatId: string; runtime: CliRuntimeId; kind: AgentNewsKind; title: string; text: string }) => void;
    },
  ) {
    this.versions = deps.versions || new AgentVersions(repo, { changed: (agent) => agent !== 'opencode' && this.versionChanged(agent) });
  }

  readonly versions: AgentVersions;
  /** The check of a new version has ended: every view and open conversation hears it. */
  versionChanged(runtime: CliRuntimeId) {
    for (const run of this.runs.values()) if (run.state.runtime === runtime) run.state.gate = this.gate(runtime);
    this.publishAccount(runtime);
  }
  /** Try the installed version if it is new. Whoever wants to use it waits for this. */
  private tried(runtime: CliRuntimeId, again = false) {
    const detection = this.detections.get(runtime);
    if (!detection?.installed || this.deps.executionOverride) return Promise.resolve();
    return this.versions.ensure(runtime, detection.path, detection.version, again);
  }
  async tryAgain(runtime: CliRuntimeId) {
    await this.detect(runtime);
    if (runtime === 'cursor') this.versions.forget(runtime);
    await this.tried(runtime, true);
  }

  // ---------- account status, pushed to every view ----------

  /** The Codex sign-in waiting in the browser, if any (one at a time). */
  private signIn: { route: CliRoute; cancelled: boolean; link?: string; code?: string; cancel?: () => void } | null = null;
  private accountBusy = new Map<string, AccountStatus['busy']>();
  private modelLoads = new Map<string, { status: 'loading' | 'ready' | 'error'; error: string; promise: Promise<void> }>();

  account(runtime: CliRuntimeId, route: CliRoute): AccountStatus {
    const key = `${runtime}:${route}`;
    const detection = this.detections.get(runtime) || null;
    const gate = this.gate(runtime);
    return {
      ...cliAccountStatus(runtime, route, this.accounts.get(key) || unchecked(), detection, this.secrets.has(runtime), this.accountBusy.get(key) || null),
      runtimeBlocked: detection?.installed && !gate.executionEnabled ? gate.reason : '',
      ...(hasAccounts(runtime) && isPlanRoute(route) ? { name: this.namedAccounts(runtime).find((a) => a.route === route)?.name ?? null } : {}),
    };
  }

  // ---------- several accounts (Codex and Claude Code) ----------

  /** The account the CLI itself uses on this computer, then the ones added in Milo. Names only; never credentials. */
  namedAccounts(runtime: CliRuntimeId): RuntimeAccount[] {
    const main = { route: 'subscription' as CliRoute, name: this.repo.setting<string>(`cliRuntime.mainAccountName/${runtime}`, 'Main account'), main: true };
    const added = hasAccounts(runtime) ? this.repo.setting<{ route: CliRoute; name: string }[]>(`cliRuntime.accounts/${runtime}`, []) : [];
    const chosen = this.repo.setting<CliRoute>(`cliRuntime.defaultAccount/${runtime}`, 'subscription');
    const list = [main, ...added.map((a) => ({ ...a, main: false }))];
    const isDefault = list.some((a) => a.route === chosen) ? chosen : 'subscription';
    return list.map((a) => ({ ...a, isDefault: a.route === isDefault }));
  }

  private namedAccount(runtime: CliRuntimeId, route: CliRoute) {
    const account = this.namedAccounts(runtime).find((a) => a.route === route);
    if (!account) throw Error(removedAccount(runtime));
    return account;
  }

  /** The account name a conversation shows: only when there is a choice, or when its account is gone. */
  private shownAccount(runtime: CliRuntimeId, route: CliRoute) {
    if (!isPlanRoute(route)) return null;
    const accounts = this.namedAccounts(runtime);
    const account = accounts.find((a) => a.route === route);
    if (!account) return 'Removed account';
    return accounts.length > 1 ? account.name : null;
  }

  private routes(runtime: CliRuntimeId): CliRoute[] {
    return [...this.namedAccounts(runtime).map((a) => a.route), 'api-key'];
  }

  /** There is something to ask the CLI about: a sign-in of its own, a saved key, or an account still in Milo. */
  private checkable(runtime: CliRuntimeId, route: CliRoute) {
    return route === 'api-key' ? this.secrets.has(runtime) : this.namedAccounts(runtime).some((a) => a.route === route);
  }

  private uniqueName(runtime: CliRuntimeId, name: string, except?: CliRoute) {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!clean) throw Error('Give this account a name.');
    if (this.namedAccounts(runtime).some((a) => a.route !== except && a.name.toLowerCase() === clean.toLowerCase())) throw Error(`You already have a ${runtimeLabel[runtime]} account called “${clean}”.`);
    return clean;
  }

  private saveAccounts(runtime: CliRuntimeId, list: { route: CliRoute; name: string }[]) {
    this.repo.saveSetting(`cliRuntime.accounts/${runtime}`, list.map(({ route, name }) => ({ route, name })));
  }

  addAccount(runtime: CliRuntimeId, name: string) {
    if (!hasAccounts(runtime)) throw Error(`${runtimeLabel[runtime]} can use one account at a time.`);
    const added = this.namedAccounts(runtime).filter((a) => !a.main);
    if (added.length + 1 >= MAX_ACCOUNTS) throw Error(`Milo keeps up to ${MAX_ACCOUNTS} ${runtimeLabel[runtime]} accounts.`);
    this.saveAccounts(runtime, [...added, { route: `account-${randomUUID().slice(0, 8)}`, name: this.uniqueName(runtime, name) }]);
    this.publishAccount(runtime);
    return this.namedAccounts(runtime);
  }

  renameAccount(runtime: CliRuntimeId, route: CliRoute, name: string) {
    const account = this.namedAccount(runtime, route);
    const clean = this.uniqueName(runtime, name, route);
    if (account.main) this.repo.saveSetting(`cliRuntime.mainAccountName/${runtime}`, clean);
    else this.saveAccounts(runtime, this.namedAccounts(runtime).filter((a) => !a.main).map((a) => (a.route === route ? { ...a, name: clean } : a)));
    this.publishAccount(runtime, route);
    return this.namedAccounts(runtime);
  }

  setDefaultAccount(runtime: CliRuntimeId, route: CliRoute) {
    this.namedAccount(runtime, route);
    this.repo.saveSetting(`cliRuntime.defaultAccount/${runtime}`, route);
    return this.namedAccounts(runtime);
  }

  /**
   * Sign this account out, then delete its Milo-owned folder. Conversations stay; the ones that
   * used it say so and wait for the user to choose another account (never moved silently).
   */
  async removeAccount(runtime: CliRuntimeId, route: CliRoute, claudeLogout?: ClaudeLogout) {
    const account = this.namedAccount(runtime, route);
    const label = runtimeLabel[runtime];
    if (!isAccountRoute(route)) throw Error(`The main ${label} account belongs to ${label} on this computer. Sign out of it instead.`);
    const key = `${runtime}:${route}`;
    if (this.accountBusy.has(key)) throw Error('This account is busy. Try again in a moment.');
    this.setBusy(runtime, route, 'signing-out');
    try {
      await this.stopRoute(runtime, route, `Stopped because you removed the ${label} account “${account.name}”. The conversation is kept.`);
      // The CLI forgets the sign-in itself; when it cannot answer, deleting its folder removes it here.
      if (this.accounts.get(key)?.signedIn || this.lastSignedIn(runtime, route)) await this.signOut(runtime, route, claudeLogout).catch(() => {});
      if (runtime === 'codex') this.codexServers.get(route)?.close('This Codex account was removed.');
      await rm(this.accountHome(runtime, route), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {
        throw Error('Milo could not delete this account’s folder yet. Try removing it again in a moment.');
      });
      this.saveAccounts(runtime, this.namedAccounts(runtime).filter((a) => !a.main && a.route !== route));
      this.repo.saveSetting(`cliRuntime.lastSignedIn/${key}`, null);
      this.accounts.delete(key);
      this.dropModels(runtime, route);
    } finally {
      this.accountBusy.delete(key);
      if (this.namedAccounts(runtime).some((a) => a.route === route)) this.publishAccount(runtime, route);
      else this.deps.unpublish?.(runtime, route);
    }
    return this.namedAccounts(runtime);
  }

  /** The CLI's own sign-out for one account; answers with what its status interface says afterwards. */
  private async signOut(runtime: CliRuntimeId, route: CliRoute, claudeLogout?: ClaudeLogout): Promise<CliAccount> {
    if (runtime === 'codex') return (await this.codex(route)).logout();
    const detection = await this.detect(runtime);
    if (!detection.path) throw Error(detection.error);
    const credential = await this.credential(runtime, route);
    await claudeLogout?.(detection.path, credential);
    return (this.deps.claudeStatus || claudeAccount)(detection.path, credential);
  }

  /** Where an agent's program keeps the files of its sessions for one account. */
  sessionHome({ runtime, route }: { runtime: string; route: string }) {
    if (runtime === 'claude-code' && route !== 'subscription' && route !== 'api-key') return this.accountHome(runtime, route as CliRoute);
    return path.join(os.homedir(), runtime === 'cursor' ? '.cursor' : '.claude');
  }
  private accountHome(runtime: CliRuntimeId, route: CliRoute) {
    if (!isAccountRoute(route) || !hasAccounts(runtime)) throw Error('Unknown account.');
    return path.join(this.deps.dataRoot, `${runtime}-accounts`, route);
  }

  private stopRoute(runtime: CliRuntimeId, route: CliRoute, reason: string) {
    return Promise.all([...this.runs.values()].filter((run) => run.state.runtime === runtime && run.state.route === route && isLive(run.state.turn)).map((run) => this.stop(run.state.chatId, reason)));
  }

  private idleTimers = new Map<CliRoute, ReturnType<typeof setTimeout>>();

  /** Each account in use is a Codex process of its own, so one that has nothing to do is closed; the next message starts it again. */
  private closeWhenIdle(route: CliRoute) {
    if (!isAccountRoute(route)) return;
    clearTimeout(this.idleTimers.get(route));
    const timer = setTimeout(() => {
      this.idleTimers.delete(route);
      const used = this.accountBusy.has(`codex:${route}`)
        || [...this.preparations.values()].some((p) => p.runtime === 'codex' && p.route === route)
        || [...this.runs.values()].some((run) => run.state.runtime === 'codex' && run.state.route === route && (isLive(run.state.turn) || run.awaitingStopConfirmation));
      if (used) this.closeWhenIdle(route);
      else this.codexServers.get(route)?.close('Closed while idle.');
    }, this.deps.timing?.idleAccountMs ?? 10 * 60_000);
    timer.unref?.();
    this.idleTimers.set(route, timer);
  }

  accountStatuses(): AccountStatus[] {
    return (['codex', 'claude-code'] as CliRuntimeId[]).flatMap((r) => this.routes(r).map((route) => this.account(r, route)));
  }

  private publishAccount(runtime: CliRuntimeId, route?: CliRoute) {
    for (const r of route ? [route] : this.routes(runtime)) this.deps.publish?.(this.account(runtime, r));
  }

  private setBusy(runtime: CliRuntimeId, route: CliRoute, busy: AccountStatus['busy']) {
    if (busy) this.accountBusy.set(`${runtime}:${route}`, busy);
    else this.accountBusy.delete(`${runtime}:${route}`);
    this.publishAccount(runtime, route);
  }

  // ---------- installation, account and gate ----------

  async detect(runtime: CliRuntimeId) {
    const configured = this.repo.setting<string | null>(`cliRuntime.executable/${runtime}`, null);
    let detection = await detectCli(runtime, configured);
    // On a busy computer the program may miss its time once. Believing that would end everything it does now.
    if (detection.path && !detection.installed) detection = await detectCli(runtime, configured);
    const previous = this.detections.get(runtime);
    // A different executable or version invalidates processes and evidence from the old one.
    if (previous && (previous.path !== detection.path || previous.version !== detection.version)) this.reset(runtime);
    this.detections.set(runtime, detection);
    void this.tried(runtime).catch(() => {});
    if (!previous || previous.installed !== detection.installed || previous.version !== detection.version) this.publishAccount(runtime);
    return detection;
  }

  setExecutable(runtime: CliRuntimeId, file: string | null) {
    this.repo.saveSetting(`cliRuntime.executable/${runtime}`, file);
    this.reset(runtime);
    return this.detect(runtime);
  }

  private reset(runtime: CliRuntimeId) {
    for (const key of [...this.accounts.keys()]) if (key.startsWith(runtime)) this.accounts.delete(key);
    if (runtime === 'codex') {
      for (const server of this.codexServers.values()) server.close('Codex executable changed.');
      this.codexServers.clear();
    }
    if (runtime === 'cursor') {
      for (const acp of this.cursorServers.values()) acp.close('Cursor executable changed.');
      this.cursorServers.clear();
    }
    for (const key of [...this.listed.keys()]) if (key.startsWith(`${runtime}:`)) this.listed.delete(key);
    for (const key of [...this.modelLoads.keys()]) if (key.startsWith(`${runtime}:`)) this.modelLoads.delete(key);
  }

  gate(runtime: CliRuntimeId): CliGate {
    const detection = this.detections.get(runtime);
    const blocked = (reason: string): CliGate => ({ executionEnabled: false, reason, workEnabled: false, workReason: reason });
    if (!detection?.installed) return blocked(`${runtimeLabel[runtime]} is not installed.`);
    const work = WORK_BLOCKED[runtime];
    if (this.deps.executionOverride) return { executionEnabled: true, reason: '', workEnabled: !work, workReason: work || '' };
    const limits = this.versions.limits(runtime, detection.version);
    if (limits.chat) return blocked(limits.chat);
    if (limits.work && !work) return { executionEnabled: true, reason: '', workEnabled: false, workReason: limits.work };
    return { executionEnabled: true, reason: '', workEnabled: !work, workReason: work || '' };
  }

  async credential(runtime: CliRuntimeId, route: CliRoute): Promise<RouteCredential> {
    if (route === 'subscription') return { route };
    if (route !== 'api-key') {
      this.namedAccount(runtime, route);
      const home = this.accountHome(runtime, route);
      await mkdir(home, { recursive: true });
      return { route: route as AccountRoute, home };
    }
    const key = await this.secrets.get(runtime);
    if (!key) throw Error(`Add an API key for ${runtimeLabel[runtime]} first.`);
    if (runtime === 'codex') {
      const codexHome = path.join(this.deps.dataRoot, 'codex-api-key-profile');
      await mkdir(codexHome, { recursive: true });
      return { route, key, codexHome };
    }
    return { route, key };
  }

  /** Programs that are still starting. Whoever asks meanwhile waits for the same one: it must not be asked too early, or be started twice. */
  private opening = new Map<string, Promise<unknown>>();
  private open<T>(key: string, start: () => Promise<T>): Promise<T> {
    const now = this.opening.get(key) as Promise<T> | undefined;
    if (now) return now;
    const next = start().finally(() => this.opening.delete(key));
    this.opening.set(key, next);
    return next;
  }

  private codex(route: CliRoute) {
    this.closeWhenIdle(route);
    return this.open(`codex:${route}`, () => this.openCodex(route));
  }
  private async openCodex(route: CliRoute) {
    const existing = this.codexServers.get(route);
    if (existing && !existing.stopped) return existing;
    const detection = this.detections.get('codex') || (await this.detect('codex'));
    if (!detection.installed || !detection.path) throw Error(detection.error);
    const credential = await this.credential('codex', route);
    const make = this.deps.makeCodex || ((exe, cred, closed) => new CodexAppServer(exe, cred, closed));
    const server = make(detection.path, credential, (reason) => this.codexClosed(route, server, reason));
    this.codexServers.set(route, server);
    try {
      const account = await server.start();
      this.accounts.set(`codex:${route}`, account);
    } catch (e) {
      server.close(String((e as Error).message));
      throw e;
    }
    return server;
  }

  private cursor(route: CliRoute) {
    return this.open(`cursor:${route}`, () => this.openCursor(route));
  }
  private async openCursor(route: CliRoute) {
    const existing = this.cursorServers.get(route);
    if (existing && !existing.stopped) return existing;
    const detection = this.detections.get('cursor') || (await this.detect('cursor'));
    if (!detection.installed || !detection.launch) throw Error(detection.error || 'Cursor CLI is not installed.');
    const credential = await this.credential('cursor', route);
    const make = this.deps.makeCursor || ((launch, cred, closed) => new CursorAcp(launch, cred, closed));
    const acp = make(detection.launch, credential, (reason) => this.cursorClosed(route, acp, reason));
    this.cursorServers.set(route, acp);
    try {
      await acp.start();
    } catch (e) {
      acp.close(String((e as Error).message));
      throw e;
    }
    return acp;
  }

  private cursorClosed(route: CliRoute, acp: CursorAcp, reason: string) {
    if (this.cursorServers.get(route) === acp) this.cursorServers.delete(route);
    for (const run of this.runs.values())
      if (run.cursorTurn?.acp === acp) {
        run.cursorTurn = null;
        this.finish(run, { type: 'exit' }, issue('runtime', 'Cursor stopped unexpectedly', `${reason} Your conversation is saved; send again to continue.`));
      }
  }

  /** Cursor's documented status interface: `agent status --format json` and `agent about` (plan tier). */
  private async cursorAccount(launch: CursorLaunch, credential: RouteCredential): Promise<CliAccount> {
    const at = new Date().toISOString();
    try {
      const status = JSON.parse(await this.runCursor(launch, ['status', '--format', 'json'], credential));
      const about = await this.runCursor(launch, ['about', '--format', 'json'], credential).then((o) => JSON.parse(o)).catch(() => null);
      const signedIn = Boolean(status?.isAuthenticated);
      return {
        checked: true,
        checkedAt: at,
        signedIn,
        method: signedIn ? (credential.route === 'api-key' ? 'api_key' : 'cursor') : 'none',
        plan: signedIn && typeof about?.subscriptionTier === 'string' ? about.subscriptionTier : null,
        error: '',
        email: signedIn && typeof status?.userInfo?.email === 'string' ? status.userInfo.email : null,
      };
    } catch {
      return { checked: true, checkedAt: at, signedIn: false, method: 'unknown', plan: null, error: 'Cursor did not report its sign-in status.' };
    }
  }

  private runCursor(launch: CursorLaunch, args: string[], credential: RouteCredential): Promise<string> {
    if (this.deps.runCursor) return this.deps.runCursor(args, credential);
    return new Promise((resolve, reject) =>
      execFile(launch.file, [...launch.args, ...args], { env: cursorEnvironment(credential), shell: false, windowsHide: true, timeout: 30000, cwd: os.tmpdir(), maxBuffer: 256 * 1024 }, (error, stdout) =>
        error && !stdout ? reject(error) : resolve(String(stdout)),
      ),
    );
  }

  private codexClosed(route: CliRoute, server: CodexAppServer, reason: string) {
    if (this.codexServers.get(route) === server) this.codexServers.delete(route);
    for (const run of this.runs.values())
      if (run.codexTurn?.server === server) {
        run.codexTurn = null;
        this.denyAll(run);
        this.finish(run, { type: 'exit' }, issue('runtime', 'Codex stopped unexpectedly', `${reason} Your conversation is saved; send again to continue.`));
      }
  }

  /** Re-check the account through the CLI's documented interface (never credential files). */
  private statusFlights = new Map<string, Promise<unknown>>();

  /**
   * One status check per runtime and route at a time: a second caller waits for the same check
   * instead of starting another CLI process.
   */
  async status(runtime: CliRuntimeId, refresh = false, route: CliRoute = 'subscription') {
    const key = `${runtime}:${route}`;
    const flight = this.statusFlights.get(key) as ReturnType<CliRuntimeService['statusOnce']> | undefined;
    if (flight) {
      await flight.catch(() => {});
      if (!refresh || this.accounts.get(key)?.checked) return this.statusOnce(runtime, false, route);
    }
    const next = this.statusOnce(runtime, refresh, route);
    this.statusFlights.set(key, next);
    try {
      return await next;
    } finally {
      if (this.statusFlights.get(key) === next) this.statusFlights.delete(key);
    }
  }

  /** What one account offers, for the model picker. */
  async offer(runtime: CliRuntimeId, route: CliRoute): Promise<{ signedIn: boolean; error: string; models: CliModel[] }> {
    const { account } = await this.status(runtime, false, route);
    if (!account.signedIn) return { signedIn: false, error: account.error || 'Not signed in.', models: [] };
    return this.models(runtime, route).then((models) => ({ signedIn: true, error: '', models }), (e: Error) => ({ signedIn: true, error: e.message, models: [] }));
  }

  /** Last verified sign-in from an earlier app session: non-secret metadata only. */
  lastSignedIn(runtime: CliRuntimeId, route: CliRoute = 'subscription') {
    return this.repo.setting<{ method: string; plan: string | null; checkedAt: string } | null>(`cliRuntime.lastSignedIn/${runtime}:${route}`, null);
  }

  /**
   * After a restart: re-check, in the background, the runtimes that were signed in last time,
   * using each CLI's own status interface. Nothing is shown as signed in until it answers.
   */
  restoreConnections() {
    for (const runtime of ['claude-code', 'cursor', 'codex'] as CliRuntimeId[])
      for (const route of ['subscription', 'api-key'] as CliRoute[])
        if (this.lastSignedIn(runtime, route) && (route === 'subscription' || this.secrets.has(runtime)))
          void this.status(runtime, true, route).catch(() => {});
    for (const runtime of ['claude-code', 'codex'] as CliRuntimeId[])
      for (const { route, main } of this.namedAccounts(runtime))
        if (!main && this.lastSignedIn(runtime, route)) void this.status(runtime, true, route).catch(() => {});
  }

  private async statusOnce(runtime: CliRuntimeId, refresh = false, route: CliRoute = 'subscription') {
    const detection = refresh || !this.detections.get(runtime) ? await this.detect(runtime) : this.detections.get(runtime)!;
    let account = this.accounts.get(`${runtime}:${route}`) || unchecked();
    // The API-key route is checked only when a key is saved; without one there is nothing to ask.
    if (detection.installed && (refresh || !account.checked) && this.checkable(runtime, route)) {
      const busy = this.accountBusy.get(`${runtime}:${route}`);
      if (!busy) this.setBusy(runtime, route, 'checking');
      try {
        if (runtime === 'codex') {
          const server = await this.codex(route);
          account = await server.readAccount();
        } else if (runtime === 'cursor') {
          if (!detection.launch) throw Error(detection.error || 'Cursor CLI is not installed.');
          account = await this.cursorAccount(detection.launch, await this.credential(runtime, route));
        } else {
          account = await (this.deps.claudeStatus || claudeAccount)(detection.path!, await this.credential(runtime, route));
        }
      } catch (e) {
        account = { ...unchecked(), checked: true, checkedAt: new Date().toISOString(), error: (e as Error).message };
      }
      const before = this.accounts.get(`${runtime}:${route}`);
      // A different account or a sign-out invalidates that route's cached models.
      if (before?.checked && (before.signedIn !== account.signedIn || before.email !== account.email || before.method !== account.method)) this.dropModels(runtime, route);
      this.accounts.set(`${runtime}:${route}`, account);
      // Remember (non-secret) that this route was signed in, so the next start re-checks it by itself.
      if (account.signedIn) this.repo.saveSetting(`cliRuntime.lastSignedIn/${runtime}:${route}`, { method: account.method, plan: account.plan, checkedAt: account.checkedAt || new Date().toISOString() });
      else if (account.checked && !account.error) this.repo.saveSetting(`cliRuntime.lastSignedIn/${runtime}:${route}`, null);
      if (!busy) this.accountBusy.delete(`${runtime}:${route}`);
      this.publishAccount(runtime, route);
    }
    // Codex reports real plan limits; anything not reported stays unknown (empty).
    const rateLimits = runtime === 'claude-code' ? this.claudeLimitsOf(route) : runtime === 'codex' && account.signedIn && isPlanRoute(route) ? await this.codexServers.get(route)?.rateLimits().catch(() => []) || [] : [];
    // A version that Milo is trying for the first time: the answer says whether it may work.
    await Promise.race([this.tried(runtime), new Promise((r) => setTimeout(r, VERSION_WAIT_MS).unref())]);
    return { detection, account, keyPresent: this.secrets.has(runtime), gate: this.gate(runtime), rateLimits };
  }

  /** Plan limits Claude Code reported during its turns, per account; one whose reset has passed is dropped. */
  private claudeLimits = {
    // Kept over a restart: Claude Code says them only with an answer.
    all: () => this.repo.setting<Partial<Record<CliRoute, CliRateLimit[]>>>('cliRuntime.claudeLimits', {}),
    get: (route: CliRoute) => this.claudeLimits.all()[route] || [],
    set: (route: CliRoute, limit: CliRateLimit) => this.repo.saveSetting('cliRuntime.claudeLimits', { ...this.claudeLimits.all(), [route]: [...this.claudeLimits.get(route).filter((l) => l.label !== limit.label), limit] }),
    delete: (route: CliRoute) => this.repo.saveSetting('cliRuntime.claudeLimits', { ...this.claudeLimits.all(), [route]: [] }),
  };
  private claudeLimitsOf(route: CliRoute) {
    return this.claudeLimits.get(route).filter((l) => !l.resetsAt || Date.parse(l.resetsAt) > Date.now());
  }

  async models(runtime: CliRuntimeId, route: CliRoute): Promise<CliModel[]> {
    if (runtime === 'claude-code') return claudeModels(this.claudeVerified);
    const key = `${runtime}:${route}`;
    const cached = this.listed.get(key);
    if (cached) return cached;
    await this.loadModels(runtime, route);
    const load = this.modelLoads.get(key);
    if (load?.status === 'error') throw Error(load.error);
    return this.listed.get(key) || [];
  }

  /** Cursor lists models only inside a session: open one in a neutral folder, read it, let it go. */
  private async cursorModelList(route: CliRoute) {
    const acp = await this.cursor(route);
    const folder = path.join(this.deps.dataRoot, 'chat-only');
    await mkdir(folder, { recursive: true });
    const { sessionId, configOptions } = await acp.newSession(folder, { update: () => {}, permission: async () => null });
    acp.forget(sessionId);
    return cursorModels(configOptions, acp.images);
  }

  /** One model-list request per runtime and route at a time; the result (or the failure) is remembered. */
  private loadModels(runtime: CliRuntimeId, route: CliRoute) {
    const key = `${runtime}:${route}`;
    const existing = this.modelLoads.get(key);
    if (existing && existing.status !== 'error') return existing.promise;
    const entry = { status: 'loading' as 'loading' | 'ready' | 'error', error: '', promise: Promise.resolve() };
    entry.promise = (async () => {
      try {
        const models = runtime === 'cursor' ? await this.cursorModelList(route) : await (await this.codex(route)).models();
        if (this.modelLoads.get(key) !== entry) return;
        this.listed.set(key, models);
        entry.status = 'ready';
        this.prune(runtime, models);
      } catch (e) {
        if (this.modelLoads.get(key) !== entry) return;
        entry.status = 'error';
        entry.error = `${runtimeLabel[runtime]} did not return its model list: ${(e as Error).message}`;
      }
    })();
    this.modelLoads.set(key, entry);
    return entry.promise;
  }

  private dropModels(runtime: CliRuntimeId, route: CliRoute) {
    if (runtime === 'claude-code') return;
    this.listed.delete(`${runtime}:${route}`);
    this.modelLoads.delete(`${runtime}:${route}`);
    for (const run of this.runs.values()) if (run.state.runtime === runtime && run.state.route === route) run.state.models = [];
  }

  /** Reload a runtime's models now (Settings "Refresh models", the picker's Retry). */
  async refreshModels(runtime: CliRuntimeId, route: CliRoute = 'subscription') {
    if (runtime === 'claude-code') return { status: 'ready' as const, count: claudeModels().length, error: '' };
    this.dropModels(runtime, route);
    await this.loadModels(runtime, route);
    const load = this.modelLoads.get(`${runtime}:${route}`)!;
    return { status: load.status === 'error' ? ('error' as const) : ('ready' as const), count: this.listed.get(`${runtime}:${route}`)?.length || 0, error: load.error };
  }

  /** Cached lists only, for search across runtimes; nothing is started. */
  catalog() {
    const cached = (runtime: 'codex' | 'cursor') => this.routes(runtime).map((route) => this.listed.get(`${runtime}:${route}`)).find(Boolean);
    return [
      { runtime: 'codex' as const, models: cached('codex') || [], ready: Boolean(cached('codex')) },
      { runtime: 'claude-code' as const, models: claudeModels(this.claudeVerified), ready: Boolean(this.detections.get('claude-code')?.installed) },
      { runtime: 'cursor' as const, models: cached('cursor') || [], ready: Boolean(cached('cursor')) },
    ];
  }

  // ---------- favorites, recents and per-runtime defaults ----------

  favorites(runtime: CliRuntimeId) {
    return this.repo.setting<string[]>(`cliRuntime.favorites/${runtime}`, []);
  }

  recents(runtime: CliRuntimeId) {
    return this.repo.setting<{ id: string; at: string }[]>(`cliRuntime.recents/${runtime}`, []);
  }

  favorite(runtime: CliRuntimeId, model: string, on: boolean) {
    const list = this.favorites(runtime).filter((id) => id !== model);
    if (on) list.push(model);
    this.repo.saveSetting(`cliRuntime.favorites/${runtime}`, list.slice(-100));
    return list;
  }

  private remember(runtime: CliRuntimeId, model: string) {
    const list = [{ id: model, at: new Date().toISOString() }, ...this.recents(runtime).filter((r) => r.id !== model)].slice(0, 8);
    this.repo.saveSetting(`cliRuntime.recents/${runtime}`, list);
  }

  /** Drop favorites and recents the runtime no longer offers (only against a list it reported). */
  private prune(runtime: CliRuntimeId, models: CliModel[]) {
    if (!models.length) return;
    const offered = new Set(models.map((m) => m.id));
    const favorites = this.favorites(runtime);
    if (favorites.some((id) => !offered.has(id))) this.repo.saveSetting(`cliRuntime.favorites/${runtime}`, favorites.filter((id) => offered.has(id)));
    const recents = this.recents(runtime);
    if (recents.some((r) => !offered.has(r.id))) this.repo.saveSetting(`cliRuntime.recents/${runtime}`, recents.filter((r) => offered.has(r.id)));
  }

  private runtimeDefault(runtime: CliRuntimeId) {
    return this.repo.setting<{ model?: string; effort?: string }>(`cliRuntime.default/${runtime}`, {});
  }

  // ---------- account actions ----------

  /** Codex: its own ChatGPT browser sign-in. Claude Code signs in from a Work terminal tab. */
  async login(runtime: CliRuntimeId, route: CliRoute = 'subscription', linkOnly = false, byCode = false) {
    if (runtime !== 'codex') throw Error('Claude Code signs in inside its own terminal.');
    this.namedAccount('codex', route);
    // Codex waits for the browser on one fixed local address, so accounts sign in one after another.
    if (this.namedAccounts('codex').some((a) => this.accountBusy.get(`codex:${a.route}`) === 'signing-in')) throw Error('A Codex sign-in is already waiting in your browser. Finish or cancel it first.');
    this.setBusy('codex', route, 'signing-in');
    const signIn: NonNullable<typeof this.signIn> = (this.signIn = { route, cancelled: false });
    try {
      const server = await this.codex(route);
      if (signIn.cancelled) return await server.readAccount();
      const login: { url: string; loginId: string; done: Promise<{ ok: boolean; error: string }>; code?: string } = byCode ? await server.startCodeLogin() : await server.startChatgptLogin();
      signIn.cancel = () => void server.cancelLogin(login.loginId);
      signIn.link = login.url;
      signIn.code = login.code;
      if (signIn.cancelled) signIn.cancel();
      else if (!linkOnly && !byCode) await this.deps.openUrl(login.url);
      const timer = setTimeout(signIn.cancel, 10 * 60_000);
      const result = await login.done.finally(() => clearTimeout(timer));
      const account = await server.readAccount();
      this.accounts.set(`codex:${route}`, account);
      this.dropModels('codex', route);
      if (!result.ok && !account.signedIn && !signIn.cancelled) throw Error(result.error || 'Sign-in did not complete.');
      return account;
    } finally {
      if (this.signIn === signIn) this.signIn = null;
      this.setBusy('codex', route, null);
    }
  }

  /** The link of the sign-in that is waiting, or null while Codex prepares it. Held in memory only. */
  signInLink(route: CliRoute = 'subscription') {
    if (this.signIn?.route !== route || this.signIn.cancelled) throw Error('This sign-in is no longer waiting. Start it again.');
    return this.signIn.link || null;
  }

  /** The sign-in with a code that waits, for a phone. `begin` starts one; it goes on after this answer. */
  async codeLogin(route: CliRoute, begin: boolean) {
    if (begin) {
      let failed: Error | null = null;
      const going = this.login('codex', route, true, true).catch((e: Error) => void (failed = e));
      for (let i = 0; i < 100 && !failed && !this.signIn?.code; i++) await Promise.race([going, new Promise((r) => setTimeout(r, 200))]);
      if (failed) throw failed;
    }
    const s = this.signIn;
    return s?.route === route && !s.cancelled && s.link && s.code ? { url: s.link, code: s.code } : null;
  }

  /** Stop waiting for the browser, for example after its tab was closed. An account that did sign in stays signed in. */
  async cancelLogin(route: CliRoute = 'subscription') {
    this.namedAccount('codex', route);
    if (this.signIn?.route === route) {
      this.signIn.cancelled = true;
      this.signIn.cancel?.();
    }
    return this.accounts.get(`codex:${route}`) || unchecked();
  }

  /**
   * The CLI's official sign-out, then a fresh status read as proof. Only the subscription
   * route is touched: API keys stay. Conversations stay; running ones on this route stop
   * first, with a note saying why.
   */
  async logout(runtime: CliRuntimeId, claudeLogout?: ClaudeLogout, intent: 'sign-out' | 'change-account' = 'sign-out', route: CliRoute = 'subscription') {
    this.namedAccount(runtime, route);
    const key = `${runtime}:${route}`;
    if (this.accountBusy.get(key) === 'signing-out' || this.accountBusy.get(key) === 'changing-account') throw Error(`${runtimeLabel[runtime]} is already signing out.`);
    this.setBusy(runtime, route, intent === 'change-account' ? 'changing-account' : 'signing-out');
    try {
      const reason = `Stopped because you signed out of ${runtimeLabel[runtime]}. The conversation is kept.`;
      await this.stopRoute(runtime, route, reason);
      let account: CliAccount;
      if (runtime === 'cursor') {
        const detection = await this.detect(runtime);
        if (!detection.launch) throw Error(detection.error || 'Cursor CLI is not installed.');
        for (const acp of this.cursorServers.values()) acp.close('Signed out of Cursor.');
        this.cursorServers.clear();
        await this.runCursor(detection.launch, ['logout'], { route: 'subscription' });
        account = await this.cursorAccount(detection.launch, { route: 'subscription' });
      } else account = await this.signOut(runtime, route, claudeLogout);
      this.accounts.set(key, account);
      if (runtime === 'claude-code') this.claudeLimits.delete(route);
      this.dropModels(runtime, route);
      if (account.signedIn) throw Error(`${runtimeLabel[runtime]} still reports a sign-in. Nothing else was changed.`);
      return account;
    } finally {
      this.setBusy(runtime, route, null);
    }
  }

  async saveKey(runtime: CliRuntimeId, key: string) {
    await this.secrets.set(runtime, key.trim());
    this.accounts.delete(`${runtime}:api-key`);
    if (runtime === 'codex') this.codexServers.get('api-key')?.close('The API key changed.');
    if (runtime === 'cursor') this.cursorServers.get('api-key')?.close('The API key changed.');
    this.dropModels(runtime, 'api-key');
    this.publishAccount(runtime, 'api-key');
    return true;
  }

  async removeKey(runtime: CliRuntimeId) {
    await this.secrets.remove(runtime);
    this.accounts.delete(`${runtime}:api-key`);
    if (runtime === 'codex') this.codexServers.get('api-key')?.close('The API key was removed.');
    if (runtime === 'cursor') this.cursorServers.get('api-key')?.close('The API key was removed.');
    this.dropModels(runtime, 'api-key');
    this.publishAccount(runtime, 'api-key');
    return true;
  }

  // ---------- conversations ----------

  /**
   * The model, effort and route chosen for one runtime in one conversation. A conversation can use
   * several runtimes, so each keeps its own choice (a Codex model is never sent to Claude Code).
   * Choices saved before 0.9.1 (one per conversation) still apply to the runtime that made them.
   */
  private choice(chatId: string, runtime: CliRuntimeId) {
    const own = this.repo.setting<{ model?: string; effort?: string; route?: CliRoute } | null>(`cliRuntime.choice/${chatId}/${runtime}`, null);
    if (own) return own;
    const legacy = this.repo.setting<{ model?: string; effort?: string; route?: CliRoute }>(`cliRuntime.choice/${chatId}`, {});
    const legacyRuntime = this.repo.runtimeSessions(chatId)[0]?.runtime ?? this.repo.setting<string | null>(`chat.runtime/${chatId}`, null);
    return legacyRuntime === runtime ? legacy : {};
  }

  /** The account a conversation starts with: its main conversation's (Side Chat), else the one chosen for new conversations. */
  private startingRoute(runtime: CliRuntimeId, chatId: string): CliRoute {
    const parent = this.repo.setting<string | null>(`sidechat.parent/${chatId}`, null);
    const inherited = parent ? this.repo.runtimeSession(parent, runtime)?.route || this.choice(parent, runtime).route : undefined;
    return (hasAccounts(runtime) && inherited) || this.namedAccounts(runtime).find((a) => a.isDefault)!.route;
  }

  private run(runtime: CliRuntimeId, chatId: string): ChatRun {
    const existing = this.runs.get(`${chatId}:${runtime}`);
    if (existing) return existing;
    const row = this.repo.runtimeSession(chatId, runtime);
    const choice = this.choice(chatId, runtime);
    const route = row?.route || choice.route || this.startingRoute(runtime, chatId);
    // A conversation without its own choice starts with the runtime's default (your last choice).
    const fallback = row || choice.model ? {} : this.runtimeDefault(runtime);
    const run: ChatRun = {
      state: {
        runtime,
        chatId,
        detection: this.detections.get(runtime) || { installed: false, path: null, version: '', error: '', source: null, configuredPath: null },
        account: this.accounts.get(`${runtime}:${route}`) || unchecked(),
        route,
        accountName: this.shownAccount(runtime, route),
        keyPresent: this.secrets.has(runtime),
        models: [],
        model: row?.model ?? choice.model ?? fallback.model ?? null,
        effort: row?.effort ?? choice.effort ?? fallback.effort ?? null,
        mode: 'chat',
        gate: this.gate(runtime),
        modelsStatus: 'idle',
        modelsError: '',
        favorites: [],
        recents: [],
        modelUnavailable: false,
        accountChecking: false,
        lastSignedIn: null,
        answeredModels: [],
        nativeId: row?.nativeId || null,
        phase: 'idle',
        turn: 'idle',
        clock: idleClock(),
        notice: { kind: 'none' },
        text: '',
        activity: [],
        approvals: [],
        questions: [],
        usage: null,
        rateLimits: [],
        error: '',
        issue: null,
      },
      pending: new Map(),
      pluginStarted: new Map(),
      attachedFiles: new Set(),
      questions: new Map(),
      codexTurn: null,
      claudeTurn: null,
      cursorTurn: null,
      streamed: new Set(),
      newParagraph: false,
      abandoned: new Set(),
      stopTimer: null,
      stopReason: null,
    };
    this.runs.set(`${chatId}:${runtime}`, run);
    return run;
  }

  private mode(chatId: string): 'chat' | 'work' {
    // A side conversation (v0.10.4) is advisory: always the runtime's read-only Chat mode (it may read the
    // project; Codex's read-only sandbox, Claude Code's read-only tools and Cursor's declined permissions stop writes).
    if (this.repo.setting<string | null>(`sidechat.parent/${chatId}`, null)) return 'chat';
    return this.repo.setting<'chat' | 'work'>(`chat.mode/${chatId}`, 'chat');
  }

  async state(runtime: CliRuntimeId, chatId: string): Promise<CliRuntimeState> {
    this.repo.chat(chatId);
    const run = this.run(runtime, chatId);
    const s = run.state;
    s.detection = this.detections.get(runtime) || (await this.detect(runtime));
    // Until it is used or given an account of its own, a conversation follows the account for new conversations.
    if (hasAccounts(runtime) && s.turn === 'idle' && !this.preparations.has(chatId) && !this.repo.runtimeSession(chatId, runtime) && !this.choice(chatId, runtime).route)
      s.route = this.startingRoute(runtime, chatId);
    s.account = this.accounts.get(`${runtime}:${s.route}`) || (s.route !== 'api-key' && !this.checkable(runtime, s.route) ? { ...unchecked(), checked: true, error: removedAccount(runtime) } : unchecked());
    s.accountName = this.shownAccount(runtime, s.route);
    s.keyPresent = this.secrets.has(runtime);
    s.gate = this.gate(runtime);
    s.mode = this.mode(chatId);
    // Never ask to connect a runtime that may already be signed in: check its own status first.
    const accountKey = `${runtime}:${s.route}`;
    if (s.detection.installed && !s.account.checked && this.checkable(runtime, s.route) && !this.statusFlights.has(accountKey))
      void this.status(runtime, false, s.route).catch(() => {});
    s.accountChecking = this.statusFlights.has(accountKey) || this.accountBusy.get(accountKey) === 'checking';
    s.lastSignedIn = this.lastSignedIn(runtime, s.route);
    s.answeredModels = this.repo.setting<string[]>(`cliRuntime.answered/${runtime}`, []);
    if (runtime === 'claude-code') {
      s.models = claudeModels(this.claudeVerified);
      s.modelsStatus = s.detection.installed ? 'ready' : 'idle';
      s.modelsError = '';
    } else if (s.detection.installed && s.account.signedIn) {
      // Never block the conversation on model/list: report loading, then the list or the failure.
      const cached = this.listed.get(`${runtime}:${s.route}`);
      if (cached) {
        s.models = cached;
        s.modelsStatus = 'ready';
        s.modelsError = '';
      } else {
        const load = this.modelLoads.get(`${runtime}:${s.route}`);
        if (!load) void this.loadModels(runtime, s.route);
        s.modelsStatus = load?.status === 'error' ? 'error' : 'loading';
        s.modelsError = load?.status === 'error' ? load.error : '';
        s.models = [];
      }
    } else {
      s.models = [];
      s.modelsStatus = 'idle';
      s.modelsError = '';
    }
    s.favorites = this.favorites(runtime);
    s.recents = this.recents(runtime).map((r) => r.id);
    s.modelUnavailable = Boolean(s.model && s.modelsStatus === 'ready' && s.models.length && !s.models.some((m) => m.id === s.model));
    s.approvals = [...run.pending.values()].map(({ resolve: _r, ...a }) => a);
    s.questions = [...run.questions.values()].map(({ resolve: _r, ...q }) => q);
    s.notice = turnNotice(runtime, s.clock, Date.now(), run.pending.size > 0, this.deps.timing?.quietAfterMs);
    return { ...structuredClone(s), text: withoutMemory(s.text) };
  }

  async configure(runtime: CliRuntimeId, chatId: string, input: { model?: string; effort?: string; route?: CliRoute }) {
    const run = this.run(runtime, chatId);
    const busy = this.busy(chatId);
    if (busy) throw Error(busy);
    const row = this.repo.runtimeSession(chatId, runtime);
    // Another account of the same agent can take over: native sessions belong to one account, so it starts
    // a new one with the whole conversation. Changing how a conversation is billed needs a new chat.
    const moving = Boolean(input.route && row?.nativeId && input.route !== row.route);
    if (moving && !(hasAccounts(runtime) && isPlanRoute(input.route!) && isPlanRoute(row!.route)))
      throw Error('This conversation keeps its original sign-in route. Start a new chat to use another one.');
    const choice = { ...this.choice(chatId, runtime), ...input };
    const route = input.route || run.state.route;
    if (input.route) {
      // Fresh evidence for the chosen route before anything is shown as connected.
      const { account } = await this.status(runtime, true, route);
      if (!account.signedIn)
        throw Error(account.error || (this.shownAccount(runtime, route) ? `Sign in to the ${runtimeLabel[runtime]} account “${this.shownAccount(runtime, route)}” first.` : `${runtimeLabel[runtime]} is not signed in for this route.`));
    }
    const models = await this.models(runtime, route).catch(() => [] as CliModel[]);
    const block = this.busy(chatId);
    if (block) throw Error(block);
    if (input.model && models.length && !models.some((m) => m.id === input.model))
      throw Error('That model is not offered by this runtime.');
    // A different model starts at its own default thinking level, unless one is given with it.
    if (input.model && input.model !== run.state.model && input.effort === undefined) choice.effort = undefined;
    const model = models.find((m) => m.id === (choice.model ?? run.state.model));
    // A thinking level the model does not offer is dropped, never silently replaced.
    if (choice.effort && model && !model.efforts.includes(choice.effort)) choice.effort = undefined;
    this.repo.saveSetting(`cliRuntime.choice/${chatId}/${runtime}`, choice);
    if (moving) {
      this.repo.forgetRuntimeSessions(chatId, runtime);
      this.repo.saveSetting(`cliRuntime.movedAccount/${chatId}/${runtime}`, true);
      Object.assign(run.state, { nativeId: null, usage: null, rateLimits: [] });
    }
    run.state.route = route;
    run.state.model = choice.model ?? run.state.model;
    run.state.effort = choice.effort ?? null;
    run.state.models = models;
    if (input.model) this.remember(runtime, input.model);
    if (run.state.model) this.repo.saveSetting(`cliRuntime.default/${runtime}`, { model: run.state.model, ...(run.state.effort ? { effort: run.state.effort } : {}) });
    if (row && !moving) this.repo.saveRuntimeSession({ ...row, model: run.state.model, effort: run.state.effort });
    return this.state(runtime, chatId);
  }

  /**
   * Where this conversation's agent runs (v0.10.6): the conversation's own project folder, or an
   * isolated Milo-owned folder when it has none. The folder open in the shared tools is used only
   * when a conversation that never chose a project starts Work mode, and that choice is recorded
   * visibly in the conversation. The tools' workspace ID is attached only when it is the same folder.
   */
  private conversationRoot(chatId: string, workspaceId: string | undefined, mode: 'chat' | 'work', text = '') {
    const projects = this.deps.projects?.();
    if (!projects) return { ...this.root(workspaceId, mode), isolated: false };
    let project = projects.get(chatId);
    if (project.kind === 'none' && project.source === 'default' && mode === 'work' && workspaceId) {
      let open: string | null = null;
      try {
        open = this.workspace.root(workspaceId);
      } catch {
        /* nothing open in the tools */
      }
      if (open && !this.workspace.passing?.(open)) project = projects.set(chatId, { kind: 'path', path: open });
    }
    // Work that nobody gave a folder gets one of its own, where the user finds it. "No project" stays as it was chosen.
    if (project.kind === 'none' && project.source === 'default' && mode === 'work') project = projects.placeForWork?.(chatId, text) ?? project;
    const { root, isolated } = projects.root(chatId);
    // Before v0.10.6, conversations without a folder shared one neutral folder: keep their sessions there.
    const legacy = path.join(this.deps.dataRoot, 'chat-only');
    if (isolated && this.repo.runtimeSessions(chatId).some((r) => r.directory && same(r.directory, legacy))) return { root: legacy, workspaceId: null, isolated };
    const tools = this.workspace.snapshot();
    const open = tools.recent.find((w) => w.id === tools.activeId);
    return { root, workspaceId: !isolated && open && same(open.path, root) ? open.id : null, isolated };
  }

  private root(workspaceId: string | undefined, mode: 'chat' | 'work') {
    if (workspaceId) {
      try {
        return { root: this.workspace.root(workspaceId), workspaceId };
      } catch (e) {
        if (mode === 'work') throw e;
      }
    }
    if (mode === 'work') throw Error('Open a folder to work with this runtime. Work mode only edits inside an opened folder.');
    return { root: path.join(this.deps.dataRoot, 'chat-only'), workspaceId: null };
  }

  async send(
    runtime: CliRuntimeId,
    chatId: string,
    workspaceId: string | undefined,
    text: string,
    prepareAttachments?: (can: Abilities) => Promise<{ block: string; files: string[]; images: string[]; saved: (messageId: string) => void }>,
  ) {
    const run = this.run(runtime, chatId);
    const s = run.state;
    const busy = this.busy(chatId);
    if (busy) throw Error(busy);
    this.deps.guard?.(chatId, runtime);
    const mode = this.mode(chatId);
    const { route, model, effort } = s;
    const activeRuntime = () => this.repo.setting<string | null>(`chat.activeRuntime/${chatId}`, null) || this.repo.setting<string | null>(`chat.runtime/${chatId}`, null);
    const selectedRuntime = activeRuntime();
    const cancel = new AbortController();
    this.preparations.set(chatId, { runtime, route, cancel });
    const check = () => {
      cancel.signal.throwIfAborted();
      const accountAction = this.accountBusy.get(`${runtime}:${route}`);
      if (accountAction === 'signing-out' || accountAction === 'changing-account') throw Error('The account is changing. Nothing was sent.');
      if (this.mode(chatId) !== mode || s.route !== route || s.model !== model || s.effort !== effort || activeRuntime() !== selectedRuntime)
        throw Error('The conversation settings changed before submission. Nothing was sent.');
    };
    let attached: Awaited<ReturnType<NonNullable<typeof prepareAttachments>>> | undefined;
    let reminder: Awaited<ReturnType<HandoffService['remind']>> = null;
    try {
      await this.detect(runtime);
      await this.tried(runtime);
      check();
      s.gate = this.gate(runtime);
      if (!s.gate.executionEnabled) throw Error(s.gate.reason);
      if (mode === 'work' && !s.gate.workEnabled) throw Error(s.gate.workReason);
      if (isPlanRoute(route)) this.namedAccount(runtime, route);
      const { account } = await this.status(runtime, true, route);
      check();
      if (!account.signedIn && s.accountName) throw Error(account.error || `The ${runtimeLabel[runtime]} account “${s.accountName}” is not signed in. Sign in to it in Settings, or choose another account. Nothing was sent.`);
      if (!account.signedIn) throw Error(runtime === 'codex'
        ? 'Codex is not signed in. Choose Connect to sign in with ChatGPT or add an API key.'
        : `${runtimeLabel[runtime]} is not signed in. Choose Connect to sign in or add an API key.`);
      let sees = runtime === 'codex';
      if (model && runtime !== 'claude-code') {
        const offered = await this.models(runtime, route).catch(() => [] as CliModel[]);
        check();
        sees = offered.find((m) => m.id === model)?.images ?? sees;
        if (offered.length && !offered.some((m) => m.id === model))
          throw Error(`${runtimeLabel[runtime]} no longer offers ${model}. Choose another model in the picker. Nothing was sent.`);
      }
      // Cursor cannot open files outside of its folder, so it gets them with the message. Claude Code opens pictures itself.
      attached = await prepareAttachments?.({ reads: runtime !== 'cursor', sees: runtime === 'claude-code' || sees, shows: runtime !== 'claude-code' && sees });
      check();
      // Never a reason to lose the message: without a reminder it goes as it is, and Milo tries again next time.
      reminder = (await this.deps.remind?.(chatId, workspaceId, runtime, HandoffService.consume(this.repo, chatId, runtime), text).catch(() => null)) || null;
      check();
    } finally {
      if (this.preparations.get(chatId)?.cancel === cancel) this.preparations.delete(chatId);
    }
    // Resolve the project and claim Work in the same synchronous step as committing the turn.
    const block = this.busy(chatId);
    if (block) throw Error(block);
    const { root, workspaceId: usedWorkspace, isolated } = this.conversationRoot(chatId, workspaceId, mode, text);
    if (!usedWorkspace) mkdirSync(root, { recursive: true });
    const row = this.repo.runtimeSession(chatId, runtime);
    if (row?.directory && !same(row.directory, root))
      throw Error('This conversation’s agent session belongs to another folder. Choose that project again, or start a new conversation.');
    // One work-mode writer per folder: refuse before anything is saved or sent.
    const lease = mode === 'work' && !isolated && (usedWorkspace || this.deps.projects) && this.deps.leases ? ProjectIntelService.key(root) : null;
    if (lease) {
      const claim = this.deps.leases!.acquire(lease, chatId, runtime, { persist: false, workspaceId: usedWorkspace });
      if (!claim.ok) throw Error(claim.reason);
    }
    run.lease = lease;
    try {
      const saved = this.repo.addRuntimeMessage(chatId, 'user', text, { runtime });
      run.request = { messageId: saved.id, body: attached?.block ? `${text}\n\n${attached.block}` : text, workspaceId, images: attached?.images || [] };
      if (attached) attached.saved(saved.id);
      // Saved now (a new conversation was only a draft): the lease can be recorded as crash evidence.
      if (lease) this.deps.leases!.persist(lease);
    } catch (e) {
      if (lease) this.deps.leases!.release(lease, chatId);
      run.lease = null;
      throw e;
    }
    run.earlierActivity = [];
    run.claudeTasks = [];
    run.claudeTaskCreates = new Map();
    Object.assign(s, { phase: 'running', text: '', activity: [], error: '', issue: null, mode });
    const startedAt = Date.now();
    const queued = this.repo.setting<{ handoffId?: string } | null>(`chat.pendingContext/${chatId}/${runtime}`, null);
    run.metrics = { startedAt, usageAtStart: s.usage, firstEventAt: null, waiting: { permissionMs: 0, inputMs: 0 }, approvals: { asked: 0, approved: 0, declined: 0 }, questions: 0, handoffId: queued?.handoffId || null, workspaceId: usedWorkspace };
    this.signal(run, { type: 'start', at: startedAt });
    this.tell(run, 'started', `${runtimeLabel[runtime]} started`, text);
    this.deps.telemetry?.event({ executionId: null, chatId, workspaceId: usedWorkspace, actor: runtime, type: 'execution.started', detail: { mode, model: s.model || 'default' } });
    run.streamed.clear();
    run.newParagraph = false;
    // An approved handoff rides along with this message (the saved message stays the user's own words).
    const handoff = HandoffService.consume(this.repo, chatId, runtime);
    const context = [handoff, reminder?.text].filter(Boolean).join('\n\n');
    for (const f of [...(attached?.files || []), ...(reminder?.files || []), ...this.repo.setting<string[]>(`chat.readableFiles/${chatId}`, [])]) run.attachedFiles.add(path.resolve(f).toLowerCase());
    const body = run.request!.body;
    const sent = context ? withContext(context, body) : body;
    const dispatch: TurnDispatch = { submitted: false };
    run.dispatch = dispatch;
    try {
      run.carriesHandoff = Boolean(handoff);
      run.reminded = reminder?.delivered || null;
      if (runtime === 'codex') await this.sendCodex(run, dispatch, root, usedWorkspace, sent);
      else if (runtime === 'cursor') await this.sendCursor(run, dispatch, root, usedWorkspace, sent);
      else await this.sendClaude(run, dispatch, root, usedWorkspace, sent);
    } catch (e) {
      if (run.dispatch === dispatch) this.finish(run, { type: 'failed' }, issue('runtime', `${runtimeLabel[runtime]} could not start`, (e as Error).message));
    }
    return this.state(runtime, chatId);
  }

  private waiting = new Map<string, (result: TurnResult) => void>();

  /** Send one message and wait until the turn has ended. Throws when nothing was sent. */
  async sendAndWait(runtime: CliRuntimeId, chatId: string, text: string, pictures: string[] = []): Promise<TurnResult> {
    const key = `${chatId}:${runtime}`;
    if (this.waiting.has(key)) throw Error('This conversation is already working.');
    const ended = new Promise<TurnResult>((resolve) => this.waiting.set(key, resolve));
    try {
      // Claude Code opens pictures itself; the others get them with the message.
      await this.send(runtime, chatId, undefined, text, pictures.length ? async ({ sees, shows }) => ({ block: sees && !shows ? `Open and look at:\n${pictures.join('\n')}` : '', files: pictures, images: sees && shows ? pictures : [], saved: () => {} }) : undefined);
      return await ended;
    } finally {
      this.waiting.delete(key);
    }
  }

  /**
   * The agent's earlier session is gone (its own clean-up, a reinstall): a new one starts with the
   * whole conversation as Milo saved it, instead of with an agent that remembers nothing.
   */
  private async recovered(run: ChatRun, text: string, account?: string) {
    const s = run.state;
    const name = runtimeLabel[s.runtime];
    const request = run.request;
    const context = request && this.deps.recover ? await this.deps.recover(s.chatId, request.workspaceId, s.runtime, request.messageId).catch(() => null) : null;
    for (const f of context?.files || []) run.attachedFiles.add(path.resolve(f).toLowerCase());
    this.activity(run, {
      id: randomUUID(),
      kind: 'notice',
      title: account ? `${name} continues with “${account}”` : `Started a new ${name} session`,
      text: account ? (context ? `This account starts a new ${name} session, so Milo gave it this conversation’s saved history.` : `This account starts a new ${name} session.`) : context ? `${name} could not reopen its earlier session, so Milo gave the new one this conversation’s saved history.` : `${name} could not reopen the previous session. Milo’s saved history is unchanged.`,
    });
    return context ? withContext(context.text, request!.body) : text;
  }

  /** The user moved this conversation to another account: its first message there carries the whole conversation. */
  private async continued(run: ChatRun, text: string) {
    const { chatId, runtime, route } = run.state;
    const key = `cliRuntime.movedAccount/${chatId}/${runtime}`;
    if (!this.repo.setting(key, false)) return text;
    const next = await this.recovered(run, text, this.namedAccount(runtime, route).name);
    this.repo.saveSetting(key, false);
    return next;
  }

  private canPrepare(run: ChatRun, dispatch: TurnDispatch) {
    return run.dispatch === dispatch && run.state.turn === 'running';
  }

  private async sendCodex(run: ChatRun, dispatch: TurnDispatch, root: string, workspaceId: string | null, text: string) {
    const s = run.state;
    const server = await this.codex(s.route);
    await server.requireSandbox();
    if (!this.canPrepare(run, dispatch)) return;
    const row = this.repo.runtimeSession(s.chatId, s.runtime);
    const events = {
      notification: (method: string, params: any) => this.codexEvent(run, method, params),
      approval: async (request: { kind: 'command' | 'file' | 'tool'; params: any; paths: string[]; deletes?: boolean }): Promise<CodexApprovalDecision> => {
        if (request.kind === 'tool') {
          const server = String(request.params?.serverName || request.params?.server || '');
          const tool = String(request.params?.toolName || request.params?.tool || request.params?.message || 'a tool');
          const plugin = this.deps.plugins?.()?.pluginForServer(server);
          // A server Milo did not hand to this conversation is never approved.
          if (!plugin) return 'decline';
          // Approved with the plan: Milo's gate knows which tools, and refuses all others itself.
          if (this.unattended(run) && s.mode === 'work' && run.pluginTools?.get(server)) return run.state.turn === 'running' ? 'accept' : 'decline';
          return this.ask(run, { id: randomUUID(), kind: 'tool', title: `Use ${plugin.name}: ${tool}`, detail: `Codex wants to call a plugin tool. ${plugin.trust === 'custom' ? 'You added this server yourself.' : `Published by ${plugin.publisher}.`}`, paths: [], choices: ['accept', 'decline'] }) as Promise<CodexApprovalDecision>;
        }
        const { params } = request;
        // Extra access, or a command Codex wants to run outside its own sandbox.
        const beyond = Boolean(params.grantRoot || params.networkApprovalContext || params.additionalPermissions);
        if (!beyond && request.kind === 'command' && readsOnly(run.attachedFiles, String(params.command || ''), 'unknown') && run.state.turn === 'running') return 'accept';
        const verdict = await this.review(run, root, beyond
          ? { kind: 'other' }
          : request.kind === 'command'
            ? { kind: 'command', command: String(params.command || ''), shell: 'unknown', cwd: params.cwd ? String(params.cwd) : undefined }
            : { kind: 'edit', paths: request.paths, deletes: request.deletes }, Boolean(params.reason));
        if (!verdict.ask) return 'accept';
        return this.ask(run, {
          why: verdict.why,
          id: randomUUID(),
          kind: request.kind,
          title: request.kind === 'command' ? `Run: ${String(request.params.command || 'a command')}` : 'Edit files',
          detail: String(request.params.reason || (request.kind === 'command' ? `In ${request.params.cwd || root}` : '')),
          paths: request.paths,
          choices: ['accept', 'acceptForSession', 'decline'],
        }, request.kind === 'command' && params.command && !params.grantRoot && !params.additionalPermissions
          ? { text: String(params.command), shell: 'unknown', root, cwd: params.cwd ? String(params.cwd) : undefined }
          : undefined) as Promise<CodexApprovalDecision>;
      },
      question: async (params: any) => {
        const items = codexQuestionItems(params);
        if (!items) return null;
        return this.askQuestion(run, { id: randomUUID(), runtime: 'codex', nativeRequestId: String(params.itemId || ''), items, receivedAt: new Date().toISOString() });
      },
    };
    let threadId = row?.nativeId || null;
    const plugins = (await this.deps.plugins?.()?.forRuntime(s.chatId, 'codex', s.mode, root)) || null;
    if (!this.canPrepare(run, dispatch)) return;
    const pluginServers = plugins?.codex || {};
    run.pluginTools = new Map((plugins?.included || []).map((p) => [p.server, p.tools]));
    // Codex searches the web by itself, without asking. In a step of Milo mode that needs the user's yes.
    const web = this.unattended(run)?.web;
    // Milo cannot look at its searches. In a private project they stay with the service that has the conversation anyway.
    const search = web === undefined ? undefined : !web ? 'disabled' : web.secret ? 'cached' : 'live';
    const signature = JSON.stringify(Object.keys(pluginServers).sort().map((k) => [k, (pluginServers[k] as { enabled_tools?: string[] }).enabled_tools || null, (pluginServers[k] as { url?: string }).url || null]).concat(search ? [['web', search]] : []));
    // A changed plugin list reaches an open thread by reloading it with the new configuration.
    if (threadId && server.hasThread(threadId) && this.codexPlugins.get(threadId) !== signature) server.forget(threadId);
    if (threadId && !server.hasThread(threadId)) {
      try {
        await server.resumeThread(threadId, root, s.mode, s.model, events, pluginServers, search, this.shows(run));
      } catch {
        if (!this.canPrepare(run, dispatch)) return;
        // The provider no longer has the session: say so, keep history, start a new thread.
        text = await this.recovered(run, text);
        if (!this.canPrepare(run, dispatch)) return;
        threadId = null;
      }
    }
    if (!threadId) text = await this.continued(run, text);
    if (!this.canPrepare(run, dispatch)) return;
    if (!threadId) threadId = await server.startThread(root, s.mode, s.model, events, pluginServers, search, this.shows(run), this.repo.isIncognito(s.chatId));
    if (!this.canPrepare(run, dispatch)) return;
    this.codexPlugins.set(threadId, signature);
    this.pluginNotice(run, plugins?.included || []);
    s.nativeId = threadId;
    this.repo.saveRuntimeSession({ chatId: s.chatId, runtime: 'codex', route: s.route, nativeId: threadId, workspaceId, directory: root, model: s.model, effort: s.effort });
    dispatch.submitted = true;
    const turnId = await server.startTurn(threadId, text, s.mode, s.model, s.effort, run.request?.images);
    if (run.dispatch !== dispatch) return;
    run.codexTurn = { threadId, turnId, server };
    if (s.turn === 'stopping' || run.awaitingStopConfirmation)
      await server.interrupt(threadId, turnId).catch(() => this.stopUnconfirmed(run));
  }

  /** Add streamed words to the reply. What follows other work starts a new paragraph, so messages never run together. */
  private say(run: ChatRun, delta: string) {
    if (!delta) return;
    const s = run.state;
    const gap = run.newParagraph && s.text.trim() ? '\n\n' : '';
    run.newParagraph = false;
    s.text = (gap ? s.text.trimEnd() + gap + delta.trimStart() : s.text + delta).slice(-200_000);
  }

  private activity(run: ChatRun, item: CliActivity) {
    const list = run.state.activity;
    const i = list.findIndex((a) => a.id === item.id);
    if (i >= 0) {
      const prev = list[i];
      const startedAt = prev.startedAt ?? item.startedAt;
      list[i] = { ...prev, ...item, text: item.text || prev.text, ...(startedAt !== undefined ? { startedAt } : {}) };
    } else list.push(item);
    if (list.length > 200) (run.earlierActivity ||= []).push(...list.splice(0, list.length - 200));
  }

  /** Claude Code's tasks with their own numbers, from its last saved list in this conversation. */
  private lastTasks(chatId: string): PlanStep[] {
    const lists = this.repo.chat(chatId).messages
      .filter((m) => m.agentId === 'claude-code')
      .flatMap((m) => (Array.isArray(m.toolEvents) ? (m.toolEvents as { kind?: string; steps?: PlanStep[] }[]) : []).filter((t) => t?.kind === 'plan' && t.steps?.length));
    return (lists.at(-1)?.steps || []).filter((s) => s.id && !s.id.startsWith('task-'));
  }

  /** Record the runtime's plan/to-do list in place (id: 'plan'), keeping its original start time. */
  private setPlan(run: ChatRun, steps: PlanStep[]) {
    if (!steps.length) {
      run.state.activity = run.state.activity.filter((a) => a.id !== 'plan');
      return;
    }
    const existing = run.state.activity.find((a) => a.id === 'plan');
    this.activity(run, {
      id: 'plan',
      kind: 'plan',
      title: 'Plan',
      steps,
      text: formatPlanText(steps),
      startedAt: existing?.startedAt ?? run.state.clock.startedAt ?? Date.now(),
    });
  }

  /** Stop spinning items honestly when a turn ends (complete, stopped or failed). */
  private settleActivity(run: ChatRun, outcome: 'complete' | 'stopped' | 'failed', endedAt: number) {
    const settle = (list: CliActivity[]) => {
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.kind === 'plan' && item.steps) {
          list[i] = { ...item, steps: settlePlanSteps(item.steps, outcome), endedAt };
        } else if (item.status === 'running' || item.status === 'in_progress') {
          list[i] = { ...item, status: outcome === 'failed' ? 'failed' : outcome === 'stopped' ? 'stopped' : 'pending', endedAt };
        }
      }
    };
    if (run.earlierActivity) settle(run.earlierActivity);
    settle(run.state.activity);
    // Record the turn's exact finish time on the last action when there is no plan event,
    // so elapsed time survives restarts for no-plan replies too.
    if (!run.state.activity.some((a) => a.kind === 'plan') && run.state.activity.length) {
      const last = run.state.activity.length - 1;
      const startedAt = run.state.activity[0].startedAt ?? run.state.clock.startedAt ?? undefined;
      if (startedAt && !run.state.activity[0].startedAt) run.state.activity[0] = { ...run.state.activity[0], startedAt };
      if (!run.state.activity[last].endedAt) run.state.activity[last] = { ...run.state.activity[last], endedAt };
    }
  }

  private codexEvent(run: ChatRun, method: string, p: any) {
    const s = run.state;
    const completedTurnId = method === 'turn/completed' ? p?.turn?.id ?? p?.turnId : null;
    if (run.awaitingStopConfirmation && completedTurnId && completedTurnId === run.codexTurn?.turnId) {
      run.codexTurn = null;
      this.confirmLateStop(run);
      return;
    }
    if (!isLive(s.turn)) return; // The turn already ended: late output is ignored.
    const eventTurnId = completedTurnId || p?.turnId;
    if (eventTurnId && (run.abandoned.has(String(eventTurnId)) || (run.codexTurn && eventTurnId !== run.codexTurn.turnId))) return;
    this.signal(run, { type: 'event', at: Date.now() });
    switch (method) {
      case 'item/agentMessage/delta':
        // Each Codex message is its own item: a new one starts a new paragraph.
        if (!run.streamed.has(String(p.itemId))) run.newParagraph = true;
        run.streamed.add(String(p.itemId));
        this.say(run, String(p.delta || ''));
        break;
      case 'item/reasoning/summaryTextDelta': {
        const prev = s.activity.find((a) => a.id === `reasoning:${p.itemId}`);
        this.activity(run, { id: `reasoning:${p.itemId}`, kind: 'reasoning', title: 'Thinking', text: ((prev?.text || '') + String(p.delta || '')).slice(-20_000) });
        break;
      }
      case 'item/commandExecution/outputDelta': {
        const prev = s.activity.find((a) => a.id === String(p.itemId));
        if (prev) prev.text = (prev.text + String(p.delta || '')).slice(-40_000);
        break;
      }
      case 'item/started':
      case 'item/completed': {
        const item = p.item || {};
        if (item.type === 'agentMessage' && method === 'item/completed' && !run.streamed.has(String(item.id)) && item.text)
          s.text += (s.text ? '\n\n' : '') + String(item.text);
        if (item.type === 'commandExecution')
          this.activity(run, {
            id: String(item.id),
            kind: 'command',
            title: String(item.command || 'Command'),
            command: String(item.command || ''),
            ...(item.exitCode !== undefined ? { exitCode: typeof item.exitCode === 'number' ? item.exitCode : null } : {}),
            text: String(item.aggregatedOutput || '').slice(-40_000),
            status: String(item.status || ''),
          });
        if (item.type === 'fileChange')
          this.activity(run, {
            id: String(item.id),
            kind: 'file',
            title: (item.changes || []).map((c: any) => c.path).join(', ') || 'File changes',
            paths: (item.changes || []).map((c: any) => String(c.path || '')).filter(Boolean),
            text: '',
            status: String(item.status || ''),
            diff: (item.changes || []).map((c: any) => String(c.diff || '')).join('\n').slice(0, 200_000),
          });
        if (item.type === 'mcpToolCall') {
          // A plugin tool: attributed to the plugin, arguments redacted, the result only as Codex reports it.
          const plugin = this.deps.plugins?.()?.pluginForServer(String(item.server || ''));
          const done = method === 'item/completed';
          const failed = String(item.status || '') === 'failed' || Boolean(item.error);
          const result = item.result?.content ? (item.result.content as any[]).filter((c) => c?.type === 'text').map((c) => String(c.text)).join('\n') : item.error ? String(item.error.message || item.error) : '';
          this.activity(run, {
            id: String(item.id),
            kind: 'tool',
            title: `${plugin?.name || String(item.server || 'MCP')} · ${String(item.tool || '')}`,
            text: done ? redactPluginText(result).slice(0, 20000) : JSON.stringify(redactArgs(item.arguments || {})).slice(0, 2000),
            status: done ? (failed ? 'failed' : 'completed') : 'running',
            ...(plugin ? { plugin: { id: plugin.id, name: plugin.name, tool: String(item.tool || '') } } : {}),
          });
          if (plugin) {
            if (!done) run.pluginStarted.set(String(item.id), Date.now());
            const started = run.pluginStarted.get(String(item.id));
            this.deps.plugins?.()?.recordCall({ id: String(item.id), pluginId: plugin.id, tool: String(item.tool || ''), runtime: 'codex', chatId: s.chatId, at: new Date(started || Date.now()).toISOString(), durationMs: done && started ? Date.now() - started : null, status: done ? (failed ? 'error' : 'ok') : 'running', error: failed ? redactPluginText(result).slice(0, 300) : '' });
          }
        }
        if (item.type === 'webSearch')
          this.activity(run, { id: String(item.id), kind: 'tool', title: `Searched the web: ${String(item.query || '')}`, text: '', status: String(item.status || '') });
        // Images the runtime itself reports: an image it looked at, or one it generated and saved.
        if (item.type === 'imageView' && item.path)
          this.activity(run, { id: String(item.id), kind: 'image', title: 'Viewed an image', text: '', image: { path: String(item.path) }, status: 'completed' });
        if (item.type === 'imageGeneration' && method === 'item/completed')
          this.activity(run, {
            id: String(item.id),
            kind: 'image',
            title: item.savedPath ? 'Generated an image' : 'Image generation',
            text: item.failure ? String(item.failure) : String(item.revisedPrompt || ''),
            ...(item.savedPath ? { image: { path: String(item.savedPath) } } : {}),
            status: item.failure ? 'failed' : String(item.status || 'completed'),
          });
        if (item.type === 'plan' && item.text) {
          const parsed = parsePlanSteps(String(item.text));
          if (parsed?.length) this.setPlan(run, parsed);
        }
        if (item.type === 'contextCompaction' && method === 'item/completed') this.compacted(run, String(item.id));
        break;
      }
      case 'turn/plan/updated': {
        const steps = normalizePlanSteps(p.plan);
        if (steps) this.setPlan(run, steps);
        break;
      }
      case 'turn/diff/updated':
        this.activity(run, { id: 'turn-diff', kind: 'file', title: TURN_DIFF, text: '', diff: String(p.diff || '').slice(0, 400_000) });
        break;
      case 'thread/tokenUsage/updated': {
        const u = p.tokenUsage || {};
        s.usage = {
          inputTokens: u.last?.inputTokens ?? null,
          outputTokens: u.last?.outputTokens ?? null,
          totalTokens: u.total?.totalTokens ?? null,
          contextTokens: u.last?.inputTokens ?? null,
          contextWindow: u.modelContextWindow ?? null,
        };
        this.learnWindow(s.runtime, s.model, u.modelContextWindow);
        break;
      }
      case 'error':
        if (!p.willRetry) s.issue = classifyCodexError(p.error);
        else {
          const [, attempt, of] = String(p.error?.message || '').match(/(\d+)\s*\/\s*(\d+)/) || [];
          this.retrying(run, 'The connection to the service was lost.', Number(attempt) || 1, Number(of) || 0);
        }
        break;
      case 'turn/completed': {
        const turn = p.turn || {};
        run.codexTurn = null;
        this.denyAll(run);
        if (turn.status === 'failed') this.finish(run, { type: 'failed' }, classifyCodexError(turn.error));
        else this.finish(run, { type: turn.status === 'interrupted' ? 'interrupted' : 'completed' });
        break;
      }
    }
  }

  private async sendCursor(run: ChatRun, dispatch: TurnDispatch, root: string, workspaceId: string | null, text: string) {
    const s = run.state;
    const acp = await this.cursor(s.route);
    if (!this.canPrepare(run, dispatch)) return;
    const row = this.repo.runtimeSession(s.chatId, s.runtime);
    const events = { update: (u: any) => this.cursorUpdate(run, u), permission: (p: any) => this.cursorPermission(run, root, p) };
    let sessionId = row?.nativeId || null;
    const cursorPlugins = (await this.deps.plugins?.()?.forRuntime(s.chatId, 'cursor', s.mode, root))?.acp || [];
    if (!this.canPrepare(run, dispatch)) return;
    if (sessionId && !acp.hasSession(sessionId)) {
      try {
        await acp.loadSession(sessionId, root, events, cursorPlugins);
      } catch {
        if (!this.canPrepare(run, dispatch)) return;
        text = await this.recovered(run, text);
        if (!this.canPrepare(run, dispatch)) return;
        sessionId = null;
      }
    }
    if (!sessionId) sessionId = (await acp.newSession(root, events, cursorPlugins)).sessionId;
    if (!this.canPrepare(run, dispatch)) return;
    s.nativeId = sessionId;
    this.repo.saveRuntimeSession({ chatId: s.chatId, runtime: 'cursor', route: s.route, nativeId: sessionId, workspaceId, directory: root, model: s.model, effort: null });
    // Chat mode uses Cursor's own read-only Ask mode; Agent mode only where Work is enabled.
    await acp.setOption(sessionId, 'mode', s.mode === 'work' && s.gate.workEnabled ? 'agent' : 'ask');
    if (!this.canPrepare(run, dispatch)) return;
    if (s.model) await acp.setOption(sessionId, 'model', s.model);
    if (!this.canPrepare(run, dispatch)) return;
    const turn = { acp, sessionId, tools: 0 };
    run.cursorTurn = turn;
    const askMode = !(s.mode === 'work' && s.gate.workEnabled);
    // Cursor takes no instructions beside the message.
    const note = !askMode && this.shows(run) ? `\n\n[Milo note: ${planNote('your own list of to-dos')}]` : '';
    let retried = false;
    const attempt = (): Promise<string> =>
      acp.prompt(sessionId!, text + note, run.request?.images).then(async (reason) => {
        // Cursor reports a dropped connection to its own service as a "RetriableError" reply. In
        // read-only Ask mode, before any tool ran, one retry cannot repeat any action.
        const retriable = /RetriableError|read ECONNRESET/i.test(s.text) && s.text.trim().length < 400;
        if (!retried && askMode && retriable && turn.tools === 0 && reason !== 'cancelled' && run.cursorTurn === turn && s.turn === 'running') {
          retried = true;
          s.text = '';
          this.activity(run, { id: 'cursor-retry', kind: 'notice', title: 'Retried once', text: 'Cursor lost its connection to its service before answering; Milo asked again (read-only Ask mode).' });
          await new Promise((r) => setTimeout(r, 1500));
          if (run.cursorTurn === turn && s.turn === 'running') return attempt();
        }
        return reason;
      });
    dispatch.submitted = true;
    void attempt()
      .then((reason) => {
        if (run.cursorTurn !== turn) return;
        run.cursorTurn = null;
        if (this.confirmLateStop(run)) return;
        const problem = classifyCursorText(s.text, turn.tools);
        if (reason === 'cancelled') this.finish(run, { type: 'interrupted' });
        else if (problem) this.finish(run, { type: 'failed' }, problem);
        else if (reason === 'refusal') this.finish(run, { type: 'failed' }, issue('runtime', 'Cursor declined', s.text || 'Cursor declined this request.'));
        else this.finish(run, { type: 'completed' });
      })
      .catch((e: Error) => {
        if (run.cursorTurn !== turn) return;
        run.cursorTurn = null;
        this.finish(run, { type: 'failed' }, classifyCursorText(`Error: ${e.message}`, 0) || issue('runtime', 'Cursor error', e.message));
      });
  }

  /** Cursor's ACP session updates, mapped to Milo's activity. Only for the live turn. */
  private cursorUpdate(run: ChatRun, u: any) {
    const s = run.state;
    if (!isLive(s.turn) || !run.cursorTurn) return;
    this.signal(run, { type: 'event', at: Date.now() });
    switch (u?.sessionUpdate) {
      case 'agent_message_chunk':
        if (u.content?.type === 'text') this.say(run, String(u.content.text || ''));
        break;
      case 'agent_thought_chunk': {
        const prev = s.activity.find((a) => a.id === 'thinking');
        this.activity(run, { id: 'thinking', kind: 'reasoning', title: 'Thinking', text: ((prev?.text || '') + String(u.content?.text || '')).slice(-20_000) });
        break;
      }
      case 'tool_call':
      case 'tool_call_update': {
        const id = String(u.toolCallId || '');
        if (!id) break;
        if (u.sessionUpdate === 'tool_call') {
          run.cursorTurn.tools++;
          run.newParagraph = true;
        }
        const prev = s.activity.find((a) => a.id === id);
        const kind = u.kind || (prev?.kind === 'command' ? 'execute' : prev?.kind === 'file' ? 'edit' : '');
        const diff = (u.content || [])
          .filter((c: any) => c?.type === 'diff')
          .map((c: any) => `--- ${c.path}\n${String(c.newText || '')}`)
          .join('\n');
        const output = (u.content || []).filter((c: any) => c?.type === 'content' && c.content?.type === 'text').map((c: any) => String(c.content?.text || '')).join('\n');
        // Cursor cannot be tried without an account, so Milo watches: in Chat mode it must not change a file.
        if (s.mode === 'chat' && u.status === 'completed' && (/^(edit|delete|move)$/.test(kind) || diff)) {
          this.versions.broke('cursor', s.detection.version, 'it changed a file in Chat mode');
          void this.stop(s.chatId, 'Milo stopped Cursor: it changed a file, which it must not do in Chat mode. Look at the last step to see which one.');
        }
        const paths = [
          ...(u.content || []).filter((c: any) => c?.type === 'diff' && c.path).map((c: any) => String(c.path)),
          ...(u.locations || []).map((l: any) => String(l?.path || '')).filter(Boolean),
        ];
        this.activity(run, {
          id,
          kind: kind === 'execute' ? 'command' : kind === 'edit' || kind === 'delete' || kind === 'move' ? 'file' : 'tool',
          title: String(u.title || prev?.title || 'Tool').slice(0, 300),
          text: output.slice(-40_000),
          status: String(u.status || prev?.status || ''),
          ...(paths.length ? { paths: [...new Set(paths)] as string[] } : {}),
          ...(diff ? { diff: diff.slice(0, 200_000) } : {}),
        });
        break;
      }
      case 'plan': {
        const steps = normalizePlanSteps(u.entries);
        if (steps) this.setPlan(run, steps);
        break;
      }
    }
  }

  /** Cursor permission requests. Chat (Ask) mode declines everything; Work mode asks you. */
  private async cursorPermission(run: ChatRun, root: string, params: any): Promise<string | null> {
    const options: { optionId: string; kind: string }[] = params?.options || [];
    const reject = options.find((o) => o.kind === 'reject_once') || options.find((o) => /reject/.test(o.kind));
    if (run.state.turn !== 'running') return reject?.optionId || null;
    const call = params?.toolCall || {};
    const title = String(call.title || 'A Cursor tool').slice(0, 300);
    if (run.state.mode !== 'work' || !run.state.gate.workEnabled) {
      this.activity(run, { id: randomUUID(), kind: 'notice', title: `Declined in Chat mode: ${title}`, text: 'Chat mode is read-only.' });
      return reject?.optionId || null;
    }
    const paths = (call.locations || []).map((l: any) => String(l?.path || '')).filter(Boolean);
    const allowed = await Promise.all(paths.map((p: string) => acpResourceAllowed(root, path.resolve(root, p))));
    if (allowed.some((ok) => !ok)) return reject?.optionId || null;
    const allowOnce = options.find((o) => o.kind === 'allow_once');
    const verdict = await this.review(run, root, call.kind === 'edit' ? { kind: 'edit', paths } : call.kind === 'read' && paths.length ? { kind: 'read', paths } : { kind: 'other' });
    if (!verdict.ask && allowOnce) return allowOnce.optionId;
    const decision = await this.ask(run, { id: randomUUID(), kind: call.kind === 'execute' ? 'command' : call.kind === 'edit' ? 'file' : 'tool', title, detail: `Cursor in ${root}`, why: verdict.why, paths, choices: ['accept', 'decline'] });
    return decision === 'decline' ? reject?.optionId || null : allowOnce?.optionId || null;
  }

  private async sendClaude(run: ChatRun, dispatch: TurnDispatch, root: string, workspaceId: string | null, text: string, fresh = false) {
    const s = run.state;
    const detection = this.detections.get('claude-code')!;
    const row = this.repo.runtimeSession(s.chatId, s.runtime);
    if (!fresh && !row?.nativeId) text = await this.continued(run, text);
    if (!this.canPrepare(run, dispatch)) return;
    const sessionId = (!fresh && row?.nativeId) || randomUUID();
    const resume = !fresh && Boolean(row?.nativeId);
    const registered = await this.deps.approvals.register((request) => this.claudePermission(run, root, request), s.route === 'api-key' && this.shows(run));
    const { release } = registered;
    if (!this.canPrepare(run, dispatch)) { release(); return; }
    const [plugins, credential] = await Promise.all([
      this.deps.plugins?.()?.forRuntime(s.chatId, 'claude-code', s.mode, root),
      this.credential('claude-code', s.route),
    ]).catch((error) => { release(); throw error; });
    if (!this.canPrepare(run, dispatch)) { release(); return; }
    run.pluginTools = new Map((plugins?.included || []).map((p) => [p.server, p.tools]));
    const config = plugins?.included.length ? JSON.stringify({ mcpServers: { ...JSON.parse(registered.config).mcpServers, ...plugins.claude } }) : registered.config;
    this.pluginNotice(run, plugins?.included || []);
    s.nativeId = sessionId;
    this.repo.saveRuntimeSession({ chatId: s.chatId, runtime: 'claude-code', route: s.route, nativeId: sessionId, workspaceId, directory: root, model: s.model, effort: s.effort });
    const tools = new Map<string, string>();
    run.claudeKnownTasks = resume ? this.lastTasks(s.chatId) : [];
    const make = this.deps.makeClaudeTurn || ((...args) => new ClaudeTurn(...args));
    const turn = make(
      detection.path!,
      credential,
      { route: s.route, mode: s.mode, model: s.model, effort: s.effort, sessionId, resume, mcpConfig: config, pluginEnv: plugins?.claudeEnv, plan: this.shows(run) },
      root,
      (event: ClaudeEvent) => {
        if (run.claudeTurn !== turn || !isLive(s.turn)) return;
        this.signal(run, { type: 'event', at: Date.now() });
        switch (event.type) {
          case 'init':
            if (event.model && s.model) this.claudeVerified.add(s.model);
            break;
          case 'retry':
            this.retrying(run, event.status ? `The service answered with error ${event.status}.` : 'No answer from the service.', event.attempt, event.of);
            break;
          case 'text':
            this.say(run, event.delta);
            break;
          case 'thinking': {
            const prev = s.activity.find((a) => a.id === 'thinking');
            this.activity(run, { id: 'thinking', kind: 'reasoning', title: 'Thinking', text: ((prev?.text || '') + event.delta).slice(-20_000) });
            break;
          }
          case 'tool': {
            tools.set(event.id, event.name);
            run.newParagraph = true;
            const input = event.input as Record<string, any>;
            const file = typeof input.file_path === 'string' ? input.file_path : typeof input.notebook_path === 'string' ? input.notebook_path : '';
            const todos = event.name === 'TodoWrite' || event.name === CLAUDE_PLAN_TOOL ? normalizePlanSteps(input.todos) : null;
            if (todos) {
              // TodoWrite's own list, used as the plan only when it has valid entries.
              this.setPlan(run, todos);
              break;
            }
            if (event.name === 'TaskCreate' || event.name === 'TaskUpdate') {
              const current = run.claudeTasks || [];
              const updated = applyTaskToolUpdate(current, event.name, input, `task-${event.id}`, run.claudeKnownTasks);
              if (updated) {
                run.claudeTasks = updated.steps;
                if (updated.createdId) (run.claudeTaskCreates ||= new Map()).set(event.id, updated.createdId);
                this.setPlan(run, updated.steps);
              }
              break;
            }
            if (event.name === 'TaskList' || event.name === 'TaskGet' || event.name === 'TodoRead') break;
            const pluginCall = event.name.match(/^mcp__(milo-[a-z0-9-]+)__(.+)$/);
            if (pluginCall) {
              const plugin = this.deps.plugins?.()?.pluginForServer(pluginCall[1]);
              this.activity(run, { id: event.id, kind: 'tool', title: `${plugin?.name || pluginCall[1]} · ${pluginCall[2]}`, text: JSON.stringify(redactArgs(input)).slice(0, 2000), status: 'running', plugin: { id: plugin?.id || pluginCall[1], name: plugin?.name || pluginCall[1], tool: pluginCall[2] } });
              this.deps.plugins?.()?.recordCall({ id: event.id, pluginId: plugin?.id || pluginCall[1], tool: pluginCall[2], runtime: 'claude-code', chatId: s.chatId, at: new Date().toISOString(), durationMs: null, status: 'running', error: '' });
              run.pluginStarted.set(event.id, Date.now());
              break;
            }
            const kind = /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(event.name) ? 'file' : /^(Bash|PowerShell)$/.test(event.name) ? 'command' : 'tool';
            this.activity(run, {
              id: event.id,
              kind,
              title: `${event.name}: ${String(input.command || file || input.pattern || input.path || '').slice(0, 300)}`,
              ...(kind === 'command' ? { command: String(input.command || '') } : {}),
              ...(file ? { paths: [file] } : {}),
              text: '',
              status: 'running',
              ...(input.old_string !== undefined || input.content !== undefined
                ? { diff: `--- ${file}\n${input.old_string !== undefined ? `- ${input.old_string}\n+ ${input.new_string}` : String(input.content).slice(0, 100_000)}` }
                : {}),
            });
            break;
          }
          case 'limit': {
            // Without a reset time, a reached limit is believed for half an hour, then tried again.
            const until = event.limit.resetsAt || (event.limit.reached ? new Date(Date.now() + 30 * 60_000).toISOString() : null);
            this.claudeLimits.set(s.route, { ...event.limit, resetsAt: until, readAt: new Date().toISOString() });
            // Past the plan's limit Claude Code may go on as paid extra usage: never without the user.
            if (event.limit.reached && this.unattended(run)) void this.stop(s.chatId, 'Milo stopped this turn: the plan’s limit is reached.');
            break;
          }
          case 'compacted':
            this.compacted(run, randomUUID());
            break;
          case 'toolResult': {
            const tempTaskId = run.claudeTaskCreates?.get(event.id);
            if (tempTaskId) {
              run.claudeTaskCreates!.delete(event.id);
              if (!event.isError) {
                const rebound = rebindTaskId(run.claudeTasks || [], tempTaskId, event.text);
                if (rebound !== run.claudeTasks) {
                  run.claudeTasks = rebound;
                  this.setPlan(run, rebound);
                }
              }
              break;
            }
            if (/^(TodoWrite|TodoRead|TaskCreate|TaskUpdate|TaskList|TaskGet)$/.test(tools.get(event.id) || '') || tools.get(event.id) === CLAUDE_PLAN_TOOL) break;
            // A result updates its call; it never changes what kind of call it was.
            const prev = s.activity.find((a) => a.id === event.id);
            const viewedImage = prev && /^Read: /.test(prev.title) && /\.(png|jpe?g|gif|webp|bmp)$/i.test(prev.paths?.[0] || '') && !event.isError;
            if (viewedImage) this.activity(run, { id: event.id, kind: 'image', title: 'Viewed an image', text: '', image: { path: prev!.paths![0] }, status: 'completed' });
            else this.activity(run, { id: event.id, kind: prev?.kind || 'tool', title: prev?.title || tools.get(event.id) || 'Tool', text: prev?.plugin ? redactPluginText(event.text).slice(0, 20000) : event.text, status: event.isError ? 'failed' : 'completed', ...(prev?.plugin ? { plugin: prev.plugin } : {}) });
            if (prev?.plugin) {
              const started = run.pluginStarted.get(event.id);
              this.deps.plugins?.()?.recordCall({ id: event.id, pluginId: prev.plugin.id, tool: prev.plugin.tool, runtime: 'claude-code', chatId: s.chatId, at: new Date(started || Date.now()).toISOString(), durationMs: started ? Date.now() - started : null, status: event.isError ? 'error' : 'ok', error: event.isError ? redactPluginText(event.text).slice(0, 300) : '' });
            }
            break;
          }
          case 'result':
            s.usage = { inputTokens: event.usage.input, outputTokens: event.usage.output, totalTokens: null, contextTokens: event.usage.context, contextWindow: event.usage.contextWindow };
            this.learnWindow(s.runtime, s.model, event.usage.contextWindow);
            if (!event.ok) s.issue = classifyClaudeError(event.error, event.spent);
            else if (s.model) this.claudeVerified.add(s.model);
            break;
        }
      },
      (code, gotResult, why) => {
        release();
        if (run.claudeTurn !== turn) return;
        run.claudeTurn = null;
        if (this.confirmLateStop(run)) return;
        // Claude Code deletes old sessions by itself: go on in a new one, once, with the saved conversation.
        if (resume && s.turn === 'running' && !s.text && s.issue && /no conversation found/i.test(s.issue.message)) {
          s.issue = null;
          void this.recovered(run, text)
            .then((again) => (this.canPrepare(run, dispatch) ? this.sendClaude(run, dispatch, root, workspaceId, again, true) : undefined))
            .catch((e: Error) => run.dispatch === dispatch && this.finish(run, { type: 'failed' }, issue('runtime', 'Claude Code could not start', e.message)));
          return;
        }
        this.denyAll(run);
        // After Stop, the exit is the confirmation. Otherwise a missing result or a failure exit is an error.
        if (s.turn === 'stopping' || turn.stopped) this.finish(run, { type: 'exit' });
        else if (s.issue || !gotResult || code) this.finish(run, { type: 'failed' }, s.issue || classifyClaudeError(claudeExit(code, why)));
        else this.finish(run, { type: 'completed' });
      },
    );
    run.claudeTurn = turn;
    dispatch.submitted = true;
    turn.start(text);
  }

  /** Every Claude Code tool call that needs permission comes here; paths are checked first. */
  private async claudePermission(run: ChatRun, root: string, request: PermissionRequest) {
    const { toolName, input } = request;
    if (run.state.turn !== 'running') return { behavior: 'deny' as const, message: 'This run is no longer active.' };
    // A documented structured question: harmless in any mode, answered in Milo, never auto-answered.
    if (toolName === 'AskUserQuestion') {
      const items = claudeQuestionItems(input);
      if (!items) return { behavior: 'deny' as const, message: 'Milo could not read this question.' };
      const answers = await this.askQuestion(run, { id: randomUUID(), runtime: 'claude-code', nativeRequestId: request.toolUseId || '', items, receivedAt: new Date().toISOString() });
      return answers
        ? { behavior: 'allow' as const, updatedInput: claudeAnswerInput(input, items, answers) }
        : { behavior: 'deny' as const, message: this.unattended(run) ? 'The user is away (Milo Auto Mode). Make the most sensible assumption, go on, and state it in your report.' : 'The user dismissed the question in Milo.' };
    }
    // Out of scope for Milo: agents launching other agents.
    if (/^(Task|Agent)$/.test(toolName)) return { behavior: 'deny' as const, message: 'Milo does not allow subagents.' };
    // Plugin tools: only servers Milo handed to this turn; Chat mode allows only confirmed read-only tools.
    const pluginCall = toolName.match(/^mcp__(milo-[a-z0-9-]+)__(.+)$/);
    if (pluginCall) {
      const allowed = run.pluginTools?.get(pluginCall[1]);
      if (allowed === undefined) return { behavior: 'deny' as const, message: 'That plugin is not available in this conversation.' };
      // Approved with the plan. Milo's gate looks at every use itself.
      if (allowed && run.state.mode === 'work') return allowed.includes(pluginCall[2]) ? { behavior: 'allow' as const } : { behavior: 'deny' as const, message: 'The user did not approve this tool for this step.' };
      if (run.state.mode === 'chat') return allowed?.includes(pluginCall[2]) ? { behavior: 'allow' as const } : { behavior: 'deny' as const, message: 'Only plugin tools confirmed as read-only run in Chat mode and Side Chat.' };
      const plugin = this.deps.plugins?.()?.pluginForServer(pluginCall[1]);
      if (plugin?.disabledTools.includes(pluginCall[2])) return { behavior: 'deny' as const, message: 'You turned this tool off in Milo.' };
      if (onlyWaits(pluginCall[1], pluginCall[2])) return { behavior: 'allow' as const };
      const decision = await this.ask(run, { id: randomUUID(), kind: 'tool', title: `Use ${plugin?.name || pluginCall[1]}: ${pluginCall[2]}`, detail: `${JSON.stringify(redactArgs(input)).slice(0, 600)}`, paths: [], choices: ['accept', 'decline'] });
      return decision === 'decline' ? { behavior: 'deny' as const, message: this.declined(run) } : { behavior: 'allow' as const };
    }
    // Web research leaves this computer: asked every time, with the query or address shown.
    if (/^(WebSearch|WebFetch)$/.test(toolName)) {
      const target = String(input.query || input.url || '').slice(0, 300);
      const auto = this.unattended(run);
      if (auto?.web) {
        const foreign = toolName === 'WebFetch' && auto.onlySkill?.({ sites: sitesIn(input.url) });
        const refused = refusesWeb(String(input.query || input.url || ''), toolName === 'WebFetch', auto.web.secret) || (foreign && noPermission(foreign));
        if (!refused) return run.state.turn === 'running' ? { behavior: 'allow' as const } : { behavior: 'deny' as const, message: 'This run is no longer active.' };
        auto.refused(`${toolName}: ${target}`, refused);
        return { behavior: 'deny' as const, message: `Refused by Milo: ${refused}. Go on without it, or ask in another way.` };
      }
      const decision = await this.ask(run, { id: randomUUID(), kind: 'tool', title: toolName === 'WebSearch' ? `Search the web: ${target}` : `Fetch a web page: ${target}`, detail: 'Claude Code sends this to the internet. Nothing from your files is attached unless it is in the query.', paths: [], choices: ['accept', 'decline'] });
      return decision === 'decline' ? { behavior: 'deny' as const, message: this.declined(run) } : { behavior: 'allow' as const };
    }
    if (this.unattended(run)?.noTools) return { behavior: 'deny' as const, message: NO_TOOL };
    if (run.state.mode === 'chat' && !/^(Read|Grep|Glob)$/.test(toolName))
      return { behavior: 'deny' as const, message: 'Chat mode is read-only. Switch to Work mode to make changes.' };
    // Reading Milo's own copies (attached PDFs and images, the conversation record) is allowed in either mode.
    const readTarget = ['file_path', 'path'].map((k) => input[k]).find((v): v is string => typeof v === 'string' && v.length > 0);
    if (/^(Read|Grep)$/.test(toolName) && readTarget && isOwnCopy(run.attachedFiles, path.resolve(root, readTarget))) return { behavior: 'allow' as const };
    // Reading in Chat mode needs no approval, only the folder check.
    if (run.state.mode === 'chat') {
      if (readTarget && !(await acpResourceAllowed(root, path.resolve(root, readTarget)))) return { behavior: 'deny' as const, message: 'That path is outside this conversation’s folder.' };
      return { behavior: 'allow' as const };
    }
    const paths = ['file_path', 'notebook_path', 'path']
      .map((k) => input[k])
      .filter((v): v is string => typeof v === 'string' && v.length > 0)
      .map((p) => path.resolve(root, p));
    const allowed = await Promise.all(paths.map((p) => acpResourceAllowed(root, p)));
    if (allowed.some((ok) => !ok)) return { behavior: 'deny' as const, message: 'That path is outside the open folder.' };
    const command = typeof input.command === 'string' ? input.command : '';
    if (/^(Bash|PowerShell)$/.test(toolName) && !input.run_in_background && !input.dangerouslyDisableSandbox && readsOnly(run.attachedFiles, command, toolName === 'Bash' ? 'bash' : 'powershell')) return { behavior: 'allow' as const };
    const verdict = await this.review(run, root, claudeAction(toolName, input, paths));
    if (!verdict.ask) return { behavior: 'allow' as const };
    const decision = await this.ask(run, {
      why: verdict.why,
      id: randomUUID(),
      kind: command ? 'command' : /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(toolName) ? 'file' : 'tool',
      title: command ? `Run: ${command}` : `${toolName}${paths.length ? `: ${paths.join(', ')}` : ''}`,
      detail: command ? 'Claude Code runs it without a sandbox: approve only commands you trust.' : String(input.description || ''),
      paths,
      choices: ['accept', 'decline'],
    }, command && !input.run_in_background && !input.dangerouslyDisableSandbox ? { text: command, shell: toolName === 'Bash' ? 'bash' : 'powershell', root } : undefined);
    return decision === 'decline' ? { behavior: 'deny' as const, message: this.declined(run, verdict.why) } : { behavior: 'allow' as const };
  }

  /** Whether the user watches this agent and wants to see its whole plan. */
  private shows(run: ChatRun) {
    const auto = this.unattended(run);
    return !auto || Boolean(auto.plan);
  }
  private unattended(run: ChatRun) {
    return this.deps.unattended?.(run.state.chatId) || null;
  }

  /** What the agent is told when an action was not approved. */
  private declined(run: ChatRun, why = '') {
    return this.unattended(run)
      ? declinedInAuto(why)
      : 'The user declined this in Milo.';
  }

  private tell(run: ChatRun, kind: AgentNewsKind, title: string, text = '') {
    this.deps.turn?.({ chatId: run.state.chatId, runtime: run.state.runtime, kind, title, text });
  }
  /** The user answered: the agent goes on, unless it asks something else too, or the turn is over. */
  private goesOn(run: ChatRun) {
    if (run.state.turn === 'running' && !run.pending.size && !run.questions.size) this.tell(run, 'answered', `${runtimeLabel[run.state.runtime]} goes on`);
  }

  /** The approval level in Settings, read each time so a change applies at once. */
  private async review(run: ChatRun, root: string, action: AgentAction, unsandboxed = false) {
    // Starting Auto Mode is the user's word that ordinary work in this project may run without them.
    if (this.unattended(run)?.noTools) return { ask: true, why: NO_TOOL };
    const chosen = this.unattended(run) ? 'serious' : this.repo.preferences().approvalLevel || 'ask';
    // Outside the agent's own sandbox, only commands that just read may run by themselves.
    // An unattended Codex in Chat mode (the lead) has no file tools: it reads the project with commands,
    // in its read-only sandbox. Codex asks before those too, and here nobody is there to answer.
    const reads = Boolean(this.unattended(run)) && run.state.mode === 'chat' && action.kind === 'command' && !unsandboxed;
    const level = chosen === 'serious' && (unsandboxed || reads) ? 'commands' : chosen;
    const verdict = await reviewAction(level, root, action, this.unattended(run)?.onlySkill);
    // Settling the checks took a moment: never allow an action for a turn that was stopped meanwhile.
    if (run.state.turn !== 'running' || (run.state.mode !== 'work' && !reads)) return { ask: true, why: verdict.why };
    if (!verdict.ask) {
      this.signal(run, { type: 'event', at: Date.now() });
      this.deps.telemetry?.event({ executionId: null, chatId: run.state.chatId, workspaceId: run.metrics?.workspaceId ?? null, actor: run.state.runtime, type: 'permission.automatic', detail: { kind: action.kind, level } });
    }
    return verdict;
  }

  /** Wait for the user's decision. It never expires: only an answer, Stop or the end of the turn settles it. */
  private async ask(run: ChatRun, approval: CliApproval, command?: { text: string; shell: Shell; root: string; cwd?: string }): Promise<'accept' | 'acceptForSession' | 'decline'> {
    const auto = this.unattended(run);
    if (auto) {
      const install = command ? await mayInstall(auto, command.root, command.text, command.shell, command.cwd) : { yes: false, why: '' };
      if (run.state.turn !== 'running') return 'decline';
      this.signal(run, { type: 'event', at: Date.now() });
      if (install.yes) return 'accept';
      const why = install.why || approval.why || 'This tool always asks.';
      const files = approval.kind === 'file' ? approval.paths.map((p) => path.basename(p)).join(', ') : '';
      auto.refused(files ? `${approval.title}: ${files}` : approval.title, why);
      this.activity(run, { id: randomUUID(), kind: 'notice', title: `Not allowed without you: ${approval.title}`.slice(0, 300), text: why });
      return 'decline';
    }
    // Stopped while the request was being checked: nobody is left to answer it.
    if (run.state.turn !== 'running') return 'decline';
    this.signal(run, { type: 'event', at: Date.now() });
    if (run.metrics) run.metrics.approvals.asked++;
    const asked = Date.now();
    const metrics = run.metrics;
    this.deps.telemetry?.event({ executionId: null, chatId: run.state.chatId, workspaceId: metrics?.workspaceId ?? null, actor: run.state.runtime, type: 'permission.requested', detail: { kind: approval.kind } });
    return new Promise<'accept' | 'acceptForSession' | 'decline'>((resolve) => {
      const finish = (decision: 'accept' | 'acceptForSession' | 'decline') => {
        if (metrics && run.pending.has(approval.id)) metrics.waiting.permissionMs += Date.now() - asked;
        run.pending.delete(approval.id);
        resolve(decision);
        this.goesOn(run);
      };
      run.pending.set(approval.id, { ...approval, resolve: finish });
      this.tell(run, 'asks', `${runtimeLabel[run.state.runtime]} needs your approval`, approval.title);
    });
  }

  private denyAll(run: ChatRun) {
    for (const p of [...run.pending.values()]) p.resolve('decline');
    for (const q of [...run.questions.values()]) q.resolve(null);
  }

  /** Wait for the user's answer to a native question (or dismissal, or Stop; it never expires). Recorded in the conversation either way. */
  private askQuestion(run: ChatRun, question: AgentQuestion): Promise<QuestionAnswers | null> {
    // Milo never answers for the user: the agent hears that nobody is there, and goes on with an assumption.
    if (this.unattended(run)) {
      this.signal(run, { type: 'event', at: Date.now() });
      this.activity(run, { id: `question-${question.id}`, kind: 'question', title: 'Question not answered (Milo mode)', text: question.items.map((i) => i.question).join('\n'), status: 'dismissed' });
      return Promise.resolve(null);
    }
    this.signal(run, { type: 'event', at: Date.now() });
    if (run.metrics) run.metrics.questions++;
    const asked = Date.now();
    const metrics = run.metrics;
    this.deps.telemetry?.event({ executionId: null, chatId: run.state.chatId, workspaceId: metrics?.workspaceId ?? null, actor: run.state.runtime, type: 'input.requested', detail: { questions: question.items.length } });
    return new Promise<QuestionAnswers | null>((resolve) => {
      const finish = (answers: QuestionAnswers | null) => {
        if (!run.questions.delete(question.id)) return;
        if (metrics) metrics.waiting.inputMs += Date.now() - asked;
        this.activity(run, {
          id: `question-${question.id}`,
          kind: 'question',
          title: answers ? `Answered: ${question.items.map((i) => i.header || i.question).join(' · ')}`.slice(0, 200) : 'Question dismissed',
          text: answerSummary(question.items, answers),
          status: answers ? 'answered' : 'dismissed',
        });
        resolve(answers);
        this.goesOn(run);
      };
      run.questions.set(question.id, { ...question, resolve: finish });
      this.tell(run, 'asks', `${runtimeLabel[run.state.runtime]} has a question`, question.items.map((i) => i.question).join(' '));
    });
  }

  answer(runtime: CliRuntimeId, chatId: string, questionId: string, answers: QuestionAnswers | null) {
    const run = this.run(runtime, chatId);
    const pending = run.questions.get(questionId);
    if (!pending) throw Error('This question is no longer waiting for an answer.');
    if (answers) {
      const errors = validateAnswers(pending.items, answers);
      if (errors.length) throw Error(errors.join(' '));
    }
    pending.resolve(answers);
    this.signal(run, { type: 'event', at: Date.now() });
    return this.state(runtime, chatId);
  }

  approve(runtime: CliRuntimeId, chatId: string, approvalId: string, decision: 'accept' | 'acceptForSession' | 'decline') {
    const run = this.run(runtime, chatId);
    const pending = run.pending.get(approvalId);
    if (!pending) throw Error('This approval request has expired.');
    if (!pending.choices.includes(decision)) throw Error('That choice is not offered for this request.');
    if (run.metrics) run.metrics.approvals[decision === 'decline' ? 'declined' : 'approved']++;
    pending.resolve(decision);
    this.signal(run, { type: 'event', at: Date.now() });
    return this.state(runtime, chatId);
  }

  /** Request Stop. A second Stop while stopping does nothing (no duplicate interrupts). */
  /** The turn running in this conversation, whichever runtime handles it. */
  private liveRun(chatId: string) {
    for (const run of this.runs.values()) if (run.state.chatId === chatId && isLive(run.state.turn)) return run;
    return null;
  }

  async stop(chatId: string, reason: string | null = null) {
    const preparation = this.preparations.get(chatId);
    if (preparation) {
      this.preparations.delete(chatId);
      preparation.cancel.abort(Error('Cancelled before submission. Nothing was sent.'));
      return;
    }
    const run = this.liveRun(chatId);
    if (!run || run.state.turn !== 'running') return;
    run.stopReason = reason;
    this.signal(run, { type: 'stop', at: Date.now() });
    this.denyAll(run);
    if (run.dispatch && !run.dispatch.submitted) {
      this.finish(run, { type: 'exit' });
      return;
    }
    const codex = run.codexTurn;
    if (run.stopTimer) clearTimeout(run.stopTimer);
    run.stopTimer = setTimeout(() => this.stopUnconfirmed(run), this.deps.timing?.stopConfirmMs ?? STOP_CONFIRM_MS[run.state.runtime]);
    if (codex) {
      // A refused interrupt does not prove the turn ended.
      await codex.server.interrupt(codex.threadId, codex.turnId).catch(() => this.stopUnconfirmed(run));
    }
    run.claudeTurn?.stop();
    // Confirmed when Cursor's prompt ends with "cancelled"; otherwise the timer ends it.
    if (run.cursorTurn) run.cursorTurn.acp.cancel(run.cursorTurn.sessionId);
  }

  /** End the visible turn while retaining a Work lease until native termination is known. */
  private stopUnconfirmed(run: ChatRun) {
    if (run.state.turn !== 'stopping') return;
    if (run.lease) {
      run.awaitingStopConfirmation = true;
    } else {
      if (run.codexTurn) run.abandoned.add(run.codexTurn.turnId);
      run.codexTurn = null;
      run.claudeTurn = null;
      run.cursorTurn = null;
    }
    this.finish(run, { type: 'stop-timeout' });
  }

  private confirmLateStop(run: ChatRun) {
    if (!run.awaitingStopConfirmation) return false;
    run.awaitingStopConfirmation = false;
    run.dispatch = undefined;
    this.releaseLease(run);
    return true;
  }

  /** Evidence of an expired session: a run failed to authenticate while the status said signed in. */
  private markExpired(runtime: CliRuntimeId, route: CliRoute) {
    const key = `${runtime}:${route}`;
    const account = this.accounts.get(key);
    if (!account?.signedIn) return;
    this.accounts.set(key, { ...account, expired: true });
    this.publishAccount(runtime, route);
  }

  private signal(run: ChatRun, signal: TurnSignal) {
    if (signal.type === 'event' && run.metrics && run.metrics.firstEventAt === null) run.metrics.firstEventAt = signal.at;
    run.state.clock = nextTurn(run.state.clock, signal);
    run.state.turn = run.state.clock.phase;
  }

  /** The single place a turn ends. Ignores a second end, so nothing is saved twice. */
  private finish(run: ChatRun, signal: TurnSignal, problem?: ConnectionIssue) {
    if (this.closed) return;
    const s = run.state;
    const before = s.clock;
    const after = nextTurn(before, signal);
    if (after === before) return;
    s.clock = after;
    s.turn = after.phase;
    if (run.stopTimer) clearTimeout(run.stopTimer);
    run.stopTimer = null;
    this.denyAll(run);
    if (problem?.kind === 'authentication') this.markExpired(s.runtime, s.route);
    // The report for the project's memory is not part of the answer.
    const { text: answer, report } = splitMemory(s.text);
    s.text = answer;
    const endedAt = Date.now();
    if (after.phase === 'error') {
      this.settleActivity(run, 'failed', endedAt);
      let shown = problem || issue('runtime', `${runtimeLabel[s.runtime]} error`, `${runtimeLabel[s.runtime]} ended the turn without a result.`);
      if (tooLong(shown.message)) {
        const shorter = Boolean(run.carriesHandoff) && !s.text && HandoffService.shrink(this.repo, s.chatId, s.runtime);
        shown = issue('runtime', 'Too much for one message', shorter
          ? `The conversation was larger than ${runtimeLabel[s.runtime]} accepts at once. Milo prepared a shorter version, and ${runtimeLabel[s.runtime]} can still read the whole conversation from a file. Send your message again.`
          : `${runtimeLabel[s.runtime]} says this is longer than it can read at once (${shown.message.slice(0, 300)}). Choose a model with a larger window, or start a new chat.`);
      }
      s.phase = 'error';
      s.issue = shown;
      s.error = shown.message;
      // Keep any partial answer, and always say why the turn ended.
      const content = s.text ? `${s.text}\n\n_${shown.title}: ${shown.message}_` : shown.message;
      this.repo.addRuntimeMessage(s.chatId, 'assistant', content, { runtime: s.runtime, modelId: s.model, toolEvents: savedTools([...(run.earlierActivity || []), ...s.activity]), state: 'error' });
      // Only a turn the runtime actually worked on counts as seen; a refused turn keeps the
      // queued context for the next message and the sync marker where it was.
      const accepted = Boolean(s.nativeId && run.dispatch?.submitted && (s.text || s.activity.some((item) => item.kind !== 'notice')));
      if (accepted) this.accepted(run);
      this.endTurn(run, accepted ? 'error' : 'refused', shown.kind);
      return;
    }
    this.settleActivity(run, after.phase === 'stopped' ? 'stopped' : 'complete', endedAt);
    s.phase = 'ready';
    const note =
      after.phase === 'stopped' && run.stopReason
        ? `\n\n_${run.stopReason}_`
        : after.phase === 'stopped'
        ? after.unconfirmedStop
          ? run.awaitingStopConfirmation
            ? `\n\n_Stopped by you. ${runtimeLabel[s.runtime]} did not confirm it stopped. This project remains reserved until the runtime confirms it ended._`
            : `\n\n_Stopped by you. ${runtimeLabel[s.runtime]} did not confirm it stopped; Milo ignored any later output._`
          : '\n\n_Stopped by you._'
        : '';
    if (s.text || s.activity.length || note)
      this.repo.addRuntimeMessage(s.chatId, 'assistant', s.text + note, { runtime: s.runtime, modelId: s.model, toolEvents: savedTools([...(run.earlierActivity || []), ...s.activity]) });
    // A completed answer is evidence this model works here (the picker's "answered in Milo").
    if (after.phase !== 'stopped' && s.text) {
      const key = `cliRuntime.answered/${s.runtime}`;
      const model = s.model || 'default';
      const answered = this.repo.setting<string[]>(key, []);
      if (!answered.includes(model)) this.repo.saveSetting(key, [...answered, model].slice(-200));
    }
    if (after.phase === 'complete') this.accepted(run);
    if (after.phase === 'complete')
      try {
        this.deps.learn?.(s.chatId, s.runtime, report, s.mode === 'work' ? this.changedFiles(run) : []);
      } catch {}
    const interrupted = after.phase === 'stopped' && Boolean(run.stopReason?.startsWith('Interrupted:'));
    this.endTurn(run, interrupted ? 'interrupted' : after.phase === 'stopped' ? (after.unconfirmedStop ? 'stop-unconfirmed' : 'stopped') : 'complete', null);
  }

  /** One line that counts the program's own retries, instead of silence. */
  private retrying(run: ChatRun, why: string, attempt: number, of: number) {
    this.activity(run, { id: 'retry', kind: 'notice', title: `Trying again (${of ? `${attempt} of ${of}` : attempt}).`, text: `${why} ${runtimeLabel[run.state.runtime]} retries by itself; your message is not lost.` });
  }

  /** The message names a plugin that this turn does not have. What it has shows when the agent uses it. */
  private pluginNotice(run: ChatRun, included: { id: string }[]) {
    const service = this.deps.plugins?.();
    if (!service) return;
    const s = run.state;
    const asked = ` ${(run.request?.body || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
    const named = service.forChat(s.chatId, s.runtime, false).plugins.filter((p) => !included.some((i) => i.id === p.id) && asked.includes(` ${p.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `));
    if (named.length)
      this.activity(run, { id: 'plugins', kind: 'notice', title: `Without ${named.map((p) => p.name).join(' and ')}.`, text: `${runtimeLabel[s.runtime]} cannot use ${named.length > 1 ? 'them' : 'it'} in this message. ${[...new Set(named.map((p) => p.reason || (p.on ? (s.mode === 'chat' ? 'Chat mode has only tools that read. Work mode has them all.' : '') : 'Switched off for this conversation.')).filter(Boolean))].join(' ')}`.trim() });
  }

  private releaseLease(run: ChatRun) {
    if (run.lease) this.deps.leases?.release(run.lease, run.state.chatId);
    run.lease = null;
  }

  private changedFiles(run: ChatRun) {
    return [...new Set([...(run.earlierActivity || []), ...run.state.activity].filter((a) => a.kind === 'file' && !/fail|declin/i.test(a.status || '')).flatMap((a) => a.paths || []))];
  }

  /** Telemetry and the workspace lease at the single end of a turn. Telemetry never breaks a turn. */
  private endTurn(run: ChatRun, outcome: ExecutionOutcome, errorKind: string | null) {
    const s = run.state;
    const m = run.metrics;
    run.metrics = undefined;
    const waiting = this.waiting.get(`${s.chatId}:${s.runtime}`);
    // After the lease below is free again, so the next turn can start at once.
    if (waiting)
      queueMicrotask(() =>
        waiting({
          outcome: outcome === 'complete' ? 'complete' : outcome === 'error' || outcome === 'refused' ? 'error' : 'stopped',
          text: s.text,
          issue: s.issue,
          usage: s.usage,
          files: this.changedFiles(run),
        }),
      );
    if (!run.awaitingStopConfirmation) {
      run.dispatch = undefined;
      this.releaseLease(run);
    }
    const name = runtimeLabel[s.runtime];
    // After everything of this turn is saved and its folder is free, so a waiting message can go at once.
    setImmediate(() => {
      if (this.closed) return;
      if (outcome === 'complete') this.tell(run, 'finished', `${name} is done`, s.text);
      else if (outcome === 'error' || outcome === 'refused') this.tell(run, 'failed', `${name} stopped with a problem`, s.issue?.message || s.error);
      else this.tell(run, 'stopped', `${name} stopped`);
    });
    if (!m || !this.deps.telemetry) return;
    try {
      this.deps.telemetry.record({
        chatId: s.chatId,
        workspaceId: m.workspaceId,
        runtime: s.runtime,
        model: s.model,
        effort: s.effort,
        mode: s.mode,
        route: s.route,
        startedAt: m.startedAt,
        endedAt: Date.now(),
        firstEventAt: m.firstEventAt,
        outcome,
        errorKind,
        activity: s.activity,
        approvals: m.approvals,
        questions: m.questions,
        waiting: m.waiting,
        usage: s.usage && s.usage !== m.usageAtStart ? { inputTokens: s.usage.inputTokens, outputTokens: s.usage.outputTokens, contextWindow: s.usage.contextWindow } : null,
        handoffId: outcome === 'refused' ? null : m.handoffId && run.carriesHandoff === false ? m.handoffId : null,
      });
    } catch {}
  }

  /** The agent summarised the older part of its own session: say so, and remind it of what is binding with the next message. */
  private compacted(run: ChatRun, id: string) {
    const name = runtimeLabel[run.state.runtime];
    HandoffService.compacted(this.repo, run.state.chatId, run.state.runtime);
    this.activity(run, { id, kind: 'notice', title: `${name} compacted its context`, text: `${name} summarised the older part of its session. Milo repeats your instructions and decisions to it with your next message.`, status: 'completed' });
  }

  /** The runtime accepted this turn: its session has now seen the conversation up to here. */
  private accepted(run: ChatRun) {
    const s = run.state;
    if (run.carriesHandoff) HandoffService.delivered(this.repo, s.chatId, s.runtime);
    run.carriesHandoff = false;
    run.reminded?.();
    run.reminded = null;
    this.repo.markRuntimeSynced(s.chatId, s.runtime);
  }

  /** Remember the context window a runtime reported for a model (non-secret metadata). */
  private learnWindow(runtime: CliRuntimeId, model: string | null, tokens: unknown) {
    if (typeof tokens !== 'number' || !Number.isFinite(tokens) || tokens < 1000) return;
    const key = `cliRuntime.window/${runtime}/${model || 'default'}`;
    if (this.repo.setting<number | null>(key, null) !== tokens) this.repo.saveSetting(key, Math.floor(tokens));
  }

  /**
   * The destination model's context window for a handoff budget: what the runtime itself last
   * reported for the model this conversation uses with it, or null when it never reported one.
   */
  contextWindow(chatId: string, runtime: CliRuntimeId): { tokens: number; model: string; source: string } | null {
    const model = this.choice(chatId, runtime).model || 'default';
    const tokens = this.repo.setting<number | null>(`cliRuntime.window/${runtime}/${model}`, null);
    return tokens ? { tokens, model, source: `reported by ${runtimeLabel[runtime]} for ${model === 'default' ? 'its default model' : model}` } : null;
  }

  /**
   * Turns that are running or waiting on the user, and recent ends, for the Workspace Hub: only what
   * the runtime reported (no progress is invented).
   */
  activeRuns() {
    const out: { chatId: string; runtime: CliRuntimeId; model: string | null; effort: string | null; mode: 'chat' | 'work'; turn: string; startedAt: number | null; current: string | null; approvals: number; questions: number; issue: string | null; running: boolean }[] = [];
    for (const run of this.runs.values()) {
      const s = run.state;
      const last = [...s.activity].reverse().find((a) => a.kind === 'command' || a.kind === 'file' || a.kind === 'tool');
      if (!isLive(s.turn) && !run.pending.size && !run.questions.size && s.turn !== 'error') continue;
      out.push({
        chatId: s.chatId,
        runtime: s.runtime,
        model: s.model,
        effort: s.effort,
        mode: this.mode(s.chatId),
        turn: s.turn,
        startedAt: s.clock.startedAt,
        current: last ? `${last.kind === 'command' ? 'Running' : last.kind === 'file' ? 'Editing' : 'Using'} ${(last.command || last.title).slice(0, 120)}${last.status ? ` (${last.status})` : ''}` : s.text ? 'Writing a reply' : null,
        approvals: run.pending.size,
        questions: run.questions.size,
        issue: s.turn === 'error' ? s.issue?.message || s.error || 'The turn failed.' : null,
        running: isLive(s.turn),
      });
    }
    return out;
  }

  /** The unfinished reply in this conversation, for its Side Chat, Team cards and Milo mode. */
  /** Why the last turn failed, and which sign-in this conversation uses. */
  last(runtime: CliRuntimeId, chatId: string) {
    const { issue, route } = this.run(runtime, chatId).state;
    return { issue, route };
  }
  live(chatId: string) {
    const run = this.liveRun(chatId);
    if (!run) return null;
    const s = run.state;
    const step = [...s.activity].reverse().find((a) => a.kind === 'command' || a.kind === 'file' || a.kind === 'tool');
    const waiting = run.pending.size ? 'It is waiting for the user to approve a step.' : run.questions.size ? 'It is waiting for the user to answer a question.' : null;
    const taskList = deriveTaskList([...(run.earlierActivity || []), ...s.activity], { live: true, startedAt: s.clock.startedAt });
    return {
      runtime: s.runtime as string,
      text: withoutMemory(s.text),
      doing: waiting || (step ? `Its latest step: ${(step.command || step.title).slice(0, 300)}${step.status ? ` [${step.status}]` : ''}` : null),
      ...(taskList ? { tasks: taskList.steps, taskSource: taskList.source, taskStartedAt: taskList.startedAt } : {}),
    };
  }

  /** Why this conversation cannot switch runtime right now, or null. */
  busy(chatId: string) {
    const preparation = this.preparations.get(chatId);
    if (preparation) return `${runtimeLabel[preparation.runtime]} is preparing this message. Let it finish, or stop it first.`;
    const run = this.liveRun(chatId);
    if (run) return `${runtimeLabel[run.state.runtime]} is still working on this conversation. Let it finish, or stop it, then switch.`;
    const pending = [...this.runs.values()].find((candidate) => candidate.state.chatId === chatId && candidate.awaitingStopConfirmation);
    return pending ? `${runtimeLabel[pending.state.runtime]} has not confirmed it stopped. Milo is holding the project until the runtime ends.` : null;
  }

  private closed = false;

  close() {
    for (const id of this.preparations.keys()) void this.stop(id);
    // A turn still running when Milo closes is saved as interrupted, with its partial output,
    // so after a restart the conversation says exactly where it stopped.
    for (const run of this.runs.values())
      if (isLive(run.state.turn)) {
        run.stopReason = 'Interrupted: Milo was closed while this turn was running. Check the project state before continuing.';
        if (run.state.turn === 'running') this.signal(run, { type: 'stop', at: Date.now() });
        this.finish(run, { type: 'stop-timeout' });
      }
    for (const run of this.runs.values()) void this.stop(run.state.chatId);
    // No runtime process outlives Milo (Codex and Cursor servers close below).
    for (const run of this.runs.values()) run.claudeTurn?.stop();
    // Shutting down: no turn ends (or saves) after this, and no stop timer outlives the service.
    this.closed = true;
    for (const timer of this.idleTimers.values()) clearTimeout(timer);
    this.idleTimers.clear();
    for (const run of this.runs.values()) if (run.stopTimer) clearTimeout(run.stopTimer);
    for (const server of this.codexServers.values()) server.close('Milo is closing.');
    this.codexServers.clear();
    for (const acp of this.cursorServers.values()) acp.close('Milo is closing.');
    this.cursorServers.clear();
  }
}
