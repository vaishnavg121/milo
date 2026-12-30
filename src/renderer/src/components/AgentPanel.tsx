import { withoutSent } from '../../../shared/sentText';
import { chatCapable } from '../../../shared/modelOrder';
import { modelTitle } from '../../../shared/modelNames';
import type { ComponentProps } from 'react';
import type { CodingRuntime } from '../../../shared/antigravity';
import { AntigravityPanel } from './AntigravityPanel';
import { CliRuntimePanel } from './CliRuntimePanel';
import type { RuntimeControl } from './SessionToolbar';
import { draftChoices, pickedModels } from '../openCodeDraft';
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { ArrowUp, ExternalLink, Square, RefreshCw } from 'lucide-react';
import { useAgent } from '../agentState';
import type { Message } from '../../../shared/contracts';
import { request, useMilo } from '../state';
import { Sitter } from '../mascot/Sitter';
import { HomeWidgets } from './HomeWidgets';
import { useReportWork } from '../work';
import { Brand, Button } from './ui';
import { ChatNotice, OfflineNotice, offlineStatus, useOffline } from './ChatNotice';
import { NextMessages, useNextMessages } from './NextMessages';
import { ComposerAction, ComposerStatus, HistoryFrame, useNow } from './ConversationFrame';
import { NO_EVENT_NOTICE_MS, formatSeconds } from '../../../shared/turnLifecycle';
import { MentionsInComposer } from './Mentions';
import { AutoTextarea } from './AutoTextarea';
import { SessionToolbar } from './ModelPicker';
import { AgentApprovals } from './AgentApproval';
import { ContextIndicator } from './ContextIndicator';
import { PROJECT_CHANGED, ProjectInComposer, type ProjectView } from './ProjectPicker';
import { PluginControl } from './PluginControl';
import { SkillControl } from './Skills';
import { LimitControl, LimitNotice, pickFree } from './LimitControl';
import { AttachmentTray, attachmentsChanged, takesFiles } from './AttachmentTray';
import { ConversationMessages } from './ConversationMessage';
function OpenCodePanel({
  chatId,
  initialChoice,
  openChat,
  openFile,
  compact = false,
  archivedMessages = [],
  interfaceMode = 'work',
  draft,
  onDraft,
  openSettings,
  runtimeControl,
}: {
  chatId?: string;
  initialChoice?: {
    providerId: string;
    modelId: string;
    agentId: string;
    variantId: string | null;
  };
  interfaceMode?: 'chat' | 'work';
  draft?: string;
  onDraft?: Dispatch<SetStateAction<string>>;
  openSettings?: RuntimeControl['setup'];
  runtimeControl?: RuntimeControl;
  openChat?: (id: string) => void;
  openFile?: (path: string) => void;
  compact?: boolean;
  archivedMessages?: Message[];
}) {
  const { state, workspace, error, busy, run, refresh: refreshAgent } = useAgent();
  const { data, refresh } = useMilo();
  const submitting = useRef(false);
  const [providerId, setProvider] = useState(
      chatId ? draftChoices.get(chatId)?.providerId || initialChoice?.providerId || '' : '',
    ),
    [modelId, setModel] = useState(
      chatId ? draftChoices.get(chatId)?.modelId || initialChoice?.modelId || '' : '',
    ),
    [agentId, setAgent] = useState(
      chatId ? draftChoices.get(chatId)?.agentId || initialChoice?.agentId || '' : '',
    ),
    [projectId, setProject] = useState('');
  const [variantId, setVariant] = useState<string | null>(
    chatId ? draftChoices.get(chatId)?.variantId || initialChoice?.variantId || null : null,
  );
  const [localPrompt, setLocalPrompt] = useState(''),
    [newSession, setNewSession] = useState(false),
    [detection, setDetection] = useState('');
  const prompt = draft ?? localPrompt,
    setPrompt = onDraft || setLocalPrompt;
  const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
  const [fileSlot, setFileSlot] = useState<HTMLDivElement | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const session = state?.selected;
  const matches = !chatId || session?.chatId === chatId;
  const running =
    matches && session && ['running', 'permission', 'stopping'].includes(session.state);
  const mapped = chatId ? data.chats.find((c) => c.id === chatId)?.agentSessionId : null;
  const showSetup = newSession || ((!session || !matches) && !mapped);
  const ready = state?.phase === 'ready';
  const selectedModel = state?.catalogue.models.find(
    (m) => m.providerId === session?.providerId && m.id === session?.modelId,
  );
  const executionValid = Boolean(
    session &&
    selectedModel?.inProject &&
    selectedModel.enabled &&
    !['AUTH_REQUIRED', 'DISABLED', 'UNAVAILABLE', 'UNKNOWN'].includes(selectedModel.readiness) &&
    state?.catalogue.agents.some((a) => a.id === session.agentId) &&
    (!session.variantId || selectedModel.variants.includes(session.variantId)),
  );
  // OpenCode works in the folder open in the tools, which can differ from this conversation's project.
  const [project, setChatProject] = useState<ProjectView | null>(null);
  useEffect(() => {
    if (!chatId) return;
    let live = true;
    const load = () =>
      void request('project.forChat', { chatId })
        .then((p) => live && setChatProject(p))
        .catch(() => {});
    const changed = (e: Event) => (e as CustomEvent<{ chatId: string }>).detail?.chatId === chatId && load();
    load();
    window.addEventListener(PROJECT_CHANGED, changed);
    return () => {
      live = false;
      window.removeEventListener(PROJECT_CHANGED, changed);
    };
  }, [chatId, workspace?.id]);
  const elsewhere =
    chatId && project?.kind === 'folder' && project.available && project.path.toLowerCase() !== workspace?.path.toLowerCase() ? project : null;
  // A conversation with a saved session is opened again without a click. Nothing is sent by that. OpenCode may just be
  // starting for something else, such as the list of models, so a first failure is tried again.
  const opened = useRef('');
  const [opening, setOpening] = useState(false);
  const [missed, setMissed] = useState({ id: '', times: 0 });
  useEffect(() => {
    if (!chatId || !session || !matches || opened.current === session.id) return;
    // Right after a disconnect this can still be the word from before, so it is no reason to never open it again.
    if (state?.reconciled) return;
    if (!workspace || running || busy || !project || elsewhere || state?.installed === false || state?.phase === 'connecting') return;
    const { id } = session;
    opened.current = id;
    setOpening(true);
    void request('agent.resume', { workspaceId: workspace.id, id })
      .then(refreshAgent)
      // After the second failure the button is there, and says then what is wrong.
      .catch(async () => {
        const times = missed.id === id ? missed.times + 1 : 1;
        if (times > 1) return;
        await new Promise((r) => setTimeout(r, 1500));
        if (opened.current !== id) return;
        opened.current = '';
        setMissed({ id, times });
      })
      .finally(() => setOpening(false));
  }, [chatId, session?.id, matches, state?.reconciled, state?.phase, workspace?.id, Boolean(running), busy, project, Boolean(elsewhere), missed]);
  // Back to OpenCode from another agent, with another model than last time: its session changes to that one first.
  useEffect(() => {
    // Without a session yet, the new one starts with what the panel shows.
    if (chatId && showSetup) pickedModels.delete(chatId);
    const pick = chatId ? pickedModels.get(chatId) : undefined;
    if (!pick || !chatId || !session || !workspace || !matches || !state?.reconciled || state.phase !== 'ready' || running || busy) return;
    pickedModels.delete(chatId);
    if (pick.providerId === session.providerId && pick.modelId === session.modelId && pick.variantId === (session.variantId || null)) return;
    void run(() => request('agent.configure', { workspaceId: workspace.id, id: session.id, agentId: session.agentId, ...pick }));
  }, [chatId, session?.id, matches, state?.reconciled, state?.phase, workspace?.id, Boolean(running), busy, showSetup]);
  const keepChoice = useRef(false);
  /** Open this conversation's project in the tools, connect OpenCode there, and reopen its session if it has one. */
  const openProject = () =>
    void run(async () => {
      keepChoice.current = true;
      try {
        if (!(await request('project.showInTools', { chatId: chatId! }))) return;
        const id = (await request('workspace.state', undefined)).activeId;
        if (!id) return;
        await request('agent.connect', { workspaceId: id });
        if (mapped) await request('agent.resume', { workspaceId: id, id: mapped });
      } catch (e) {
        keepChoice.current = false;
        throw e;
      }
    });
  // It follows the conversation there by itself, once, when nothing in Tools would be lost. Else the button asks.
  const followed = useRef('');
  useEffect(() => {
    if (!elsewhere || !chatId || busy || running || followed.current === `${chatId} ${elsewhere.path}`) return;
    followed.current = `${chatId} ${elsewhere.path}`;
    keepChoice.current = true;
    void request('project.showInTools', { chatId, quiet: true })
      .then((there) => {
        if (!there) keepChoice.current = false;
      })
      .catch(() => (keepChoice.current = false));
  }, [chatId, elsewhere?.path, busy, Boolean(running)]);
  const priorWorkspace = useRef(workspace?.id);
  useEffect(() => {
    if (priorWorkspace.current === workspace?.id) return;
    priorWorkspace.current = workspace?.id;
    // The model and draft chosen for this conversation stay when it opened its own project.
    if (keepChoice.current) {
      keepChoice.current = false;
      return;
    }
    setProvider('');
    setModel('');
    setAgent('');
    setProject('');
    setNewSession(false);
    if (!onDraft) setPrompt('');
  }, [workspace?.id]);
  useEffect(() => {
    if (!chatId) return;
    draftChoices.set(chatId, { providerId, modelId, agentId, variantId });
    if (draftChoices.size > 64) draftChoices.delete(draftChoices.keys().next().value!);
  }, [chatId, providerId, modelId, agentId, variantId]);
  useEffect(() => {
    if (showSetup && !agentId && state?.catalogue.agents.some((a) => a.id === 'build'))
      setAgent('build');
  }, [showSetup, agentId, state?.catalogue.agents]);
  const defaults = data.preferences.openCodeDefaults;
  useEffect(() => {
    if (!showSetup || modelId || !defaults || state?.phase !== 'ready') return;
    const model = state.catalogue.models.find(model => model.providerId === defaults.providerId
      && model.id === defaults.modelId && model.inProject && model.enabled
      && ['CONFIGURED', 'VERIFIED'].includes(model.readiness) && chatCapable(model));
    if (!model || !state.catalogue.agents.some(agent => agent.id === defaults.agentId)) return;
    setProvider(model.providerId);
    setModel(model.id);
    setAgent(defaults.agentId);
    setVariant(defaults.variantId && model.variants.includes(defaults.variantId) ? defaults.variantId : null);
  }, [showSetup, modelId, defaults, state?.phase, state?.catalogue]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'instant', block: 'nearest' });
  }, [state?.revision]);
  const lastPrompt = useRef('');
  const retryAfterStop = useRef<string | null>(null);
  const now = useNow(Boolean(running));
  const stopSession = () => {
    if (workspace && session) void run(() => request('agent.stop', { workspaceId: workspace.id, id: session.id }));
  };
  useEffect(() => {
    if (running || !retryAfterStop.current || !session || !matches) return;
    if (!['idle', 'interrupted', 'error'].includes(session.state)) return;
    const text = retryAfterStop.current;
    retryAfterStop.current = null;
    void send(text);
  }, [running, session?.state]);
  // What was said before the switch to OpenCode stays on screen; the welcome is only for an empty conversation.
  const history = archivedMessages.filter((m) => m.chatId === chatId);
  const shownError = error || state?.error || (matches && session?.error) || '';
  // The conversation itself says that the answer failed, and offers the ways to go on.
  const failed = Boolean(!running && matches && session?.state === 'error' && session.error && !error && !state?.error);
  const { content: asked = '', createdAt: askedAt = '' } = history.concat(state?.messages.filter((m) => m.chatId === chatId) || []).filter((m) => m.role === 'user').sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1) || {};
  // What it does, for the agent pills and Milo.
  const answer = running ? state?.messages.filter((m) => m.chatId === session?.chatId && m.role === 'assistant' && m.state === 'streaming').at(-1) : undefined;
  const did = (answer?.toolEvents || []) as { name: string; target?: string; status?: string }[];
  const steps = did.map((t) => [t.name, t.target].filter(Boolean).join(' '));
  // The service refused, and OpenCode asks it again by itself, without a word in the answer.
  const again = running && matches ? state?.activity.slice(0, 2).find((a) => a.type === 'session.retry.scheduled') : undefined;
  const retrying = again && again.at > (session?.lastWordAt || 0) && !answer?.content ? `The service is busy. Trying again (${state!.activity.filter((a) => a.type === 'session.retry.scheduled' && a.at >= Date.parse(askedAt) - 1000).length || 1})` : '';
  // Agents say something, do the next step and go on: then the step is what happens now.
  const writes = Boolean(answer?.content) && !/^(running|pending|in_?progress|streaming)$/i.test(did.at(-1)?.status || '');
  useReportWork(
    chatId,
    running && session
      ? {
          runtime: 'opencode',
          who: selectedModel?.name || session.modelId,
          mode: interfaceMode,
          state: session.state === 'stopping' ? 'stopping' : session.state === 'permission' ? 'asks' : writes ? 'answering' : steps.length ? 'working' : 'thinking',
          doing: session.state === 'permission' ? 'Waits for your approval' : writes ? 'Writing its answer' : retrying || steps.at(-1) || 'Thinking',
          before: (writes ? steps : steps.slice(0, -1)).slice(-2).reverse(),
          files: interfaceMode === 'work' ? (state?.changes || []).map((c) => c.file) : [],
          startedAt: state?.messages.filter((m) => m.chatId === session.chatId && m.role === 'user').at(-1)?.createdAt,
          stop: stopSession,
        }
      : null,
  );
  const quietFor = running && session?.state === 'running' && session.lastEventAt ? now - session.lastEventAt : 0;
  const offline = useOffline();
  const status: { text: string; tone: 'muted' | 'error' | 'warning'; actions?: import('react').ReactNode } =
    offline && ready && (!running || session?.state === 'running')
      ? { text: offlineStatus('OpenCode', Boolean(running)), tone: 'warning' }
      :
    running && session?.state === 'stopping'
      ? { text: 'Stopping OpenCode…', tone: 'muted' }
      : running && session?.state === 'permission'
        ? { text: 'OpenCode is waiting for your approval.', tone: 'muted' }
        : running && quietFor >= NO_EVENT_NOTICE_MS.opencode
          ? {
              text: `No response from OpenCode yet (${formatSeconds(Math.floor(quietFor / 1000))} without output).`,
              tone: 'warning',
              actions: (
                <button
                  type="button"
                  disabled={!lastPrompt.current}
                  title="Stop this turn and send the same message again"
                  onClick={() => {
                    retryAfterStop.current = lastPrompt.current || null;
                    stopSession();
                  }}
                >
                  Retry
                </button>
              ),
            }
          : running
            ? { text: `${selectedModel?.name || modelTitle(session?.modelId || '') || 'OpenCode'} is working…`, tone: 'muted' }
            : opening
            ? { text: 'Opening this conversation…', tone: 'muted' }
            : elsewhere
              ? {
                  text: `OpenCode works in the folder open in Tools. Open ${elsewhere.name} there to continue.`,
                  tone: 'warning',
                  actions: (
                    <button type="button" disabled={busy} title={elsewhere.path} onClick={openProject}>
                      Open {elsewhere.name}
                    </button>
                  ),
                }
            : shownError && (running || !chatId) // Otherwise it stands at the end of the conversation.
              ? { text: shownError, tone: 'error' }
              : { text: '', tone: 'muted' };
  async function create() {
    if (
      !workspace ||
      busy ||
      running ||
      !ready ||
      elsewhere ||
      !providerId ||
      !modelId ||
      !agentId ||
      (chatId && !prompt.trim())
    )
      return;
    if (submitting.current) return;
    submitting.current = true;
    const result = await run(async () => {
      let workspaceId = workspace.id;
      // OpenCode never works without a folder: in Work the open one, else one that Milo makes for this conversation.
      if (chatId && project?.kind === 'none') {
        keepChoice.current = true;
        const own = await request('agent.place', { chatId, first: prompt });
        keepChoice.current = Boolean(own && own !== workspaceId);
        if (!own) return undefined;
        if (own !== workspaceId) await request('agent.connect', { workspaceId: own });
        workspaceId = own;
      }
      return request('agent.create', {
        workspaceId,
        projectId: projectId || null,
        providerId,
        modelId,
        agentId,
        variantId,
        interfaceMode,
        ...(chatId ? { chatId } : {}),
        title: `OpenCode · ${workspace.name}`,
        ...(chatId ? { firstPrompt: prompt } : {}),
      });
    });
    submitting.current = false;
    await refresh();
    if (result) {
      setNewSession(false);
      if (chatId && prompt.trim()) {
        const sent = await run(() =>
          request('agent.prompt', {
            workspaceId: result.workspaceId,
            id: result.id,
            text: prompt,
            attachments: attachmentIds,
            configuration: {
              providerId: result.providerId,
              modelId: result.modelId,
              agentId: result.agentId,
              variantId: result.variantId,
            },
          }),
        );
        if (sent) {
          setPrompt(withoutSent(prompt));
          attachmentsChanged();
        }
      }
      if (!compact) openChat?.(result.chatId);
    }
  }
  const next = useNextMessages(session && matches ? session.chatId : undefined, () => void refresh());
  const editNext = (message: string) => setPrompt((now) => (now.trim() ? `${message}\n\n${now}` : message));
  async function send(text = prompt) {
    // OpenCode is at work: this waits for it.
    if (running && session && matches && text === prompt && text.trim() && !busy) {
      if (await next.add(text, workspace?.id, attachmentIds)) setPrompt(withoutSent(text));
      return;
    }
    if (
      !workspace ||
      !session ||
      !matches ||
      !text.trim() ||
      !executionValid ||
      busy ||
      running ||
      !state?.reconciled
    )
      return;
    const result = await run(() =>
      request('agent.prompt', {
        workspaceId: workspace.id,
        id: session.id,
        text,
        attachments: text === prompt ? attachmentIds : [],
        configuration: {
          providerId: session.providerId,
          modelId: session.modelId,
          agentId: session.agentId,
          variantId: session.variantId || null,
        },
      }),
    );
    lastPrompt.current = text;
    if (result && text === prompt) {
      // Keep anything typed while the message was being sent.
      setPrompt(withoutSent(text));
      attachmentsChanged();
    }
  }
  const phase = !workspace
    ? 'Open a workspace first'
    : state?.phase === 'ready'
      ? 'Connected to managed OpenCode'
      : state?.phase === 'setup-required'
        ? 'Provider setup required'
        : state?.phase === 'connecting'
          ? 'Connecting…'
          : state?.phase === 'missing'
            ? 'OpenCode not installed'
            : state?.phase === 'incompatible'
              ? 'Needs an update'
              : state?.phase === 'error'
                ? 'Connection error'
                : 'OpenCode disconnected';
  const connection = (
    <div className="agent-connection">
      <div>
        {!chatId && <strong>OpenCode</strong>}
        <span role="status">
          <span className={chatId ? 'sr-only' : ''}>
            {phase}
            {state?.version ? ` · v${state.version}` : ''}
          </span>
          {chatId && (
            <span
              className={`connection-indicator ${ready ? 'is-ready' : ''}`}
              title={`${phase}${state?.version ? ' · ' + state.version : ''}`}
            >
              {ready
                ? 'Connected'
                : state?.phase === 'connecting'
                  ? 'Connecting…'
                  : 'Not connected'}
            </span>
          )}
          {workspace && (
            <span className="connection-workspace" title={workspace.path}>
              {workspace.name}
            </span>
          )}
        </span>
      </div>
      <Button
        type="button"
        disabled={(!workspace && !chatId) || busy}
        onClick={() =>
          void run(async () => {
            // Without an open folder a conversation gets one of its own.
            const id = workspace?.id || (await request('agent.place', { chatId: chatId! }));
            if (id) return request('agent.connect', { workspaceId: id });
          })
        }
      >
        <RefreshCw size={12} />
        {ready ? 'Reconnect' : 'Connect OpenCode'}
      </Button>
      {chatId && openSettings && (
        <button
          type="button"
          className="connection-help"
          aria-label="Connections & setup"
          title="Connection settings"
          onClick={() => openSettings('opencode', false)}
        >
          ⋯
        </button>
      )}
    </div>
  );
  const controls = (
    <>
    <SessionToolbar
      runtimeControl={runtimeControl}
      value={
        showSetup
          ? { providerId, modelId, agentId, variantId }
          : {
              providerId: session?.providerId || '',
              modelId: session?.modelId || '',
              agentId: session?.agentId || '',
              variantId: session?.variantId || null,
            }
      }
      disabled={busy || Boolean(running)}
      change={(v) => {
        if (showSetup) {
          setProvider(v.providerId);
          setModel(v.modelId);
          setAgent(v.agentId);
          setVariant(v.variantId);
        } else if (session)
          void run(() =>
            request('agent.configure', { workspaceId: workspace!.id, id: session.id, ...v }),
          );
      }}
    />
    {(chatId || session?.chatId) && <PluginControl chatId={(chatId || session?.chatId)!} runtime="opencode" disabled={busy || Boolean(running)} />}
    {chatId && <LimitControl chatId={chatId} work={interfaceMode === 'work'} disabled={busy || Boolean(running)} />}
    {chatId && <SkillControl chatId={chatId} draft={prompt} work={interfaceMode === 'work'} disabled={busy || Boolean(running)} />}
    </>
  );
  return (
    <div
      className={`opencode-panel ${compact ? 'compact-agent' : ''} ${chatId ? 'conversation-agent has-history-frame' : ''}`}
      aria-label="OpenCode coding agent"
      {...((chatId || session?.chatId) && takesFiles((chatId || session?.chatId)!))}
    >
      {!workspace && !chatId && (
        <Button onClick={() => void run(() => request('workspace.open', {}))}>
          Open a folder for OpenCode
        </Button>
      )}
      {!chatId && connection}
      {!chatId && (error || state?.error || (matches && session?.error)) && (
        <p className="agent-error" role="alert">
          {error || state?.error || session?.error}
        </p>
      )}
      {!chatId && (!ready || Boolean(error || state?.error || session?.error)) && (
        <div className="agent-setup-links">
          <button
            onClick={() =>
              void run(async () => {
                const d = await request('agent.detect', undefined);
                setDetection(
                  d.installed
                    ? `Detected v${d.version}${d.compatible ? '' : ' · Milo needs version 2 or newer'}`
                    : 'OpenCode was not found on PATH.',
                );
              })
            }
          >
            Detect CLI
          </button>
          <button
            onClick={() =>
              void run(() => request('link.open', { url: 'https://opencode.ai/docs/providers/' }))
            }
          >
            Provider setup <ExternalLink size={10} />
          </button>
          {detection && <span>{detection}</span>}
        </div>
      )}
      {state?.sessions.length ? (
        <div className="agent-session-picker">
          <label>
            Session history
            <select
              aria-label="OpenCode session history"
              value={matches ? session?.id || '' : ''}
              disabled={busy || Boolean(running)}
              onChange={(e) => {
                if (workspace && e.target.value)
                  void run(() =>
                    request('agent.resume', { workspaceId: workspace.id, id: e.target.value }),
                  ).then((result) => {
                    setNewSession(false);
                    if (!compact && result?.selected) openChat?.(result.selected.chatId);
                  });
              }}
            >
              <option value="">Select saved session</option>
              {state.sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} · {s.modelId}
                </option>
              ))}
            </select>
          </label>
          <Button
            disabled={!workspace || busy || Boolean(running)}
            onClick={() => setNewSession((v) => !v)}
          >
            New session
          </Button>
        </div>
      ) : null}
      {mapped && !matches && chatId && connection}
      {mapped && !matches && (
        <div className="agent-resume">
          <p>
            {elsewhere
              ? `This conversation’s OpenCode session belongs to ${elsewhere.name}, which is not the folder open in Tools.`
              : "Open the original workspace and resume this chat's original OpenCode session. A new session will not be substituted."}
          </p>
          <div className="agent-resume-actions">
            {elsewhere ? (
              <Button disabled={busy} onClick={openProject}>
                Open {elsewhere.name} and resume
              </Button>
            ) : (
              <Button
                disabled={!workspace || busy}
                onClick={() =>
                  void run(() => request('agent.resume', { workspaceId: workspace!.id, id: mapped }))
                }
              >
                Resume this session
              </Button>
            )}
            {/* There is no message box yet to hold the project. */}
            <ProjectInComposer />
          </div>
        </div>
      )}
      {chatId && ((mapped && !matches) || showSetup) && (
        <HistoryFrame label="Conversation">
          <ConversationMessages messages={history} />
          {showSetup && !history.length && (
            <div className="conversation-welcome">
              <Sitter chatId={chatId} home className="milo-host" />
              <h2>What are we building?</h2>
              <p>Ask a question, shape an idea, or make something work.</p>
              {!ready && <span>Choose a workspace below, or keep a local note.</span>}
              {!runtimeControl?.welcome && <HomeWidgets />}
            </div>
          )}
          {shownError && !elsewhere && <p className="history-error" role="alert">{shownError}</p>}
        </HistoryFrame>
      )}
      {showSetup && (
        <form
          className="agent-configuration"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          {!chatId && (
            <SessionToolbar
      runtimeControl={runtimeControl}
              value={{ providerId, modelId, agentId, variantId }}
              disabled={
                state?.installed === false ||
                busy ||
                Boolean(running) ||
                !['ready', 'setup-required'].includes(state?.phase || '')
              }
              change={(v) => {
                setProvider(v.providerId);
                setModel(v.modelId);
                setAgent(v.agentId);
                setVariant(v.variantId);
              }}
            />
          )}
          {!chatId && (
            <label>
              Milo project
              <select
                aria-label="OpenCode Milo project"
                value={projectId}
                disabled={!ready || busy || Boolean(running)}
                onChange={(e) => setProject(e.target.value)}
              >
                <option value="">Workspace project · create or reuse</option>
                {data.projects
                  .filter(
                    (p) =>
                      !p.directory || p.directory.toLowerCase() === workspace?.path.toLowerCase(),
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {!chatId && (
            <p>
              Only the explicitly opened workspace is attached. File reads, writes and shell
              commands require provider approvals. Listed models can still require provider
              authentication.
            </p>
          )}
          {chatId && <Sitter chatId={chatId} />}
          {chatId && <div className="attachment-slot" ref={setFileSlot} />}
          {chatId && <MentionsInComposer />}
          {chatId && (
            <label className="setup-draft">
              Message
              <AutoTextarea
                aria-label="Draft message"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={ready ? 'Message Milo…' : 'Write a message…'}
              />
            </label>
          )}
          <div className="composer-bottom">
            <ProjectInComposer />
            {chatId && (
              <AttachmentTray slot={fileSlot} chatId={chatId} onChange={setAttachmentIds} disabled={busy} />
            )}
            {chatId && controls}
            {chatId && (
              <ContextIndicator
                session={matches ? session : null}
                model={state?.catalogue.models.find(
                  (m) =>
                    m.providerId === (showSetup ? providerId : session?.providerId) &&
                    m.id === (showSetup ? modelId : session?.modelId),
                )}
                connected={ready}
                draft={Boolean(prompt.trim())}
              />
            )}
            {chatId ? (
              <ComposerAction
                live={false}
                onStop={() => {}}
                disabled={!ready || Boolean(elsewhere) || !providerId || !modelId || !agentId || busy || Boolean(running) || !prompt.trim()}
              />
            ) : (
              <Button
                variant="primary"
                disabled={!ready || !providerId || !modelId || !agentId || busy || Boolean(running)}
              >
                Create OpenCode session
              </Button>
            )}
          </div>
          {chatId && <ComposerStatus text={status.text} tone={status.tone} actions={status.actions} />}
        </form>
      )}
      {session && matches && !showSetup && (
        <>
          {!chatId && (
            <SessionToolbar
      runtimeControl={runtimeControl}
              value={{
                providerId: session.providerId,
                modelId: session.modelId,
                agentId: session.agentId,
                variantId: session.variantId || null,
              }}
              disabled={!state?.reconciled || busy || Boolean(running)}
              change={(v) =>
                void run(() =>
                  request('agent.configure', { workspaceId: workspace!.id, id: session.id, ...v }),
                )
              }
            />
          )}
          <div className="agent-session-facts">
            <span>
              {session.agentId} · {session.providerId}/{session.modelId} ·{' '}
              {session.variantId || 'Default'}
            </span>
            <span>{state?.reconciled ? session.state : 'Saved session · resume required'}</span>
            {!state?.reconciled && !opening && (
              <Button
                disabled={!workspace || busy}
                onClick={() =>
                  void run(() =>
                    request('agent.resume', { workspaceId: workspace!.id, id: session.id }),
                  )
                }
              >
                Resume saved session
              </Button>
            )}
            {compact && openChat && (
              <button className="arrow-link" onClick={() => openChat(session.chatId)}>
                Open in Chats ↗
              </button>
            )}
          </div>
          {chatId ? (
            <HistoryFrame label="Conversation" attention={session.state === 'permission' ? 'Approval needed' : undefined}>
              {state?.messages.length || archivedMessages.length ? (
                // One conversation can involve several agents: show every recorded message,
                // with OpenCode's live copies replacing their stored ones.
                <ConversationMessages
                  working={Boolean(running)}
                  messages={[
                    ...new Map(
                      [...archivedMessages.filter((m) => m.chatId === session.chatId), ...(state?.messages || []).filter((m) => m.chatId === session.chatId)].map((m) => [m.id, m]),
                    ).values(),
                  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt))}
                />
              ) : (
                <div className="agent-empty">
                  <Sitter chatId={chatId} home className="milo-host" />
                  <p>Ready when you are.</p>
                  <small>Your next idea starts here.</small>
                </div>
              )}
              {offline && session.state === 'running' && <OfflineNotice name="OpenCode" />}
              <AgentApprovals sessionId={session.id} />
              <LimitNotice chatId={chatId} work={interfaceMode === 'work'} live={Boolean(running)} beat={`${session.state}/${session.error}/${archivedMessages.length}`} pick={() => pickFree(chatId)} said={failed ? shownError : undefined}
                otherwise={failed && (
                  <ChatNotice tone="error" title={`${selectedModel?.name || modelTitle(session.modelId) || 'OpenCode'} could not answer.`} role="alert">
                    <p>{shownError}</p>
                    <div className="limit-actions">
                      {asked && <Button type="button" variant="primary" disabled={busy || !executionValid || !state?.reconciled} onClick={() => void send(asked)}>Send it again</Button>}
                      <Button type="button" onClick={() => pickFree(chatId, 'steps')}>Choose another model</Button>
                    </div>
                  </ChatNotice>
                )} />
              {shownError && !running && !failed && <p className="history-error" role="alert">{shownError}</p>}
            </HistoryFrame>
          ) : (
            <div className="agent-message-scroll">
              {state?.messages.length ? (
                <ConversationMessages working={Boolean(running)} messages={state.messages.filter((m) => m.chatId === session.chatId)} />
              ) : (
                <div className="agent-empty">
                  <Brand size={32} />
                  <p>Ready when you are.</p>
                  <small>Your next idea starts here.</small>
                </div>
              )}
              <AgentApprovals sessionId={session.id} />
              <div ref={end} />
            </div>
          )}
          {chatId ? (
            <form
              className="agent-configuration"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <Sitter chatId={chatId} />
              <NextMessages next={next} live={Boolean(running)} edit={editNext} />
              <div className="attachment-slot" ref={setFileSlot} />
              <MentionsInComposer />
              <label className="setup-draft">
                Message
                <AutoTextarea
                  aria-label="OpenCode prompt"
                  placeholder="Message Milo…"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
              </label>
              <div className="composer-bottom">
                <ProjectInComposer />
                <AttachmentTray slot={fileSlot} chatId={session.chatId} onChange={setAttachmentIds} disabled={busy} />
                {controls}
                <ContextIndicator session={matches ? session : null} model={selectedModel} connected={ready} draft={Boolean(prompt.trim())} />
                <ComposerAction
                  live={Boolean(running)}
                  stopping={session.state === 'stopping'}
                  stopDisabled={busy}
                  onStop={stopSession}
                  disabled={!prompt.trim() || !state?.reconciled || !executionValid || busy}
                  next={!busy && Boolean(prompt.trim())}
                />
              </div>
              <ComposerStatus text={status.text} tone={status.tone} actions={status.actions} />
            </form>
          ) : (
          <form
            className="agent-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <NextMessages next={next} live={Boolean(running)} edit={editNext} />
            <div className="attachment-slot" ref={setFileSlot} />
            <AutoTextarea
              aria-label="OpenCode prompt"
              placeholder="Message Milo…"
              rows={compact ? 3 : 4}
              value={prompt}
              disabled={!state?.reconciled || busy}
              onChange={(e) => setPrompt(e.target.value)}
            />
            <div className="composer-bottom">
              <ProjectInComposer />
              <AttachmentTray
                slot={fileSlot}
                chatId={session.chatId}
                onChange={setAttachmentIds}
                disabled={busy}
              />
              {chatId && controls}
              {chatId && (
                <ContextIndicator
                  session={matches ? session : null}
                  model={selectedModel}
                  connected={ready}
                  draft={Boolean(prompt.trim())}
                />
              )}
              {!chatId && <small>Agent request, not a local note</small>}
              <ComposerAction
                live={Boolean(running)}
                stopping={session.state === 'stopping'}
                stopDisabled={busy}
                onStop={stopSession}
                label="Start"
                disabled={!prompt.trim() || !state?.reconciled || !executionValid || busy}
                next={!busy && Boolean(prompt.trim())}
              />
            </div>
          </form>
          )}
          <details className="agent-usage">
            <summary>Session usage</summary>
            <p>
              {session.usage
                ? `${session.usage.input} input · ${session.usage.output} output · ${session.usage.reasoning} reasoning tokens · ${session.usage.cacheRead} cache read · ${session.usage.cacheWrite} cache write`
                : 'Not exposed by provider yet.'}
            </p>
            <p>
              Reported session cost:{' '}
              {session.usage?.cost === null || !session.usage
                ? 'Unknown'
                : `$${session.usage.cost.toFixed(6)}`}
            </p>
            <p>Subscription remaining quota: Not exposed by provider.</p>
          </details>
          {/* In a conversation the steps above say which files changed, and Tools shows them. */}
          {!chatId && state?.changes.length ? (
            <details className="agent-changes" open>
              <summary>Changed files · {state.changes.length}</summary>
              {state.changes.map((c) => (
                <button key={c.file} disabled={!openFile} onClick={() => openFile?.(c.file)}>
                  {c.file}{' '}
                  <small>
                    +{c.additions} −{c.deletions} · {c.status}
                  </small>
                </button>
              ))}
            </details>
          ) : null}
          {state?.activity.length ? (
            <details className="agent-activity">
              <summary>Provider activity</summary>
              {state.activity.map((a) => (
                <p key={a.id}>
                  {a.type}
                  {a.detail ? ` · ${a.detail}` : ''}
                </p>
              ))}
            </details>
          ) : null}
        </>
      )}
      {ready && !chatId && (
        <button
          className="agent-disconnect"
          disabled={busy}
          onClick={() => {
            // Their own word: it stays closed until they open it again.
            opened.current = session?.id || '';
            void run(() => request('agent.disconnect', undefined));
          }}
        >
          Disconnect OpenCode{running ? ' · requests task cancellation' : ''}
        </button>
      )}
    </div>
  );
}

export function AgentPanel(props: ComponentProps<typeof OpenCodePanel> & { reopenPicker?: () => void; beforeSend?: () => Promise<void>; unavailable?: RuntimeControl['unavailable']; welcome?: RuntimeControl['welcome'] }) {
  const { refresh } = useMilo();
  const [runtime, setRuntime] = useState<CodingRuntime>('opencode');
  const [runtimeError, setRuntimeError] = useState('');
  const [showPicker, setShowPicker] = useState(false);
  const [loaded, setLoaded] = useState(!props.chatId);
  useEffect(() => {
    let live = true;
    setRuntime('opencode'); setRuntimeError('');
    if (props.chatId) void request('runtime.get', { chatId: props.chatId }).then(value => { if(live) { setRuntime(value); setLoaded(true); } }).catch(e => { if(live) { setRuntimeError(e.message); setLoaded(true); } });
    return () => { live = false; };
  }, [props.chatId]);
  // At a limit another agent may have taken over while this was open.
  useEffect(() => window.milo?.onPush?.((p) => {
    if (p.type !== 'limits' || p.chatId !== props.chatId || !p.moved) return;
    void request('runtime.get', { chatId: p.chatId }).then(setRuntime).catch(() => {});
    void refresh();
  }), [props.chatId, refresh]);
  const control: RuntimeControl | undefined = props.chatId ? {
    runtime, chatId: props.chatId, setup:props.openSettings,
    select: async next => { const selected = await request('runtime.select', { chatId: props.chatId!, runtime: next }); setRuntime(selected); if (next === 'antigravity') setShowPicker(true); window.dispatchEvent(new CustomEvent('milo:runtime-selected', { detail: { chatId: props.chatId, runtime: selected } })); },
    adopt: next => { setRuntime(next); void refresh(); window.dispatchEvent(new CustomEvent('milo:runtime-selected', { detail: { chatId: props.chatId, runtime: next } })); },
    continueTask: () => props.onDraft?.('Continue the unfinished task. Start by checking the current state of the project and what is already done.'),
    beforeSend: props.beforeSend,
    unavailable: props.unavailable,
    welcome: props.welcome,
    reopen: (showPicker || (loaded && props.reopenPicker)) ? () => {setShowPicker(false); props.reopenPicker?.();} : undefined,
    returnFromSettings: loaded && props.reopenPicker ? () => props.reopenPicker?.() : undefined,
  } : undefined;
  if ((runtime === 'codex' || runtime === 'claude-code' || runtime === 'cursor') && control)
    return <>{runtimeError && <p role="alert">{runtimeError}</p>}<CliRuntimePanel interfaceMode={props.interfaceMode} control={control} draft={props.draft} onDraft={props.onDraft} archivedMessages={props.archivedMessages} /></>;
  return <>{runtimeError && <p role="alert">{runtimeError}</p>}{runtime === 'antigravity' && control
    ? <AntigravityPanel continued={props.openChat} control={control} draft={props.draft} onDraft={props.onDraft} archivedMessages={props.archivedMessages} />
    : <OpenCodePanel {...props} runtimeControl={control} />}</>;
}
