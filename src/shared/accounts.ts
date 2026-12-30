import type { AntigravitySetupState } from './antigravity';
import { isPlanRoute, type CliAccount, type CliDetection, type CliRoute, type CliRuntimeId } from './runtimes';

/** Runtimes whose account Milo shows. OpenCode keeps its own per-provider sign-in. */
export type AccountRuntime = 'antigravity' | CliRuntimeId;
export const ACCOUNT_RUNTIMES: readonly AccountRuntime[] = ['antigravity', 'codex', 'claude-code', 'cursor'];
export const accountRuntimeLabel: Record<AccountRuntime, string> = { antigravity: 'Antigravity', codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor' };

/**
 * Evidence-based account states. Nothing is assumed: "signed-in" needs the CLI's own status
 * interface (or, for Antigravity, its sign-in completing) during this app session.
 */
export type AccountState = 'unchecked' | 'checking' | 'signed-in' | 'signed-out' | 'expired' | 'error';

export type AccountStatus = {
  runtime: AccountRuntime;
  route: CliRoute;
  /** The name the user gave this account; null for everything else. */
  name?: string | null;
  state: AccountState;
  installed: boolean;
  version: string;
  /** e.g. "ChatGPT Plus", "Claude Pro", "OpenAI API key". */
  accountType: string | null;
  /** Shown only when the CLI's official status interface reports it. */
  email: string | null;
  checkedAt: string | null;
  error: string;
  keyPresent: boolean;
  /** Why Milo cannot run this runtime right now even when signed in (e.g. an unverified version); empty when it can. */
  runtimeBlocked: string;
  /** An account action in progress, so every view disables the same buttons. */
  busy: null | 'checking' | 'signing-in' | 'signing-out' | 'changing-account';
};

export type AccountSnapshot = { revision: number; accounts: AccountStatus[] };

export interface AccountOperations {
  /** Current account evidence for every runtime; `refresh` re-asks that runtime's official status interface. */
  'accounts.status': { input: { refresh?: AccountRuntime; route?: CliRoute } | undefined; output: AccountSnapshot };
}

export const accountKey = (runtime: AccountRuntime, route: CliRoute) => `${runtime}:${route}`;

const title = (s: string) => s.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** The account type as the CLI reported it, in plain words. Unknown methods are shown as reported. */
export function accountType(runtime: CliRuntimeId, account: Pick<CliAccount, 'method' | 'plan'>): string | null {
  const plan = account.plan ? ` ${title(account.plan)}` : '';
  if (runtime === 'codex') {
    if (account.method === 'chatgpt') return `ChatGPT${plan}`;
    if (account.method === 'apiKey') return 'OpenAI API key';
  } else if (runtime === 'cursor') {
    if (account.method === 'cursor') return `Cursor${plan}`;
    if (account.method === 'api_key') return 'Cursor API key';
  } else {
    if (account.method === 'claude.ai') return `Claude${plan}`;
    if (/console/i.test(account.method)) return `Anthropic Console${plan}`;
    if (/api[_ ]?key/i.test(account.method)) return 'Anthropic API key';
  }
  return account.method && !['none', 'unknown'].includes(account.method) ? account.method : null;
}

/** Map one CLI runtime route's evidence to the shared account state. */
export function cliAccountStatus(
  runtime: CliRuntimeId,
  route: CliRoute,
  account: CliAccount,
  detection: Pick<CliDetection, 'installed' | 'version'> | null,
  keyPresent: boolean,
  busy: AccountStatus['busy'] = null,
): AccountStatus {
  // Only evidence: a run failed with an authentication error after the status said signed in.
  const expired = account.signedIn && Boolean(account.expired);
  const state: AccountState =
    busy === 'checking'
      ? 'checking'
      : !account.checked
        ? 'unchecked'
        : expired
          ? 'expired'
          : account.signedIn
            ? 'signed-in'
            : account.error
              ? 'error'
              : 'signed-out';
  return {
    runtime,
    route,
    state,
    installed: Boolean(detection?.installed),
    version: detection?.version || '',
    accountType: account.signedIn ? accountType(runtime, account) : null,
    email: account.signedIn && account.email ? account.email : null,
    checkedAt: account.checkedAt,
    error: account.error,
    keyPresent,
    runtimeBlocked: '',
    busy,
  };
}

/**
 * Antigravity has no status command: Milo knows only what happened in this app session
 * (its own sign-in completed, or sign-out was verified).
 */
export function antigravityAccountStatus(setup: Pick<AntigravitySetupState, 'signIn' | 'signInCheckedAt' | 'busy' | 'action' | 'version' | 'executable' | 'error'>): AccountStatus {
  const busy: AccountStatus['busy'] = !setup.busy
    ? null
    : setup.action === 'sign-out'
      ? 'signing-out'
      : setup.action === 'switch-account'
        ? 'changing-account'
        : setup.action === 'sign-in'
          ? 'signing-in'
          : null;
  return {
    runtime: 'antigravity',
    route: 'subscription',
    state: setup.signIn === 'completed' ? 'signed-in' : setup.signIn === 'signed-out' ? 'signed-out' : 'unchecked',
    // Installation is handled by its own sign-in flow (with approval); not inferred here.
    installed: true,
    version: setup.version,
    accountType: setup.signIn === 'completed' ? 'Google account (Antigravity CLI)' : null,
    email: null,
    checkedAt: setup.signInCheckedAt,
    error: setup.error,
    keyPresent: false,
    runtimeBlocked: 'Coding with Antigravity unlocks once its tool restrictions are verified.',
    busy,
  };
}

/** One line for any view: "Signed in · ChatGPT Plus · name@example.com". */
export function accountSummary(status: AccountStatus | null | undefined): string {
  if (!status) return 'Not checked yet';
  if (!status.installed && status.state !== 'signed-in') return 'Not installed';
  switch (status.state) {
    case 'unchecked':
      return 'Not checked yet';
    case 'checking':
      return 'Checking…';
    case 'signed-in':
      return ['Signed in', status.accountType, status.email].filter(Boolean).join(' · ');
    case 'signed-out':
      return 'Signed out';
    case 'expired':
      return 'Session expired · sign in again';
    case 'error':
      return status.error || 'Could not check the sign-in';
  }
}

/**
 * Accounts whose program is there and was never asked who is signed in. `asked` remembers them, so that each is asked
 * once; one that was answered may be asked again later, such as after an update of its program.
 */
export function accountsToAsk(accounts: AccountStatus[], asked: Set<string>): AccountStatus[] {
  const next: AccountStatus[] = [];
  for (const a of accounts) {
    const key = accountKey(a.runtime, a.route);
    if (a.state !== 'unchecked') asked.delete(key);
    else if (a.runtime !== 'antigravity' && isPlanRoute(a.route) && a.installed && !asked.has(key)) {
      asked.add(key);
      next.push(a);
    }
  }
  return next;
}
