import { useEffect, useState } from 'react';
import type { CliRuntimeId, CliRuntimeOperations } from '../../../shared/runtimes';
import { runtimeLabel } from '../../../shared/runtimes';
import { request } from '../state';
import { Button } from './ui';
import { AgentVersion } from './AgentVersion';
import { AgentLogo } from './AgentLogo';
import { SettingsGroup } from './SettingsControls';
import { installCommands } from './CliConnect';
import { AccountPanel, useAccounts } from './AccountPanel';
import { RuntimeAccounts } from './RuntimeAccounts';
import { hasAccounts } from '../../../shared/runtimes';

const docs: Record<CliRuntimeId, [string, string][]> = {
  cursor: [
    ['Cursor CLI', 'https://cursor.com/docs/cli/overview'],
    ['Installation', 'https://cursor.com/docs/cli/installation'],
    ['Authentication', 'https://cursor.com/docs/cli/reference/authentication'],
    ['ACP (how Milo connects)', 'https://cursor.com/docs/cli/acp'],
  ],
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
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [models, setModels] = useState<CliRuntimeOperations['cliRuntime.refreshModels']['output'] | null>(null);
  const account = useAccounts().get(runtime);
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
  useEffect(() => {
    // Nothing is shown as signed in until this session has asked the CLI. Re-read when the
    // shared account status changes (sign-in, sign-out, key change, upgrade), so limits stay current.
    void request('cliRuntime.status', { runtime }).then(setStatus).catch((e) => setError(e.message));
  }, [runtime, account?.state, account?.version, account?.accountType]);
  const d = status?.detection;
  const open = (url: string) => void request('link.open', { url }).catch((e) => setError(e.message));
  const usage = status?.rateLimits.length ? (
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
    <p className="muted">Unknown. {runtime === 'claude-code' ? 'Claude Code does not report plan limits to Milo; per-turn tokens appear in the conversation.' : runtime === 'cursor' ? 'Cursor reports your plan (shown with the account) but not usage or limits to Milo.' : 'Shown when Codex reports it.'}</p>
  );
  // One card, read top to bottom: account and its actions, what can run, models; the rest folded.
  return (
    <SettingsGroup icon={<AgentLogo runtime={runtime} size={40} />} title={name} id={`${runtime}-management`} description={`Connection, account, models and installation for ${name}.`}>
      <div className="antigravity-settings runtime-card">
        <AccountPanel runtime={runtime} titled={false} />
        {hasAccounts(runtime) && <RuntimeAccounts runtime={runtime} />}
        <p className="muted">
          {runtime === 'codex'
            ? 'Codex keeps its own ChatGPT sign-in. Milo only asks Codex whether it is signed in.'
            : runtime === 'cursor'
              ? 'Cursor CLI keeps its own sign-in (`agent login`). Milo only runs `agent status` and `agent about`; it never reads credential files.'
              : 'Claude Code keeps its own sign-in. Milo only runs `claude auth status`; it never reads credential files.'}{' '}
          {runtime === 'cursor' && status?.gate.executionEnabled ? status.gate.workReason : ''}
        </p>
        <AgentVersion agent={runtime} version={d?.version} onChange={() => void request('cliRuntime.status', { runtime }).then(setStatus).catch(() => {})} />

        <h3>Models</h3>
        <p role="status">
          {models
            ? models.status === 'error'
              ? models.error
              : `${models.count} model${models.count === 1 ? '' : 's'} ${runtime === 'claude-code' ? 'listed (Claude Code’s documented aliases)' : `reported by ${name}`}.`
            : runtime === 'claude-code'
              ? 'Claude Code’s documented aliases. Each shows as verified once it has run here.'
              : runtime === 'cursor'
                ? 'Loaded from Cursor when you open the model picker. Each model’s thinking level is set by Cursor.'
                : 'Loaded from Codex when you open the model picker.'}
        </p>
        <div className="settings-actions">
          <Button disabled={busy || !d?.installed} onClick={() => void run(async () => setModels(await request('cliRuntime.refreshModels', { runtime })))}>
            Refresh models
          </Button>
        </div>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="inline-error">{error}</p>}

        <details className="settings-advanced">
          <summary>Installation, usage and documentation</summary>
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
            <Button variant="ghost" onClick={() => void request('clipboard.write', { text: installCommands[runtime] })}>Copy install command</Button>
          </div>
          <pre className="install-command">{installCommands[runtime]}</pre>
          <h3>Usage</h3>
          {usage}
          <h3>Limits and documentation</h3>
          <p className="muted">
            {runtime === 'cursor'
              ? 'Milo runs Cursor only in its read-only Ask mode and declines every permission request. Work mode stays blocked: Cursor’s edit tool writes without asking, even outside the open folder (checked on 2026.11.22). Open Cursor in a Work terminal to use it directly with its own approvals.'
              : runtime === 'claude-code'
              ? 'On Windows, Claude Code has no OS sandbox. In Milo it runs with no user or project settings, and every edit and command needs your approval; paths outside the open folder are refused.'
              : 'Codex runs with its Windows sandbox: read-only in Chat mode, workspace-write in Work mode, and asks you before commands or edits.'}
          </p>
          <ul className="settings-links" aria-label={`${name} documentation`}>
            {docs[runtime].map(([label, url]) => (
              <li key={url}>
                <button type="button" onClick={() => open(url)}>{label}</button>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </SettingsGroup>
  );
}
