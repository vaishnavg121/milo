import { useEffect, useState } from 'react';
import type { AntigravityDetection, AntigravityOperations } from '../../../shared/antigravity';
import { request } from '../state';
import { useAgent } from '../agentState';
import { Button } from './ui';
import { AgentLogo } from './AgentLogo';
import { SettingsGroup } from './SettingsControls';
import { AntigravityAccountCard } from './AntigravityAccountCard';

const docs = {
  overview: 'https://antigravity.google/docs/',
  install: 'https://antigravity.google/docs/install?tab=cli',
  acp: 'https://antigravity.google/docs/cli/acp/',
  faq: 'https://antigravity.google/docs/faq/',
  keys: 'https://aistudio.google.com/apikey',
};

export function AntigravitySettings({
  profileId,
  manageConnections,
}: {
  profileId?: string;
  manageConnections: () => void;
}) {
  const { workspace } = useAgent();
  const [detection, setDetection] = useState<AntigravityDetection | null>(null);
  const [inspection, setInspection] = useState<
    AntigravityOperations['antigravity.inspect']['output'] | null
  >(null);
  const [credentials, setCredentials] = useState<
    AntigravityOperations['antigravity.credentials']['output'] | null
  >(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function refresh() {
    const [d, c] = await Promise.all([
      request('antigravity.detect', undefined),
      request('antigravity.credentials', profileId ? { profileId } : undefined),
    ]);
    setDetection({ ...d, apiKeyPresent: c.keyPresent });
    setCredentials(c);
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run(refresh);
  }, [profileId]);
  async function workspaceId() {
    return workspace?.id || (await request('workspace.open', {}))?.activeId;
  }
  const loadModels = () =>
    run(async () => {
      await refresh();
      const id = await workspaceId();
      if (id) setInspection(await request('antigravity.inspect', { workspaceId: id, profileId }));
    });
  const setup = (action: 'terminal' | 'key') =>
    run(async () => {
      const id = await workspaceId();
      if (id) await request('antigravity.setup', { workspaceId: id, action, profileId });
    });
  const open = (url: string) => void request('link.open', { url }).catch((e) => setError(e.message));
  const installation = !detection
    ? 'Checking…'
    : !detection.installed
      ? 'Not installed. Milo installs it when you connect.'
      : !detection.compatible
        ? 'Installed, but this version needs an update.'
        : 'Installed and compatible.';
  const models = inspection?.options.find((o) => o.category === 'model');
  const thinking = inspection?.options.find((o) => o.category === 'thought_level');
  const modes = inspection?.options.find((o) => o.category === 'mode');
  return (
    <SettingsGroup
      icon={<AgentLogo runtime="antigravity" size={40} />}
      title="Antigravity"
      id="antigravity-management"
      description="Connection, installation, models and account management for Google Antigravity."
    >
      <div className="antigravity-settings">
      <h3>Connection</h3>
      <p>
        Milo uses Antigravity with a <strong>Gemini API key</strong> or a{' '}
        <strong>Gemini Enterprise</strong> Google sign-in. Choose Antigravity in the composer’s
        model picker and select Connect, or manage connections here.
      </p>
      <div className="settings-actions">
        <Button onClick={manageConnections}>Manage connections</Button>
        <Button disabled={busy} onClick={() => void loadModels()}>
          Refresh connection
        </Button>
      </div>

      <h3>Google account in Antigravity CLI</h3>
      <p>
        Sign in, change account or sign out of the official CLI. The CLI keeps one Google sign-in
        for this Windows user, shared with Google’s other Antigravity apps on this PC. A personal
        account can be used in the CLI itself; Google’s terms don’t allow apps like Milo to use it.
      </p>
      <AntigravityAccountCard titled={false} />

      <h3>Installation</h3>
      <p role="status">
        {installation}
        {detection?.version ? ` Version ${detection.version}.` : ''}
      </p>
      {detection?.path && (
        <p style={{ overflowWrap: 'anywhere' }}>
          Executable: <code>{detection.path}</code>
          {detection.configuredPath ? ' (chosen manually)' : ' (found automatically)'}
        </p>
      )}
      {detection?.installed && !detection.compatible && <p role="alert">{detection.error}</p>}
      <div className="settings-actions">
        <Button disabled={busy} onClick={() => void run(refresh)}>
          Check again
        </Button>
        <Button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setDetection(await request('antigravity.executable', { action: 'choose' }));
              setInspection(null);
            })
          }
        >
          Choose executable…
        </Button>
        {detection?.configuredPath && (
          <Button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await request('antigravity.executable', { action: 'automatic' });
                setInspection(null);
                await refresh();
              })
            }
          >
            Use automatic discovery
          </Button>
        )}
      </div>
      <details>
        <summary>Discovery checks</summary>
        <p>
          Milo checks a chosen executable first, then this app’s PATH, your Windows user and system
          PATH (read live, so no restart is needed), and Google’s default{' '}
          <code>%LOCALAPPDATA%\agy\bin</code>. A file only counts once its version and ACP support
          are confirmed.
        </p>
        <pre>
          {detection?.checks.map((c) => `${c.success ? 'OK' : 'Failed'} ${c.command}`).join('\n')}
        </pre>
      </details>

      <h3>Models</h3>
      <p>
        Models, thinking levels and modes come from Antigravity for the connection you use. Refresh
        to load them without sending any prompt.
      </p>
      {inspection?.error && <p role="alert">{inspection.error}</p>}
      {inspection && !inspection.error && (
        <dl className="connection-summary">
          <dt>Models</dt>
          <dd>{models?.values.map((v) => v.name).join(', ') || 'None offered'}</dd>
          <dt>Thinking levels</dt>
          <dd>{thinking?.values.map((v) => v.name).join(', ') || 'Not offered'}</dd>
          <dt>Antigravity modes</dt>
          <dd>{modes?.values.map((v) => v.name).join(', ') || 'Not offered'}</dd>
        </dl>
      )}
      <Button disabled={busy} onClick={() => void loadModels()}>
        {inspection?.error ? 'Retry loading models' : 'Load models'}
      </Button>

      <h3>Other ways to authorize</h3>
      <p>
        Gemini API keys are billed to their Google AI Studio or Cloud project. Milo stores each key
        encrypted for your Windows user and never puts it in chats, logs or command lines.
        {credentials?.keyPresent ? ' This connection has a saved key.' : ''}
      </p>
      <div className="settings-actions">
        <Button onClick={manageConnections}>Add or replace an API key</Button>
        <Button onClick={() => open(docs.keys)}>Get an API key</Button>
      </div>
      <details>
        <summary>Advanced: key setup in a terminal</summary>
        <div className="settings-actions">
          <Button disabled={busy} onClick={() => void setup('key')}>
            Enter API key in a terminal
          </Button>
          {credentials?.phase === 'waiting' && (
            <Button
              onClick={() =>
                void run(async () => {
                  await request('antigravity.setupCancel', undefined);
                  await refresh();
                })
              }
            >
              Cancel key entry
            </Button>
          )}
          <Button disabled={busy} onClick={() => void setup('terminal')}>
            Open API-key CLI terminal
          </Button>
        </div>
        {credentials?.phase === 'error' && (
          <p role="alert">
            {credentials.storageError
              ? 'The saved key could not be decrypted on this Windows account. Its encrypted file is kept. Enter the key again; no other key is substituted.'
              : 'Key entry did not complete. Start it again; the previous key is kept.'}
          </p>
        )}
      </details>

      <h3>Usage</h3>
      <p>
        Quota and reset times are shown only when Antigravity reports them; otherwise Milo shows
        Unknown. Rate limits pause a conversation without losing it, and you can continue with
        OpenCode or another connection after reviewing a handoff.
      </p>

      <h3>Documentation and limits</h3>
      <p>
        Antigravity coding in Milo stays disabled until its workspace and tool restrictions are
        verified on your installed CLI; connecting, model discovery and account management work
        now. Google’s FAQ says third-party apps must not use personal Antigravity sign-in and
        recommends an API key or Gemini Enterprise instead.
      </p>
      <ul className="settings-links" aria-label="Antigravity documentation">
        <li><button type="button" onClick={() => open(docs.overview)}>Antigravity documentation</button></li>
        <li><button type="button" onClick={() => open(docs.install)}>Sign-in and installation</button></li>
        <li><button type="button" onClick={() => open(docs.acp)}>Editor (ACP) integration</button></li>
        <li><button type="button" onClick={() => open(docs.faq)}>Account and terms FAQ</button></li>
      </ul>
      {error && (
        <p role="alert" className="inline-error">
          {error}
        </p>
      )}
      </div>
    </SettingsGroup>
  );
}
