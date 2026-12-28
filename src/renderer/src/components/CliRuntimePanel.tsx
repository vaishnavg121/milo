import { withoutSent } from '../../../shared/sentText';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
// Streaming replies render as Markdown too (incomplete fences simply stay open until closed).
const LiveMarkdown = lazy(() => import('./Markdown').then((m) => ({ default: m.Markdown })));
import type { CliActivity, CliModel, CliRoute, CliRuntimeId, CliRuntimeState } from '../../../shared/runtimes';
import { isPlanRoute, runtimeLabel } from '../../../shared/runtimes';
import type { CodingRuntime } from '../../../shared/antigravity';
import type { Message } from '../../../shared/contracts';
import { useAgent } from '../agentState';
import { request, useMilo } from '../state';
import { approvalLevelText } from '../../../shared/approvalLevels';
import { MentionsInComposer } from './Mentions';
import { AutoTextarea } from './AutoTextarea';
import { ComposerPopover } from './ComposerPopover';
import { ConversationMessages } from './ConversationMessage';
import { ConnectionRecovery } from './ConnectionRecovery';
import { CliConnect } from './CliConnect';
import { Check, Puzzle, Star } from 'lucide-react';
import { PluginControl } from './PluginControl';
import { SkillControl } from './Skills';
import { AttachmentTray, attachmentsChanged, takesFiles } from './AttachmentTray';
import { suggestPlugins } from '../../../shared/pluginCatalog';
import { modelKeys, type RuntimeControl } from './SessionToolbar';
import { ContextChip, ContextMeter, PlanChip, ThinkingLevels, contextOf } from './ModelFacts';
import { OtherAgent, applyChoice, type OtherChoice } from './OtherAgent';
import { RuntimeSwitch, RUNTIME_NAMES } from './RuntimeSwitch';
import { AccountFooter, useAccounts } from './AccountPanel';
import { ReadyDot } from './ReadyDot';
import { cliModelReadiness } from '../../../shared/readiness';
import { HandoffPanel } from './HandoffPanel';
import { QuestionCard } from './QuestionCard';
import { AgentEventView } from './AgentEventView';
import { AgentSteps } from './AgentSteps';
import { normalizeToolEvent } from '../../../shared/agentEvents';
import { ProjectInComposer } from './ProjectPicker';
import { Sitter } from '../mascot/Sitter';
import { HomeWidgets } from './HomeWidgets';
import { useReportWork } from '../work';
import { AgentLogo } from './AgentLogo';
import { Button } from './ui';
import { LimitControl, LimitNotice, PICK_FREE, pickFree } from './LimitControl';
import { atLimit } from '../../../shared/workLimits';
import { ChatNotice, OfflineNotice, offlineStatus, useOffline } from './ChatNotice';
import { NextMessages, useNextMessages } from './NextMessages';
import { ComposerAction, ComposerStatus, HistoryFrame } from './ConversationFrame';
import { isLive, noticeText } from '../../../shared/turnLifecycle';


/** Live activity uses the same normalized view as saved history. */
function ActivityCard({ item, runtime }: { item: CliActivity; runtime: string }) {
  const view = <AgentEventView event={normalizeToolEvent({ ...item, name: item.title, target: '', detail: item.diff || item.text, status: item.status || '' }, runtime)} />;
  // A plugin tool call says which plugin and tool it was (arguments and output are redacted in main).
  if (!item.plugin) return view;
  return (
    <div className="plugin-activity" aria-label={`Plugin ${item.plugin.name}: ${item.plugin.tool}`}>
      <span className="activity-plugin">
        <Puzzle size={11} /> {item.plugin.name}
      </span>
      {view}
    </div>
  );
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** What the chip says: exactly what the next turn will use. */
export function cliChipLabel(runtimeName: string, state: CliRuntimeState | null) {
  // With several accounts, the chip always says which one the next turn uses.
  const name = state?.accountName ? `${runtimeName} (${state.accountName})` : runtimeName;
  if (!state) return `${name} · Choose model`;
  const model = state.models.find((m) => m.id === state.model) || null;
  const fallback = state.models.find((m) => m.isDefault) || null;
  const modelText = model
    ? model.name
    : state.model
      ? `${state.model}${state.modelUnavailable ? ' (unavailable)' : ''}`
      : fallback
        ? /^Auto/.test(fallback.name)
          ? 'Auto'
          : `Default (${fallback.name})`
        : 'Default model';
  const effortModel = model || (!state.model ? fallback : null);
  const effortText = effortModel?.fixedEffort
    ? `${cap(effortModel.fixedEffort)} (set by ${runtimeName})`
    : !effortModel?.efforts.length && state.runtime === 'cursor'
      ? `Set by ${runtimeName}`
      : state.effort
    ? cap(state.effort)
    : effortModel?.defaultEffort
      ? `Default (${cap(effortModel.defaultEffort)})`
      : 'Default';
  return `${name} · ${modelText} · ${effortText}`;
}

type OtherModel = { runtime: CodingRuntime; id: string; name: string; detail: string };

/** The model chip and picker for a CLI runtime: runtime switch, search, models, thinking level. */
function CliPicker({
  state,
  control,
  onConfigure,
  onConnect,
  onRefresh,
  disabled,
}: {
  state: CliRuntimeState | null;
  control: RuntimeControl;
  onConfigure: (input: { model?: string; effort?: string; route?: CliRoute }) => Promise<void>;
  onConnect: () => void;
  onRefresh: () => void;
  disabled: boolean;
}) {
  const runtime = control.runtime as CliRuntimeId;
  const name = runtimeLabel[runtime];
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'available' | 'favorites' | 'recent'>('available');
  const [notice, setNotice] = useState('');
  const [handoff, setHandoff] = useState<CodingRuntime | null>(null);
  /** Another agent whose models are shown; the conversation stays with its own until one is picked. */
  const [peek, setPeek] = useState<CodingRuntime | null>(null);
  /** After a limit the free models are shown, and the user chooses. */
  const [free, setFree] = useState(false);
  useEffect(() => {
    const show = (e: Event) => {
      if ((e as CustomEvent<{ chatId: string }>).detail?.chatId !== control.chatId) return;
      setQuery('');
      setNotice('');
      setHandoff(null);
      setPeek('opencode');
      setFree(true);
      setOpen(true);
    };
    window.addEventListener(PICK_FREE, show);
    return () => window.removeEventListener(PICK_FREE, show);
  }, [control.chatId]);
  /** The model picked for the agent that takes over after the handoff is approved. */
  const picked = useRef<OtherChoice | null>(null);
  const [others, setOthers] = useState<OtherModel[]>([]);
  const [favorites, setFavorites] = useState<string[] | null>(null);
  const [working, setWorking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const { state: agent, workspace } = useAgent();
  const accounts = useAccounts();
  // Coming back from Settings opened by this picker: show the picker again (the draft is untouched).
  useEffect(() => {
    if (!control.returnFromSettings) return;
    control.returnFromSettings();
    setOpen(true);
  }, [control.returnFromSettings]);
  // This conversation's own account decides whether a model can run; another account's sign-in does not.
  const plan = state && isPlanRoute(state.route) ? state.route : 'subscription';
  const runtimeAccounts = (accounts.snapshot?.accounts || []).filter((a) => a.runtime === runtime && (a.route === plan || a.route === 'api-key'));
  const planAccounts = (accounts.snapshot?.accounts || []).filter((a) => a.runtime === runtime && isPlanRoute(a.route));
  const live = state ? isLive(state.turn) : false;
  const model = state?.models.find((m) => m.id === state.model) || null;
  const effortModel = model || (!state?.model ? state?.models.find((m) => m.isDefault) : null) || null;
  const ready = Boolean(state?.detection.installed && state.account.signedIn);
  const stars = favorites ?? state?.favorites ?? [];
  const recents = state?.recents || [];
  const label = cliChipLabel(name, state);
  const needle = query.trim().toLowerCase();
  const rows = useMemo(
    () =>
      (state?.models || [])
        .filter((m) => `${m.name} ${m.id}`.toLowerCase().includes(needle))
        .filter((m) => scope === 'available' || (scope === 'favorites' ? stars.includes(m.id) : recents.includes(m.id))),
    [state?.models, needle, scope, stars.join(), recents.join()],
  );
  const recentRows = scope === 'available' && !needle ? recents.map((id) => rows.find((m) => m.id === id)).filter((m): m is CliModel => Boolean(m)).slice(0, 3) : [];
  const featured = new Set(recentRows.map((m) => m.id));
  const sorted = rows
    .filter((m) => !featured.has(m.id))
    .sort((a, b) => Number(b.id === state?.model) - Number(a.id === state?.model) || Number(stars.includes(b.id)) - Number(stars.includes(a.id)));

  // Keyboard users keep their place: each step focuses its first control (as in the OpenCode picker).
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => picker.current?.querySelector<HTMLElement>('input, [role=option], button')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, Boolean(state?.account.signedIn)]);

  // Search across runtimes: other runtimes' known models (cached lists only; nothing starts).
  useEffect(() => {
    if (!open) return;
    setFavorites(null);
    void request('cliRuntime.catalog', undefined)
      .then((lists) => {
        const cli = lists
          .filter((l) => l.runtime !== runtime)
          .flatMap((l) => l.models.map((m) => ({ runtime: l.runtime as CodingRuntime, id: m.id, name: m.name, detail: runtimeLabel[l.runtime] })));
        const openCode = (agent?.catalogue.models || [])
          .filter((m) => m.enabled && m.inProject)
          .slice(0, 400)
          .map((m) => ({ runtime: 'opencode' as CodingRuntime, id: `${m.providerId}/${m.id}`, name: m.name, detail: `OpenCode · ${m.providerId}` }));
        setOthers([...cli, ...openCode]);
      })
      .catch(() => setOthers([]));
  }, [open, runtime]);
  const otherRows = needle ? others.filter((m) => `${m.name} ${m.id}`.toLowerCase().includes(needle)).slice(0, 12) : [];

  async function choose(input: { model?: string; effort?: string; route?: CliRoute }) {
    if (working) return;
    setNotice('');
    setWorking(true);
    try {
      await onConfigure(input);
      return true;
    } catch (e) {
      setNotice((e as Error).message);
      return false;
    } finally {
      setWorking(false);
    }
  }
  async function switchTo(target: CodingRuntime, model: OtherChoice | null = null) {
    setNotice('');
    picked.current = model;
    try {
      // OpenCode reads its model when its panel opens.
      if (target === 'opencode') await applyChoice(control.chatId, target, model);
      await control.select(target);
      if (target !== 'opencode') await applyChoice(control.chatId, target, model);
      setOpen(false);
    } catch (e) {
      const message = (e as Error).message;
      // A conversation with history switches through a reviewed handoff instead.
      if (/keeps its original runtime/i.test(message)) {
        setNotice('');
        setHandoff(target);
      } else setNotice(message);
    }
  }
  async function toggleFavorite(id: string) {
    const on = !stars.includes(id);
    try {
      setFavorites(await request('cliRuntime.favorite', { runtime, model: id, favorite: on }));
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  const renderRow = (m: CliModel) => {
    const starred = stars.includes(m.id);
    return (
      <div className="quick-model-row" key={m.id}>
        <button
          type="button"
          role="option"
          aria-selected={m.id === state?.model}
          disabled={working}
          title={m.name}
          onClick={() =>
            void choose({ model: m.id }).then((ok) => {
              if (!ok) return;
              // A model that can think harder or less stays in view with its levels.
              if (!m.efforts.length) setOpen(false);
            })
          }
        >
          <ReadyDot
            readiness={cliModelReadiness(runtimeAccounts, m, {
              answered: Boolean(state?.answeredModels.includes(m.id) || (m.isDefault && state?.answeredModels.includes('default'))),
              unavailable: Boolean(state?.modelUnavailable && m.id === state.model),
            })}
          />
          <span>
            <strong>{m.name}</strong>
            {(!m.verified || m.isDefault || m.fixedEffort) && (
              <small>{[m.verified ? '' : 'confirmed after its first reply', m.isDefault ? 'default' : '', m.fixedEffort ? `effort ${m.fixedEffort}, fixed by ${name}` : ''].filter(Boolean).join(' · ')}</small>
            )}
          </span>
          {m.id === state?.model && <Check size={15} aria-label="Current model" />}
        </button>
        <button
          className="quick-star"
          type="button"
          aria-pressed={starred}
          aria-label={(starred ? 'Remove favorite ' : 'Favorite ') + m.name}
          onClick={() => void toggleFavorite(m.id)}
        >
          <Star size={15} fill={starred ? 'currentColor' : 'none'} />
        </button>
      </div>
    );
  };

  return (
    <div className="session-toolbar" aria-label={`${name} session configuration`}>
      <button
        ref={button}
        type="button"
        className="model-chip"
        aria-label={`Choose ${name} model`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        disabled={disabled}
        data-unavailable={state?.modelUnavailable || undefined}
        onClick={() => {
          setQuery('');
          setNotice('');
          setHandoff(null);
          setPeek(null);
          setFree(false);
          setOpen((v) => !v);
        }}
      >
        <span className="model-choice-label">{label}</span>
      </button>
      {open && button.current && (
        <ComposerPopover
          anchor={button.current}
          close={() => setOpen(false)}
          title="Choose model"
        >
          <div className="quick-picker" ref={picker}>
                <RuntimeSwitch current={peek || runtime} disabled={live} unavailable={control.unavailable} onSelect={(id) => { setHandoff(null); setNotice(''); setPeek(id === runtime ? null : id); }} />
                {peek && !handoff && <OtherAgent key={`${peek}${free}`} freeFirst={free && peek === 'opencode'} runtime={peek} chatId={control.chatId} disabled={live || working} use={(model) => void switchTo(peek, model)} />}
                {!handoff && !peek && (
                  <div className="account-box">
                    <AccountFooter runtime={runtime} route={state?.route || 'subscription'} manage={() => { setOpen(false); onConnect(); }} />
                    {state && isPlanRoute(state.route) && state.accountName && planAccounts.length > 0 && (
                      <>
                        <div className="account-pills" role="radiogroup" aria-label="Accounts">
                          {planAccounts.map((a) => (
                            <button
                              key={a.route}
                              type="button"
                              role="radio"
                              aria-checked={a.route === state.route}
                              disabled={working || live}
                              onClick={() => a.route !== state.route && void choose({ route: a.route })}
                            >
                              {a.route === state.route && <Check size={14} aria-hidden="true" />}
                              <span>{a.name}</span>
                              {a.state === 'signed-out' && <small>signed out</small>}
                            </button>
                          ))}
                        </div>
                        {state.nativeId && <small>Another account continues with this conversation’s saved history.</small>}
                      </>
                    )}
                  </div>
                )}
                {handoff || peek ? null : !ready ? (
                  <div className="quick-empty">
                    <p role="status">
                      {!state
                        ? `Checking ${name}…`
                        : !state.detection.installed
                          ? `${name} is not installed. Connect installs it with ${name}’s official installer, after you approve.`
                          : state.account.checked
                            ? state.account.error
                              ? /removed from Milo/.test(state.account.error) ? state.account.error : `${name} did not answer its sign-in check: ${state.account.error}`
                              : state.accountName ? `The ${name} account “${state.accountName}” is not signed in.` : `${name} is not signed in.`
                            : state.lastSignedIn
                              ? `Checking your ${name} sign-in…`
                              : `Checking ${name}…`}
                    </p>
                    {(!state || !state.detection.installed || state.account.checked) ? (
                      <button type="button" onClick={() => { setOpen(false); onConnect(); }}>
                        {state && !state.detection.installed ? `Install ${name}` : `Connect ${name}`}
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <>
                    <input
                      autoFocus
                      className="picker-search-input"
                      aria-label="Search models"
                      placeholder="Search all models…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape' && query) {
                          event.stopPropagation();
                          setQuery('');
                        } else if (event.key === 'ArrowDown') modelKeys(event);
                        else if (event.key === 'Enter') {
                          event.preventDefault();
                          event.currentTarget.closest('.quick-picker')?.querySelector<HTMLButtonElement>('.quick-model-list [role=option]:not(:disabled)')?.click();
                        }
                      }}
                    />
                    <div className="quick-segments quick-filters" role="group" aria-label="Model list">
                      {(['available', 'favorites', 'recent'] as const).map((filter) => (
                        <button type="button" key={filter} aria-pressed={scope === filter} onClick={() => setScope(filter)}>
                          {{ available: 'Available', favorites: 'Favorites', recent: 'Recent' }[filter]}
                        </button>
                      ))}
                    </div>
                    <div
                      className="quick-model-list"
                      role="listbox"
                      aria-label="Models"
                      aria-busy={state?.modelsStatus === 'loading'}
                      onKeyDown={modelKeys}
                    >
                      {state?.modelsStatus === 'loading' && !rows.length ? (
                        <p role="status">Loading {name} models…</p>
                      ) : state?.modelsStatus === 'error' ? (
                        <div className="quick-empty" role="alert">
                          <p>{state.modelsError}</p>
                          <button type="button" onClick={onRefresh}>Retry</button>
                        </div>
                      ) : (
                        <>
                          {recentRows.length > 0 && (
                            <div role="group" aria-label="Recently used">
                              <small className="quick-group-label">Recently used</small>
                              {recentRows.map(renderRow)}
                            </div>
                          )}
                          {sorted.map(renderRow)}
                          {!rows.length && <p>{scope === 'favorites' ? 'No favorites yet. Use the star next to a model.' : scope === 'recent' ? 'Nothing used recently.' : 'No matching models.'}</p>}
                        </>
                      )}
                      {otherRows.length > 0 && (
                        <div role="group" aria-label="Other runtimes">
                          <small className="quick-group-label">Other runtimes</small>
                          {otherRows.map((m) => (
                            <div className="quick-model-row" key={`${m.runtime}:${m.id}`}>
                              <button
                                type="button"
                                role="option"
                                aria-selected={false}
                                title={`${m.name} · ${m.detail}`}
                                onClick={() =>
                                  void switchTo(m.runtime, m.runtime === 'opencode' ? { id: m.id.slice(m.id.indexOf('/') + 1), providerId: m.id.split('/')[0] } : { id: m.id })
                                }
                              >
                                <span>
                                  <strong>{m.name}</strong>
                                  <small>{m.detail} · switches runtime</small>
                                </span>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="model-facts" aria-label="This model">
                      <ThinkingLevels
                        levels={effortModel?.efforts.length ? [{ id: '', name: effortModel.defaultEffort ? `Default (${cap(effortModel.defaultEffort)})` : 'Default' }, ...effortModel.efforts.map((e) => ({ id: e, name: cap(e) }))] : []}
                        value={state?.effort || ''}
                        disabled={working || live}
                        choose={(effort) => void choose({ effort: effort || undefined })}
                      />
                      <ContextMeter {...contextOf(state?.usage)} />
                    </div>
                  </>
                )}
            {notice && <p className="selection-notice" role="status">{notice}</p>}
            {handoff && (
              <HandoffPanel
                chatId={control.chatId}
                target={handoff}
                onCancel={() => setHandoff(null)}
                onDone={(next, continueTask) => {
                  setHandoff(null);
                  setOpen(false);
                  void applyChoice(control.chatId, next, picked.current).catch(() => {}).finally(() => control.adopt?.(next));
                  if (continueTask) control.continueTask?.();
                }}
              />
            )}
          </div>
        </ComposerPopover>
      )}
    </div>
  );
}

/** Conversation and composer for a CLI runtime (Codex or Claude Code). */
export function CliRuntimePanel({
  control,
  draft,
  onDraft,
  archivedMessages = [],
  continued,
  interfaceMode,
}: {
  control: RuntimeControl;
  /** Chat or Work as chosen above: a change asks for the state at once, so the line below the box is never late. */
  interfaceMode?: 'chat' | 'work';
  draft?: string;
  onDraft?: Dispatch<SetStateAction<string>>;
  archivedMessages?: Message[];
  continued?: (id: string) => void;
}) {
  const runtime = control.runtime as CliRuntimeId;
  const name = runtimeLabel[runtime];
  const { workspace } = useAgent();
  const { refresh, data } = useMilo();
  const [state, setState] = useState<CliRuntimeState | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [localText, setLocalText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Files attached to the next message (v0.10.6): text is included, PDFs and images are named.
  const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
  const [fileSlot, setFileSlot] = useState<HTMLDivElement | null>(null);
  // Plugin hints from the draft (v0.10.6): only reviewed entries, only when nothing installed covers it.
  const [installedPlugins, setInstalledPlugins] = useState<Set<string | null> | null>(null);
  const [dismissedHints, setDismissedHints] = useState<string[]>([]);
  useEffect(() => {
    void request('plugins.list', undefined)
      .then((r) => setInstalledPlugins(new Set(r.plugins.map((p) => p.catalogId))))
      .catch(() => setInstalledPlugins(null));
  }, [control.chatId]);
  const text = draft ?? localText,
    setText = onDraft || setLocalText;
  const live = state ? isLive(state.turn) : false;
  const input = { runtime, chatId: control.chatId, ...(workspace ? { workspaceId: workspace.id } : {}) };
  const lastPrompt = useRef('');
  const retryAfterStop = useRef<string | null>(null);

  const pollNow = useRef<() => void>(() => {});
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let lastTurn: CliRuntimeState['turn'] | null = null;
    async function poll() {
      clearTimeout(timer);
      try {
        const next = await request('cliRuntime.state', { runtime, chatId: control.chatId });
        if (!alive) return;
        setState(next);
        // Any change of turn state may have saved messages: refresh the conversation.
        if (lastTurn !== null && next.turn !== lastTurn) void refresh();
        lastTurn = next.turn;
        timer = setTimeout(poll, isLive(next.turn) ? 400 : 2500);
      } catch (e) {
        if (alive) {
          setError((e as Error).message);
          timer = setTimeout(poll, 4000);
        }
      }
    }
    pollNow.current = () => void poll();
    void poll();
    return () => {
      alive = false;
      clearTimeout(timer);
      pollNow.current = () => {};
    };
  }, [runtime, control.chatId]);
  const shownMode = useRef(interfaceMode);
  useEffect(() => {
    if (shownMode.current === interfaceMode) return;
    shownMode.current = interfaceMode;
    pollNow.current();
  }, [interfaceMode]);

  async function act(work: () => Promise<CliRuntimeState | void>) {
    setBusy(true);
    setError('');
    try {
      const next = await work();
      if (next) setState(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      // Follow the run closely right after the user acts (send, stop, approve).
      pollNow.current();
    }
  }
  const sendText = (message: string) =>
    act(async () => {
      lastPrompt.current = message;
      await control.beforeSend?.();
      const next = await request('cliRuntime.send', { ...input, text: message, ...(attachmentIds.length ? { attachments: attachmentIds } : {}) });
      // Clear only what was sent: you may have typed something new while the request was on its way.
      setText(withoutSent(message));
      if (attachmentIds.length) attachmentsChanged();
      void refresh();
      return next;
    });
  const gate = state?.gate;
  const signedOut = Boolean(state?.account.checked && !state.account.signedIn);
  const next = useNextMessages(control.chatId, () => {
    void refresh();
    pollNow.current();
  });
  /** The agent is at work: this waits for it. */
  async function sendNext(message: string) {
    if (await next.add(message, workspace?.id, attachmentIds)) setText(withoutSent(message));
  }
  const canRun = Boolean(gate?.executionEnabled) && !(state?.mode === 'work' && !gate?.workEnabled) && !signedOut;
  const stop = () => act(() => request('cliRuntime.stop', input));
  /** Retry: stop the quiet turn, then send the same prompt again once it has ended. */
  const retry = () => {
    retryAfterStop.current = lastPrompt.current || null;
    void stop();
  };
  useEffect(() => {
    if (!state || live || !retryAfterStop.current) return;
    const message = retryAfterStop.current;
    retryAfterStop.current = null;
    void sendText(message);
  }, [state?.turn]);

  const running = live && state ? state : null;
  const last = running?.activity.at(-1);
  const steps = running ? running.activity.map((a) => a.command || a.title).filter(Boolean) : [];
  useReportWork(
    control.chatId,
    running
      ? {
          runtime,
          who: running.models.find((m) => m.id === running.model)?.name || name,
          mode: running.mode,
          state: running.turn === 'stopping' ? 'stopping' : running.approvals.length || running.questions.length ? 'asks' : running.text ? 'answering' : last ? 'working' : 'thinking',
          doing: running.approvals.length ? 'Waits for your approval' : running.questions.length ? 'Waits for your answer' : running.text ? 'Writing its answer' : steps.at(-1) || 'Thinking',
          before: (running.text ? steps : steps.slice(0, -1)).slice(-2).reverse(),
          files: [...new Set(running.activity.flatMap((a) => (a.kind === 'file' ? a.paths || [] : [])))],
          startedAt: running.clock.startedAt ? new Date(running.clock.startedAt).toISOString() : undefined,
          contextPercent: running.usage?.contextWindow && running.usage.contextTokens ? (running.usage.contextTokens / running.usage.contextWindow) * 100 : null,
          stop: () => void stop(),
        }
      : null,
  );

  const usage = state?.usage;
  const notice = state?.notice || { kind: 'none' as const };
  const offline = useOffline();
  const status: { text: string; tone: 'muted' | 'error' | 'warning'; actions?: ReactNode } =
    offline && state?.turn !== 'stopping' && !state?.questions.length && !state?.approvals.length
      ? { text: offlineStatus(name, live), tone: 'warning' }
      : live && state?.turn !== 'stopping' && (state?.questions.length || state?.approvals.length)
      ? { text: state.questions.length ? `${name} is waiting for your answer. It stays open until you answer or stop.` : `${name} is waiting for your approval.`, tone: 'muted' }
      : notice.kind === 'quiet'
      ? {
          text: noticeText(name, notice),
          tone: 'warning',
          // Stop is the main button right above; Retry stops this turn and sends the prompt again.
          actions: (
            <button type="button" onClick={retry} disabled={!lastPrompt.current} title="Stop this turn and send the same message again">
              Retry
            </button>
          ),
        }
      : notice.kind !== 'none'
        ? { text: noticeText(name, notice), tone: notice.kind === 'unconfirmed-stop' ? 'warning' : 'muted' }
        : error
          ? { text: error, tone: 'error' }
          : state?.error && !state.issue
            ? { text: state.error, tone: 'error' }
            : gate && !gate.executionEnabled
              ? {
                  text: gate.reason,
                  tone: 'muted',
                  actions:
                    state?.detection.installed && workspace ? (
                      <button
                        type="button"
                        onClick={() => void request('cliRuntime.terminal', { runtime, purpose: 'interactive', workspaceId: workspace.id }).catch((e) => setError(e.message))}
                      >
                        Open in terminal
                      </button>
                    ) : undefined,
                }
              : state?.mode === 'work' && gate && !gate.workEnabled
                ? {
                    text: gate.workReason,
                    tone: 'warning',
                    actions:
                      state.detection.installed && workspace ? (
                        <button
                          type="button"
                          onClick={() => void request('cliRuntime.terminal', { runtime, purpose: 'interactive', workspaceId: workspace.id }).catch((e) => setError(e.message))}
                        >
                          Open in terminal
                        </button>
                      ) : undefined,
                  }
              : signedOut
                ? { text: `${name} is signed out. Use the model picker to connect.`, tone: 'muted' }
                : { text: state?.mode === 'work' ? approvalLevelText[data.preferences.approvalLevel || 'ask'].status : 'Chat mode · reads only', tone: 'muted' };

  return (
    <div className="opencode-panel conversation-agent cli-runtime-panel has-history-frame" aria-label={`${name} coding agent`} {...takesFiles(control.chatId)}>
      <HistoryFrame label={`${name} conversation`} attention={state?.questions.length ? 'Answer needed' : state?.approvals.length ? 'Approval needed' : undefined}>
        <ConversationMessages messages={archivedMessages} />
        {!archivedMessages.length && !live && (
          <div className="conversation-welcome">
            <Sitter chatId={control.chatId} home className="milo-host" />
            <h2>Build with Milo</h2>
            <span className="welcome-runtime">
              {name} · {state?.mode === 'work' ? 'Work mode' : 'Chat mode'}
            </span>
            {control.welcome?.lead && <p className="welcome-lead">{control.welcome.lead}</p>}
            {control.welcome?.suggestions?.length ? (
              <div className="welcome-suggestions" role="group" aria-label="Suggested questions">
                {control.welcome.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setText(s);
                      requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(`[aria-label="${name} draft message"]`)?.focus());
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : null}
            {control.welcome?.note && <span>{control.welcome.note}</span>}
            <p hidden={Boolean(control.welcome && state?.detection.installed && state.account.signedIn)}>
              {!state
                ? `Checking ${name}…`
                : !state.detection.installed
                  ? `Install ${name}, then connect it from the model picker below.`
                  : state.account.signedIn
                    ? state.gate.workEnabled
                      ? state.mode === 'work'
                        ? 'Work mode: it can edit files and run commands, and asks for your approval first.'
                        : 'Chat mode reads only. Switch to Work mode to let it edit files and run commands, with your approval.'
                      : `${name} runs in Chat mode only here: it reads and answers, and makes no edits.`
                    : `Choose the model picker below and select Connect ${name}.`}
            </p>
            {gate && !gate.executionEnabled && <span>{gate.reason}</span>}
            {!control.welcome && <HomeWidgets />}
          </div>
        )}
        {live && (
          <article className="message agent-message cli-live" aria-label={`${name} is working`}>
            <div className="note-avatar"><AgentLogo runtime={runtime} size={34} busy /></div>
            <div className="message-body">
              <AgentSteps
                steps={state!.activity}
                live
                startedAt={state!.clock.startedAt}
                current={(item) => item.command || item.title}
                render={(item) => <ActivityCard item={item} runtime={runtime} />}
              />
              {state!.text ? (
                <Suspense fallback={<p className="cli-stream">{state!.text}</p>}>
                  <div className="cli-stream">
                    <LiveMarkdown content={state!.text} />
                  </div>
                </Suspense>
              ) : (
                <p className="muted">{state!.questions.length ? `${name} is waiting for your answer.` : state!.approvals.length ? `${name} is waiting for your approval.` : `Waiting for ${name}’s first output…`}</p>
              )}
            </div>
          </article>
        )}
        {live && offline && <OfflineNotice name={name} />}
        {state?.questions.map((q) => (
          <QuestionCard
            key={q.id}
            question={q}
            agent={name}
            onAnswer={async (answers) => setState(await request('cliRuntime.answer', { ...input, questionId: q.id, answers }))}
          />
        ))}
        {state?.approvals.map((a) => (
          <section key={a.id} className="permission-content cli-approval" aria-label={`${name} approval request`}>
            <h3>{a.title}</h3>
            {a.detail && <p>{a.detail}</p>}
            {a.why && <p className="approval-why">{a.why}</p>}
            {Boolean(a.paths.length) && <pre>{a.paths.join('\n')}</pre>}
            <div className="settings-actions">
              {a.choices.includes('accept') && (
                <Button variant="primary" disabled={busy} onClick={() => void act(() => request('cliRuntime.approve', { ...input, approvalId: a.id, decision: 'accept' }))}>
                  Approve once
                </Button>
              )}
              {a.choices.includes('acceptForSession') && (
                <Button disabled={busy} onClick={() => void act(() => request('cliRuntime.approve', { ...input, approvalId: a.id, decision: 'acceptForSession' }))}>
                  Approve for this session
                </Button>
              )}
              <Button disabled={busy} onClick={() => void act(() => request('cliRuntime.approve', { ...input, approvalId: a.id, decision: 'decline' }))}>
                Deny
              </Button>
            </div>
          </section>
        ))}
        <LimitNotice chatId={control.chatId} work={(interfaceMode || state?.mode) === 'work'} live={live} beat={`${state?.turn}/${state?.issue?.message || ''}`} pick={() => pickFree(control.chatId)}
          said={state?.issue && !archivedMessages.at(-1)?.content.includes(state.issue.message) ? state.issue.message : undefined} />
        {state?.issue && !live && !atLimit(state.issue) && (
          <ChatNotice tone="error" title={`${state.issue.title}.`} role="alert">
            {/* The same words end the failed message above; here are the ways to go on. */}
            {!archivedMessages.at(-1)?.content.includes(state.issue.message) && <p>{state.issue.message}</p>}
            <ConnectionRecovery chatId={control.chatId} workspaceId={workspace?.id} issue={state.issue} continued={continued} />
          </ChatNotice>
        )}
        {(error || (state?.error && !state.issue && !live)) && (
          <p className="history-error" role="alert">{error || state?.error}</p>
        )}
      </HistoryFrame>
      <form
        className="agent-configuration"
        onSubmit={(e) => {
          e.preventDefault();
          if (busy || !text.trim()) return;
          if (live) void sendNext(text);
          else void sendText(text);
        }}
      >
        <Sitter chatId={control.chatId} />
        <NextMessages next={next} live={live} edit={(message) => setText((now) => (now.trim() ? `${message}\n\n${now}` : message))} />
        <div className="attachment-slot" ref={setFileSlot} />
        <MentionsInComposer />
        <label className="setup-draft">
          Message
          <AutoTextarea aria-label={`${name} draft message`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Draft a message…" />
        </label>
        <div className="composer-bottom">
          <ProjectInComposer />
          <CliPicker
            state={state}
            control={control}
            disabled={busy}
            onConnect={() => setConnecting(true)}
            onRefresh={() => void request('cliRuntime.refreshModels', { runtime }).catch((e) => setError(e.message)).finally(() => pollNow.current())}
            onConfigure={async (choice) => {
              setState(await request('cliRuntime.configure', { ...input, ...choice }));
            }}
          />
          <PluginControl chatId={control.chatId} runtime={runtime} disabled={busy} />
          <LimitControl chatId={control.chatId} work={(interfaceMode || state?.mode) === 'work'} disabled={busy} />
          <SkillControl chatId={control.chatId} draft={text} work={(interfaceMode || state?.mode) === 'work'} disabled={busy} />
          <AttachmentTray slot={fileSlot} chatId={control.chatId} onChange={setAttachmentIds} disabled={busy} />
          <ContextChip usage={usage} />
          {state?.account.signedIn && <PlanChip runtime={runtime} route={state.route} account={state.accountName} working={live} />}
          <ComposerAction
            live={live}
            stopping={state?.turn === 'stopping'}
            stopDisabled={busy}
            onStop={() => void stop()}
            disabled={busy || !text.trim() || !canRun}
            next={!busy && Boolean(text.trim())}
          />
        </div>
        {installedPlugins &&
          (() => {
            const hint = suggestPlugins(text, installedPlugins, 1).find((e) => !dismissedHints.includes(e.id));
            return hint ? (
              <p className="plugin-hint" role="note" aria-label="Plugin suggestion">
                <Puzzle size={13} aria-hidden="true" /> The {hint.name} plugin could help with this ({hint.description.replace(/\.$/, '').toLowerCase()}). Nothing is installed unless you add it.
                <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('milo:open-plugins', { detail: { tab: 'discover' } }))}>
                  View in Plugins
                </button>
                <button type="button" aria-label={`Dismiss the ${hint.name} suggestion`} onClick={() => setDismissedHints([...dismissedHints, hint.id])}>
                  Dismiss
                </button>
              </p>
            ) : null;
          })()}
        <ComposerStatus text={status.text} tone={status.tone} actions={status.actions} />
      </form>
      {connecting && (
        <CliConnect
          runtime={runtime}
          chatId={control.chatId}
          close={() => setConnecting(false)}
          onReady={() => {
            setConnecting(false);
            void request('cliRuntime.state', { runtime, chatId: control.chatId }).then(setState);
          }}
        />
      )}
    </div>
  );
}
