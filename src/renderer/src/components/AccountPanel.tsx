import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { AccountRuntime, AccountSnapshot, AccountStatus } from '../../../shared/accounts';
import { accountRuntimeLabel, accountSummary } from '../../../shared/accounts';
import type { AntigravityOperations, AntigravitySetupState } from '../../../shared/antigravity';
import type { CliRoute, CliRuntimeId } from '../../../shared/runtimes';
import { isAccountRoute } from '../../../shared/runtimes';
import { request } from '../state';
import { useAgent } from '../agentState';
import { Button } from './ui';

/** Progress of Antigravity CLI's own install, sign-in or sign-out. */
export function antigravityProgress(state: AntigravitySetupState) {
  switch (state.phase) {
    case 'checking':
      return 'Looking for Antigravity CLI…';
    case 'approval':
      return 'Waiting for you to approve the CLI installation…';
    case 'rechecking':
      return 'Checking the installed CLI…';
    case 'installing':
      switch (state.install?.phase) {
        case 'downloading':
          return `Downloading Antigravity CLI… ${((state.install.bytes || 0) / 1048576).toFixed(1)} MB`;
        case 'verifying':
          return 'Verifying the download…';
        case 'installing':
          return 'Installing Antigravity CLI…';
        default:
          return 'Preparing the official installer…';
      }
    case 'confirmation':
      return 'Waiting for your confirmation…';
    case 'stopping-sessions':
      return 'Stopping conversations that use this Google account…';
    case 'signing-out':
      return 'Signing out of Antigravity CLI…';
    case 'verifying-sign-out':
      return 'Confirming the sign-out…';
    case 'signed-out':
      return 'Signed out. Antigravity CLI confirmed that no Google account is signed in.';
    case 'awaiting-sign-in':
      return 'Antigravity sign-in is open in your Work terminal. Choose your account in the browser, then paste the code into that terminal and press Enter.';
    case 'signed-in':
      return 'Signed in. Antigravity CLI completed Google sign-in.';
    case 'cancelled':
      return 'Cancelled. Nothing else was changed.';
    default:
      return '';
  }
}

// ---------- one shared store, fed by main's pushes ----------

let snapshot: AccountSnapshot | null = null;
const listeners = new Set<() => void>();
let subscribed = false;
const notify = () => listeners.forEach((l) => l());
function accept(next: AccountSnapshot) {
  if (snapshot && next.revision < snapshot.revision) return;
  snapshot = next;
  notify();
}
function ensureSubscribed() {
  if (subscribed || typeof window === 'undefined' || !window.milo) return;
  subscribed = true;
  window.milo.onAccounts?.(accept);
  void request('accounts.status', undefined).then(accept).catch(() => {});
}

/** Account status for every runtime: one source of truth in main, pushed to every view. */
export function useAccounts() {
  ensureSubscribed();
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
  );
  return {
    snapshot: current,
    get: (runtime: AccountRuntime, route: CliRoute = 'subscription') =>
      current?.accounts.find((a) => a.runtime === runtime && a.route === route) || null,
    refresh: (runtime: AccountRuntime, route?: CliRoute) => request('accounts.status', { refresh: runtime, ...(route ? { route } : {}) }).then(accept),
  };
}

const signInLabel: Record<AccountRuntime, string> = {
  antigravity: 'Sign in with Google',
  codex: 'Sign in with ChatGPT',
  'claude-code': 'Sign in with your Claude account',
  cursor: 'Sign in with Cursor',
};
const openLabel: Record<AccountRuntime, string> = {
  antigravity: 'Open Antigravity CLI',
  codex: 'Open Codex CLI',
  'claude-code': 'Open Claude Code',
  cursor: 'Open Cursor',
};
export const stateClass = (s: AccountStatus | null) => (s ? `account-state is-${s.state}` : 'account-state is-unchecked');

/** "Signed in · Manage" in the model picker. */
export function AccountFooter({ runtime, route = 'subscription', manage }: { runtime: AccountRuntime; route?: CliRoute; manage: () => void }) {
  const { get } = useAccounts();
  const status = get(runtime, route);
  const summary = route === 'api-key' ? (status?.keyPresent ? 'API key' : 'No API key') : [isAccountRoute(route) && status?.name, accountSummary(status)].filter(Boolean).join(' · ');
  return (
    <div className="account-footer" aria-label={`${accountRuntimeLabel[runtime]} account`}>
      <span className={stateClass(status)} aria-hidden="true" />
      <span className="account-footer-text" title={summary}>{summary}</span>
      <button type="button" onClick={manage}>Manage</button>
    </div>
  );
}

/**
 * The account for one runtime, the same everywhere (Connect dialogs, Settings, the picker's
 * Manage). States come only from evidence: the CLI's own status interface, or for Antigravity
 * its own sign-in completing. Sign-in always runs through the CLI's own flow.
 */
export function AccountPanel({
  runtime,
  compact = false,
  titled = true,
  onSignedIn,
  onKeyReady,
  onLaunched,
  autoSignIn = false,
}: {
  runtime: AccountRuntime;
  /** Just installed from the Connect overlay: go straight on to the CLI's own sign-in. */
  autoSignIn?: boolean;
  compact?: boolean;
  titled?: boolean;
  /** Called once a sign-in is confirmed (e.g. a Connect dialog continues). */
  onSignedIn?: () => void;
  /** API key saved or chosen (Codex, Claude Code, Cursor). */
  onKeyReady?: () => void;
  /** A terminal tab opened for the CLI; a surrounding dialog may close. */
  onLaunched?: () => void;
}) {
  const name = accountRuntimeLabel[runtime];
  const { workspace, refresh: refreshWorkspace } = useAgent();
  const { get, refresh } = useAccounts();
  const status = get(runtime);
  const keyStatus = runtime === 'antigravity' ? null : get(runtime, 'api-key');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [guide, setGuide] = useState(false);
  const [keyForm, setKeyForm] = useState(false);
  const [key, setKey] = useState('');
  const [needsFolder, setNeedsFolder] = useState(false);
  const [setup, setSetup] = useState<AntigravitySetupState | null>(null);
  const awaitingClaude = useRef<ReturnType<typeof setInterval> | null>(null);
  const launched = useRef<string | null>(null);
  const announced = useRef<string | null>(null);
  const busy = pending || Boolean(status?.busy) || Boolean(setup?.busy);

  // Antigravity's own operation (install, sign-in terminal, sign-out) reports its progress here.
  useEffect(() => {
    if (runtime !== 'antigravity') return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const next = await request('antigravity.cliAccount', { action: 'state' });
        if (disposed) return;
        setSetup(next);
        if (next.phase === 'awaiting-sign-in' && next.terminal && next.id && launched.current !== next.id) {
          launched.current = next.id;
          onLaunched?.();
        }
        if (next.signIn === 'completed' && next.phase === 'signed-in' && next.id && announced.current !== next.id) {
          announced.current = next.id;
          onSignedIn?.();
        }
        if (next.busy) timer = setTimeout(() => void poll(), 400);
      } catch (cause) {
        if (!disposed) setError((cause as Error).message);
      }
    }
    if (!pending) void poll();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [runtime, pending, Boolean(setup?.busy)]);

  useEffect(() => () => {
    if (awaitingClaude.current) clearInterval(awaitingClaude.current);
  }, []);
  // Only a sign-in started here continues a waiting dialog; an existing sign-in waits for
  // the user to choose "Use this sign-in".
  const signInStarted = useRef(false);
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoSignIn || autoStarted.current || status?.state !== 'signed-out') return;
    autoStarted.current = true;
    void signIn();
  }, [autoSignIn, status?.state]);
  useEffect(() => {
    if (status?.state !== 'signed-in' || !signInStarted.current) return;
    signInStarted.current = false;
    if (awaitingClaude.current) clearInterval(awaitingClaude.current);
    awaitingClaude.current = null;
    if (runtime !== 'antigravity') onSignedIn?.();
  }, [status?.state]);

  async function run(work: () => Promise<void>, guard: boolean = busy) {
    if (guard) return; // A second click while an action runs does nothing.
    setPending(true);
    setError('');
    setMessage('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  const antigravity = (input: AntigravityOperations['antigravity.cliAccount']['input']) =>
    run(async () => setSetup(await request('antigravity.cliAccount', input)));

  /** The CLI's own sign-in (Codex: browser; Claude Code and Cursor: their own command in a terminal tab). */
  async function signInWork(linkOnly?: true) {
          signInStarted.current = true;
          if (runtime === 'codex') {
            setMessage(linkOnly ? '' : 'Codex opened its ChatGPT sign-in in your browser. Milo continues when it finishes.');
            const [account] = await Promise.all([request('cliRuntime.login', { runtime, linkOnly }), linkOnly && copyLink()]);
            setMessage(account.signedIn ? '' : 'Sign-in did not complete.');
            await refresh(runtime);
          } else {
            const cli = runtime === 'cursor' ? 'cursor' : 'claude-code';
            await request('cliRuntime.terminal', { runtime: cli, purpose: 'login' });
            setMessage(`${name}’s own sign-in is open in a Work terminal tab${cli === 'cursor' ? ' and your browser' : ''}. Finish there; Milo checks again automatically.`);
            onLaunched?.();
            // Ask `claude auth status` every few seconds for up to 3 minutes; stops as soon as it is signed in.
            if (awaitingClaude.current) clearInterval(awaitingClaude.current);
            const started = Date.now();
            awaitingClaude.current = setInterval(() => {
              if (Date.now() - started > 180_000) {
                clearInterval(awaitingClaude.current!);
                awaitingClaude.current = null;
                return;
              }
              void refresh(cli).catch(() => {});
            }, 4000);
          }
  }
  async function copyLink() {
    await request('cliRuntime.signInLink', { runtime: 'codex' });
    setMessage('Sign-in link copied. Open it within 10 minutes in any browser on this computer, such as a private window.');
  }
  const signIn = () => (runtime === 'antigravity' ? antigravity({ action: 'sign-in' }) : run(signInWork));

  const signOut = (intent: 'sign-out' | 'change-account') =>
    runtime === 'antigravity'
      ? antigravity({ action: intent === 'change-account' ? 'switch-account' : 'sign-out' })
      : run(async () => {
          // Main asks for confirmation, runs the CLI's official sign-out, then reads the status again.
          const account = await request('cliRuntime.logout', { runtime, intent });
          if (account.signedIn) return; // Cancelled in the confirmation: nothing changed.
          setMessage(`Signed out. ${name} confirmed that no account is signed in. Your conversations are kept.`);
          if (intent === 'change-account') await signInWork();
        });

  /** Opening the CLI is not an account action: it waits only for another open, not for a sign-in or sign-out. */
  async function openCli(chooseFolder = false) {
    await run(async () => {
      let id = workspace?.id;
      if (chooseFolder) {
        id = (await request('workspace.open', {}))?.activeId || undefined;
        await refreshWorkspace();
        if (!id) return;
      }
      if (!id) {
        setNeedsFolder(true);
        return;
      }
      setNeedsFolder(false);
      try {
        if (runtime === 'antigravity') await request('antigravity.terminal', { kind: 'interactive', workspaceId: id });
        else await request('cliRuntime.terminal', { runtime: runtime as CliRuntimeId, purpose: 'interactive', workspaceId: id });
        onLaunched?.();
      } catch (cause) {
        if (/Open a folder|explicitly selected workspace/i.test((cause as Error).message)) setNeedsFolder(true);
        else throw cause;
      }
    }, pending);
  }

  const saveKey = () =>
    run(async () => {
      const cli = runtime as CliRuntimeId;
      if (key.trim()) await request('cliRuntime.saveKey', { runtime: cli, key: key.trim() });
      setKey('');
      setKeyForm(false);
      setMessage(`API key saved, encrypted for your Windows user. Only ${name} receives it.`);
      onKeyReady?.();
    });
  const removeKey = () =>
    run(async () => {
      await request('cliRuntime.removeKey', { runtime: runtime as CliRuntimeId });
      setMessage('API key removed. Your sign-in was not changed.');
    });

  const signedIn = status?.state === 'signed-in';
  const installed = status?.installed ?? true;
  const progress = setup ? antigravityProgress(setup) : '';
  const issue = error || (runtime === 'antigravity' ? setup?.error : '');
  const busyText =
    status?.busy === 'checking' ? 'Checking…' : status?.busy === 'signing-in' ? 'Signing in…' : status?.busy === 'signing-out' ? 'Signing out…' : status?.busy === 'changing-account' ? 'Changing account…' : '';

  return (
    <section className={`connection-card account-panel${compact ? ' is-compact' : ''}`} aria-label={runtime === 'antigravity' ? 'Antigravity CLI Google account' : `${name} account`}>
      {titled && <h3>{runtime === 'antigravity' ? 'Google account in Antigravity CLI' : `${name} account`}</h3>}
      <div className="account-status-line">
        <span className={stateClass(status)} aria-hidden="true" />
        <p className="account-evidence" role="status">
          {busyText || accountSummary(status)}
          {status?.checkedAt && !busyText && status.state !== 'unchecked' && (
            <small> · checked {new Date(status.checkedAt).toLocaleTimeString()}</small>
          )}
        </p>
        {runtime !== 'antigravity' && (
          <Button disabled={busy || !installed} onClick={() => void run(async () => void (await refresh(runtime)))}>
            Check again
          </Button>
        )}
      </div>
      {runtime === 'antigravity' && status?.state === 'unchecked' && (
        <p className="muted account-note">Milo never reads the CLI’s saved sign-in on its own. It knows only what happens in this session.</p>
      )}
      {status?.state === 'expired' && (
        <p className="muted account-note">A {name} run was refused as unauthenticated. Sign in again; your conversations are kept.</p>
      )}
      {installed && !guide && (
        <div className="settings-actions">
          {runtime === 'codex' && status?.busy === 'signing-in' && (
            <>
              <Button onClick={() => void copyLink().catch((e) => setError(e.message))}>Copy sign-in link</Button>
              <Button onClick={() => void request('cliRuntime.login', { runtime, cancel: true }).catch((e) => setError(e.message))}>Cancel sign-in</Button>
            </>
          )}
          {!signedIn && (
            <Button variant="primary" disabled={busy} onClick={() => void signIn()}>
              {runtime === 'antigravity' && setup?.phase === 'error' && setup.action === 'sign-in' ? 'Try sign-in again' : signInLabel[runtime]}
            </Button>
          )}
          {runtime === 'codex' && !signedIn && status?.busy !== 'signing-in' && (
            <Button disabled={busy} onClick={() => void run(() => signInWork(true))}>Copy sign-in link</Button>
          )}
          <Button disabled={pending} onClick={() => void openCli()}>
            {openLabel[runtime]}
          </Button>
          {!compact && (signedIn || runtime === 'antigravity') && (
            <>
              <Button disabled={busy} onClick={() => (runtime === 'antigravity' ? void signOut('change-account') : setGuide(true))}>
                Change account
              </Button>
              <Button data-tone="destructive" disabled={busy} onClick={() => void signOut('sign-out')}>
                Sign out
              </Button>
            </>
          )}
        </div>
      )}
      {guide && (
        <div className="account-guide" role="group" aria-label={`Change the ${name} account`}>
          <ol>
            <li>Milo signs out of {name} after you confirm. Running {name} conversations stop; their history stays.</li>
            <li>{runtime === 'codex' ? 'Codex opens its ChatGPT sign-in in your browser.' : `${name} opens its own sign-in in a Work terminal tab.`} Choose the other account there.</li>
            <li>Milo asks {name} which account is signed in and shows it here.</li>
          </ol>
          <div className="settings-actions">
            <Button variant="primary" disabled={busy} onClick={() => { setGuide(false); void signOut('change-account'); }}>
              Continue
            </Button>
            <Button disabled={busy} onClick={() => setGuide(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {!compact && signedIn && <p className="muted account-note">Signing out affects {name} for your whole Windows user, including outside Milo. API keys are not changed.</p>}
      {runtime !== 'antigravity' && !compact && (
        <div className="account-key">
          <p>
            {keyStatus?.keyPresent
              ? 'API key saved (encrypted for your Windows user). Conversations use it only on the API-key route.'
              : 'No API key saved.'}
          </p>
          {keyForm ? (
            <form className="connect-key" onSubmit={(e) => { e.preventDefault(); void saveKey(); }}>
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                aria-label={`${name} API key`}
                placeholder="Paste your API key"
                value={key}
                disabled={busy}
                onChange={(e) => setKey(e.target.value)}
              />
              <Button type="submit" disabled={busy || !key.trim()}>Save key</Button>
              <Button type="button" disabled={busy} onClick={() => { setKey(''); setKeyForm(false); }}>Cancel</Button>
            </form>
          ) : (
            <div className="settings-actions">
              {keyStatus?.keyPresent && onKeyReady && (
                <Button disabled={busy} onClick={() => onKeyReady()}>Use API key</Button>
              )}
              <Button disabled={busy} onClick={() => setKeyForm(true)}>{keyStatus?.keyPresent ? 'Replace API key' : 'Add API key'}</Button>
              {keyStatus?.keyPresent && <Button data-tone="destructive" disabled={busy} onClick={() => void removeKey()}>Remove API key</Button>}
            </div>
          )}
        </div>
      )}
      {runtime === 'antigravity' && (
        <p className="account-hint">Antigravity CLI opens in your Work terminal. Type /logout there to sign out, or /exit to close it.</p>
      )}
      {needsFolder && (
        <div className="account-folder" role="status">
          <p>
            {runtime === 'antigravity'
              ? 'Open a folder to use Antigravity CLI. It starts in that folder and asks whether to trust it.'
              : `Open a folder to use ${name}. It starts in that folder.`}
          </p>
          <Button disabled={pending} onClick={() => void openCli(true)}>Open Folder</Button>
        </div>
      )}
      {(message || progress) && <p role="status">{progress || message}</p>}
      {runtime === 'antigravity' && setup && (
        <div className="settings-actions">
          {setup.phase === 'awaiting-sign-in' && setup.authorizationOrigin && setup.id && (
            <Button disabled={pending} onClick={() => void antigravity({ action: 'open-browser', id: setup.id! })}>Open sign-in page again</Button>
          )}
          {setup.canCancel && setup.id && (
            <Button disabled={pending} onClick={() => void antigravity({ action: 'cancel', id: setup.id! })}>Cancel</Button>
          )}
        </div>
      )}
      {issue && <p role="alert" className="inline-error">{issue}</p>}
    </section>
  );
}
