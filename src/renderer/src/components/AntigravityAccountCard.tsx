import { useEffect, useRef, useState } from 'react';
import type { AntigravityOperations, AntigravitySetupState } from '../../../shared/antigravity';
import { request } from '../state';
import { useAgent } from '../agentState';
import { Button } from './ui';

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
      return 'Antigravity sign-in is open in your Work terminal. Choose your account in the browser, then paste the code into that terminal and press Enter.';
    case 'signed-in':
      return 'Signed in. Antigravity CLI completed Google sign-in.';
    case 'cancelled':
      return 'Cancelled. Nothing else was changed.';
    default:
      return '';
  }
}

/**
 * The official CLI's own Google sign-in. The CLI itself always runs in a Work tools
 * terminal tab; `onLaunched` lets a surrounding dialog close so that tab is usable.
 */
export function AntigravityAccountCard({
  compact = false,
  titled = !compact,
  onLaunched,
}: {
  compact?: boolean;
  titled?: boolean;
  onLaunched?: () => void;
}) {
  const { workspace, refresh: refreshWorkspace } = useAgent();
  const [state, setState] = useState<AntigravitySetupState | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [needsFolder, setNeedsFolder] = useState(false);
  const launched = useRef<string | null>(null);
  const busy = Boolean(state?.busy);

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      try {
        const next = await request('antigravity.cliAccount', { action: 'state' });
        if (disposed) return;
        setState(next);
        // The sign-in terminal is now a Work tab: get out of its way once it exists.
        if (next.phase === 'awaiting-sign-in' && next.terminal && next.id && launched.current !== next.id) {
          launched.current = next.id;
          onLaunched?.();
        }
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

  /** Open the interactive CLI in the open folder; ask for a folder first if there is none. */
  async function openCli(chooseFolder = false) {
    setPending(true);
    setError('');
    try {
      let id = workspace?.id;
      if (chooseFolder) {
        id = (await request('workspace.open', {}))?.activeId || undefined;
        await refreshWorkspace();
        if (!id) return; // The folder picker was cancelled; keep the message.
      }
      if (!id) {
        setNeedsFolder(true);
        return;
      }
      setNeedsFolder(false);
      await request('antigravity.terminal', { kind: 'interactive', workspaceId: id });
      onLaunched?.();
    } catch (cause) {
      const message = (cause as Error).message;
      if (/Open a folder|explicitly selected workspace/i.test(message)) setNeedsFolder(true);
      else setError(message);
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

  return (
    <section className="connection-card antigravity-account" aria-label="Antigravity CLI Google account">
      {titled && <h3>Google account in Antigravity CLI</h3>}
      <p className="account-evidence">{evidence}</p>
      <div className="settings-actions">
        <Button disabled={pending || busy} onClick={() => void run({ action: 'sign-in' })}>
          {state?.phase === 'error' && state.action === 'sign-in' ? 'Try sign-in again' : 'Sign in with Google'}
        </Button>
        <Button disabled={pending} onClick={() => void openCli()}>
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
      <p className="account-hint">
        Antigravity CLI opens in your Work terminal. Type /logout there to sign out, or /exit to
        close it.
      </p>
      {needsFolder && (
        <div className="account-folder" role="status">
          <p>Open a folder to use Antigravity CLI. It starts in that folder and asks whether to trust it.</p>
          <Button disabled={pending} onClick={() => void openCli(true)}>
            Open Folder
          </Button>
        </div>
      )}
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
      {issue && (
        <p role="alert" className="inline-error">
          {issue}
        </p>
      )}
    </section>
  );
}
