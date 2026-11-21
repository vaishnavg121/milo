import { useEffect, useState } from 'react';
import type { ConnectionView } from '../../../shared/connections';
import { request } from '../state';
import { useAgent } from '../agentState';
import { Button, Dialog } from './ui';
import { SettingsGroup } from './SettingsControls';
export function ConnectionManager({ onSelect }: { onSelect: (id: string) => void }) {
  const { workspace } = useAgent();
  const [profiles, setProfiles] = useState<ConnectionView[]>([]),
    [manage, setManage] = useState<string | null>(null),
    [adding, setAdding] = useState(false),
    [name, setName] = useState('');
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [onboarding, setOnboarding] = useState(false),
    [step, setStep] = useState(0);
  const [install, setInstall] = useState<Awaited<ReturnType<typeof status>> | null>(null);
  function status() {
    return request('antigravity.install', { action: 'state' });
  }
  async function refresh() {
    setProfiles(await request('connections.list', undefined));
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!onboarding) return;
    let live = true;
    const timer = setInterval(() => {
      void status()
        .then((s) => {
          if (live) setInstall(s);
        })
        .catch(() => {});
    }, 500);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [onboarding]);
  useEffect(() => {
    if (!onboarding || install?.phase !== 'complete') return;
    void run(async () => {
      const d = await request('antigravity.detect', undefined);
      if (!d.compatible)
        throw Error(d.error || 'The installed binary did not confirm ACP support.');
      setStep(2);
    });
  }, [install?.phase, onboarding]);
  const current = profiles.find((p) => p.id === manage);
  async function verify(profile: ConnectionView) {
    const workspaceId = workspace?.id || (await request('workspace.open', {}))?.activeId;
    if (!workspaceId) return;
    const result = await request('antigravity.inspect', { workspaceId, profileId: profile.id });
    if (result.error) throw Error(result.error);
    setStep(4);
  }
  return (
    <SettingsGroup
      title="Connections"
      id="connection-management"
      description="Separate API credentials from conversations. OpenCode keeps its own native authentication; Gemini API profiles use Antigravity ACP."
    >
      <div className="connection-heading">
        <Button
          onClick={() => {
            setAdding(true);
            setName('');
          }}
        >
          Add Connection
        </Button>
        <Button
          onClick={() => {
            setOnboarding(true);
            setStep(0);
          }}
        >
          Set up Antigravity
        </Button>
      </div>
      {error && (
        <p role="alert" className="inline-error">
          {error}
        </p>
      )}
      <div className="connection-grid">
        <article className="connection-card">
          <h3>OpenCode</h3>
          <p>Native-managed connection</p>
          <p>
            Manage providers and authentication in the existing OpenCode controls. No credentials
            are copied into these profiles.
          </p>
        </article>
        {profiles.map((p) => (
          <article className="connection-card" key={p.id} aria-label={`Connection ${p.name}`}>
            <div className="connection-heading">
              <h3>{p.name}</h3>
              {p.isDefault && <span className="settings-status">Default</span>}
            </div>
            <p>Antigravity ACP · Gemini API key</p>
            <strong>
              {p.issue
                ? p.issue.title
                : !p.keyPresent
                  ? 'Key required'
                  : p.verifiedAt
                    ? 'Metadata verified'
                    : 'Verification required'}
            </strong>
            <p>
              {p.options.find((o) => o.category === 'model')?.values.length || 0} discovered models
              · Quota unknown
            </p>
            <dl className="connection-summary">
              {(['model', 'thought_level'] as const).map((category) => {
                const option = p.options.find((o) => o.category === category);
                const value = option && p.defaults[option.id];
                return (
                  <div key={category}>
                    <dt>{category === 'model' ? 'Default model' : 'Default thinking'}</dt>
                    <dd>
                      {value
                        ? option?.values.find((v) => v.value === value)?.name || value
                        : option
                          ? 'Native default'
                          : 'Verify models first'}
                    </dd>
                  </div>
                );
              })}
            </dl>
            <small>
              {p.verifiedAt
                ? `Metadata checked ${new Date(p.verifiedAt).toLocaleString()}`
                : 'No successful metadata check yet'}
            </small>
            <Button
              onClick={() => {
                setManage(p.id);
                setName(p.name);
                onSelect(p.id);
              }}
            >
              Manage {p.name}
            </Button>
          </article>
        ))}
      </div>
      <details>
        <summary>Google and enterprise connections</summary>
        <p>
          Consumer Antigravity Google login and account switching are unavailable under the current
          third-party restrictions. Approved Gemini API keys are supported here. Enterprise OAuth
          and Agent Platform authentication require separate installed-interface verification and
          are not offered as working connections in this release.
        </p>
        <Button
          onClick={() => void request('link.open', { url: 'https://antigravity.google/docs/faq' })}
        >
          Official account guidance
        </Button>
      </details>
      {adding && (
        <Dialog title="Add API connection" close={() => setAdding(false)}>
          <p>
            Create a profile for an independently authorized Gemini API key. Keys can share provider
            quotas or billing projects.
          </p>
          <label>
            Connection name
            <input
              aria-label="Connection name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
            />
          </label>
          <Button
            disabled={busy || !name.trim()}
            onClick={() =>
              void run(async () => {
                const p = await request('connections.add', { name: name.trim() });
                setAdding(false);
                setManage(p.id);
                setName(p.name);
                onSelect(p.id);
              })
            }
          >
            Create connection
          </Button>
        </Dialog>
      )}
      {current && !onboarding && (
        <Dialog title={`Manage ${current.name}`} close={() => setManage(null)} wide>
          <p>
            Metadata verification does not send a model prompt or verify inference. Agent execution
            remains blocked pending workspace/tool verification.
          </p>
          <label>
            Connection name
            <input
              aria-label="Rename connection"
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="connection-heading">
            <Button
              disabled={busy || !name.trim()}
              onClick={() =>
                void run(async () => {
                  await request('connections.update', { id: current.id, name: name.trim() });
                })
              }
            >
              Save name
            </Button>
            <Button
              disabled={busy || current.isDefault}
              onClick={() =>
                void run(async () => {
                  await request('connections.update', { id: current.id, makeDefault: true });
                })
              }
            >
              Use for new chats
            </Button>
          </div>
          {current.issue && (
            <div role="alert">
              <strong>{current.issue.title}</strong>
              <p>{current.issue.message}</p>
              <p>
                {current.issue.retryAfterSeconds === null
                  ? 'Retry time unknown'
                  : `Provider retry delay: ${current.issue.retryAfterSeconds} seconds`}
              </p>
              <p>
                Existing drafts and project changes are preserved. No automatic account switch or
                retry occurs.
              </p>
            </div>
          )}
          <div className="connection-heading">
            <Button disabled={busy} onClick={() => void run(async () => verify(current))}>
              Verify metadata
            </Button>
            <Button
              onClick={() => {
                setOnboarding(true);
                setStep(2);
              }}
            >
              Configure this key
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  if (await request('connections.remove', { id: current.id })) setManage(null);
                })
              }
              variant="danger"
            >
              Remove connection
            </Button>
          </div>
          <details>
            <summary>Default model and session options</summary>
            <p>
              Defaults apply only to new sessions. Choose a model first, verify again if native
              dependent options change, and review the composer before sending.
            </p>
            {current.options.map((o) => (
              <label className="connection-default" key={o.id}>
                {o.name}
                <select
                  aria-label={`Default ${o.name}`}
                  value={current.defaults[o.id] || ''}
                  onChange={(e) =>
                    void run(async () => {
                      const defaults = { ...current.defaults };
                      if (e.target.value) defaults[o.id] = e.target.value;
                      else delete defaults[o.id];
                      await request('connections.update', { id: current.id, defaults });
                    })
                  }
                >
                  <option value="">Native default</option>
                  {o.values.map((v) => (
                    <option value={v.value} key={v.value}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </details>
          {error && <p role="alert">{error}</p>}
        </Dialog>
      )}
      {onboarding && (
        <Dialog title="Set up Antigravity" close={() => setOnboarding(false)}>
          <div className="connection-onboarding">
            <nav className="onboarding-steps" aria-label="Setup progress">
              {['Welcome', 'Install', 'Authenticate', 'Verify', 'Select model'].map((label, i) => (
                <span key={label} aria-current={i === step ? 'step' : undefined}>
                  {i + 1}. {label}
                </span>
              ))}
            </nav>
            {step === 0 && (
              <>
                <h3>Connect an approved runtime</h3>
                <p>
                  Use Google’s official CLI and an authorized Gemini API key. Consumer subscription
                  login is unavailable. OpenCode remains ready for coding while Antigravity
                  execution is being verified.
                </p>
                <Button
                  onClick={() =>
                    void run(async () => {
                      const d = await request('antigravity.detect', undefined);
                      setStep(d.installed && d.compatible ? 2 : 1);
                    })
                  }
                >
                  Check installation
                </Button>
              </>
            )}
            {step === 1 && (
              <>
                <h3>Install the official CLI</h3>
                <p>
                  Milo checks the official release manifest, SHA-512 and any Windows signature.
                  Existing installations are never overwritten. Review the native approval before
                  installing.
                </p>
                <Button
                  disabled={
                    busy ||
                    (!!install &&
                      ['checking', 'downloading', 'verifying', 'installing'].includes(
                        install.phase,
                      ))
                  }
                  onClick={() =>
                    void run(async () => {
                      setInstall(await request('antigravity.install', { action: 'start' }));
                    })
                  }
                >
                  Install Antigravity CLI
                </Button>
                <Button
                  onClick={() =>
                    void run(async () => {
                      const d = await request('antigravity.detect', undefined);
                      if (!d.compatible)
                        throw Error(
                          d.error ||
                            'This version is not compatible. Use the official update guide.',
                        );
                      setStep(2);
                    })
                  }
                >
                  Check again
                </Button>
                {install && (
                  <p role="status">
                    {install.phase} · {install.bytes.toLocaleString()} bytes{' '}
                    {install.version && `· ${install.version}`}
                  </p>
                )}
                {install?.error && <p role="alert">{install.error}</p>}
                {install &&
                  ['checking', 'downloading', 'verifying', 'installing'].includes(
                    install.phase,
                  ) && (
                    <Button
                      onClick={() => void request('antigravity.install', { action: 'cancel' })}
                    >
                      Cancel installation
                    </Button>
                  )}
                <Button
                  onClick={() =>
                    void request('link.open', {
                      url: 'https://antigravity.google/docs/getting-started/',
                    })
                  }
                >
                  Official installation guide
                </Button>
              </>
            )}
            {step === 2 && (
              <>
                <h3>Configure an API key</h3>
                <p>
                  Enter an approved Gemini API key in the hidden setup prompt. Milo encrypts the
                  saved key on this Windows account. Keep keys out of conversations.
                </p>
                <label>
                  Connection
                  <select
                    aria-label="Setup connection"
                    value={manage || profiles.find((p) => p.isDefault)?.id || ''}
                    onChange={(e) => {
                      setManage(e.target.value);
                      onSelect(e.target.value);
                    }}
                  >
                    {profiles.map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  onClick={() =>
                    void run(async () => {
                      const p =
                        profiles.find((p) => p.id === manage) || profiles.find((p) => p.isDefault);
                      if (!p) throw Error('Add a connection first.');
                      const workspaceId =
                        workspace?.id || (await request('workspace.open', {}))?.activeId;
                      if (workspaceId) {
                        await request('antigravity.setup', {
                          workspaceId,
                          action: 'key',
                          profileId: p.id,
                        });
                        setOnboarding(false);
                        setManage(null);
                      }
                    })
                  }
                >
                  Open hidden key prompt
                </Button>
                <Button
                  onClick={() => {
                    setStep(3);
                  }}
                >
                  Key already configured
                </Button>
              </>
            )}
            {step === 3 && (
              <>
                <h3>Verify connection metadata</h3>
                <p>
                  This initializes ACP and discovers actual model and thinking options. It does not
                  consume a model response request.
                </p>
                <Button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const p =
                        profiles.find((p) => p.id === manage) || profiles.find((p) => p.isDefault);
                      if (!p) throw Error('Add a connection first.');
                      await verify(p);
                    })
                  }
                >
                  Verify authorized connection
                </Button>
              </>
            )}
            {step === 4 && (
              <>
                <h3>Choose your model in the composer</h3>
                <p>
                  Metadata is verified. Open the model button → Change runtime → Antigravity,
                  connect the conversation and choose the actual model, thinking and native mode.
                  Coding is not marked ready until execution and permissions are verified.
                </p>
                <Button
                  onClick={() => {
                    setOnboarding(false);
                    setManage(null);
                  }}
                >
                  Done
                </Button>
              </>
            )}
            {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
            {error && <p role="alert">{error}</p>}
          </div>
        </Dialog>
      )}
    </SettingsGroup>
  );
}
