import { useEffect, useState } from 'react';
import type { CliAccount, CliDetection, CliRuntimeId } from '../../../shared/runtimes';
import { runtimeLabel } from '../../../shared/runtimes';
import { request } from '../state';
import { useAgent } from '../agentState';
import { Button, Dialog } from './ui';

/** Official Windows install commands (docs/RUNTIMES_CODEX_CLAUDE_PHASE0.md, section 7). */
export const installCommands: Record<CliRuntimeId, string> = {
  codex: 'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"',
  'claude-code': 'irm https://claude.ai/install.ps1 | iex',
};
const billing: Record<CliRuntimeId, { subscription: string; key: string }> = {
  codex: {
    subscription: 'Uses your ChatGPT plan’s Codex limits, through Codex’s own sign-in.',
    key: 'Billed to your OpenAI Platform account at API rates.',
  },
  'claude-code': {
    subscription:
      'Uses your Claude subscription through Claude Code’s own sign-in. Its usage limits assume ordinary, individual use.',
    key: 'Billed to your Claude Console (Anthropic API) account.',
  },
};

/** Connect a CLI runtime in place: install guidance, the CLI's own sign-in, or an API key. */
export function CliConnect({
  runtime,
  chatId,
  close,
  onReady,
}: {
  runtime: CliRuntimeId;
  chatId: string;
  close: () => void;
  onReady: () => void;
}) {
  const { workspace } = useAgent();
  const name = runtimeLabel[runtime];
  const [detection, setDetection] = useState<CliDetection | null>(null);
  const [account, setAccount] = useState<CliAccount | null>(null);
  const [keyPresent, setKeyPresent] = useState(false);
  const [route, setRoute] = useState<'subscription' | 'api-key'>('subscription');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function check() {
    const s = await request('cliRuntime.status', { runtime, refresh: true });
    setDetection(s.detection);
    setAccount(s.account);
    setKeyPresent(s.keyPresent);
    return s;
  }
  useEffect(() => {
    void check().catch((e) => setError(e.message));
  }, [runtime]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setStatus('');
    }
  }

  const signIn = () =>
    run(async () => {
      if (runtime === 'codex') {
        setStatus('Codex opened its ChatGPT sign-in in your browser. Milo continues when it finishes.');
        const result = await request('cliRuntime.login', { runtime });
        setAccount(result);
        if (result.signedIn) {
          await request('cliRuntime.configure', { runtime, chatId, route: 'subscription' });
          onReady();
        }
      } else {
        // Claude Code signs in inside its own terminal; Milo never handles the login.
        await request('cliRuntime.terminal', { runtime, purpose: 'login' });
        close();
      }
    });

  const useKey = () =>
    run(async () => {
      if (key.trim()) await request('cliRuntime.saveKey', { runtime, key: key.trim() });
      setKey('');
      await request('cliRuntime.configure', { runtime, chatId, route: 'api-key' });
      onReady();
    });

  const recheck = () =>
    run(async () => {
      const s = await check();
      if (s.account.signedIn) {
        await request('cliRuntime.configure', { runtime, chatId, route: 'subscription' });
        onReady();
      }
    });

  return (
    <Dialog title={`Connect ${name}`} close={close} wide>
      <div className="antigravity-connect cli-connect">
        <p className="connect-install" role="status">
          {!detection
            ? `Checking for ${name}…`
            : detection.installed
              ? `${name} ${detection.version} found${account?.checked ? (account.signedIn ? ` · signed in (${account.method}${account.plan ? `, ${account.plan}` : ''})` : ' · not signed in') : ''}`
              : `${name} is not installed.`}
        </p>
        {detection && !detection.installed ? (
          <section aria-label={`Install ${name}`}>
            <p>
              Install {name} with its official command in PowerShell, then choose Check again. Milo does not
              install it for you.
            </p>
            <pre className="install-command">{installCommands[runtime]}</pre>
            <div className="settings-actions">
              <Button onClick={() => void request('clipboard.write', { text: installCommands[runtime] })}>Copy command</Button>
              <Button disabled={busy} onClick={() => void run(async () => void (await check()))}>
                Check again
              </Button>
            </div>
          </section>
        ) : (
          <>
            <div className="quick-segments" role="tablist" aria-label="How to connect">
              {(
                [
                  ['subscription', runtime === 'codex' ? 'Sign in with ChatGPT' : 'Claude account'],
                  ['api-key', runtime === 'codex' ? 'OpenAI API key' : 'Anthropic API key'],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={route === id} disabled={busy} onClick={() => setRoute(id)}>
                  {label}
                </button>
              ))}
            </div>
            {route === 'subscription' ? (
              <section aria-label={`${name} sign-in`}>
                <p>{billing[runtime].subscription}</p>
                <div className="settings-actions">
                  {account?.signedIn ? (
                    <Button variant="primary" disabled={busy} onClick={() => void recheck()}>
                      Use this sign-in
                    </Button>
                  ) : (
                    <Button variant="primary" disabled={busy} onClick={() => void signIn()}>
                      {runtime === 'codex' ? 'Sign in with ChatGPT' : 'Sign in with your Claude account'}
                    </Button>
                  )}
                  <Button disabled={busy} onClick={() => void recheck()}>
                    Check again
                  </Button>
                </div>
                {runtime === 'claude-code' && !account?.signedIn && (
                  <p className="muted">
                    Claude Code’s own sign-in opens in a Work terminal tab. Finish there, then choose Check again.
                  </p>
                )}
              </section>
            ) : (
              <section aria-label={`${name} API key`}>
                <p>{billing[runtime].key} Milo stores the key encrypted for your Windows user and gives it only to {name}.</p>
                <form
                  className="connect-key"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void useKey();
                  }}
                >
                  <input
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label={`${name} API key`}
                    placeholder={keyPresent ? 'Saved key in use. Paste to replace it.' : 'Paste your API key'}
                    value={key}
                    disabled={busy}
                    onChange={(e) => setKey(e.target.value)}
                  />
                  <Button type="submit" disabled={busy || (!key.trim() && !keyPresent)}>
                    {keyPresent && !key.trim() ? 'Use saved key' : 'Save and connect'}
                  </Button>
                </form>
              </section>
            )}
          </>
        )}
        {!workspace && <p className="muted">Work mode needs an opened folder; Chat mode works without one.</p>}
        {status && <p role="status">{status}</p>}
        {error && (
          <p role="alert" className="inline-error">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
