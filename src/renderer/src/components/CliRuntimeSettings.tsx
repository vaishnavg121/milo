import { useEffect, useState } from 'react';
import type { CliRuntimeId, CliRuntimeOperations } from '../../../shared/runtimes';
import { runtimeLabel } from '../../../shared/runtimes';
import { request } from '../state';
import { useAgent } from '../agentState';
import { Button } from './ui';
import { SettingsGroup } from './SettingsControls';
import { installCommands } from './CliConnect';

const docs: Record<CliRuntimeId, [string, string][]> = {
  codex: [
    ['Codex CLI', 'https://learn.chatgpt.com/docs/codex/cli'],
    ['Sign-in and billing', 'https://learn.chatgpt.com/docs/auth'],
    ['App-server (how Milo connects)', 'https://learn.chatgpt.com/docs/app-server'],
    ['Windows sandbox', 'https://learn.chatgpt.com/docs/windows/windows-sandbox'],
  ],
  'claude-code': [
    ['Claude Code setup', 'https://code.claude.com/docs/en/setup'],
    ['Authentication', 'https://code.claude.com/docs/en/iam'],
    ['Headless use', 'https://code.claude.com/docs/en/headless'],
    ['Legal and compliance', 'https://code.claude.com/docs/en/legal-and-compliance'],
  ],
};

type Status = CliRuntimeOperations['cliRuntime.status']['output'];

/** Settings → AI & Agents section for one CLI runtime; mirrors the Antigravity section. */
export function CliRuntimeSettings({ runtime }: { runtime: CliRuntimeId }) {
  const name = runtimeLabel[runtime];
  const { workspace } = useAgent();
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const check = () => run(async () => setStatus(await request('cliRuntime.status', { runtime, refresh: true })));
  useEffect(() => {
    // Nothing is shown as signed in until this session has asked the CLI.
    void request('cliRuntime.status', { runtime }).then(setStatus).catch((e) => setError(e.message));
  }, [runtime]);
  const d = status?.detection;
  const a = status?.account;
  const signIn = () =>
    run(async () => {
      if (runtime === 'codex') {
        setMessage('Codex opened its ChatGPT sign-in in your browser…');
        await request('cliRuntime.login', { runtime });
      } else {
        await request('cliRuntime.terminal', { runtime, purpose: 'login' });
        setMessage('Claude Code’s sign-in is open in a Work terminal tab. Finish there, then choose Check again.');
        return;
      }
      setStatus(await request('cliRuntime.status', { runtime, refresh: true }));
    });
  const signOut = (thenSignIn: boolean) =>
    run(async () => {
      const account = await request('cliRuntime.logout', { runtime });
      setStatus(await request('cliRuntime.status', { runtime, refresh: true }));
      if (account.signedIn) return; // Cancelled in the confirmation.
      setMessage('Signed out. The CLI confirmed that no account is signed in.');
      if (thenSignIn) await signIn();
    });
  const open = (url: string) => void request('link.open', { url }).catch((e) => setError(e.message));
  return (
    <SettingsGroup title={name} id={`${runtime}-management`} description={`Connection, account, installation and usage for ${name}.`}>
      <div className="antigravity-settings">
        <h3>Connection</h3>
        <p role="status">
          {!d
            ? 'Checking…'
            : !d.installed
              ? `${name} is not installed.`
              : !a?.checked
                ? 'Not checked yet.'
                : a.signedIn
                  ? `Signed in (${a.method}${a.plan ? `, ${a.plan} plan` : ''}). Checked ${new Date(a.checkedAt!).toLocaleTimeString()}.`
                  : `Not signed in.${a.error ? ` ${a.error}` : ''}`}
        </p>
        <p className="muted">
          {status?.gate.executionEnabled
            ? `Running ${name} from Milo is enabled for this version.`
            : status?.gate.reason}
        </p>
        <div className="settings-actions">
          <Button disabled={busy} onClick={() => void check()}>Check again</Button>
        </div>

        <h3>Account</h3>
        <p>
          {runtime === 'codex'
            ? 'Codex keeps its own ChatGPT sign-in. Milo only asks Codex whether it is signed in.'
            : 'Claude Code keeps its own sign-in. Milo only runs `claude auth status`; it never reads credential files.'}
        </p>
        <div className="settings-actions">
          <Button disabled={busy || !d?.installed} onClick={() => void signIn()}>
            {runtime === 'codex' ? 'Sign in with ChatGPT' : 'Sign in'}
          </Button>
          <Button
            disabled={busy || !d?.installed || !workspace}
            title={!workspace ? 'Open a folder first' : undefined}
            onClick={() => void run(async () => void (await request('cliRuntime.terminal', { runtime, purpose: 'interactive', workspaceId: workspace!.id })))}
          >
            Open {runtime === 'codex' ? 'Codex CLI' : 'Claude Code'}
          </Button>
          <Button disabled={busy || !a?.signedIn} onClick={() => void signOut(true)}>Change account</Button>
          <Button disabled={busy || !a?.signedIn} onClick={() => void signOut(false)}>Sign out</Button>
        </div>
        <p className="muted">Signing out affects {name} for your whole Windows user, including outside Milo.</p>

        <h3>API key</h3>
        <p>
          {status?.keyPresent
            ? 'An API key is saved (encrypted for your Windows user). Conversations use it only when you choose the API-key route.'
            : `No API key saved. Add one from the ${name} Connect dialog.`}
        </p>
        {status?.keyPresent && (
          <Button disabled={busy} onClick={() => void run(async () => { await request('cliRuntime.removeKey', { runtime }); setStatus(await request('cliRuntime.status', { runtime })); })}>
            Remove API key
          </Button>
        )}

        <h3>Installation</h3>
        <p>
          {d?.installed ? `Version ${d.version}.` : d?.error}
          {d?.path && (
            <>
              {' '}Executable: <code>{d.path}</code> ({d.source === 'configured' ? 'chosen manually' : `found in ${d.source}`})
            </>
          )}
        </p>
        <div className="settings-actions">
          <Button disabled={busy} onClick={() => void run(async () => { await request('cliRuntime.executable', { runtime, action: 'choose' }); setStatus(await request('cliRuntime.status', { runtime, refresh: true })); })}>
            Choose executable…
          </Button>
          {d?.configuredPath && (
            <Button disabled={busy} onClick={() => void run(async () => { await request('cliRuntime.executable', { runtime, action: 'automatic' }); setStatus(await request('cliRuntime.status', { runtime, refresh: true })); })}>
              Use automatic discovery
            </Button>
          )}
        </div>
        <details>
          <summary>Official install command</summary>
          <pre className="install-command">{installCommands[runtime]}</pre>
          <Button onClick={() => void request('clipboard.write', { text: installCommands[runtime] })}>Copy command</Button>
        </details>

        <h3>Usage</h3>
        {status?.rateLimits.length ? (
          <dl className="connection-summary">
            {status.rateLimits.map((l) => (
              <div key={l.label} style={{ display: 'contents' }}>
                <dt>{l.label}</dt>
                <dd>
                  {l.usedPercent === null ? 'Unknown' : `${l.usedPercent}% used`}
                  {l.resetsAt ? ` · resets ${new Date(l.resetsAt).toLocaleString()}` : ''}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>Unknown. {runtime === 'claude-code' ? 'Claude Code does not report plan limits to Milo; per-turn tokens appear in the conversation.' : 'Shown when Codex reports it.'}</p>
        )}

        <h3>Documentation and limits</h3>
        <p className="muted">
          {runtime === 'claude-code'
            ? 'On Windows, Claude Code has no OS sandbox. In Milo it runs with no user or project settings, and every edit and command needs your approval; paths outside the open folder are refused.'
            : 'Codex runs with its Windows sandbox: read-only in Chat mode, workspace-write in Work mode, and asks you before commands or edits.'}
        </p>
        <div className="settings-actions">
          {docs[runtime].map(([label, url]) => (
            <Button key={url} onClick={() => open(url)}>{label}</Button>
          ))}
        </div>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="inline-error">{error}</p>}
      </div>
    </SettingsGroup>
  );
}
