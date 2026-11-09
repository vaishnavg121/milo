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
type Step = 'runtime' | 'provider' | 'model' | 'agent' | 'effort';
const allowed = (m?: AgentModel) =>
  Boolean(
    m?.inProject &&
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
}: {
  value: SessionChoice;
  change: (v: SessionChoice) => void;
  disabled?: boolean;
  detailed?: boolean;
  openSettings?: () => void;
}) {
  const { state, workspace, run, busy, error } = useAgent();
  const { notify } = useMilo();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null),
    [step, setStep] = useState<Step>('model'),
    [draft, setDraft] = useState(value);
  const [details, setDetails] = useState(false),
    [notice, setNotice] = useState(''),
    [auth, setAuth] = useState(false);
  const [query, setQuery] = useState(''),
    [provider, setProvider] = useState(''),
    [filter, setFilter] = useState<'project' | 'favorites' | 'recent' | 'all'>('project');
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
  const close = () => setAnchor(null);
  function show(e: React.MouseEvent<HTMLButtonElement>, target: Step) {
    setDraft(value);
    setChosen(current || null);
    setNotice('');
    setAuth(false);
    setQuery('');
    setProvider('');
    setStep(state?.phase === 'ready' || state?.phase === 'setup-required' ? target : 'runtime');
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
        filter,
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
    if (!anchor || step !== 'model') return;
    if (list.current) list.current.scrollTop = 0;
    const timer = setTimeout(() => void load(0, token), 120);
    return () => {
      clearTimeout(timer);
      generation.current++;
    };
  }, [query, provider, filter, step, anchor, workspace?.id, state?.catalogue.revision]);
  function select(m: AgentModel) {
    setChosen(m);
    setAuth(false);
    const invalid = Boolean(draft.variantId && !m.variants.includes(draft.variantId));
    setNotice(
      invalid
        ? `${variantLabel(draft.variantId!)} is unsupported. Default will be used on Apply.`
        : '',
    );
    setDraft({
      ...draft,
      providerId: m.providerId,
      modelId: m.id,
      variantId: invalid ? null : draft.variantId,
    });
    if (allowed(m)) setStep('agent');
  }
  async function connect() {
    const r = await run(async () => {
      let id = workspace?.id;
      if (!id) id = (await request('workspace.open', {}))?.activeId || undefined;
      return id ? request('agent.connect', { workspaceId: id }) : null;
    });
    if (r) {
      setStep('model');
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
      setNotice('Configuration available. Review and Apply.');
    } else
      setNotice(
        'Still unavailable in this project. Complete OpenCode setup or cancel; current selection is unchanged.',
      );
  }
  function apply() {
    if (!allowed(model) || !state?.catalogue.agents.some((a) => a.id === draft.agentId)) return;
    const safe = {
      ...draft,
      variantId:
        draft.variantId && model!.variants.includes(draft.variantId) ? draft.variantId : null,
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
  const start = Math.max(0, Math.floor(scroll / 52) - 3),
    visible = items.slice(start, start + 14);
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
  }, [step, anchor]);
  return (
    <>
      <div className="session-toolbar" aria-label="OpenCode session configuration">
        <button
          type="button"
          disabled={disabled}
          className="model-chip"
          aria-label="Choose OpenCode model"
          aria-haspopup="dialog"
          aria-expanded={Boolean(anchor)}
          title={`OpenCode ${state?.phase || 'disconnected'} · ${providerName(value.providerId)} · ${current?.name || value.modelId || 'Choose model'}`}
          onClick={(e) => show(e, 'model')}
        >
          <span
            className={`health-dot health-${current ? modelHealth(current).toLowerCase() : 'unknown'}`}
            role="img"
            aria-label={`Model ${current ? modelHealth(current) : 'Unknown'}`}
            title={current ? modelHealth(current) : 'Unknown'}
          />
          <span className="model-choice-label">
            {current ? `${providerName(value.providerId)} · ${current.name}` : 'Choose model'}
          </span>
          <span>⌄</span>
        </button>
        <button
          type="button"
          className="choice-select"
          aria-label="OpenCode agent"
          data-value={value.agentId}
          disabled={disabled}
          onClick={(e) => show(e, 'agent')}
        >
          {state?.catalogue.agents.find((a) => a.id === value.agentId)?.name || 'Agent'} ⌄
        </button>
        <button
          type="button"
          className="choice-select"
          aria-label="OpenCode thinking effort"
          data-value={value.variantId || ''}
          disabled={disabled}
          onClick={(e) => show(e, 'effort')}
        >
          {value.variantId ? variantLabel(value.variantId) : 'Default'} ⌄
        </button>
      </div>
      {anchor && (
        <ComposerPopover anchor={anchor} close={close} title="OpenCode selection">
          <nav className="selection-steps" aria-label="Selection steps">
            {(['runtime', 'provider', 'model', 'agent', 'effort'] as Step[]).map((s) => (
              <button
                type="button"
                key={s}
                aria-current={step === s ? 'step' : undefined}
                disabled={
                  busy ||
                  (s !== 'runtime' && !['ready', 'setup-required'].includes(state?.phase || ''))
                }
                onClick={() => setStep(s)}
              >
                {s === 'runtime'
                  ? 'OpenCode'
                  : s === 'effort'
                    ? 'Effort'
                    : s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </nav>
          <div className="selection-stage" key={step}>
            {step === 'runtime' ? (
              <>
                <h3>OpenCode</h3>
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
              <div className="selection-options">
                {state?.catalogue.providers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProvider(p.id);
                      setFilter(p.inProject ? 'project' : 'all');
                      setStep('model');
                    }}
                  >
                    {p.name}
                    <small>
                      {p.auth === 'configured'
                        ? 'Authentication configured'
                        : p.auth === 'required'
                          ? 'Setup required'
                          : 'Authentication unknown'}
                    </small>
                  </button>
                ))}
              </div>
            ) : null}
            {step === 'model' ? (
              <>
                <div className="selection-search">
                  <input
                    aria-label="Search OpenCode models"
                    placeholder="Search models…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label="Choose provider"
                    onClick={() => setStep('provider')}
                  >
                    {provider ? providerName(provider) : 'All providers'} ⌄
                  </button>
                </div>
                <nav className="quick-model-tabs" aria-label="Model lists">
                  {(
                    [
                      ['project', 'Configured'],
                      ['favorites', 'Favorites'],
                      ['recent', 'Recent'],
                      ['all', 'All models'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      type="button"
                      key={id}
                      aria-pressed={filter === id}
                      onClick={() => setFilter(id)}
                    >
                      {label}
                    </button>
                  ))}
                </nav>
                <div
                  className="selection-model-list"
                  role="listbox"
                  aria-label="Models"
                  aria-busy={loading}
                  ref={list}
                  style={{ height: Math.min(220, Math.max(104, items.length * 52)) }}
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
                        items.length - 1,
                        e.key === 'Home'
                          ? 0
                          : e.key === 'End'
                            ? items.length - 1
                            : i + (e.key === 'ArrowDown' ? 1 : -1),
                      ),
                    );
                    const host = e.currentTarget;
                    if (
                      next * 52 < host.scrollTop ||
                      (next + 1) * 52 > host.scrollTop + host.clientHeight
                    )
                      host.scrollTop = next * 52;
                    setScroll(host.scrollTop);
                    requestAnimationFrame(() =>
                      host.querySelector<HTMLElement>(`[data-model-index="${next}"]`)?.focus(),
                    );
                  }}
                >
                  <div style={{ height: items.length * 52, position: 'relative' }}>
                    {visible.map((m, i) => (
                      <button
                        key={`${m.providerId}/${m.id}`}
                        type="button"
                        role="option"
                        data-model-index={start + i}
                        aria-label={`${m.providerId}/${m.id}`}
                        aria-selected={draft.providerId === m.providerId && draft.modelId === m.id}
                        style={{
                          position: 'absolute',
                          top: (start + i) * 52,
                          height: 52,
                          left: 0,
                          right: 0,
                        }}
                        onClick={() => select(m)}
                      >
                        <span
                          className={`health-dot health-${modelHealth(m).toLowerCase()}`}
                          role="img"
                          aria-label={modelHealth(m)}
                        />
                        <span>
                          <strong>{m.name}</strong>
                          <small>{providerName(m.providerId)}</small>
                        </span>
                        <small>
                          {allowed(m)
                            ? modelHealth(m) === 'VERIFIED'
                              ? 'Verified'
                              : 'Configured'
                            : 'Setup'}
                        </small>
                      </button>
                    ))}
                  </div>
                  {!loading && !items.length && <p>No matching models.</p>}
                </div>
                <small role="status">
                  {loading ? 'Loading…' : `${items.length} of ${total} models`}
                </small>
                {model && !allowed(model) && (
                  <div className="selection-setup">
                    <strong>{model.name}</strong>
                    <p>
                      Authentication: {model.auth} · Project:{' '}
                      {model.inProject ? 'eligible' : 'not enabled'} · Inference:{' '}
                      {model.verification?.state || 'not verified'}
                    </p>
                    <button
                      type="button"
                      disabled={
                        busy ||
                        !state?.catalogue.providers.find((p) => p.id === model.providerId)
                          ?.integrationId
                      }
                      onClick={() => void configure()}
                    >
                      Configure &amp; Select
                    </button>
                    {auth && (
                      <button type="button" disabled={busy} onClick={() => void finishAuth()}>
                        I've completed setup
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : null}
            {(step === 'agent' || step === 'effort') && (
              <>
                <h3>{step === 'agent' ? 'Primary agent' : 'Reasoning effort'}</h3>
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
                          setStep('effort');
                        } else setDraft({ ...draft, variantId: o.id || null });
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
          <footer>
            <button
              type="button"
              onClick={() =>
                setStep(
                  step === 'effort'
                    ? 'agent'
                    : step === 'agent'
                      ? 'model'
                      : step === 'model'
                        ? 'provider'
                        : 'runtime',
                )
              }
            >
              Back
            </button>
            <button type="button" className="arrow-link" onClick={() => setDetails(true)}>
              Model details &amp; setup
            </button>
            <button
              type="button"
              disabled={
                busy || !allowed(model) || !agentOptions.some((a) => a.id === draft.agentId)
              }
              onClick={apply}
            >
              Apply selection
            </button>
          </footer>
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
