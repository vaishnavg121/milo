import { useEffect, useState } from 'react';
import type { AntigravityOperations, AntigravitySetupState } from '../../../shared/antigravity';
import { request } from '../state';
import { Button } from './ui';
import { TerminalSurface } from './WorkspaceTerminal';

function progress(state: AntigravitySetupState) {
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
      return state.browserOpened
        ? 'Google sign-in opened in your browser. Choose your account, then paste the code it shows into the terminal below and press Enter.'
        : 'Open the sign-in page, choose your account, then paste the code it shows into the terminal below and press Enter.';
    case 'signed-in':
      return 'Signed in. Antigravity CLI completed Google sign-in.';
    case 'cli-open':
      return 'Antigravity CLI is running below. Type /logout there to sign out, or /exit to close it.';
    case 'cancelled':
      return 'Cancelled. Nothing else was changed.';
    default:
      return '';
  }
}

/** The official CLI's own Google sign-in: actions plus a live setup terminal. */
export function AntigravityAccountCard({
  compact = false,
  titled = !compact,
}: {
  compact?: boolean;
  titled?: boolean;
}) {
  const [state, setState] = useState<AntigravitySetupState | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = Boolean(state?.busy);

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      try {
        const next = await request('antigravity.cliAccount', { action: 'state' });
        if (disposed) return;
        setState(next);
        // Poll only while an operation runs; stop as soon as it settles.
        if (next.busy) timer = setTimeout(() => void refresh(), 400);
      } catch (cause) {
        if (!disposed) setError((cause as Error).message);
      }
    }
    if (!pending) void refresh();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [pending, busy]);

  async function run(input: AntigravityOperations['antigravity.cliAccount']['input']) {
    setPending(true);
    setError('');
    try {
      setState(await request('antigravity.cliAccount', input));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setPending(false);
    }
  }

  const evidence =
    state?.signIn === 'completed'
      ? 'Signed in during this Milo session.'
      : state?.signIn === 'signed-out'
        ? 'Signed out (confirmed).'
        : 'Not checked yet. Milo never reads the CLI’s saved sign-in on its own.';
  const message = state && progress(state);
  const issue = error || state?.error;
  const showTerminal =
    state?.terminal && (state.phase === 'awaiting-sign-in' || state.phase === 'cli-open');

  return (
    <section className="connection-card antigravity-account" aria-label="Antigravity CLI Google account">
      {titled && <h3>Google account in Antigravity CLI</h3>}
      <p className="account-evidence">{evidence}</p>
      <div className="settings-actions">
        <Button disabled={pending || busy} onClick={() => void run({ action: 'sign-in' })}>
          {state?.phase === 'error' && state.action === 'sign-in' ? 'Try sign-in again' : 'Sign in with Google'}
        </Button>
        <Button disabled={pending || busy} onClick={() => void run({ action: 'open-cli' })}>
          Open Antigravity CLI
        </Button>
        {!compact && (
          <>
            <Button disabled={pending || busy} onClick={() => void run({ action: 'switch-account' })}>
              Change Google Account
            </Button>
            <Button disabled={pending || busy} onClick={() => void run({ action: 'sign-out' })}>
              Sign Out
            </Button>
          </>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      <div className="settings-actions">
        {state?.phase === 'awaiting-sign-in' && state.authorizationOrigin && state.id && (
          <Button disabled={pending} onClick={() => void run({ action: 'open-browser', id: state.id! })}>
            Open sign-in page again
          </Button>
        )}
        {state?.canCancel && state.id && (
          <Button disabled={pending} onClick={() => void run({ action: 'cancel', id: state.id! })}>
            Cancel
          </Button>
        )}
      </div>
      {showTerminal && (
        <div className="setup-terminal" aria-label="Antigravity setup terminal">
          <TerminalSurface session={state!.terminal!} visible clear={0} error={setError} />
        </div>
      )}
      {issue && (
        <p role="alert" className="inline-error">
          {issue}
        </p>
      )}
    </section>
  );
}
