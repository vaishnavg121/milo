import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { modelHealth, variantLabel, type AgentModel } from '../../../shared/agent';
import { useAgent } from '../agentState';
import { request } from '../state';
import { Button, Dialog } from './ui';
import { ChoiceSelect } from './ChoiceSelect';
import { useMilo } from '../state';
export type SessionChoice = {
  providerId: string;
  modelId: string;
  agentId: string;
  variantId: string | null;
};
export function SessionToolbar({
  value,
  change,
  disabled = false,
  detailed = false,
}: {
  value: SessionChoice;
  change: (v: SessionChoice) => void;
  disabled?: boolean;
  detailed?: boolean;
}) {
  const { state } = useAgent();
  const { notify } = useMilo();
  const [picker, setPicker] = useState(false);
  const model = state?.catalogue.models.find(
    (m) => m.id === value.modelId && m.providerId === value.providerId,
  );
  const agent = state?.catalogue.agents.find((a) => a.id === value.agentId);
  const provider = state?.catalogue.providers.find((p) => p.id === value.providerId);
  return (
    <>
      <div className="session-toolbar" aria-label="OpenCode session configuration">
        <span className="session-brand" title="Coding-agent runtime">
          OpenCode
        </span>
        <button
          type="button"
          className="provider-trigger"
          disabled={disabled}
          onClick={() => setPicker(true)}
          aria-label="Choose inference provider"
        >
          {provider?.name || 'Provider'}
          <span>⌄</span>
        </button>
        <Button
          type="button"
          disabled={disabled}
          onClick={() => setPicker(true)}
          aria-label="Choose OpenCode model"
          title={`OpenCode · ${provider?.name || 'Choose provider'} · ${model?.name || 'Choose model'}${model ? ' · ' + modelHealth(model) : ''}`}
        >
          {model && (
            <span
              className={`health-dot health-${modelHealth(model).toLowerCase()}`}
              role="img"
              aria-label={`Model ${modelHealth(model)}`}
              title={`${modelHealth(model)} · OpenCode · ${value.providerId}/${value.modelId}`}
            />
          )}
          <span className="model-choice-label">
            {model?.name || value.modelId || 'Choose model'}
          </span>
        </Button>
        <label>
          Agent
          <ChoiceSelect
            label="OpenCode agent"
            disabled={disabled}
            value={value.agentId}
            options={[
              ...(!value.agentId ? [{ id: '', label: 'Agent' }] : []),
              ...(state?.catalogue.agents.map((a) => ({ id: a.id, label: a.name })) || []),
            ]}
            change={(id) => change({ ...value, agentId: id })}
          />
        </label>
        <label>
          Thinking effort
          <ChoiceSelect
            label="OpenCode thinking effort"
            disabled={disabled || !model}
            value={value.variantId || ''}
            options={[
              { id: '', label: 'Default' },
              ...(model?.variants.map((id) => ({ id, label: variantLabel(id) })) || []),
            ]}
            change={(id) => change({ ...value, variantId: id || null })}
          />
        </label>
        {detailed && Boolean(provider?.profiles?.length) && (
          <Button
            type="button"
            disabled={disabled || !value.providerId}
            onClick={() => setPicker(true)}
            aria-label="Provider account profiles"
          >
            {provider?.profiles?.length
              ? provider.profiles.map((p) => `${p.label} (${p.type})`).join(', ')
              : 'Profile not reported'}
          </Button>
        )}
      </div>
      {agent?.modelOverride && (
        <small className="agent-mode-note">
          {agent.name} has a configured default of {agent.modelOverride.providerId}/
          {agent.modelOverride.modelId}
          {agent.modelOverride.variantId ? `#${agent.modelOverride.variantId}` : ''}. OpenCode v2
          keeps the session's explicit model independent.
        </small>
      )}
      {picker &&
        createPortal(
          <ModelPicker
            value={value}
            initialDetailed={detailed}
            close={() => setPicker(false)}
            select={(m) => {
              if (value.variantId && !m.variants.includes(value.variantId))
                notify(
                  `${variantLabel(value.variantId)} is not supported by ${m.name}. Using its OpenCode default.`,
                );
              change({
                ...value,
                providerId: m.providerId,
                modelId: m.id,
                variantId:
                  value.variantId && m.variants.includes(value.variantId) ? value.variantId : null,
              });
              setPicker(false);
            }}
          />,
          document.body,
        )}
    </>
  );
}
export function ModelPicker({
  value,
  select,
  close,
  initialDetailed = false,
}: {
  value: SessionChoice;
  select: (model: AgentModel) => void;
  close: () => void;
  initialDetailed?: boolean;
}) {
  const { workspace, state, busy, run } = useAgent();
  const [detailed, setDetailed] = useState(initialDetailed);
  const [query, setQuery] = useState(''),
    [providerId, setProvider] = useState(''),
    [filter, setFilter] = useState<
      'all' | 'ready' | 'setup' | 'favorites' | 'recent' | 'project' | 'connected'
    >('project'),
    [offset, setOffset] = useState(0),
    [items, setItems] = useState<AgentModel[]>([]),
    [total, setTotal] = useState(0),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false),
    [requested, setRequested] = useState<AgentModel | null>(
      () =>
        state?.catalogue.models.find(
          (m) => m.id === value.modelId && m.providerId === value.providerId,
        ) || null,
    ),
    [auth, setAuth] = useState(false),
    [testing, setTesting] = useState(false),
    [ack, setAck] = useState(false),
    [notice, setNotice] = useState('');
  const provider = state?.catalogue.providers.find((p) => p.id === requested?.providerId);
  const testable = Boolean(
    requested?.inProject && requested.enabled && requested.auth !== 'required',
  );
  const selectable = Boolean(
    testable &&
    requested &&
    !['AUTH_REQUIRED', 'DISABLED', 'UNAVAILABLE', 'UNKNOWN'].includes(requested.readiness),
  );
  useEffect(() => {
    setOffset(0);
  }, [query, providerId, filter]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    const timer = setTimeout(() => {
      if (!workspace) return;
      void request('agent.models', { workspaceId: workspace.id, query, providerId, filter, offset })
        .then((r) => {
          if (live) {
            setItems(r.items);
            setTotal(r.total);
            setError('');
          }
        })
        .catch((e) => {
          if (live) setError(e.message);
        })
        .finally(() => {
          if (live) setLoading(false);
        });
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, providerId, filter, offset, workspace?.id, state?.catalogue.revision]);
  async function startAuth(action: 'login' | 'profiles') {
    if (!workspace || !requested) return;
    setError('');
    const result = await run(() =>
      request('agent.auth', {
        workspaceId: workspace.id,
        providerId: requested.providerId,
        action,
      }),
    );
    if (result) {
      setAuth(true);
      setNotice(result.message);
    }
  }
  async function finish() {
    if (!workspace || !requested) return;
    const previous = requested;
    const result = await run(async () => {
      await request('agent.refresh', {
        workspaceId: workspace.id,
        requested: { providerId: previous.providerId, modelId: previous.id },
      });
      return request('agent.models', {
        workspaceId: workspace.id,
        query: previous.id,
        providerId: previous.providerId,
        filter: 'project',
        offset: 0,
      });
    });
    const exact = result?.items.find(
      (m) => m.id === previous.id && m.providerId === previous.providerId,
    );
    if (exact?.inProject && exact.auth !== 'required') {
      select(exact);
    } else {
      setError(
        'The requested model is not enabled/configured yet. Previous session settings are preserved. Complete OpenCode setup or cancel.',
      );
    }
  }
  async function test() {
    if (!workspace || !requested || !ack) return;
    const m = requested;
    setTesting(true);
    const result = await run(() =>
      request('agent.test', {
        workspaceId: workspace.id,
        providerId: m.providerId,
        modelId: m.id,
        variantId: m.variants.includes(value.variantId || '') ? value.variantId : null,
        acknowledgeUsage: true,
      }),
    );
    setTesting(false);
    if (result?.kind === 'cancelled') {
      setNotice(result.error);
      return;
    }
    if (result) {
      setRequested({ ...m, readiness: result.state, verification: result, error: result.error });
      setNotice(
        result.kind === 'success'
          ? 'Real inference succeeded.'
          : 'Inference did not succeed. See the classified result below.',
      );
    }
  }
  if (!detailed)
    return (
      <Dialog title="OpenCode models" close={close}>
        <div className="quick-model-picker">
          <p className="quick-model-intro">Find the right model for this conversation.</p>
          <div className="quick-model-search">
            <input
              autoFocus
              aria-label="Search OpenCode models"
              placeholder="Search models…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="Filter models by provider"
              value={providerId}
              onChange={(e) => setProvider(e.target.value)}
            >
              <option value="">All providers</option>
              {state?.catalogue.providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <nav aria-label="Model lists" className="quick-model-tabs">
            {[
              ['project', 'Configured'],
              ['favorites', 'Favorites'],
              ['recent', 'Recent'],
              ['all', 'All models'],
            ].map(([id, label]) => (
              <button
                key={id}
                aria-pressed={filter === id}
                onClick={() => setFilter(id as typeof filter)}
              >
                {label}
              </button>
            ))}
          </nav>
          {error && (
            <p role="alert" className="inline-error">
              {error}
            </p>
          )}
          <div className="quick-model-list" role="listbox" aria-label="Models" aria-busy={loading}>
            {items.map((m) => (
              <button
                key={`${m.providerId}/${m.id}`}
                type="button"
                role="option"
                aria-label={`${m.providerId}/${m.id}`}
                aria-selected={requested?.id === m.id && requested?.providerId === m.providerId}
                onClick={() => {
                  setRequested(m);
                  setAck(false);
                  setNotice('');
                }}
              >
                <span
                  className={`health-dot health-${modelHealth(m).toLowerCase()}`}
                  title={modelHealth(m)}
                  aria-label={modelHealth(m)}
                />
                <span>
                  <strong>{m.name}</strong>
                  <small>
                    {state?.catalogue.providers.find((p) => p.id === m.providerId)?.name ||
                      m.providerId}
                  </small>
                </span>
                <span className="quick-model-state">
                  {modelHealth(m) === 'VERIFIED'
                    ? 'Verified'
                    : modelHealth(m) === 'CONFIGURED'
                      ? 'Configured'
                      : modelHealth(m) === 'ERROR'
                        ? 'Error'
                        : 'Setup'}
                </span>
              </button>
            ))}
            {!loading && !items.length && (
              <p className="quick-empty">
                No models here. Choose another provider or browse All models.
              </p>
            )}
          </div>
          <div className="quick-pagination">
            <button
              disabled={!offset || loading}
              onClick={() => setOffset(Math.max(0, offset - 60))}
            >
              Previous
            </button>
            <small>
              {total ? `${offset + 1}–${Math.min(offset + 60, total)} of ${total}` : 'No models'}
            </small>
            <button
              disabled={offset + 60 >= total || loading}
              onClick={() => setOffset(offset + 60)}
            >
              Next
            </button>
          </div>
          <footer className="quick-model-footer">
            <button className="arrow-link" onClick={() => setDetailed(true)}>
              Model details & setup
            </button>
            <Button
              variant="primary"
              disabled={!selectable || busy}
              onClick={() => requested && select(requested)}
            >
              Select model
            </Button>
          </footer>
        </div>
      </Dialog>
    );
  return (
    <Dialog
      title="OpenCode models"
      wide
      close={() => {
        if (!busy) close();
      }}
    >
      <div className="model-picker">
        <button
          className="arrow-link"
          disabled={testing || busy}
          onClick={() => setDetailed(false)}
        >
          ← Quick selection
        </button>
        <div className="model-search">
          <input
            autoFocus
            aria-label="Search OpenCode models"
            value={query}
            placeholder="Search model name or exact ID…"
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Filter models by provider"
            value={providerId}
            onChange={(e) => setProvider(e.target.value)}
          >
            <option value="">All providers</option>
            {state?.catalogue.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <Button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(() => request('agent.refresh', { workspaceId: workspace!.id, broader: true }))
          }
        >
          Refresh discovery
        </Button>
        <div className="model-filters" role="tablist" aria-label="Model filters">
          {(
            [
              ['project', 'This Project'],
              ['all', 'All Models'],
              ['ready', 'Ready to Use'],
              ['connected', 'Connected Models'],
              ['setup', 'Setup Required'],
              ['favorites', 'Favorites'],
              ['recent', 'Recently Used'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        <p className="catalogue-source">
          Project models come from installed OpenCode. Broader catalogue: {state?.catalogue.source}{' '}
          · snapshot {state?.catalogue.retrievedAt || 'unknown'}. Catalogue presence does not prove
          authentication or inference.
        </p>
        <div className="model-browser">
          <div className="model-results">
            <div
              role="listbox"
              aria-label="Discoverable OpenCode models"
              onKeyDown={(e) => {
                if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
                e.preventDefault();
                const buttons = [
                  ...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=option]'),
                ];
                const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
                buttons[
                  (index + (e.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length
                ]?.focus();
              }}
            >
              {items.map((m) => (
                <div className="model-result" key={`${m.providerId}/${m.id}`}>
                  <button
                    role="option"
                    className="model-row"
                    aria-label={`${m.providerId}/${m.id}`}
                    aria-selected={requested?.id === m.id && requested.providerId === m.providerId}
                    onClick={() => {
                      setRequested(m);
                      setAuth(false);
                      setAck(false);
                      setNotice('');
                    }}
                  >
                    <strong>{m.name}</strong>
                    <small>
                      {state?.catalogue.providers.find((p) => p.id === m.providerId)?.name ||
                        m.providerId}
                    </small>
                    <span
                      className={`health-dot health-${modelHealth(m).toLowerCase()}`}
                      title={modelHealth(m)}
                      aria-label={modelHealth(m)}
                    />
                  </button>
                  <button
                    className="model-favorite"
                    aria-label={`${m.favorite ? 'Unfavorite' : 'Favorite'} ${m.providerId}/${m.id}`}
                    onClick={() =>
                      void run(() =>
                        request('agent.favorite', {
                          workspaceId: workspace!.id,
                          providerId: m.providerId,
                          modelId: m.id,
                          favorite: !m.favorite,
                        }),
                      )
                    }
                  >
                    {m.favorite ? '★' : '☆'}
                  </button>
                </div>
              ))}
            </div>
            {loading && <p role="status">Discovering models…</p>}
            {!loading && !items.length && (
              <p>No matching models. Try All Models or another provider.</p>
            )}
            <div className="model-pagination">
              <Button
                type="button"
                disabled={offset === 0 || loading}
                onClick={() => setOffset(Math.max(0, offset - 60))}
              >
                Previous
              </Button>
              <small>
                {total ? `${offset + 1}–${Math.min(offset + 60, total)} of ${total}` : '0 models'}
              </small>
              <Button
                type="button"
                disabled={offset + 60 >= total || loading}
                onClick={() => setOffset(offset + 60)}
              >
                Next
              </Button>
            </div>
          </div>
          <section className="model-details" aria-label="Selected model details">
            {requested ? (
              <>
                <span className="model-state">{modelHealth(requested)}</span>
                <h3>{requested.name}</h3>
                <code>
                  {requested.providerId}/{requested.id}
                </code>
                <dl>
                  <dt>API model ID reported by OpenCode</dt>
                  <dd>{requested.apiModelId || requested.id}</dd>
                  <dt>Provider</dt>
                  <dd>
                    {provider?.name || requested.providerId} · {requested.providerId}
                  </dd>
                  <dt>Connection / authentication</dt>
                  <dd>
                    {requested.connected === null
                      ? 'Not reported'
                      : requested.connected
                        ? 'Connection metadata present'
                        : 'No saved connection reported'}{' '}
                    · {requested.auth}
                  </dd>
                  <dt>Enabled in this project</dt>
                  <dd>{requested.inProject ? 'Yes' : 'No'}</dd>
                  <dt>Last inference attempt · historical evidence</dt>
                  <dd>
                    {requested.verification
                      ? `${requested.verification.state} · ${requested.verification.kind} · ${new Date(requested.verification.at).toLocaleString()} · variant ${requested.verification.variantId || 'Default'}`
                      : 'Never verified by Milo'}
                  </dd>
                  <dt>Last verified inference</dt>
                  <dd>
                    {requested.verification?.lastVerifiedAt ||
                      (requested.verification?.state === 'VERIFIED'
                        ? requested.verification.at
                        : 'Never')}
                  </dd>
                  <dt>OpenCode-reported variants</dt>
                  <dd>
                    {requested.variants.length
                      ? requested.variants.join(', ')
                      : 'Default · no configurable variants reported'}
                  </dd>
                  <dt>Reported capabilities</dt>
                  <dd>
                    Tools:{' '}
                    {requested.capabilities.tools === null
                      ? 'Unknown'
                      : requested.capabilities.tools
                        ? 'Yes'
                        : 'No'}{' '}
                    · Input: {requested.capabilities.input.join(', ') || 'Unknown'} · Output:{' '}
                    {requested.capabilities.output.join(', ') || 'Unknown'}
                  </dd>
                  <dt>Reported price per million tokens</dt>
                  <dd>
                    Input {requested.inputCost === null ? 'Unknown' : `$${requested.inputCost}`} ·
                    Output {requested.outputCost === null ? 'Unknown' : `$${requested.outputCost}`}{' '}
                    · Not subscription quota.
                  </dd>
                  <dt>Authentication methods</dt>
                  <dd>
                    {provider?.methods?.map((m) => (
                      <span className="auth-method" key={`${m.type}/${m.label}`}>
                        {m.label} · {m.type}
                      </span>
                    )) || 'Not exposed'}
                  </dd>
                  <dt>Reported profiles</dt>
                  <dd>
                    {provider?.profiles?.length
                      ? provider.profiles.map((p) => (
                          <p key={p.id}>
                            {p.label} · {p.type}
                            {p.needsAuth ? ' · needs authentication' : ''}
                            <small>{p.id}</small>
                          </p>
                        ))
                      : 'No profile identity exposed. Local runtimes or credential chains may not report a saved account.'}
                  </dd>
                </dl>
                {requested.error && (
                  <p className="agent-error" role="alert">
                    {requested.error}
                  </p>
                )}
                <div className="model-provider-actions">
                  <Button
                    type="button"
                    disabled={busy || !provider?.integrationId}
                    onClick={() => void startAuth('login')}
                  >
                    Connect Provider / Configure
                  </Button>
                  <Button
                    type="button"
                    disabled={busy || !provider?.integrationId}
                    onClick={() => void startAuth('profiles')}
                  >
                    Manage profiles in OpenCode
                  </Button>
                </div>
                <p className="catalogue-source">
                  Authentication runs in a separate OpenCode-owned terminal. Milo never receives its
                  input/output. Account changes affect OpenCode's native active profile; no
                  per-session secret or account pool is created.
                </p>
                {auth && (
                  <div className="auth-return">
                    <p>{notice}</p>
                    <Button type="button" disabled={busy} onClick={() => void finish()}>
                      Refresh & select requested model
                    </Button>
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setAuth(false);
                        setNotice(
                          'Configuration selection cancelled. Previous model is unchanged; any credentials already saved in the native terminal remain managed by OpenCode.',
                        );
                      }}
                    >
                      Cancel configuration
                    </Button>
                  </div>
                )}
                <label className="test-consent">
                  <input
                    type="checkbox"
                    checked={ack}
                    disabled={busy || !testable}
                    onChange={(e) => setAck(e.target.checked)}
                  />
                  Test Connection sends one short prompt in this workspace and may incur usage.
                  OpenCode may include project instructions; tools are denied.
                </label>
                <Button
                  type="button"
                  disabled={busy || !ack || !testable}
                  onClick={() => void test()}
                >
                  {busy ? 'Working…' : 'Test Connection'}
                </Button>
                {testing && (
                  <Button
                    type="button"
                    onClick={() =>
                      void request('agent.test.cancel', { workspaceId: workspace!.id }).then(() =>
                        setNotice('Cancellation requested; waiting for OpenCode cleanup.'),
                      )
                    }
                  >
                    Cancel connection test
                  </Button>
                )}
                {notice && !auth && <p role="status">{notice}</p>}
              </>
            ) : (
              <p>
                Select a model to inspect configuration, authentication and inference readiness.
              </p>
            )}
          </section>
        </div>
        {error && (
          <p role="alert" className="agent-error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <Button type="button" disabled={busy} onClick={close}>
            Cancel · keep previous model
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={busy || !requested}
            onClick={() => {
              if (requested) {
                if (selectable) select(requested);
                else void startAuth('login');
              }
            }}
          >
            {selectable ? 'Select model' : 'Configure & Select'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
