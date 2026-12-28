import { Check, Star } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { variantLabel, type AgentModel } from '../../../shared/agent';
import { chatCapable } from '../../../shared/modelOrder';
import type { AcpOption, AntigravityState, CodingRuntime } from '../../../shared/antigravity';
import { useAgent } from '../agentState';
import { request, useMilo } from '../state';
import { ComposerPopover } from './ComposerPopover';
import { AntigravityConnect } from './AntigravityConnect';
import { ContextMeter, ThinkingLevels } from './ModelFacts';
import { OtherAgent, applyChoice, type OtherChoice } from './OtherAgent';
import { RuntimeSwitch, RUNTIME_NAMES } from './RuntimeSwitch';
import { AccountFooter } from './AccountPanel';
import { HandoffPanel } from './HandoffPanel';
import type { CliRuntimeId } from '../../../shared/runtimes';
import { openCodeModelReadiness, type Readiness } from '../../../shared/readiness';
import { FreeMark } from './FreeMark';
import { FreeFacts, FreeGroups } from './FreeList';
import { PICK_FREE } from './LimitControl';
import { ReadyDot } from './ReadyDot';
import { ProviderSetup } from './ProviderSetup';

export type SessionChoice = {
  providerId: string;
  modelId: string;
  agentId: string;
  variantId: string | null;
};

export type RuntimeControl = {
  runtime: CodingRuntime;
  chatId: string;
  state?: AntigravityState | null;
  setup?: (runtime: CodingRuntime, connect?: boolean) => void;
  reopen?: () => void;
  /** Set only when coming back from Settings that this picker opened: show the picker again. */
  returnFromSettings?: () => void;
  select: (runtime: CodingRuntime) => Promise<void>;
  /** After an approved handoff: the destination now handles this conversation. */
  adopt?: (runtime: CodingRuntime) => void;
  /** Put a request to continue the unfinished task in the composer (the user sends it). */
  continueTask?: () => void;
  /** Runs just before a message is sent (Side Chat queues the main conversation's context here). */
  beforeSend?: () => Promise<void>;
  /** Runtimes this conversation may not use, with the reason (Side Chat: OpenCode, Antigravity). */
  unavailable?: Partial<Record<CodingRuntime, string>>;
  /** The empty conversation's welcome: a lead line and suggested questions (they fill the draft, never send). */
  welcome?: { lead: string; suggestions?: string[]; note?: string };
};

type Row = {
  key: string;
  name: string;
  provider: string;
  selected: boolean;
  favorite: boolean;
  readiness?: Readiness;
  recent: string | null;
  free?: AgentModel['free'];
  model?: AgentModel;
  choose: () => void;
  toggle: () => void;
};
type Effort = { id: string; name: string };

const eligible = (model: AgentModel) =>
  model.inProject &&
  model.enabled &&
  chatCapable(model) &&
  model.auth !== 'required' &&
  ['CONFIGURED', 'VERIFIED'].includes(model.readiness);

const activeOption = (option?: AcpOption) =>
  option?.values.find((value) => value.value === option.currentValue)?.name;

export function modelKeys(event: KeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const parent = event.currentTarget.closest('.quick-picker') || event.currentTarget;
  const buttons = Array.from(
    parent.querySelectorAll<HTMLButtonElement>('[role=option]:not(:disabled)'),
  );
  if (!buttons.length) return;
  const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const index =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : Math.max(0, Math.min(buttons.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)));
  event.preventDefault();
  buttons[index].focus();
  buttons[index].scrollIntoView({ block: 'nearest' });
}

export function SessionToolbar({
  value,
  change,
  disabled,
  openSettings,
  runtimeControl,
  context,
}: {
  value: SessionChoice;
  change: (choice: SessionChoice) => void;
  disabled?: boolean;
  openSettings?: () => void;
  runtimeControl?: RuntimeControl;
  /** What the conversation held at the agent's last answer. */
  context?: { used: number } | null;
}) {
  const { state, workspace, run, busy, error, refresh: refreshWorkspace } = useAgent();
  const { data, refresh, notify } = useMilo();
  const native = runtimeControl?.runtime === 'antigravity';
  const nativeState = runtimeControl?.state;
  const [snapshot, setSnapshot] = useState<AntigravityState | null>(null);
  const antigravity = snapshot || nativeState;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'available' | 'favorites' | 'recent' | 'free'>('available');
  const [step, setStep] = useState<'models' | 'thinking' | 'providers'>('models');
  // The provider whose sign-in to open directly (from a "Needs sign-in" row).
  const [connectProvider, setConnectProvider] = useState<string | null>(null);
  const [pending, setPending] = useState<{ model: AgentModel; agentId: string } | null>(null);
  const [notice, setNotice] = useState('');
  const [handoff, setHandoff] = useState<CodingRuntime | null>(null);
  /** Another agent whose models are shown; the conversation stays with its own until one is picked. */
  const [peek, setPeek] = useState<CodingRuntime | null>(null);
  /** The model picked for the agent that takes over after the handoff is approved. */
  const picked = useRef<OtherChoice | null>(null);
  const [others, setOthers] = useState<{ runtime: CliRuntimeId; id: string; name: string }[]>([]);
  const [localBusy, setLocalBusy] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [models, setModels] = useState<AgentModel[]>([]);
  const [matches, setMatches] = useState(0);
  const [loading, setLoading] = useState(false);
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const current =
    state?.catalogue.models.find(
      (model) => model.providerId === value.providerId && model.id === value.modelId,
    ) ||
    models.find((model) => model.providerId === value.providerId && model.id === value.modelId);
  const nativeModel = antigravity?.options.find((option) => option.category === 'model');
  const nativeEffort = antigravity?.options.find((option) => option.category === 'thought_level');
  const thinking = native
    ? activeOption(nativeEffort)
    : value.variantId
      ? variantLabel(value.variantId)
      : 'Default';
  const label = native
    ? ['Antigravity', activeOption(nativeModel), thinking].filter(Boolean).join(' · ')
    : current
      ? [current.name, value.variantId ? thinking : null].filter(Boolean).join(' · ')
      : 'Choose model';
  useEffect(() => {
    setSnapshot(null);
  }, [nativeState]);
  useEffect(() => {
    if (!open) return;
    const target = step === 'thinking' ? '[role=option]' : 'input';
    const frame = requestAnimationFrame(() =>
      picker.current?.querySelector<HTMLElement>(target)?.focus(),
    );
    return () => cancelAnimationFrame(frame);
  }, [open, step, nativeState?.phase, state?.phase]);
  useEffect(() => {
    if (runtimeControl?.reopen && !disabled) {
      runtimeControl.reopen();
      setOpen(true);
    }
  }, [runtimeControl?.reopen, nativeState?.phase, native, disabled]);
  useEffect(() => {
    if (!open || native || !workspace || !['ready', 'setup-required'].includes(state?.phase || ''))
      return;
    let live = true;
    setLoading(true);
    const timer = setTimeout(
      () => {
        void request('agent.models', {
          workspaceId: workspace.id,
          query,
          providerId: '',
          filter: scope === 'available' ? 'ready' : scope,
          offset,
        })
          .then((result) => {
            if (!live) return;
            setModels((previous) =>
              offset
                ? [
                    ...previous,
                    ...result.items.filter(
                      (item) =>
                        !previous.some(
                          (old) => old.id === item.id && old.providerId === item.providerId,
                        ),
                    ),
                  ]
                : result.items,
            );
            setMatches(result.total);
          })
          .catch((error) => {
            if (live) setNotice(error.message);
          })
          .finally(() => {
            if (live) setLoading(false);
          });
      },
      offset ? 0 : 100,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [
    open,
    native,
    workspace?.id,
    state?.phase,
    state?.catalogue.revision,
    query,
    scope,
    offset,
    revision,
  ]);

  function show() {
    setQuery('');
    setScope('available');
    setOffset(0);
    setStep('models');
    setPending(null);
    setNotice('');
    setHandoff(null);
    setPeek(null);
    setOpen(true);
    // Search across runtimes: the CLI runtimes' known models (cached lists only; nothing starts).
    void request('cliRuntime.catalog', undefined)
      .then((lists) => setOthers(lists.flatMap((l) => l.models.map((m) => ({ runtime: l.runtime, id: m.id, name: m.name })))))
      .catch(() => setOthers([]));
  }
  // After a limit in Chat the free models are shown, and the user chooses.
  const chat = runtimeControl?.chatId;
  useEffect(() => {
    if (!chat || native) return;
    const free = (e: Event) => {
      if ((e as CustomEvent<{ chatId: string }>).detail?.chatId !== chat) return;
      show();
      setScope('free');
      setModels([]);
    };
    window.addEventListener(PICK_FREE, free);
    return () => window.removeEventListener(PICK_FREE, free);
  }, [chat, native]);
  function setup(runtime: CodingRuntime, connect = true) {
    setOpen(false);
    if (runtimeControl?.setup) runtimeControl.setup(runtime, connect);
    else openSettings?.();
  }
  async function switchRuntime(runtime: CodingRuntime, model: OtherChoice | null = null) {
    if (!runtimeControl || runtime === runtimeControl.runtime) return;
    picked.current = model;
    try {
      await runtimeControl.select(runtime);
      await applyChoice(runtimeControl.chatId, runtime, model);
      if (model) setOpen(false);
    } catch (error) {
      const message = (error as Error).message;
      // A conversation with history switches through a reviewed handoff instead.
      if (/keeps its original runtime/i.test(message)) {
        setNotice('');
        setHandoff(runtime);
      } else setNotice(message);
    }
  }
  async function connectNative() {
    if (!runtimeControl || localBusy) return;
    setNotice('');
    setLocalBusy(true);
    try {
      const detected = await request('antigravity.detect', undefined);
      const profileId = await request('connections.current', { chatId: runtimeControl.chatId });
      const profiles = await request('connections.list', undefined);
      const profile = profiles.find(item => item.id === profileId);
      const usable = profile && (profile.keyPresent || profile.authentication === 'oauth-business');
      if (!detected.compatible || detected.isolationSupported === false || !usable) {
        // Connect in place: the picker context and the typed draft stay where they are.
        setOpen(false);
        setConnecting(true);
        return;
      }
      const id = workspace?.id || (await request('workspace.open', {}))?.activeId;
      if (!id) return;
      const result = await request('antigravity.connect', {
        workspaceId: id,
        chatId: runtimeControl.chatId,
      });
      await refreshWorkspace();
      setSnapshot(result);
      if (result.phase !== 'connected') {
        setNotice(result.issue?.message || result.error);
        setOpen(false);
        setConnecting(true);
      }
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setLocalBusy(false);
    }
  }
  function chooseModel(model: AgentModel) {
    const agents = state?.catalogue.agents || [];
    const agentId =
      agents.find((agent) => agent.id === value.agentId)?.id ||
      agents.find((agent) => agent.id === 'build')?.id ||
      agents[0]?.id;
    if (!agentId) return setNotice('Connect OpenCode in Settings to load available agents.');
    if (value.variantId && !model.variants.includes(value.variantId) && model.variants.length) {
      setPending({ model, agentId });
      setNotice('Your previous thinking level is unavailable for this model.');
      setStep('thinking');
      return;
    }
    if (value.variantId && !model.variants.includes(value.variantId))
      notify('This model uses default thinking.');
    change({
      providerId: model.providerId,
      modelId: model.id,
      agentId,
      variantId:
        value.variantId && model.variants.includes(value.variantId) ? value.variantId : null,
    });
    // A model that can think harder or less stays in view with its levels.
    if (!model.variants.length) setOpen(false);
  }
  async function nativeChoice(option: AcpOption, id: string) {
    if (!runtimeControl || !workspace || localBusy) return;
    setLocalBusy(true);
    setNotice('');
    const configure = (key: string, value: string) =>
      request('antigravity.configure', {
        workspaceId: workspace.id,
        chatId: runtimeControl.chatId,
        values: { [key]: value },
      });
    try {
      let next = await configure(option.id, id);
      setSnapshot(next);
      if (option.category === 'model') {
        void refresh();
        const previousMode = antigravity?.options.find(value => value.category === 'mode');
        const mode = next.options.find(value => value.category === 'mode');
        if (previousMode && mode && mode.currentValue !== previousMode.currentValue) {
          if (mode.values.some(value => value.value === previousMode.currentValue)) {
            next = await configure(mode.id, previousMode.currentValue);
            setSnapshot(next);
          } else {
            notify('This model uses a different agent mode. Review it in Account Management.');
          }
        }
        const effort = next.options.find((value) => value.category === 'thought_level');
        if (
          nativeEffort &&
          effort &&
          effort.values.some((value) => value.value === nativeEffort.currentValue) &&
          effort.currentValue !== nativeEffort.currentValue
        ) {
          next = await configure(effort.id, nativeEffort.currentValue);
          setSnapshot(next);
        } else if (
          nativeEffort &&
          effort?.values.length &&
          !effort.values.some((value) => value.value === nativeEffort.currentValue)
        ) {
          setStep('thinking');
          setNotice('Your previous thinking level is unavailable for this model.');
          return;
        }
        if (effort && effort.values.length > 1) return;
        setOpen(false);
      }
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setLocalBusy(false);
    }
  }

  const nativeFavorites = data.preferences.antigravityFavorites || [];
  const nativeRecent = data.preferences.antigravityRecent || [];
  const nativeRows = (nativeModel?.values || [])
    .filter((model) =>
      [model.name, model.value].some((text) =>
        text.toLowerCase().includes(query.toLowerCase().trim()),
      ),
    )
    .map<Row>((model) => ({
      key: model.value,
      name: model.name,
      provider: 'Antigravity',
      selected: nativeModel?.currentValue === model.value,
      favorite: nativeFavorites.includes(model.value),
      recent: nativeRecent.find((item) => item.id === model.value)?.at || null,
      choose: () => void nativeChoice(nativeModel!, model.value),
      toggle: () => {
        const favorites = nativeFavorites.includes(model.value)
          ? nativeFavorites.filter((id) => id !== model.value)
          : [...nativeFavorites, model.value].slice(-100);
        void request('preferences.update', { antigravityFavorites: favorites })
          .then(refresh)
          .catch((error) => setNotice(error.message));
      },
    }));
  const openRows = models.filter(eligible).map<Row>((model) => ({
    key: model.providerId + '/' + model.id,
    name: model.name,
    provider:
      state?.catalogue.providers.find((provider) => provider.id === model.providerId)?.name ||
      model.providerId,
    selected: model.providerId === value.providerId && model.id === value.modelId,
    favorite: model.favorite,
    recent: model.recentAt,
    free: model.free,
    model,
    readiness: openCodeModelReadiness(model, state?.phase === 'ready'),
    choose: () => chooseModel(model),
    toggle: () => {
      if (!workspace) return;
      void run(() =>
        request('agent.favorite', {
          workspaceId: workspace.id,
          providerId: model.providerId,
          modelId: model.id,
          favorite: !model.favorite,
        }),
      ).then((result) => {
        if (result) setRevision((old) => old + 1);
      });
    },
  }));
  const rows = native
    ? nativeRows.filter(
        (row) => scope === 'available' || (scope === 'favorites' ? row.favorite : row.recent),
      )
    : openRows;
  const recent =
    scope === 'available' && !query.trim()
      ? rows
          .filter((row) => row.recent && !row.selected)
          .sort((a, b) => b.recent!.localeCompare(a.recent!))
          .slice(0, 3)
      : [];
  const featured = new Set(recent.map((row) => row.key));
  const sorted = [...rows].sort(
    (a, b) => Number(b.selected) - Number(a.selected) || Number(b.favorite) - Number(a.favorite),
  );
  const efforts: Effort[] = native
    ? (nativeEffort?.values || []).map((value) => ({ id: value.value, name: value.name }))
    : [
        { id: '', name: 'Default' },
        ...((pending?.model || current)?.variants || []).map((id) => ({
          id,
          name: variantLabel(id),
        })),
      ];
  const ready = native
    ? antigravity?.phase === 'connected'
    : ['ready', 'setup-required'].includes(state?.phase || '');
  const using = localBusy || busy;

  const renderRow = (row: Row) => (
    <div className="quick-model-row" key={row.key}>
      <button
        type="button"
        role="option"
                  aria-selected={row.selected}
        disabled={using}
        aria-label={native ? row.name : row.key}
        onClick={row.choose}
        title={row.name}
      >
        {row.readiness && <ReadyDot readiness={row.readiness} />}
        <span>
          <strong>{row.name}</strong>
          {scope === 'free' && row.model ? <FreeFacts model={row.model} /> : <small>{row.provider}</small>}
        </span>
        <FreeMark kind={row.free} />
        {row.selected && <Check size={15} aria-label="Current model" />}
      </button>
      <button
        className="quick-star"
        type="button"
        aria-pressed={row.favorite}
        disabled={using}
        aria-label={(row.favorite ? 'Remove favorite ' : 'Favorite ') + row.name}
        onClick={row.toggle}
      >
        <Star size={15} fill={row.favorite ? 'currentColor' : 'none'} />
      </button>
    </div>
  );

  return (
    <div
      className="session-toolbar"
      aria-label={native ? 'Antigravity session configuration' : 'OpenCode session configuration'}
    >
      <button
        ref={button}
        type="button"
        disabled={disabled}
        className="model-chip"
        aria-label={native ? 'Choose Antigravity model' : 'Choose OpenCode model'}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        data-provider={value.providerId}
        data-model={value.modelId}
        data-agent={value.agentId}
        data-variant={value.variantId || ''}
        onClick={() => (open ? setOpen(false) : show())}
      >
        <span className="model-choice-label">{label}</span>
      </button>
      {open && button.current && (
        <ComposerPopover
          anchor={button.current}
          close={() => setOpen(false)}
          title="Choose model"
          heading={step === 'thinking' ? 'Thinking level' : step === 'providers' ? 'Connect a provider' : 'Choose model'}
          back={
            step === 'providers'
              ? () => setStep('models')
              : step === 'thinking'
              ? () => {
                  setStep('models');
                  setPending(null);
                  setNotice('');
                }
              : undefined
          }
        >
          <div className="quick-picker" ref={picker}>
            {step === 'thinking' ? (
              <div
                className="quick-efforts"
                role="listbox"
                aria-label="Thinking level"
                onKeyDown={modelKeys}
              >
                {efforts.map((effort) => (
                  <button
                    type="button"
                    role="option"
                    key={effort.id}
                    data-value={effort.id}
                    disabled={using}
                    aria-selected={
                      native
                        ? effort.id === nativeEffort?.currentValue
                        : !pending && effort.id === (value.variantId || '')
                    }
                    onClick={() => {
                      if (native && nativeEffort) void nativeChoice(nativeEffort, effort.id);
                      else {
                        change(
                          pending
                            ? {
                                providerId: pending.model.providerId,
                                modelId: pending.model.id,
                                agentId: pending.agentId,
                                variantId: effort.id || null,
                              }
                            : { ...value, variantId: effort.id || null },
                        );
                        setOpen(false);
                      }
                    }}
                  >
                    {effort.name}
                  </button>
                ))}
              </div>
            ) : step === 'providers' ? (
              <ProviderSetup
                initialProvider={connectProvider}
                onDone={(message) => {
                  setStep('models');
                  setConnectProvider(null);
                  setNotice(message);
                }}
              />
            ) : (
              <>
                {runtimeControl && (
                  <RuntimeSwitch current={peek || runtimeControl.runtime} disabled={using} onSelect={(id) => { setHandoff(null); setNotice(''); setPeek(id === runtimeControl.runtime ? null : id); }} />
                )}
                {peek && !handoff && runtimeControl && <OtherAgent runtime={peek} chatId={runtimeControl.chatId} disabled={using} use={(model) => void switchRuntime(peek, model)} />}
                {peek || handoff ? null : !ready ? (
                  <div className="quick-empty">
                    <p>
                      {native
                        ? 'Connect Antigravity to see its models.'
                        : state?.installed === null
                          ? 'Checking OpenCode…'
                          : 'Connect OpenCode to see your models.'}
                    </p>
                    <button
                      type="button"
                      disabled={using}
                      onClick={() =>
                        native
                          ? void connectNative()
                          : state && state.installed === false
                            ? setup('opencode')
                            : // Connect in place: the picker stays open and fills with models.
                              void run(async () => {
                                let id = workspace?.id;
                                if (!id) id = (await request('workspace.open', {}))?.activeId || undefined;
                                if (id) await request('agent.connect', { workspaceId: id });
                              }).catch((e) => setNotice((e as Error).message))
                      }
                    >
                      {using
                        ? 'Connecting…'
                        : native && antigravity?.sessionId
                          ? 'Resume Antigravity session'
                          : native
                            ? 'Connect Antigravity'
                            : 'Connect OpenCode'}
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      autoFocus
                      className="picker-search-input"
                      aria-label="Search models"
                      placeholder="Search models…"
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setOffset(0);
                        setModels([]);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape' && query) {
                          event.stopPropagation();
                          setQuery('');
                          setOffset(0);
                          setModels([]);
                        } else if (event.key === 'ArrowDown') modelKeys(event);
                        else if (event.key === 'Enter') {
                          event.preventDefault();
                          event.currentTarget
                            .closest('.quick-picker')
                            ?.querySelector<HTMLButtonElement>('.quick-model-list [role=option]:not(:disabled)')
                            ?.click();
                        }
                      }}
                    />
                    <div
                      className="quick-segments quick-filters"
                      role="group"
                      aria-label="Model list"
                    >
                      {(['available', ...(native ? [] : (['free'] as const)), 'favorites', 'recent'] as const).map((filter) => (
                        <button
                          type="button"
                          key={filter}
                          aria-pressed={scope === filter}
                          onClick={() => {
                            setScope(filter);
                            setOffset(0);
                            setModels([]);
                          }}
                        >
                          {
                            { available: 'Available', free: 'Free', favorites: 'Favorites', recent: 'Recent' }[
                              filter
                            ]
                          }
                        </button>
                      ))}
                    </div>
                    <div
                      className="quick-model-list"
                      role="listbox"
                      aria-label="Models"
                      aria-busy={loading && !native}
                      onKeyDown={modelKeys}
                    >
                      {recent.length > 0 && (
                        <div role="group" aria-label="Recently used">
                          <small className="quick-group-label">Recently used</small>
                          {recent.map(renderRow)}
                        </div>
                      )}
                      {scope === 'free'
                        ? <FreeGroups models={sorted.map((row) => row.model!)} nameOf={(id) => sorted.find((row) => row.model!.providerId === id)!.provider} row={(m) => renderRow(sorted.find((row) => row.model === m)!)} />
                        : sorted.filter((row) => !featured.has(row.key)).map(renderRow)}
                      {rows.length === 0 && (
                        <p>
                          {loading && !native ? 'Loading models…' : scope === 'free' && !query.trim() ? 'No free model is connected. Settings > AI & Agents > Free models shows where to get some.' : 'No matching available models.'}
                        </p>
                      )}
                      {!native && (() => {
                        // Providers OpenCode knows but you have not signed in to: connect them here, never in Settings.
                        const needle = query.trim().toLowerCase();
                        const waiting = (state?.catalogue.providers || []).filter((p) => p.integrationId && p.auth === 'required');
                        const matches = needle
                          ? waiting.filter(
                              (p) =>
                                `${p.name} ${p.id}`.toLowerCase().includes(needle) ||
                                (state?.catalogue.models || []).some((m) => m.providerId === p.id && `${m.name} ${m.id}`.toLowerCase().includes(needle)),
                            )
                          : waiting;
                        if (!matches.length) return null;
                        return (
                          <div role="group" aria-label="Needs sign-in">
                            <small className="quick-group-label">Needs sign-in</small>
                            {matches.slice(0, needle ? 12 : 4).map((p) => {
                              const count = (state?.catalogue.models || []).filter((m) => m.providerId === p.id).length;
                              return (
                                <div className="quick-model-row provider-row" key={`connect:${p.id}`}>
                                  <span className="provider-name">
                                    <span>
                                      <strong>{p.name}</strong>
                                      <small>{count ? `${count} model${count === 1 ? '' : 's'} after sign-in` : 'Sign in to see its models'}</small>
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Connect ${p.name}`}
                                    onClick={() => {
                                      setConnectProvider(p.id);
                                      setStep('providers');
                                    }}
                                  >
                                    Connect
                                  </button>
                                </div>
                              );
                            })}
                            {!needle && matches.length > 4 && (
                              <button type="button" className="quick-more" onClick={() => setStep('providers')}>
                                All {matches.length} providers…
                              </button>
                            )}
                          </div>
                        );
                      })()}
                      {runtimeControl && query.trim() && (() => {
                        const needle = query.trim().toLowerCase();
                        const hits = others.filter((m) => `${m.name} ${m.id}`.toLowerCase().includes(needle)).slice(0, 12);
                        return hits.length ? (
                          <div role="group" aria-label="Other runtimes">
                            <small className="quick-group-label">Other runtimes</small>
                            {hits.map((m) => (
                              <div className="quick-model-row" key={`${m.runtime}:${m.id}`}>
                                <button
                                  type="button"
                                  role="option"
                                  aria-selected={false}
                                  title={m.name}
                                  onClick={() =>
                                    void switchRuntime(m.runtime, { id: m.id })
                                  }
                                >
                                  <span>
                                    <strong>{m.name}</strong>
                                    <small>{RUNTIME_NAMES.find(([id]) => id === m.runtime)?.[1]} · switches runtime</small>
                                  </span>
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : null;
                      })()}
                      {!native && models.length < matches && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => setOffset(models.length)}
                        >
                          Show more
                        </button>
                      )}
                    </div>
                    {(efforts.length > 1 || (!native && current)) && (
                      <div className="model-facts" aria-label="This model">
                        <ThinkingLevels levels={efforts} value={native ? nativeEffort?.currentValue || '' : value.variantId || ''} disabled={using} choose={(id) => (native && nativeEffort ? void nativeChoice(nativeEffort, id) : change({ ...value, variantId: id || null }))} />
                        {!native && current && <ContextMeter used={context?.used ?? null} limit={current.contextLimit || null} />}
                      </div>
                    )}
                    <div className="quick-picker-footer">
                      {!native && (
                        <button type="button" disabled={using} onClick={() => setStep('providers')}>
                          Connect a provider
                        </button>
                      )}
                      {(runtimeControl?.setup || openSettings) && (
                        <button
                          type="button"
                          onClick={() => setup(native ? 'antigravity' : 'opencode', false)}
                        >
                          {native ? 'Connection settings' : 'Advanced settings'}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
            {native && step !== 'thinking' && (
              <AccountFooter runtime="antigravity" manage={() => setup('antigravity', false)} />
            )}
            {(notice || error) && (
              <p className="selection-notice" role="status">
                {notice || error}
              </p>
            )}
            {handoff && runtimeControl && (
              <HandoffPanel
                chatId={runtimeControl.chatId}
                target={handoff}
                onCancel={() => setHandoff(null)}
                onDone={(runtime, continueTask) => {
                  setHandoff(null);
                  setOpen(false);
                  void applyChoice(runtimeControl.chatId, runtime, picked.current).catch(() => {}).finally(() => runtimeControl.adopt?.(runtime));
                  if (continueTask) runtimeControl.continueTask?.();
                }}
              />
            )}
          </div>
        </ComposerPopover>
      )}
      {connecting && runtimeControl && (
        <AntigravityConnect
          chatId={runtimeControl.chatId}
          workspaceId={async () => workspace?.id || (await request('workspace.open', {}))?.activeId}
          close={() => {
            setConnecting(false);
            button.current?.focus();
          }}
          onReady={(result) => {
            setConnecting(false);
            setNotice('');
            setSnapshot(result);
            void refreshWorkspace();
            // Return to the picker with the newly loaded models.
            show();
          }}
        />
      )}
    </div>
  );
}
