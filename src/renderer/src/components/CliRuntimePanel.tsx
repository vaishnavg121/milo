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
import { ConversationMessages } from './ConversationMessage';
import { CliConnect } from './CliConnect';
import { Puzzle } from 'lucide-react';
import { PluginControl } from './PluginControl';
import { SkillControl } from './Skills';
import { AttachmentTray, attachmentsChanged, takesFiles } from './AttachmentTray';
import { suggestPlugins } from '../../../shared/pluginCatalog';
import type { RuntimeControl } from './SessionToolbar';
import { FreeButton, ModelChip, ModelSteps } from './ModelSteps';
import { ContextChip, PlanChip } from './ModelFacts';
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

/** The model button of a CLI runtime, and its window. */
function CliPicker({ state, control, onConfigure, onConnected, disabled }: { state: CliRuntimeState | null; control: RuntimeControl; onConfigure: (input: { model?: string; effort?: string; route?: CliRoute }) => Promise<void>; onConnected: () => void; disabled: boolean }) {
  const runtime = control.runtime as CliRuntimeId;
  const name = runtimeLabel[runtime];
  const [open, setOpen] = useState<'steps' | 'free' | 'limit' | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const freeButton = useRef<HTMLButtonElement>(null);
  // After a limit the free services are shown, and the user chooses.
  useEffect(() => {
    const show = (e: Event) => {
      const asked = (e as CustomEvent<{ chatId: string; page?: 'steps' | 'limit' }>).detail;
      if (asked?.chatId === control.chatId) setOpen(asked.page || 'limit');
    };
    window.addEventListener(PICK_FREE, show);
    return () => window.removeEventListener(PICK_FREE, show);
  }, [control.chatId]);
  // Coming back from Settings opened by this picker: show the picker again (the draft is untouched).
  useEffect(() => {
    if (!control.returnFromSettings) return;
    control.returnFromSettings();
    setOpen('steps');
  }, [control.returnFromSettings]);
  const model = state?.models.find((m) => m.id === state.model) || (!state?.model && state?.models.find((m) => m.isDefault)) || null;
  const used = model?.name || state?.model || (state ? 'Default model' : name);
  const effort = model?.fixedEffort || state?.effort || '';
  return (
    <div className="session-toolbar" aria-label={`${name} session configuration`}>
      <button
        ref={button}
        type="button"
        className="model-chip"
        aria-label={`Choose ${name} model`}
        aria-haspopup="dialog"
        aria-expanded={open === 'steps'}
        title={cliChipLabel(name, state)}
        disabled={disabled}
        data-unavailable={state?.modelUnavailable || undefined}
        onClick={() => setOpen((now) => (now === 'steps' ? null : 'steps'))}
      >
        <ModelChip runtime={runtime} model={used} effort={effort} />
      </button>
      {!control.unavailable?.opencode && <FreeButton disabled={disabled} open={open === 'free'} at={freeButton} onClick={() => setOpen((now) => (now === 'free' ? null : 'free'))} />}
      {open && button.current && (
        <ModelSteps
          anchor={(open !== 'steps' && freeButton.current?.offsetWidth && freeButton.current) || button.current} close={() => setOpen(null)} chatId={control.chatId} control={control} runtime={runtime} live={state ? isLive(state.turn) : false} freeFirst={open === 'free' || open === 'limit'} freeNow={open === 'limit'}
          inUse={{ id: model?.id || state?.model || null, name: state ? used : '', effort: effort || null }}
          onUse={({ id, effort, route }) => onConfigure({ model: id, effort, ...(route ? { route } : {}) })} onConnected={onConnected}
        />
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
  interfaceMode,
}: {
  control: RuntimeControl;
  /** Chat or Work as chosen above: a change asks for the state at once, so the line below the box is never late. */
  interfaceMode?: 'chat' | 'work';
  draft?: string;
  onDraft?: Dispatch<SetStateAction<string>>;
  archivedMessages?: Message[];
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
  // What Milo adds itself about the turn is no step of the agent, except that it tries again.
  const did = running ? running.activity.filter((a) => a.kind !== 'notice' || /retry/.test(a.id)) : [];
  const last = did.at(-1);
  const steps = did.map((a) => a.command || a.title).filter(Boolean);
  // Agents say something, do the next step and go on: then the step is what happens now.
  const writes = Boolean(running?.text) && !/^(running|pending|in_?progress|started)$/i.test(last?.status || '');
  useReportWork(
    control.chatId,
    running
      ? {
          runtime,
          who: running.models.find((m) => m.id === running.model)?.name || name,
          mode: running.mode,
          state: running.turn === 'stopping' ? 'stopping' : running.approvals.length || running.questions.length ? 'asks' : writes ? 'answering' : last ? 'working' : 'thinking',
          doing: running.approvals.length ? 'Waits for your approval' : running.questions.length ? 'Waits for your answer' : writes ? 'Writing its answer' : steps.at(-1) || 'Thinking',
          before: (writes ? steps : steps.slice(0, -1)).slice(-2).reverse(),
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
            <div className="limit-actions">
              {lastPrompt.current && canRun && <Button type="button" variant="primary" disabled={busy} onClick={() => void sendText(lastPrompt.current!)}>Send it again</Button>}
              <Button type="button" onClick={() => pickFree(control.chatId, 'steps')}>Choose another model</Button>
            </div>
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
            onConnected={() => pollNow.current()}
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
