import { compareProviders, compareModels } from '../../../shared/modelOrder';
import { useState, useEffect } from 'react';
import {
  modelHealth,
  variantLabel,
  type AgentModel,
  type ModelVerification,
} from '../../../shared/agent';
import { useAgent } from '../agentState';
import { request, useMilo } from '../state';
import { SettingsGroup, SettingsRow } from './SettingsControls';
import { safeDetail } from '../../../shared/diagnostics';
import { Button, Dialog } from './ui';
import { AgentVersion } from './AgentVersion';
import { ModelPicker } from './ModelPicker';
export function ModelDiagnostics({ startConnecting = false }: { startConnecting?: boolean }) {
  const { data, refresh } = useMilo();
  const [providerDetails, setProviderDetails] = useState(false),
    [inspected, setInspected] = useState<AgentModel | null>(null),
    [checkedAt, setCheckedAt] = useState<string | null>(null),
    [diagnostics, setDiagnostics] = useState(false);
  const { state, workspace, run, busy, error } = useAgent();
  const [models, setModels] = useState<AgentModel[]>([]),
    [query, setQuery] = useState(''),
    [provider, setProvider] = useState(''),
    [filter, setFilter] = useState('all'),
    [selected, setSelected] = useState<string[]>([]),
    [ack, setAck] = useState(false),
    [timeout, setTimeoutMs] = useState(45),
    [budget, setBudget] = useState(120),
    [results, setResults] = useState<ModelVerification[]>([]),
    [message, setMessage] = useState(''),
    [offset, setOffset] = useState(0);
  const [choice, setChoice] = useState({
    providerId: '',
    modelId: '',
    agentId: '',
    variantId: null as string | null,
  });
  useEffect(() => {
    setModels([]);
    setSelected([]);
    setResults([]);
    setAck(false);
    setOffset(0);
    setCheckedAt(null);
    setInspected(null);
  }, [workspace?.id]);
  const key = (m: AgentModel) => `${m.providerId}/${m.id}`,
    eligible = (m: AgentModel) =>
      m.inProject &&
      m.auth === 'configured' &&
      m.inputCost === 0 &&
      m.outputCost === 0 &&
      m.capabilities.input.includes('text') &&
      m.capabilities.output.includes('text');
  async function load() {
    const result = await run(async () => {
      if (!workspace) throw Error('Open an audit workspace first.');
      if (!['ready', 'setup-required'].includes(state?.phase || ''))
        await request('agent.connect', { workspaceId: workspace.id });
      else await request('agent.refresh', { workspaceId: workspace.id });
      return request('agent.audit', { workspaceId: workspace.id });
    });
    if (result) {
      setModels(result.models.slice().sort(compareModels));
      setCheckedAt(new Date().toISOString());
      setMessage(
        `${result.models.length} model entries. Metadata only; no inference was submitted.`,
      );
    }
  }
  const filtered = models.filter(
    (m) =>
      (!provider || m.providerId === provider) &&
      `${m.name} ${m.id} ${m.providerId}`.toLowerCase().includes(query.toLowerCase()) &&
      (filter === 'all' || (filter === 'configured' && m.inProject) || filter === modelHealth(m)),
  );
  useEffect(() => {
    if (offset >= filtered.length && offset) setOffset(0);
  }, [filtered.length, offset]);
  async function verify() {
    if (!workspace || !ack || !selected.length) return;
    const choices = models.filter((m) => selected.includes(key(m)));
    const result = await run(() =>
      request('agent.verifyBatch', {
        workspaceId: workspace.id,
        models: choices.map((m) => ({ providerId: m.providerId, modelId: m.id })),
        timeoutMs: timeout * 1000,
        budgetMs: budget * 1000,
        acknowledgeUsage: true,
      }),
    );
    if (result) {
      setResults(result);
      const report = await request('agent.audit', { workspaceId: workspace.id });
      setModels(report.models);
      setMessage(
        `Completed ${result.length}/${choices.length} requested tests. Remaining models were not attempted after budget/cancellation/service limits.`,
      );
    }
  }
  return (
    <section className="model-diagnostics">
      {providerDetails && (
        <ModelPicker
          initialDetailed
          value={state?.selected || choice}
          close={() => setProviderDetails(false)}
          select={(m) => {
            const next = {
              providerId: m.providerId,
              modelId: m.id,
              agentId: state?.selected?.agentId || choice.agentId,
              variantId:
                state?.selected?.variantId && m.variants.includes(state.selected.variantId)
                  ? state.selected.variantId
                  : null,
            };
            if (state?.selected && workspace)
              void run(() =>
                request('agent.configure', {
                  workspaceId: workspace.id,
                  id: state.selected!.id,
                  ...next,
                }),
              );
            else {
              setChoice(next);
              setMessage(`${m.name} is configured. Choose it in your conversation to start.`);
            }
            setProviderDetails(false);
          }}
        />
      )}
      {message && (
        <p role="status" className="page-message">
          {message}
        </p>
      )}
      <SettingsGroup
        title="Connection"
        description="The OpenCode service, and the folder it works in."
        id="runtime-management"
      >
        <SettingsRow
          title="OpenCode"
          description={`${state?.installed ? 'Installed' : state?.installed === false ? 'Not installed' : 'Checking…'}${state?.version ? ' · v' + state.version : ''} · ${state?.phase || 'disconnected'}`}
        >
          <span className={`runtime-status ${state?.phase === 'ready' ? 'is-ready' : ''}`}>
            {state?.phase === 'ready'
              ? 'Connected'
              : state?.phase === 'setup-required'
                ? 'Setup required'
                : 'Not connected'}
          </span>
        </SettingsRow>
        <AgentVersion agent="opencode" version={`${state?.version} ${state?.phase}`} />
        <SettingsRow
          title="Workspace"
          description={
            workspace?.path || 'Choose a workspace to load its project-specific configuration.'
          }
        >
          <Button disabled={busy} onClick={() => void run(() => request('workspace.open', {}))}>
            Choose audit workspace
          </Button>
        </SettingsRow>
          <SettingsRow
            title="Service status"
            description={`${state?.phase || 'Disconnected'} · Last metadata check: ${checkedAt ? new Date(checkedAt).toLocaleString() : 'Not checked in this view'}`}
          >
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const workspaceId =
                    workspace?.id || (await request('workspace.open', {}))?.activeId;
                  if (!workspaceId) return;
                  const r = await request('agent.connect', { workspaceId });
                  setCheckedAt(new Date().toISOString());
                  return r;
                })
              }
            >
              {state?.phase === 'ready' ? 'Reconnect OpenCode' : 'Connect OpenCode'}
            </Button>
            <Button
              disabled={busy || !state || state.phase === 'disconnected'}
              onClick={() => void run(() => request('agent.disconnect', undefined))}
            >
              Disconnect OpenCode
            </Button>
          </SettingsRow>
          <SettingsRow
            title="Native provider setup"
            description="Authentication stays with OpenCode. No credentials are stored by Milo."
          >
            <Button
              disabled={
                !workspace || busy || !['ready', 'setup-required'].includes(state?.phase || '')
              }
              onClick={() => setProviderDetails(true)}
            >
              Providers &amp; model details
            </Button>
          </SettingsRow>
      </SettingsGroup>
      {error && (
        <p className="inline-error" role="alert">
          {safeDetail(error)}
        </p>
      )}
      <SettingsGroup
        title="Inference providers"
        description="Authentication and model availability are project-specific."
        id="provider-management"
      >
        {state?.catalogue.providers.length ? (
          state.catalogue.providers
            .slice()
            .sort(compareProviders)
            .map((p) => (
              <SettingsRow
                key={p.id}
                title={p.name}
                description={`${p.auth === 'configured' ? 'Authentication configured' : p.auth === 'required' ? 'Setup required' : 'Authentication unknown'} · ${p.inProject ? 'available in this project' : 'not enabled in this project'}`}
              >
                <Button
                  disabled={busy || !workspace || !p.integrationId}
                  onClick={() =>
                    void run(async () => {
                      const r = await request('agent.auth', {
                        workspaceId: workspace!.id,
                        providerId: p.id,
                        action: 'login',
                      });
                      setMessage(r.message);
                      return r;
                    })
                  }
                >
                  Configure {p.name}
                </Button>
              </SettingsRow>
            ))
        ) : (
          <p className="settings-empty">
            Refresh Metadata to discover providers for this workspace.
          </p>
        )}
      </SettingsGroup>
      <SettingsGroup
        title="Primary agents"
        description="Agent modes are independent of the inference provider."
      >
        {state?.catalogue.agents.length ? (
          state.catalogue.agents.map((a) => (
            <SettingsRow
              key={a.id}
              title={a.name}
              description={
                a.id === 'plan'
                  ? 'Plan uses the existing OpenCode agent rules.'
                  : a.id === 'build'
                    ? 'Build uses the existing OpenCode agent rules.'
                    : safeDetail(a.description || 'Configured primary agent.')
              }
            >
              <span className="settings-status">{a.mode}</span>
            </SettingsRow>
          ))
        ) : (
          <p className="settings-empty">
            Build, Plan and configured primary agents appear after connecting OpenCode.
          </p>
        )}
      </SettingsGroup>
      <SettingsGroup
        title="New OpenCode conversations"
        id="opencode-defaults"
        description="Save the currently selected session’s model, agent and thinking level as defaults."
      >
        <SettingsRow
          title="Default configuration"
          description={
            data.preferences.openCodeDefaults
              ? [
                  data.preferences.openCodeDefaults.modelId,
                  data.preferences.openCodeDefaults.agentId,
                  data.preferences.openCodeDefaults.variantId || 'Default',
                ].join(' · ')
              : 'Choose a model in each conversation.'
          }
        >
          <Button
            disabled={!state?.selected || busy}
            onClick={() =>
              void run(async () => {
                const { providerId, modelId, agentId, variantId } = state!.selected!;
                await request('preferences.update', {
                  openCodeDefaults: { providerId, modelId, agentId, variantId },
                });
                await refresh();
              })
            }
          >
            Use current selection for new chats
          </Button>
          {data.preferences.openCodeDefaults && (
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await request('preferences.update', { openCodeDefaults: null });
                  await refresh();
                })
              }
            >
              Clear default
            </Button>
          )}
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title="Model catalog" id="model-catalog" description="Every model OpenCode reports, and whether it has worked here.">
      <section className="model-catalog" aria-label="Model catalog">
        <div className="settings-section-actions">
          <p>Metadata refresh never submits an inference request.</p>
          <Button disabled={!workspace || busy} onClick={() => void load()}>
            Refresh Metadata
          </Button>
        </div>
        <p role="status">
          {message || 'Choose a folder, then refresh metadata. No inference is automatic.'}
        </p>
        <div className="diagnostic-filters">
          <input
            aria-label="Search model audit"
            placeholder="Search exact ID or model name"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOffset(0);
            }}
          />
          <select
            aria-label="Audit provider"
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">All providers</option>
            {[...new Set(models.map((m) => m.providerId))].sort().map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <select
            aria-label="Audit status"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setOffset(0);
            }}
          >
            {[
              'all',
              'configured',
              'VERIFIED',
              'CONFIGURED',
              'SETUP_REQUIRED',
              'UNAVAILABLE',
              'ERROR',
              'UNKNOWN',
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        {models.length > 0 ? (
          <div className="diagnostic-table">
            <table>
              <thead>
                <tr>
                  {diagnostics && <th>Test</th>}
                  <th>Provider / model</th>
                  <th>Status</th>
                  <th>Project</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(offset, offset + 60).map((m) => (
                  <tr key={key(m)}>
                    {diagnostics && (
                      <td>
                        <input
                          aria-label={`Verify ${key(m)}`}
                          type="checkbox"
                          disabled={!eligible(m) || busy}
                          checked={selected.includes(key(m))}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, key(m)]
                                : selected.filter((k) => k !== key(m)),
                            )
                          }
                        />
                      </td>
                    )}
                    <td>
                      <strong>{m.name}</strong>
                      <small>
                        {state?.catalogue.providers.find((p) => p.id === m.providerId)?.name ||
                          m.providerId}
                      </small>
                    </td>
                    <td>
                      <span className={`health-dot health-${modelHealth(m).toLowerCase()}`} />{' '}
                      {healthLabel(modelHealth(m))}
                      <small>Authentication: {m.auth}</small>
                    </td>
                    <td>{m.inProject ? 'Enabled' : 'Not enabled'}</td>
                    <td>
                      <Button aria-label={`Details for ${key(m)}`} onClick={() => setInspected(m)}>
                        Details
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="settings-empty">
            <strong>No model metadata loaded</strong>
            <p>
              Choose a workspace and select Refresh Metadata. This checks availability without using
              a model.
            </p>
            {!workspace && (
              <Button disabled={busy} onClick={() => void run(() => request('workspace.open', {}))}>
                Choose a workspace
              </Button>
            )}
          </div>
        )}
        {models.length > 0 && !filtered.length && (
          <p className="settings-empty">No matching models.</p>
        )}
        {filtered.length > 60 && (
          <div className="diagnostic-pagination">
            <Button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 60))}>
              Previous
            </Button>
            <span>
              {offset + 1}–{Math.min(offset + 60, filtered.length)} / {filtered.length}
            </span>
            <Button
              disabled={offset + 60 >= filtered.length}
              onClick={() => setOffset(offset + 60)}
            >
              Next
            </Button>
          </div>
        )}
      </section>
      </SettingsGroup>
      <details
        id="model-diagnostic-details"
        className="settings-disclosure"
        onToggle={(e) => setDiagnostics(e.currentTarget.open)}
      >
        <summary>Connection diagnostics &amp; verification</summary>
        {state?.selected &&
          workspace &&
          (() => {
            const { id, providerId, modelId, agentId, variantId } = state.selected;
            const model = state.catalogue.models.find(
              (m) => m.providerId === providerId && m.id === modelId,
            );
            const configure = (change: { agentId?: string; variantId?: string | null }) =>
              void run(() =>
                request('agent.configure', {
                  workspaceId: workspace.id,
                  id,
                  providerId,
                  modelId,
                  agentId,
                  variantId,
                  ...change,
                }),
              );
            return (
              <SettingsGroup title="Active OpenCode session">
                <SettingsRow title="Agent">
                  <select
                    aria-label="Active OpenCode agent"
                    value={agentId}
                    disabled={busy}
                    onChange={(event) => configure({ agentId: event.target.value })}
                  >
                    {state.catalogue.agents.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.name}
                      </option>
                    ))}
                  </select>
                </SettingsRow>
                <SettingsRow title="Thinking level">
                  <select
                    aria-label="Active OpenCode thinking"
                    value={variantId || ''}
                    disabled={busy}
                    onChange={(event) => configure({ variantId: event.target.value || null })}
                  >
                    <option value="">Default</option>
                    {model?.variants.map((value) => (
                      <option key={value} value={value}>
                        {variantLabel(value)}
                      </option>
                    ))}
                  </select>
                </SettingsRow>
              </SettingsGroup>
            );
          })()}
        <SettingsRow
          title="Selected model"
          description={
            state?.selected
              ? `${state.selected.providerId}/${state.selected.modelId} · ${state.selected.variantId || 'Default'}`
              : 'No active session selected.'
          }
        >
          <Button
            disabled={!models.length}
            onClick={() =>
              void request('clipboard.write', {
                text: JSON.stringify(
                  {
                    at: checkedAt,
                    models: models.map((m) => ({
                      provider: m.providerId,
                      id: m.id,
                      health: modelHealth(m),
                      error: safeDetail(m.error),
                    })),
                  },
                  null,
                  2,
                ),
              }).then(() => setMessage('Sanitized metadata report copied.'))
            }
          >
            Copy public report
          </Button>
        </SettingsRow>
        <details className="verification-batch">
          <summary>Verify selected configured models ({selected.length})</summary>
          <p>
            Sequential, zero-reported-price text models only. Reported $0 is metadata, not a quota
            guarantee. Tests may consume provider allowances. Paid/unknown-price and unconfigured
            entries are refused. No fallback or automatic provider setup.
          </p>
          <label>
            Seconds per model
            <input
              aria-label="Seconds per model"
              type="number"
              min={1}
              max={90}
              value={timeout}
              onChange={(e) => setTimeoutMs(Number(e.target.value))}
            />
          </label>
          <label>
            Total budget (seconds)
            <input
              aria-label="Verification budget seconds"
              type="number"
              min={1}
              max={600}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
            />
          </label>
          <p>
            Proposed:{' '}
            {models
              .filter((m) => selected.includes(key(m)))
              .map(key)
              .join(', ') || 'Select eligible models using the checkboxes.'}
          </p>
          <label>
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I
            approve this specific batch and its possible allowance usage.
          </label>
          <div className="diagnostic-actions">
            <Button disabled={busy || !ack || !selected.length} onClick={() => void verify()}>
              Run approved batch
            </Button>
            <Button
              disabled={!busy || !workspace}
              onClick={() => void request('agent.test.cancel', { workspaceId: workspace!.id })}
            >
              Cancel verification
            </Button>
          </div>
          {results.length > 0 && (
            <p>
              {results.filter((r) => r.state === 'VERIFIED').length} verified inference results.
            </p>
          )}
        </details>
      </details>
      {inspected && (
        <Dialog title="Model details" close={() => setInspected(null)}>
          <h3>{inspected.name}</h3>
          <dl className="model-info">
            <dt>Exact model ID</dt>
            <dd>
              <code>{key(inspected)}</code>
            </dd>
            <dt>Runtime</dt>
            <dd>OpenCode</dd>
            <dt>Status</dt>
            <dd>{healthLabel(modelHealth(inspected))}</dd>
            <dt>Authentication</dt>
            <dd>{inspected.auth}</dd>
            <dt>Project eligibility</dt>
            <dd>{inspected.inProject ? 'Enabled' : 'Not enabled'}</dd>
            <dt>Supported variant IDs</dt>
            <dd>{inspected.variants.join(', ') || 'Default only'}</dd>
            <dt>Context limit</dt>
            <dd>{inspected.contextLimit?.toLocaleString() || 'Unknown'}</dd>
            <dt>Last verification</dt>
            <dd>
              {inspected.verification
                ? `${inspected.verification.state} · ${inspected.verification.at}`
                : 'Never verified by Milo'}
            </dd>
            <dt>Price metadata per million tokens</dt>
            <dd>
              Input {inspected.inputCost === null ? 'Unknown' : '$' + inspected.inputCost} · Output{' '}
              {inspected.outputCost === null ? 'Unknown' : '$' + inspected.outputCost}
            </dd>
            {inspected.error && (
              <>
                <dt>Sanitized error</dt>
                <dd>{safeDetail(inspected.error)}</dd>
              </>
            )}
          </dl>
        </Dialog>
      )}
    </section>
  );
}

function healthLabel(health: string) {
  return (
    (
      {
        VERIFIED: 'Verified working',
        CONFIGURED: 'Configured, not verified',
        SETUP_REQUIRED: 'Setup required',
        UNAVAILABLE: 'Unavailable',
        ERROR: 'Error',
        UNKNOWN: 'Unknown',
      } as Record<string, string>
    )[health] || health
  );
}
