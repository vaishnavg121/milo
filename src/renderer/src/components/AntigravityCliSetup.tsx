import { useEffect, useRef, useState } from 'react';
import type { AntigravityCliAction, AntigravityInstallState } from '../../../shared/antigravity';
import { request } from '../state';
import { Button } from './ui';

const progress: Record<AntigravityInstallState['phase'], string> = {
  idle: 'Waiting for installation approval…',
  checking: 'Checking the official release…',
  downloading: 'Downloading the official Antigravity CLI…',
  verifying: 'Verifying the download…',
  installing: 'Installing Antigravity…',
  complete: 'Checking the installed CLI…',
  cancelled: 'Installation cancelled.',
  error: 'Installation failed.',
};

export function AntigravityCliSetup({ accountControls }: { accountControls?: boolean }) {
  const work = useRef<AbortController | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [opened, setOpened] = useState(false);
  const [install, setInstall] = useState<AntigravityInstallState | null>(null);
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => () => work.current?.abort(), []);

  async function run(action: AntigravityCliAction) {
    if (work.current) return;
    const controller = new AbortController();
    work.current = controller;
    setRunning(true);
    setInstall(null);
    setError('');
    setStatus('Checking installation…');
    try {
      let outcome = await request('antigravity.cliAccount', { action });
      if (controller.signal.aborted) return;
      if (outcome === 'installation-required') {
        if (action !== 'open') throw Error('Install Antigravity to manage the native CLI account.');
        setStatus(progress.idle);
        let state = await request('antigravity.install', { action: 'start' });
        while (!controller.signal.aborted) {
          setInstall(state);
          if (state.phase === 'cancelled') return;
          if (state.phase === 'error') throw Error(state.error || progress.error);
          if (state.phase === 'complete') break;
          await new Promise((resolve) => setTimeout(resolve, 500));
          if (controller.signal.aborted) return;
          state = await request('antigravity.install', { action: 'state' });
        }
        if (controller.signal.aborted) return;
        outcome = await request('antigravity.cliAccount', { action });
      }
      if (controller.signal.aborted) return;
      setInstall(null);
      if (outcome === 'installation-required') throw Error('The installed CLI could not be found.');
      if (outcome === 'cancelled') {
        setStatus('Account action cancelled.');
      } else {
        setOpened(true);
        const next = {
          open: 'Antigravity opened. If it asks you to sign in, continue in your system browser.',
          'sign-out': 'Antigravity opened. Enter /logout in its prompt and check the result there.',
          'switch-account':
            'Antigravity opened. Enter /logout, then reopen the CLI for Google sign-in.',
        };
        setStatus(next[action]);
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setStatus('');
        setInstall(null);
        setError((cause as Error).message);
      }
    } finally {
      work.current = null;
      if (!controller.signal.aborted) {
        setRunning(false);
        setCancelling(false);
      }
    }
  }

  async function cancelInstall() {
    setCancelling(true);
    try {
      await request('antigravity.install', { action: 'cancel' });
    } catch (cause) {
      setCancelling(false);
      setError((cause as Error).message);
    }
  }

  return (
    <section className="connection-card" aria-label="Native Antigravity account">
      <h3>Google account in Antigravity CLI</h3>
      <p>
        Google’s CLI manages its own sign-in in a separate terminal. Use a Gemini API key for Milo’s
        model picker.
      </p>
      <div className="settings-actions">
        <Button disabled={running} onClick={() => void run('open')}>
          Connect Google Account in CLI
        </Button>
        {accountControls !== undefined && (
          <>
            <Button
              disabled={running || !(accountControls || opened)}
              onClick={() => void run('switch-account')}
            >
              Change Google Account in CLI
            </Button>
            <Button
              disabled={running || !(accountControls || opened)}
              onClick={() => void run('sign-out')}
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
      {(status || install) && (
        <p role="status">
          {cancelling ? 'Cancelling installation…' : install ? progress[install.phase] : status}
          {install?.phase === 'downloading' &&
            ` ${(install.bytes / (1024 * 1024)).toFixed(1)} MB downloaded.`}
        </p>
      )}
      {running && install && ['checking', 'downloading', 'verifying'].includes(install.phase) && (
        <Button disabled={cancelling} onClick={() => void cancelInstall()}>
          Cancel Google CLI installation
        </Button>
      )}
      {error && (
        <p role="alert" className="inline-error">
          {error}
        </p>
      )}
    </section>
  );
}
