import { ChartPie, Gauge, Info, MessageSquare, Scale } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AntigravityState } from '../../../shared/antigravity';
import type { ConnectionView } from '../../../shared/connections';
import { useAgent } from '../agentState';
import { request, useMilo } from '../state';
import { SettingsGroup, SettingsRow } from './SettingsControls';
import { Button } from './ui';

export function ActiveConnection({ chatId }: { chatId?: string }) {
  const { workspace } = useAgent();
  const [active, setActive] = useState<AntigravityState | null>(null);
  const [runtime, setRuntime] = useState('opencode');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = workspace && chatId ? { workspaceId: workspace.id, chatId } : null;
  useEffect(() => {
    if (!chatId) return;
    let live = true;
    void (async () => {
      const runtime = await request('runtime.get', { chatId });
      if (!live) return;
      setRuntime(runtime);
      if (runtime !== 'antigravity') return;
      const id = await request('connections.current', { chatId });
      const connection = (await request('connections.list', undefined)).find(
        (profile) => profile.id === id,
      );
      if (live) setName(connection?.name || 'Saved connection unavailable');
      if (input) {
        const next = await request('antigravity.state', input);
        if (live) setActive(next);
      }
    })().catch((error) => {
      if (live) setError(error.message);
    });
    return () => {
      live = false;
    };
  }, [chatId, workspace?.id]);
  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const mode = active?.options.find((option) => option.category === 'mode');
  if (!chatId) return null;
  return (
    <SettingsGroup
      icon={<MessageSquare size={20} />}
      title="Current conversation"
      id="active-connection"
      description="Existing conversations retain their runtime and saved connection."
    >
      <SettingsRow
        title={runtime === 'antigravity' ? name || 'Antigravity' : 'OpenCode'}
        description={
          runtime === 'antigravity'
            ? active?.phase === 'connected'
              ? 'Connected for model selection'
              : 'Connection can be resumed in its original workspace'
            : 'OpenCode manages its provider sign-in'
        }
      >
        {runtime === 'antigravity' &&
          input &&
          active &&
          (active.phase === 'connected' ? (
            <Button
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await request('antigravity.disconnect', input);
                  setActive(await request('antigravity.state', input));
                })
              }
            >
              Disconnect session
            </Button>
          ) : (
            <Button
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  const next = await request('antigravity.connect', input);
                  setActive(next);
                  if (next.error) throw Error(next.error);
                })
              }
            >
              Reconnect session
            </Button>
          ))}
      </SettingsRow>
      {input && mode && active?.phase === 'connected' && (
        <SettingsRow title="Native agent mode">
          <select
            aria-label="Native agent mode"
            disabled={busy}
            value={mode.currentValue}
            onChange={(event) => {
              const value = event.target.value;
              void act(async () =>
                setActive(
                  await request('antigravity.configure', {
                    ...input,
                    values: { [mode.id]: value },
                  }),
                ),
              );
            }}
          >
            {mode.values.map((value) => (
              <option key={value.value} value={value.value}>
                {value.name}
              </option>
            ))}
          </select>
        </SettingsRow>
      )}
      {error && <p role="alert">{error}</p>}
    </SettingsGroup>
  );
}
export function UsageSettings({ chatId }: { chatId?: string }) {
  const { state } = useAgent();
  const [profiles, setProfiles] = useState<ConnectionView[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void request('connections.list', undefined)
      .then((value) => {
        if (live) setProfiles(value);
      })
      .catch((error) => {
        if (live) setError(error.message);
      });
    return () => {
      live = false;
    };
  }, []);
  const session = state?.sessions.find((session) => session.chatId === chatId);
  const usage = session?.usage;
  const context = session?.contextUsage;
  const model = state?.catalogue.models.find(
    (model) => model.providerId === session?.providerId && model.id === session?.modelId,
  );
  return (
    <>
      <SettingsGroup
        icon={<ChartPie size={20} />}
        title="Conversation usage"
        id="conversation-usage"
        description="Usage appears when reported by the connected provider."
      >
        <SettingsRow
          title="OpenCode tokens"
          description={
            usage
              ? [
                  usage.input.toLocaleString() + ' input',
                  usage.output.toLocaleString() + ' output',
                  usage.reasoning.toLocaleString() + ' reasoning',
                ].join(' · ')
              : 'Token usage unavailable for this conversation.'
          }
        />
        <SettingsRow
          title="Model context"
          description={
            context &&
            !context.stale &&
            context.modelId === model?.id &&
            context.providerId === model.providerId
              ? context.used.toLocaleString() + ' tokens after the last response'
              : 'Current context usage unavailable.'
          }
        >
          {model?.contextLimit ? (
            <span>{model.contextLimit.toLocaleString()} token limit</span>
          ) : (
            <span>Limit unknown</span>
          )}
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup
        icon={<Gauge size={20} />}
        title="Provider limits"
        description="A configured model may still have access restrictions or incur charges. Confirm pricing with your provider before sending requests."
      >
        {profiles.map((profile) => (
          <SettingsRow
            key={profile.id}
            title={profile.name}
            description={profile.issue?.title || 'Remaining quota unknown'}
          >
            {profile.issue?.retryAfterSeconds != null && (
              <span>{profile.issue.retryAfterSeconds} seconds to retry</span>
            )}
            {profile.issue?.resetAt && (
              <span>Reset {new Date(profile.issue.resetAt).toLocaleString()}</span>
            )}
          </SettingsRow>
        ))}
        {error && <p role="alert">{error}</p>}
      </SettingsGroup>
      <SettingsGroup
        title="Recovery"
        description="Review continuation in your Antigravity conversation to prepare an OpenCode draft. Choose an authorized model and send when ready. Milo requires your approval for the handoff."
      />
    </>
  );
}

const providerLinks = [
  ['Antigravity terms', 'https://antigravity.google/terms'],
  ['Antigravity account guidance', 'https://antigravity.google/docs/faq'],
  ['Antigravity CLI setup', 'https://antigravity.google/docs/getting-started/'],
  ['Antigravity ACP documentation', 'https://antigravity.google/docs/ide/extensions/acp'],
  ['Gemini API terms', 'https://ai.google.dev/gemini-api/terms'],
  ['Gemini API pricing', 'https://ai.google.dev/gemini-api/docs/pricing'],
  ['OpenCode providers', 'https://opencode.ai/docs/providers/'],
  ['Electron license', 'https://github.com/electron/electron/blob/main/LICENSE'],
] as const;

export function ProviderInformation() {
  const { info, notify } = useMilo();
  const { state } = useAgent();
  const [nativeVersion, setNativeVersion] = useState('');
  useEffect(() => {
    let live = true;
    void request('antigravity.detect', undefined)
      .then((result) => {
        if (live) setNativeVersion(result.version || 'Unavailable');
      })
      .catch(() => {
        if (live) setNativeVersion('Unavailable');
      });
    return () => {
      live = false;
    };
  }, []);
  return (
    <>
      <SettingsGroup icon={<Info size={20} />} title="About Milo" id="provider-information" description="Version and what it is.">
        <SettingsRow
          title="Application"
          description={info?.version ? 'Milo v' + info.version : 'Version unavailable'}
        />
        <SettingsRow
          title="Installed runtimes"
          description={
            'OpenCode ' +
            (state?.version || 'not checked') +
            ' · Antigravity ' +
            (nativeVersion || 'checking')
          }
        />
        <SettingsRow
          title="Updates"
          description="Milo updates use a versioned Windows installer. Automatic updating is unavailable."
        />
      </SettingsGroup>
      <SettingsGroup
        icon={<Scale size={20} />}
        title="Legal and provider information"
        description="Milo’s terms and privacy policy are not yet published. External services have their own terms, usage limits and billing."
      >
        <ul className="settings-links" aria-label="Legal and provider links">
          {providerLinks.map(([label, url]) => (
            <li key={url}>
              <button type="button" onClick={() => void request('link.open', { url }).catch((error) => notify(error.message, true))}>
                {label}
              </button>
            </li>
          ))}
        </ul>
        <p>Electron and Chromium notices are included with the Windows distribution.</p>
        <p>
          Personal Antigravity sign-in is unavailable in Milo. API-key connections can load native
          session options. Antigravity coding is currently unavailable while workspace and tool
          permissions are being verified.
        </p>
      </SettingsGroup>
    </>
  );
}
