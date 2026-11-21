import { AntigravityPicker, type RuntimeControl } from './AntigravityPicker';
import { chatCapable, compareProviders } from '../../../shared/modelOrder';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { modelHealth, variantLabel, type AgentModel } from '../../../shared/agent';
import { useAgent } from '../agentState';
import { request, useMilo } from '../state';
import { ComposerPopover } from './ComposerPopover';
import { ModelPicker } from './ModelPicker';
export type SessionChoice = {
  providerId: string;
  modelId: string;
  agentId: string;
  variantId: string | null;
};
type Step =
  | 'runtime'
  | 'provider'
  | 'model'
  | 'agent'
  | 'effort'
  | 'setup'
  | 'runtimes'
  | 'antigravity';
const allowed = (m?: AgentModel) =>
  Boolean(
    m?.inProject &&
    chatCapable(m) &&
    m.enabled &&
    m.auth !== 'required' &&
    !['DISABLED', 'UNAVAILABLE', 'UNKNOWN'].includes(m.readiness),
  );
export function SessionToolbar({
  value,
  change,
  disabled = false,
  detailed = false,
  openSettings,
  runtimeControl,
}: {
  value: SessionChoice;
  change: (v: SessionChoice) => void;
  disabled?: boolean;
  detailed?: boolean;
  openSettings?: () => void;
  runtimeControl?: RuntimeControl;
}) {
  const { state, workspace, run, busy, error } = useAgent();
  const { notify } = useMilo();
  const [acpOption, setAcpOption] = useState<string | null>(null);
  const [acpHeading, setAcpHeading] = useState('Antigravity');
  const antigravity = runtimeControl?.runtime === 'antigravity';
  const nativeOptions = runtimeControl?.state?.options || [];
  const acpLabel = nativeOptions
    .filter((o) => o.category === 'model' || o.category === 'thought_level')
    .map((o) => o.values.find((v) => v.value === o.currentValue)?.name)
    .filter(Boolean)
    .join(' · ');
  const [anchor, setAnchor] = useState<HTMLElement | null>(null),
    [step, setStep] = useState<Step>('model'),
    [draft, setDraft] = useState(value);
  const [history, setHistory] = useState<Step[]>([]);
  function go(next: Step) {
    setHistory((old) => [...old, step]);
    setStep(next);
  }
  function back() {
    const previous = history.at(-1);
    if (previous) {
      setStep(previous);
      setHistory((old) => old.slice(0, -1));
    }
  }
  const [details, setDetails] = useState(false),
    [notice, setNotice] = useState(''),
    [auth, setAuth] = useState(false);
  const [providerQuery, setProviderQuery] = useState('');
  const [query, setQuery] = useState(''),
    [provider, setProvider] = useState('');
  const [scope, setScope] = useState<'ready' | 'all' | 'favorites' | 'recent'>('ready');
  const [items, setItems] = useState<AgentModel[]>([]),
    [total, setTotal] = useState(0),
    [loading, setLoading] = useState(false),
    [listError, setListError] = useState(''),
    [scroll, setScroll] = useState(0);
  const list = useRef<HTMLDivElement>(null),
    generation = useRef(0),
    pending = useRef(false);
  const [chosen, setChosen] = useState<AgentModel | null>(null);
  const current = state?.catalogue.models.find(
    (m) => m.id === value.modelId && m.providerId === value.providerId,
  );
  const model =
    chosen ||
    state?.catalogue.models.find(
      (m) => m.id === draft.modelId && m.providerId === draft.providerId,
    );
  const providerName = (id: string) =>
    state?.catalogue.providers.find((p) => p.id === id)?.name || id;
  function listKeys(e: React.KeyboardEvent<HTMLElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const nodes = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    if (!nodes.length) return;
    e.preventDefault();
    const index = nodes.indexOf(document.activeElement as HTMLButtonElement);
    nodes[
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? nodes.length - 1
          : (index + (e.key === 'ArrowUp' ? nodes.length - 1 : 1)) % nodes.length
    ]?.focus();
  }
  function searchKeys(e: React.KeyboardEvent<HTMLInputElement>, text: string, clear: () => void) {
    if (e.key === 'Escape' && text) {
      e.preventDefault();
      e.stopPropagation();
      clear();
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
      const nodes = e.currentTarget
        .closest('.selection-stage')
        ?.querySelectorAll<HTMLButtonElement>(
          '.provider-options button,.selection-model-list [role=option]',
        );
      const next = e.key === 'ArrowUp' ? nodes?.[nodes.length - 1] : nodes?.[0];
      if (next) {
        e.preventDefault();
        e.key === 'Enter' ? next.click() : next.focus();
      }
    }
  }
  const close = () => setAnchor(null);
  function show(e: React.MouseEvent<HTMLButtonElement>) {
    setDraft(value);
    setChosen(current || null);
    setNotice('');
    setAuth(false);
    setQuery('');
    setProviderQuery('');
    setProvider('');
    setScope('ready');
    setHistory([]);
    setAcpOption(null);
    setStep(
      antigravity
        ? 'antigravity'
        : state?.phase === 'ready' || state?.phase === 'setup-required'
          ? 'model'
          : 'runtime',
    );
    setAnchor(e.currentTarget);
  }
  const priorWorkspace = useRef(workspace?.id);
  useEffect(() => {
    if (priorWorkspace.current && priorWorkspace.current !== workspace?.id) close();
    priorWorkspace.current = workspace?.id;
  }, [workspace?.id]);
  async function load(offset: number, token: number) {
    if (!workspace) return;
    pending.current = true;
    setLoading(true);
    try {
      const r = await request('agent.models', {
        workspaceId: workspace.id,
        query,
        providerId: provider,
        filter: scope,
        offset,
      });
      if (token !== generation.current) return;
      setItems((old) =>
        offset
          ? [
              ...old,
              ...r.items.filter(
                (m) => !old.some((o) => o.id === m.id && o.providerId === m.providerId),
              ),
            ]
          : r.items,
      );
      setTotal(r.total);
      setListError('');
    } catch (e) {
      if (token === generation.current) setListError((e as Error).message);
    } finally {
      if (token === generation.current) {
        pending.current = false;
        setLoading(false);
      }
    }
  }
  useEffect(() => {
    const token = ++generation.current;
    setItems([]);
    setTotal(0);
    setScroll(0);
    pending.current = false;
    setLoading(Boolean(anchor && step === 'model' && workspace));
    if (!anchor || step !== 'model') return;
    if (list.current) list.current.scrollTop = 0;
    const timer = setTimeout(() => void load(0, token), 120);
    return () => {
      clearTimeout(timer);
      generation.current++;
    };
  }, [query, provider, scope, step, anchor, workspace?.id, state?.catalogue.revision]);
  function select(m: AgentModel, customize = false) {
    setChosen(m);
    setAuth(false);
    const invalid = Boolean(draft.variantId && !m.variants.includes(draft.variantId));
    setNotice(
      invalid
        ? `${variantLabel(draft.variantId!)} is unsupported. Choose an available effort for this model.`
        : '',
    );
    setDraft({
      ...draft,
      providerId: m.providerId,
      modelId: m.id,
      variantId: invalid ? null : draft.variantId,
    });
    if (
      !customize &&
      allowed(m) &&
      !invalid &&
      state?.catalogue.agents.some((a) => a.id === draft.agentId)
    ) {
      apply({ ...draft, providerId: m.providerId, modelId: m.id }, m);
    } else go(allowed(m) ? 'agent' : 'setup');
  }
  async function connect() {
    const r = await run(async () => {
      let id = workspace?.id;
      if (!id) id = (await request('workspace.open', {}))?.activeId || undefined;
      return id ? request('agent.connect', { workspaceId: id }) : null;
    });
    if (r) {
      go('model');
      setNotice('');
    }
  }
  async function configure() {
    if (!workspace || !model) return;
    const r = await run(() =>
      request('agent.auth', {
        workspaceId: workspace.id,
        providerId: model.providerId,
        action: 'login',
      }),
    );
    if (r) {
      setNotice(r.message);
      setAuth(true);
    }
  }
  async function finishAuth() {
    if (!workspace || !model) return;
    const r = await run(async () => {
      await request('agent.refresh', {
        workspaceId: workspace.id,
        requested: { providerId: model.providerId, modelId: model.id },
      });
      return request('agent.models', {
        workspaceId: workspace.id,
        query: model.id,
        providerId: model.providerId,
        filter: 'project',
        offset: 0,
      });
    });
    const exact = r?.items.find((m) => m.id === model.id && m.providerId === model.providerId);
    if (allowed(exact)) {
      select(exact!);
      setNotice('Configuration available. Choose an agent and effort.');
    } else
      setNotice(
        'Still unavailable in this project. Complete OpenCode setup or cancel; current selection is unchanged.',
      );
  }
  useEffect(() => {
    if (!auth || step !== 'setup' || !model) return;
    const updated = state?.catalogue.models.find(
      (m) => m.id === model.id && m.providerId === model.providerId,
    );
    if (allowed(updated)) select(updated!);
  }, [auth, step, state?.catalogue.revision]);
  function apply(selection: SessionChoice, selectedModel = model) {
    const model = selectedModel;
    if (!allowed(model) || !state?.catalogue.agents.some((a) => a.id === selection.agentId)) return;
    const safe = {
      ...selection,
      variantId:
        selection.variantId && model!.variants.includes(selection.variantId)
          ? selection.variantId
          : null,
    };
    if (
      value.variantId &&
      value.variantId !== safe.variantId &&
      safe.variantId === null &&
      value.modelId !== safe.modelId
    )
      notify('Unsupported effort reset to OpenCode Default.');
    change(safe);
    close();
  }
  const start = 0,
    visible = items.filter(
      (m) =>
        !(
          scope === 'ready' &&
          !query &&
          current &&
          allowed(current) &&
          (!provider || provider === current.providerId) &&
          m.id === current.id &&
          m.providerId === current.providerId
        ),
    );
  const agentOptions = state?.catalogue.agents.map((a) => ({ id: a.id, label: a.name })) || [];
  const efforts = [
    { id: '', label: 'Default' },
    ...(model?.variants.map((id) => ({ id, label: variantLabel(id) })) || []),
  ];
  const choices = step === 'agent' ? agentOptions : efforts;
  useEffect(() => {
    if (!anchor) return;
    const frame = requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>(
          '.composer-popover .selection-stage input,.composer-popover .selection-stage button',
        )
        ?.focus(),
    );
    return () => cancelAnimationFrame(frame);
  }, [step, anchor, acpOption]);
  return (
    <>
      <div
        className="session-toolbar"
        aria-label={
          antigravity ? 'Antigravity session configuration' : 'OpenCode session configuration'
        }
      >
        <button
          type="button"
          disabled={disabled}
          className="model-chip"
          aria-label={antigravity ? 'Choose Antigravity model' : 'Choose OpenCode model'}
          aria-haspopup="dialog"
          aria-expanded={Boolean(anchor)}
          title={
            antigravity
              ? `Antigravity · ${runtimeControl?.state?.phase || 'disconnected'}${acpLabel ? ' · ' + acpLabel : ''}`
              : `OpenCode ${state?.phase || 'disconnected'} · ${providerName(value.providerId)} · ${current?.name || value.modelId || 'Choose model'} · ${value.agentId} · ${value.variantId ? variantLabel(value.variantId) : 'Default'}`
          }
          data-provider={value.providerId}
          data-model={value.modelId}
          data-agent={value.agentId}
          data-variant={value.variantId || ''}
          onClick={show}
        >
          <span
            className={`health-dot health-${current ? modelHealth(current).toLowerCase() : 'unknown'}`}
            role="img"
            aria-label={`Model ${current ? modelHealth(current) : 'Unknown'}`}
            title={current ? modelHealth(current) : 'Unknown'}
          />
          <span className="model-choice-label">
            {antigravity
              ? `Antigravity${runtimeControl?.state?.connectionName ? ' · '+runtimeControl.state.connectionName : ''}${acpLabel ? ' · ' + acpLabel : ''}`
              : current?.name || 'Choose model'}
          </span>
          {!antigravity && current && (
            <span className="configuration-summary">
              {' '}
              ·{' '}
              {state?.catalogue.agents.find((a) => a.id === value.agentId)?.name ||
                value.agentId ||
                'Agent'}{' '}
              · {value.variantId ? variantLabel(value.variantId) : 'Default'}
            </span>
          )}
        </button>
      </div>
      {anchor && (
        <ComposerPopover
          anchor={anchor}
          close={close}
          title={
            antigravity || step === 'antigravity' ? 'Antigravity selection' : 'OpenCode selection'
          }
          heading={
            {
              runtime: 'Connect OpenCode',
              runtimes: 'Choose runtime',
              antigravity: acpOption ? acpHeading : 'Antigravity',
              provider: 'Choose provider',
              model: 'Choose model',
              agent: 'Choose agent',
              effort: 'Choose reasoning effort',
              setup: 'Configure provider',
            }[step]
          }
          back={
            acpOption
              ? () => setAcpOption(null)
              : history.length
                ? back
                : step === 'antigravity'
                  ? () => go('runtimes')
                  : undefined
          }
        >
          <div className="selection-stage" key={step}>
            {step === 'runtimes' && runtimeControl && (
              <div className="selection-options provider-options" onKeyDown={listKeys}>
                <button
                  type="button"
                  onClick={() => {
                    if (antigravity)
                      void runtimeControl
                        .select('opencode')
                        .then(close)
                        .catch((e) => notify(e.message));
                    else go(state?.phase === 'ready' ? 'model' : 'runtime');
                  }}
                >
                  <span className="provider-title">OpenCode</span>
                  <small>{state?.phase === 'ready' ? 'Connected' : 'Not connected'}</small>
                </button>
                <button type="button" onClick={() => go('antigravity')}>
                  <span className="provider-title">Google Antigravity</span>
                  <small>Official CLI · ACP</small>
                </button>
              </div>
            )}
            {step === 'antigravity' && runtimeControl && (
              <>
                <AntigravityPicker
                  control={runtimeControl}
                  option={acpOption}
                  openOption={(id, name) => {
                    setAcpOption(id);
                    if (name) setAcpHeading(name);
                  }}
                  close={close}
                />
              </>
            )}
            {step === 'runtime' ? (
              <>
                {runtimeControl && (
                  <button type="button" onClick={() => go('runtimes')}>
                    Change runtime
                  </button>
                )}
                <p role="status">
                  {state?.phase === 'ready' ? 'Connected' : state?.phase || 'Disconnected'}
                  {state?.version ? ` · ${state.version}` : ''}
                </p>
                <button type="button" disabled={busy} onClick={() => void connect()}>
                  {error ? 'Retry connection' : 'Connect OpenCode'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (openSettings) {
                      close();
                      openSettings();
                    } else setDetails(true);
                  }}
                >
                  Setup / Diagnostics
                </button>
              </>
            ) : null}
            {step === 'provider' ? (
              <>
                <input
                  className="picker-search-input"
                  aria-label="Search providers"
                  onKeyDown={(e) => searchKeys(e, providerQuery, () => setProviderQuery(''))}
                  placeholder="Search providers…"
                  value={providerQuery}
                  onChange={(e) => setProviderQuery(e.target.value)}
                />
                <div className="selection-options provider-options" onKeyDown={listKeys}>
                  {state?.catalogue.providers
                    .slice()
                    .sort(compareProviders)
                    .filter((p) =>
                      `${p.name} ${p.id}`.toLowerCase().includes(providerQuery.toLowerCase()),
                    )
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setProvider(p.id);
                          if (p.id !== draft.providerId) {
                            setChosen(null);
                            setDraft({ ...draft, providerId: p.id, modelId: '', variantId: null });
                          }
                          setQuery('');
                          go('model');
                        }}
                      >
                        <span className="provider-title">
                          {p.name}
                          {draft.providerId === p.id && (
                            <span aria-label="Selected provider"> ✓</span>
                          )}
                        </span>
                        <small>
                          {p.auth === 'configured'
                            ? p.connected === true
                              ? 'Connected'
                              : 'Configured'
                            : p.auth === 'required'
                              ? 'Setup required'
                              : 'Authentication unknown'}
                        </small>
                      </button>
                    ))}
                </div>
              </>
            ) : null}
            {step === 'model' ? (
              <>
                <div className="picker-actions">
                  {runtimeControl && (
                    <button type="button" onClick={() => go('runtimes')}>
                      Change runtime
                    </button>
                  )}
                  <button type="button" onClick={() => go('provider')}>
                    Browse providers
                  </button>
                  {allowed(model) && (
                    <button type="button" onClick={() => go('agent')}>
                      Agent &amp; effort
                    </button>
                  )}
                </div>
                {!query &&
                  scope === 'ready' &&
                  current &&
                  allowed(current) &&
                  (!provider || provider === current.providerId) && (
                    <div className="picker-current">
                      <small>Current model · {providerName(current.providerId)}</small>
                      <button
                        type="button"
                        aria-label="Use current model"
                        onClick={() => select(current)}
                      >
                        {current.name}
                      </button>
                    </div>
                  )}
                <div className="picker-filters">
                  <select
                    aria-label="Model list"
                    value={scope}
                    onChange={(e) => setScope(e.target.value as typeof scope)}
                  >
                    <option value="ready">Ready models</option>
                    <option value="favorites">Favorites</option>
                    <option value="recent">Recent</option>
                    <option value="all">All models</option>
                  </select>
                  <select
                    aria-label="Model provider"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                  >
                    <option value="">All providers</option>
                    {state?.catalogue.providers
                      .slice()
                      .sort(compareProviders)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="selection-search">
                  <input
                    className="picker-search-input"
                    aria-label="Search OpenCode models"
                    onKeyDown={(e) => searchKeys(e, query, () => setQuery(''))}
                    placeholder="Search models…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <div
                  className="selection-model-list"
                  role="listbox"
                  aria-label="Models"
                  aria-busy={loading}
                  ref={list}
                  style={{ maxHeight: 260 }}
                  tabIndex={0}
                  onScroll={(e) => {
                    setScroll(e.currentTarget.scrollTop);
                    if (
                      e.currentTarget.scrollTop + e.currentTarget.clientHeight >=
                        e.currentTarget.scrollHeight - 160 &&
                      items.length < total &&
                      !pending.current
                    )
                      void load(items.length, generation.current);
                  }}
                  onKeyDown={(e) => {
                    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
                    e.preventDefault();
                    const i = Number(
                      (document.activeElement as HTMLElement)?.dataset.modelIndex ?? -1,
                    );
                    const next = Math.max(
                      0,
                      Math.min(
                        visible.length - 1,
                        e.key === 'Home'
                          ? 0
                          : e.key === 'End'
                            ? visible.length - 1
                            : i + (e.key === 'ArrowDown' ? 1 : -1),
                      ),
                    );
                    const host = e.currentTarget;
                    host.querySelector<HTMLElement>(`[data-model-index="${next}"]`)?.focus();
                    host
                      .querySelector<HTMLElement>(`[data-model-index="${next}"]`)
                      ?.scrollIntoView({ block: 'nearest' });
                  }}
                >
                  <div>
                    {visible.map((m, i) => (
                      <button
                        key={`${m.providerId}/${m.id}`}
                        type="button"
                        role="option"
                        data-model-index={start + i}
                        aria-label={`${m.providerId}/${m.id}`}
                        aria-selected={draft.providerId === m.providerId && draft.modelId === m.id}
                        onClick={(e) => select(m, e.shiftKey)}
                        title="Use current settings. Shift-click to choose agent and effort."
                      >
                        <span
                          className={`health-dot health-${modelHealth(m).toLowerCase()}`}
                          role="img"
                          aria-label={modelHealth(m)}
                        />
                        <span>
                          <strong title={m.name}>
                            {m.name}
                            {value.providerId === m.providerId && value.modelId === m.id
                              ? ' · Current'
                              : ''}
                          </strong>
                          <small>{providerName(m.providerId)}</small>
                        </span>
                        <small>
                          {allowed(m)
                            ? modelHealth(m) === 'VERIFIED'
                              ? 'Verified'
                              : modelHealth(m) === 'ERROR'
                                ? 'Error'
                                : 'Configured'
                            : !chatCapable(m)
                              ? 'Not for chat'
                              : modelHealth(m) === 'UNAVAILABLE'
                                ? 'Unavailable'
                                : modelHealth(m) === 'UNKNOWN'
                                  ? 'Unknown'
                                  : 'Setup'}
                        </small>
                      </button>
                    ))}
                  </div>
                  {!loading && !items.length && (
                    <p>No matching models. Try All models or configure a provider.</p>
                  )}
                </div>
                <small role="status">
                  {loading ? 'Loading…' : `${items.length} of ${total} models`}
                </small>
              </>
            ) : null}
            {step === 'setup' && model && (
              <div className="selection-setup">
                <strong>{model.name}</strong>
                <p>
                  {chatCapable(model)
                    ? `Setup required · ${providerName(model.providerId)}`
                    : 'This model does not report text output. Choose a chat model.'}
                </p>
                <button
                  type="button"
                  disabled={
                    busy ||
                    !chatCapable(model) ||
                    !state?.catalogue.providers.find((p) => p.id === model.providerId)
                      ?.integrationId
                  }
                  onClick={() => void configure()}
                >
                  Connect provider
                </button>
                {auth && (
                  <button type="button" disabled={busy} onClick={() => void finishAuth()}>
                    I've completed setup
                  </button>
                )}
              </div>
            )}
            {(step === 'agent' || step === 'effort') && (
              <>
                <div
                  className="selection-options"
                  role="listbox"
                  aria-label={step === 'agent' ? 'OpenCode agent' : 'OpenCode thinking effort'}
                  onKeyDown={(e) => {
                    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
                    e.preventDefault();
                    const nodes = [
                      ...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=option]'),
                    ];
                    const index = nodes.indexOf(document.activeElement as HTMLButtonElement);
                    nodes[
                      e.key === 'Home'
                        ? 0
                        : e.key === 'End'
                          ? nodes.length - 1
                          : (index + (e.key === 'ArrowDown' ? 1 : nodes.length - 1)) % nodes.length
                    ]?.focus();
                  }}
                >
                  {choices.map((o) => (
                    <button
                      type="button"
                      role="option"
                      data-value={o.id}
                      key={o.id}
                      aria-selected={
                        (step === 'agent' ? draft.agentId : draft.variantId || '') === o.id
                      }
                      onClick={() => {
                        if (step === 'agent') {
                          setDraft({ ...draft, agentId: o.id });
                          go('effort');
                        } else apply({ ...draft, variantId: o.id || null });
                      }}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                {step === 'effort' && (
                  <small>Exact OpenCode variants. Default preserves its configured behavior.</small>
                )}
              </>
            )}
          </div>
          {(notice || error || listError) && (
            <p className="selection-notice" role="status">
              {notice || error || listError}
            </p>
          )}
        </ComposerPopover>
      )}
      {details &&
        createPortal(
          <ModelPicker
            value={draft}
            initialDetailed
            close={() => {
              setDetails(false);
              close();
            }}
            select={(m) => {
              select(m);
              setDetails(false);
            }}
          />,
          document.body,
        )}
    </>
  );
}
