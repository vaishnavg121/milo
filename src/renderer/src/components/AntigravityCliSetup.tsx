import { useEffect, useState } from 'react';
import type { AntigravityOperations, AntigravitySetupState } from '../../../shared/antigravity';
import { request } from '../state';
import { Button } from './ui';

function status(state: AntigravitySetupState) {
  switch (state.phase) {
    case 'checking':
      return 'Checking installation…';
    case 'approval':
      return 'Waiting for installation approval…';
    case 'rechecking':
      return 'Checking the installed CLI…';
    case 'confirmation':
      return 'Waiting for account action confirmation…';
    case 'opening':
      return 'Opening the Antigravity terminal…';
    case 'cancelled':
      return 'Antigravity setup cancelled.';
    case 'installing': {
      switch (state.install?.phase) {
        case 'downloading':
          return `Downloading the official Antigravity CLI… ${(state.install.bytes / (1024 * 1024)).toFixed(1)} MB downloaded.`;
        case 'verifying':
          return 'Verifying the download…';
        case 'installing':
          return 'Installing Antigravity…';
        default:
          return 'Checking the official release…';
      }
    }
    case 'console': {
      const intro = state.reusedConsole
        ? 'The Antigravity terminal is already open.'
        : 'The Antigravity terminal opened.';
      if (state.action === 'sign-out')
        return `${intro} Enter /logout in its prompt and check the result there.`;
      if (state.action === 'switch-account')
        return `${intro} Enter /logout, then reopen the CLI and choose your account in the system browser.`;
      return `${intro} Follow the CLI’s prompts if sign-in is required.`;
    }
    default:
      return '';
  }
}

export function AntigravityCliSetup({ accountControls }: { accountControls?: boolean }) {
  const [state, setState] = useState<AntigravitySetupState | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = !!state?.busy;

  useEffect(() => {
    if (pending) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      try {
        const result = await request('antigravity.cliAccount', { action: 'state' });
        if (disposed) return;
        setState(result);
        if (result.busy) timer = setTimeout(() => void refresh(), 500);
      } catch (cause) {
        if (!disposed) {
          setState(null);
          setError((cause as Error).message);
        }
      }
    }
    void refresh();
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

  const available =
    accountControls ||
    Boolean(state?.version && (state.phase === 'console' || state.phase === 'cancelled'));
  const message = state && status(state);
  const issue = error || state?.error;

  return (
    <section className="connection-card" aria-label="Native Antigravity account">
      <h3>Google account in Antigravity CLI</h3>
      <p>
        Google’s CLI manages its sign-in in a separate terminal. Milo’s model picker uses an
        approved Gemini API key.
      </p>
      <div className="settings-actions">
        <Button disabled={pending || busy} onClick={() => void run({ action: 'open' })}>
          {state?.phase === 'error' ? 'Retry Google CLI setup' : 'Connect Google Account in CLI'}
        </Button>
        {accountControls !== undefined && (
          <>
            <Button
              disabled={pending || busy || !available}
              onClick={() => void run({ action: 'switch-account' })}
            >
              Change Google Account in CLI
            </Button>
            <Button
              disabled={pending || busy || !available}
              onClick={() => void run({ action: 'sign-out' })}
            >
              Sign Out in CLI
            </Button>
          </>
        )}
        <Button
          onClick={() =>
            void request('link.open', {
              url: 'https://antigravity.google/docs/install?tab=cli',
            }).catch((cause) => setError(cause.message))
          }
        >
          CLI account help
        </Button>
      </div>
      {message && <p role="status">{message}</p>}
      {state?.canCancel && state.id && (
        <Button disabled={pending} onClick={() => void run({ action: 'cancel', id: state.id! })}>
          Cancel Antigravity setup
        </Button>
      )}
      {issue && (
        <p role="alert" className="inline-error">
          {issue}
        </p>
      )}
    </section>
  );
}
