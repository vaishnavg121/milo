import { useState, useEffect } from 'react';
import { modelHealth, type AgentModel, type ModelVerification } from '../../../shared/agent';
import { useAgent } from '../agentState';
import { request } from '../state';
import { Button } from './ui';
import { ModelPicker, SessionToolbar } from './ModelPicker';
export function ModelDiagnostics() {
  const [providerDetails, setProviderDetails] = useState(false);
  const { state, workspace, run, busy } = useAgent();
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
      await request('agent.connect', { workspaceId: workspace.id });
      return request('agent.audit', { workspaceId: workspace.id });
    });
    if (result) {
      setModels(result.models);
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
      <h2>Models & Diagnostics</h2>
      <p>
        OpenCode is the runtime. NVIDIA, Google and other integrations are inference providers.
        Authentication metadata is separate from a recent successful inference.
      </p>
      <div className="diagnostic-actions">
        <Button
          disabled={busy || !state || state.phase === 'disconnected'}
          onClick={() => void run(() => request('agent.disconnect', undefined))}
        >
          Disconnect OpenCode
        </Button>
        <Button
          disabled={
            !workspace || !state || !['ready', 'setup-required'].includes(state.phase) || busy
          }
          onClick={() => setProviderDetails(true)}
        >
          Providers & model details
        </Button>
        <Button disabled={busy} onClick={() => void run(() => request('workspace.open', {}))}>
          Choose audit workspace
        </Button>
        <Button disabled={!workspace || busy} onClick={() => void load()}>
          Refresh model audit
        </Button>
        <Button
          disabled={!models.length}
          onClick={() =>
            void request('clipboard.write', {
              text: JSON.stringify(
                {
                  at: new Date().toISOString(),
                  workspace: workspace?.name,
                  models: models.map((m) => ({ ...m, health: modelHealth(m) })),
                },
                null,
                2,
              ),
            }).then(() =>
              setMessage('Public model audit copied. No credentials or sensitive logs included.'),
            )
          }
        >
          Copy public report
        </Button>
      </div>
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
      <p role="status">
        {message || 'Choose a folder, then refresh metadata. No inference is automatic.'}
      </p>
      {state && !state.selected && (
        <details>
          <summary>Browse models & configure providers</summary>
          <SessionToolbar detailed value={choice} disabled={busy} change={setChoice} />
        </details>
      )}
      {state?.selected && (
        <details>
          <summary>Active session configuration and provider setup</summary>
          <SessionToolbar
            detailed
            value={state.selected}
            disabled={busy}
            change={(v) =>
              void run(() =>
                request('agent.configure', {
                  workspaceId: workspace!.id,
                  id: state.selected!.id,
                  ...v,
                }),
              )
            }
          />
        </details>
      )}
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
      <div className="diagnostic-table">
        <table>
          <thead>
            <tr>
              <th>Test</th>
              <th>Provider / model</th>
              <th>Health / auth</th>
              <th>Project / variants</th>
              <th>Live evidence</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(offset, offset + 60).map((m) => (
              <tr key={key(m)}>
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
                <td>
                  <strong>{m.name}</strong>
                  <code>{key(m)}</code>
                </td>
                <td>
                  <span className={`health-dot health-${modelHealth(m).toLowerCase()}`} />{' '}
                  {modelHealth(m)}
                  <small>Authentication: {m.auth}</small>
                </td>
                <td>
                  {m.inProject ? 'Enabled' : 'Not enabled'}
                  <small>{m.variants.join(', ') || 'Default only'}</small>
                </td>
                <td>
                  {m.verification ? (
                    <>
                      <span>
                        {m.verification.state} · {m.verification.diagnostic || m.verification.kind}
                      </span>
                      <small>{m.verification.at}</small>
                      <small>
                        First text: {m.verification.firstResponseMs ?? '—'} ms · Completion:{' '}
                        {m.verification.completionMs ?? '—'} ms
                      </small>
                      <small>{m.verification.error}</small>
                      {Boolean(m.verification.retryCount) && (
                        <small>Native retries observed: {m.verification.retryCount}</small>
                      )}
                      <small>Last success: {m.verification.lastVerifiedAt || 'Never'}</small>
                    </>
                  ) : (
                    'Not attempted'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="diagnostic-pagination">
        <Button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 60))}>
          Previous
        </Button>
        <span>
          {offset + 1}–{Math.min(offset + 60, filtered.length)} / {filtered.length}
        </span>
        <Button disabled={offset + 60 >= filtered.length} onClick={() => setOffset(offset + 60)}>
          Next
        </Button>
      </div>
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
          <p>{results.filter((r) => r.state === 'VERIFIED').length} verified inference results.</p>
        )}
      </details>
    </section>
  );
}
