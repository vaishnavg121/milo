import { useEffect, useState } from 'react';
import type { CliRoute, CliRuntimeId } from '../../../shared/runtimes';
import { hasAccounts, runtimeLabel } from '../../../shared/runtimes';
import { request } from '../state';
import { useAgent } from '../agentState';
import { Button, Dialog } from './ui';
import { AccountPanel, useAccounts } from './AccountPanel';
import { RuntimeAccounts } from './RuntimeAccounts';

/** Official Windows install commands (docs/RUNTIMES_CODEX_CLAUDE_PHASE0.md, section 7). */
export const installCommands: Record<CliRuntimeId, string> = {
  codex: 'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"',
  'claude-code': 'irm https://claude.ai/install.ps1 | iex',
  cursor: "irm 'https://cursor.com/install?win32=true' | iex",
};
const billing: Record<CliRuntimeId, { subscription: string; key: string }> = {
  cursor: {
    subscription: 'Uses your Cursor plan, through the Cursor CLI’s own sign-in. Milo runs Cursor in its read-only Ask mode.',
    key: 'Billed to your Cursor account through a Cursor API key (Cursor Dashboard → API Keys).',
  },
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

/**
 * Connect a CLI runtime in place: install guidance, then the shared account panel (the CLI's
 * own sign-in, or an API key). "Use this sign-in" ties this conversation to the route.
 */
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
  const { get, refresh } = useAccounts();
  const status = get(runtime);
  const [busy, setBusy] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    // Fresh evidence when the dialog opens: nothing is shown as connected from memory.
    void refresh(runtime).catch((e) => setError(e.message));
  }, [runtime]);
  async function use(route: CliRoute) {
    setBusy(true);
    setError('');
    try {
      await request('cliRuntime.configure', { runtime, chatId, route });
      onReady();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={`Connect ${name}`} close={close} wide>
      <div className="antigravity-connect cli-connect">
        <p className="connect-install" role="status">
          {!status
            ? `Checking for ${name}…`
            : status.installed
              ? `${name} ${status.version} found`
              : `${name} is not installed.`}
        </p>
        {status && !status.installed ? (
          <section aria-label={`Install ${name}`}>
            <p>
              {installing
                ? `Installing ${name} in the “${name} install” Work terminal tab. Milo continues with sign-in when it finishes.`
                : `${name} needs its official CLI. Milo can run ${name}’s own installer for your Windows user (no administrator rights) after you confirm.`}
            </p>
            <pre className="install-command">{installCommands[runtime]}</pre>
            <div className="settings-actions">
              <Button
                variant="primary"
                disabled={busy}
                onClick={() =>
                  void (async () => {
                    setError('');
                    try {
                      const result = await request('cliRuntime.install', { runtime });
                      if (result.status !== 'cancelled') setInstalling(true);
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  })()
                }
              >
                {installing ? 'Show installer' : `Install ${name}`}
              </Button>
              <Button onClick={() => void request('clipboard.write', { text: installCommands[runtime] })}>Copy command</Button>
              <Button disabled={busy} onClick={() => void refresh(runtime).catch((e) => setError(e.message))}>
                Check again
              </Button>
            </div>
          </section>
        ) : (
          <>
            <p className="muted">
              <strong>Sign-in:</strong> {billing[runtime].subscription} <strong>API key:</strong> {billing[runtime].key}
            </p>
            {status?.state === 'signed-in' && (
              <div className="settings-actions">
                <Button variant="primary" disabled={busy} onClick={() => void use('subscription')}>
                  Use this sign-in
                </Button>
              </div>
            )}
            <AccountPanel
              runtime={runtime}
              titled={false}
              onSignedIn={() => void use('subscription')}
              onKeyReady={() => void use('api-key')}
              onLaunched={close}
              autoSignIn={installing}
            />
            {hasAccounts(runtime) && status?.installed && <RuntimeAccounts runtime={runtime} onUse={(route) => void use(route)} onLaunched={close} />}
          </>
        )}
        {!workspace && <p className="muted">Work mode needs an opened folder; Chat mode works without one.</p>}
        {error && (
          <p role="alert" className="inline-error">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
