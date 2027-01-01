import { withoutSent } from '../../../shared/sentText';
import { useEffect, useState, useRef } from 'react';
import { ArrowLeft, AtSign, BookMarked, Copy, Download, Folder, Globe, LayoutDashboard, Link2, ListChecks, MessagesSquare, MoreHorizontal, NotebookPen, PenLine, Pin, PinOff, Trash2, X, Users } from 'lucide-react';
import { useWork } from '../work';
import { DayNight } from '../components/DayNight';
import { RightDock, type DockTab } from '../components/RightDock';
import { SideChatPanel, askSideChat } from '../components/SideChatPanel';
import { AskSideSelection } from '../components/AskSideSelection';
import { ChatScope } from '../chatScope';
import { WorkspaceHub } from '../components/WorkspaceHub';
import { AnchoredPopover } from '../components/AnchoredPopover';
import { ComposerProject, PROJECT_CHANGED, ProjectChip } from '../components/ProjectPicker';
import { runtimeLabel } from '../../../shared/runtimes';
import type { ChatDetail } from '../../../shared/contracts';
import { IncognitoIcon, IncognitoNote } from '../components/Incognito';
import { Button, Dialog, IconButton } from '../components/ui';
import { AttachmentTray, attachmentsChanged, takesFiles } from '../components/AttachmentTray';
import { AutoTextarea } from '../components/AutoTextarea';
import { VoiceButton } from '../components/VoiceButton';
import { MemoryCard } from '../components/MemoryCard';
import { VaultCard } from '../components/VaultCard';
import { ShareDialog, SharedAnswerNote } from '../components/Sharing';
import { SharePageDialog } from '../components/SharePage';
import { ChatRecordDialog, UnfinishedCard } from '../components/ChatRecord';
import { ComposerMentions, nameOf, useMentions } from '../components/Mentions';
import { TeamSplit, TeamSwitch, useDesk } from '../components/TeamDesk';
import { TeamBoard, matters, sideBySide, useTeam } from '../components/TeamStrip';
import { Milo, useHomeSize } from '../mascot/Milo';
import { AutoPanel, useAuto } from '../components/AutoPanel';
import { AgentPanel } from '../components/AgentPanel';
import type { RuntimeControl } from '../components/SessionToolbar';
import { ConversationMessages } from '../components/ConversationMessage';
import { request, useMilo } from '../state';
export function ChatView({
  id,
  removed,
  closed,
  opened,
  openTool,
  openSettings,
  reopenPicker,
  activeTool,
}: {
  id: string;
  removed: () => void;
  /** The incognito conversation is closed, here or on the phone. */
  closed: () => void;
  opened: (id: string) => void;
  openTool?: (tool: string | null) => void;
  openSettings?: RuntimeControl['setup'];
  reopenPicker?: () => void;
  activeTool?: string | null;
}) {
  const { data, attempt, refresh, notify } = useMilo();
  const auto = useAuto(id);
  const team = useTeam(id);
  const homeSize = useHomeSize();
  const mainWork = useWork(id);
  /** Several agents side by side instead of the conversation. Null until there was a reason for either. */
  /** Cards or the conversation, right now. Null: as the user last chose for this conversation. */
  const [split, setSplit] = useState<boolean | null>(null);
  const [cards, setCards] = useState(() => localStorage.getItem(`milo.cards/${id}`) === 'yes');
  function chooseSplit(on: boolean) {
    setSplit(on);
    setCards(on);
    if (on) localStorage.setItem(`milo.cards/${id}`, 'yes');
    else localStorage.removeItem(`milo.cards/${id}`);
  }
  const composer = useRef<HTMLDivElement>(null);
  const [starting, setStarting] = useState(false);
  const [detail, setDetail] = useState<ChatDetail | null>(null),
    [text, setText] = useState(''),
    [error, setError] = useState(''),
    [menu, setMenu] = useState(false),
    [renaming, setRenaming] = useState(false),
    [record, setRecord] = useState(false),
    [sharing, setSharing] = useState<'page' | 'people' | null>(null),
    [title, setTitle] = useState(''),
    [busy, setBusy] = useState(false),
    [useAI, setAI] = useState(true),
    [mode, setMode] = useState<'chat' | 'work'>('chat');
  const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
  const [fileSlot, setFileSlot] = useState<HTMLDivElement | null>(null);
  // The right-hand panel (Side Chat, Workspace Hub): open state and tab are remembered.
  const panelPref = data.preferences.rightPanel;
  const [panel, setPanel] = useState<{ open: boolean; tab: DockTab }>({ open: Boolean(panelPref?.open), tab: panelPref?.tab || 'side' });
  // Folded, the panel is a pill below the conversation and goes on with its work. `auto`: only until there is room again.
  const [fold, setFold] = useState<{ on: boolean; auto: boolean }>(() => ({ on: false, auto: false }));
  const [sideId, setSideId] = useState('');
  const [sideNews, setSideNews] = useState(false);
  const sideWork = useWork(sideId);
  const [mainRuntime, setMainRuntime] = useState('opencode');
  const [attention, setAttention] = useState(0);
  // The conversation area, for the "Ask Side Chat" selection action.
  const [viewEl, setViewEl] = useState<HTMLDivElement | null>(null);
  // Workspace Hub is a pop-up anchored to its toolbar button: nothing behind it moves or resizes.
  const hubButton = useRef<HTMLButtonElement>(null);
  const [hubOpen, setHubOpen] = useState(false);
  const closeHub = (reason?: 'escape' | 'outside') => {
    setHubOpen(false);
    if (reason !== 'outside') hubButton.current?.focus({ preventScroll: true });
  };
  // The attention dot stays current while the pop-up is closed (a light, in-memory read; no Git).
  useEffect(() => {
    if (hubOpen) return;
    let live = true;
    const read = () => {
      if (document.visibilityState !== 'visible') return;
      void request('hub.state', { chatId: id, git: false })
        .then((s) => live && setAttention(s.pending.length))
        .catch(() => {});
    };
    read();
    const t = setInterval(read, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [id, hubOpen]);
  const showPanel = (next: { open: boolean; tab: DockTab }) => {
    setPanel(next);
    void request('preferences.update', { rightPanel: { open: next.open, tab: next.tab, width: data.preferences.rightPanel?.width || 420 } }).catch(() => {});
  };
  const unfold = () => {
    setFold({ on: false, auto: false });
    setSideNews(false);
  };
  const togglePanel = (tab: DockTab) => {
    if (panel.open && panel.tab === tab && fold.on) return unfold();
    unfold();
    showPanel(panel.open && panel.tab === tab ? { open: false, tab } : { open: true, tab });
  };
  // An answer that arrives while the panel is folded.
  const sideWorked = useRef(false);
  useEffect(() => {
    if (sideWorked.current && !sideWork && fold.on) setSideNews(true);
    sideWorked.current = Boolean(sideWork);
  }, [sideWork, fold.on]);
  useEffect(() => {
    let live = true;
    void request('runtime.get', { chatId: id }).then((r) => live && setMainRuntime(r)).catch(() => {});
    return () => void (live = false);
  }, [id, data.chats.find((c) => c.id === id)?.updatedAt]);
  useEffect(() => {
    const toggle = (e: Event) => {
      const tab = (e as CustomEvent<{ tab: DockTab }>).detail.tab;
      if (tab === 'hub') setHubOpen((open) => !open);
      else togglePanel(tab);
    };
    window.addEventListener('milo:toggle-panel', toggle);
    return () => {
      window.removeEventListener('milo:toggle-panel', toggle);
    };
  });
  const draftInitialized = useRef(false);
  const submitting = useRef(false);
  const secret = data.incognito?.id === id;
  const wasSecret = useRef(false);
  useEffect(() => {
    if (wasSecret.current && !secret) closed();
    wasSecret.current = secret;
  }, [secret]);
  const listedChat = secret ? data.incognito : data.chats.find((c) => c.id === id);
  const updatedAt = listedChat?.updatedAt;
  const mapping = listedChat?.agentSessionId;
  useEffect(() => {
    let live = true;
    void request('chat.get', { id })
      .then((d) => {
        if (live) {
          setDetail(d);
          if (!draftInitialized.current) {
            draftInitialized.current = true;
            // Words typed before the saved draft arrived stay.
            setText((typed) => typed || d.draft || '');
            setAI(
              Boolean(d.chat.agentSessionId) || (Boolean(d.runtime) && d.runtime !== 'opencode') || Boolean(d.pendingAgent) || d.messages.length === 0
                // Worked on by an agent before (for example, just switched to OpenCode): never plain notes.
                || d.messages.some((m) => m.agentId),
            );
            setMode(d.interfaceMode || 'chat');
          } else if (d.chat.agentSessionId || d.antigravitySessionId) setAI(true);
        }
      })
      .catch((e) => setError(e.message));
    return () => {
      live = false;
    };
  }, [id, mapping, updatedAt]);
  useEffect(() => {
    if (!detail) return;
    // Persist each committed edit. A debounce cancelled on unmount silently lost
    // the final keystrokes when navigating away from a conversation.
    void request('chat.draft', { id, text }).catch((e) => setError(e.message));
  }, [id, text, Boolean(detail)]);
  async function update(input: { title?: string; pinned?: boolean }) {
    await request('chat.update', { id, ...input });
    setDetail(await request('chat.get', { id }));
    await refresh();
  }
  useEffect(() => {
    // Another part of Milo (for example an Antigravity CLI launch) moved this chat to Work mode.
    const changed = (event: Event) => {
      const detail = (event as CustomEvent<{ id: string; mode: 'chat' | 'work' }>).detail;
      if (detail?.id === id) setMode(detail.mode);
    };
    window.addEventListener('milo:interface-mode', changed);
    return () => window.removeEventListener('milo:interface-mode', changed);
  }, [id]);
  // The list shows what kind of conversation this is; it follows a switch at once.
  const kind = auto.view && detail ? (auto.view.run || auto.open ? 'milo' : mode) : null;
  useEffect(() => {
    const listed = data.chats.find((c) => c.id === id);
    if (kind && listed && listed.kind !== kind) void refresh().catch(() => {});
  }, [id, kind]);
  async function switchMode(next: 'chat' | 'work') {
    setBusy(true);
    try {
      await auto.show(false);
      await request('chat.mode', { id, mode: next });
      setMode(next);
      // Work may have given a conversation without a project the open folder: refresh the chip and Hub.
      window.dispatchEvent(new CustomEvent(PROJECT_CHANGED, { detail: { chatId: id } }));
      if (next === 'chat') openTool?.(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!text.trim() || busy || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      await request('message.save', { chatId: id, content: text, attachments: attachmentIds });
      setDetail(await request('chat.get', { id }));
      setText(withoutSent(text));
      attachmentsChanged();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  /** "@Codex …" and "@Claude …" in the message box: each agent gets its part, and the main agent is not asked. */
  const calls = useMentions({ chatId: id, mode, text, setText, scope: composer, off: Boolean(auto.view?.parent) || auto.open });
  const pane = sideBySide(team.view);
  const desk = useDesk(id, pane);
  const together = pane.filter((h) => h.status === 'working').length > 1;
  useEffect(() => {
    if (together) setSplit((now) => now ?? true);
  }, [together]);
  const isSplit = (split ?? cards) && pane.length > 1;
  async function startTeam() {
    const { tasks } = calls;
    if (!tasks || starting) return;
    setStarting(true);
    const message = text;
    const files = async () => (await request('attachment.list', { chatId: id })).map((a) => a.id);
    if (await team.act(async () => request('team.start', { chatId: id, tasks, message, attachments: await files() }))) {
      calls.sent();
      // Everyone who works now stands beside the others, also after the user had gone back to the conversation.
      setSplit(tasks.length > 1 || together ? true : null);
      setText(withoutSent(message));
      attachmentsChanged();
    }
    setStarting(false);
  }
  if (!detail) return <div className="view-loading">{error || 'Opening conversation…'}</div>;
  const { chat, messages } = detail;
  const agentChat = messages.some((m) => m.agentId);
  const projectChip = (
    <ProjectChip
      chatId={id}
      mode={auto.open ? 'work' : mode}
      notes={!useAI && !chat.agentSessionId}
      locked={auto.view?.parent ? 'This conversation works in its Milo project’s folder.' : undefined}
      moved={chat.agentSessionId ? opened : undefined}
    />
  );
  /** Where agents change files, the project stands in the message box, right where one writes. */
  const inBox = auto.open || (mode === 'work' && (useAI || Boolean(chat.agentSessionId)));
  return (
    <div
      className={`chat-layout clean-conversation${panel.open ? ` has-right-dock${fold.on ? ' is-folded' : ''}` : ''}`}
      {...(useAI || chat.agentSessionId ? { onDragOver: (e: React.DragEvent) => e.preventDefault() } : takesFiles(id))}
    >
      <div className={`chat-view${secret ? ' is-incognito' : ''}`} ref={setViewEl}>
        <AskSideSelection
          root={viewEl}
          onAsk={(excerpt, source) => {
            unfold();
            if (!(panel.open && panel.tab === 'side')) showPanel({ open: true, tab: 'side' });
            askSideChat({ parentId: id, excerpt, source });
          }}
        />
        <header className="chat-header">
          <div className={secret ? 'incognito-title' : undefined}>
            {secret && <span className="incognito-mark"><IncognitoIcon size={21} /></span>}
            <div>
            <h1 title={chat.title}>
              {chat.title === 'Untitled chat'
                ? chat.agentSessionId
                  ? messages
                      .find((m) => m.role === 'user')
                      ?.content.split(/\r?\n/)[0]
                      .slice(0, 80) || 'OpenCode conversation'
                  : 'New chat'
                : chat.title}
            </h1>
            <div className="chat-context-line">
              {!inBox && projectChip}
              {!chat.agentSessionId && !useAI && (
                <Button
                  aria-label="Use AI"
                  title={agentChat || !messages.length ? undefined : 'This conversation holds local notes. Start a new chat to use an agent.'}
                  disabled={messages.length > 0 && !agentChat}
                  onClick={() => setAI(true)}
                >
                  Use AI
                </Button>
              )}
            </div>
            </div>
          </div>
          <div className="interface-mode" role="group" aria-label="Milo interface mode">
            <Button
              disabled={busy}
              aria-pressed={!auto.open && mode === 'chat'}
              title="Chat: ask, study, research and write. Agents answer without changing files. (Milo’s mode; an agent’s own modes, like OpenCode Build or Plan, stay in the composer.)"
              onClick={() => void switchMode('chat')}
            >
              Chat
            </Button>
            <Button
              disabled={busy}
              aria-pressed={!auto.open && mode === 'work'}
              title="Work: agents may edit files and run commands in this conversation’s project, with your approval. (Milo’s mode; an agent’s own modes stay in the composer.)"
              onClick={() => void switchMode('work')}
            >
              Work
            </Button>
            {auto.view?.parent ? (
              <Button aria-pressed={false} title="Back to Milo and the whole project" onClick={() => opened(auto.view!.parent!)}>
                Milo
              </Button>
            ) : !secret && (
              <Button
                disabled={busy}
                aria-pressed={auto.open}
                title="Milo: describe a project, and Milo has agents plan, build, check and test it until there is a finished prototype."
                onClick={() => void auto.show(true).catch((e: Error) => setError(e.message))}
              >
                Milo
              </Button>
            )}
          </div>
          <div className="chat-header-actions">
            <DayNight />
            <IconButton
              label="Side chat"
              title="Side chat (Ctrl+Shift+J): ask another agent about this conversation"
              aria-pressed={panel.open && !fold.on && panel.tab === 'side'}
              className="toolbar-panel-button"
              onClick={() => togglePanel('side')}
            >
              <MessagesSquare size={16} />
            </IconButton>
            {!auto.open && !auto.view?.parent && (chat.agentSessionId || useAI) && (
              <IconButton label="Call an agent" title="Call one or more agents: write @ in the message box, choose who, then write its task" className="toolbar-panel-button" onClick={() => calls.call()}>
                <AtSign size={16} />
              </IconButton>
            )}
            <IconButton
              ref={hubButton}
              label="Workspace hub"
              title="Workspace hub (Ctrl+Shift+B): Git, tabs, terminals, agents and what needs you"
              aria-pressed={hubOpen || (panel.open && panel.tab === 'hub')}
              aria-expanded={hubOpen}
              aria-haspopup="dialog"
              className="toolbar-panel-button"
              onClick={() => setHubOpen((open) => !open)}
            >
              <LayoutDashboard size={16} />
              {attention > 0 && <span className="toolbar-attention" aria-label={`${attention} waiting for you`} />}
            </IconButton>
            {mode === 'work' && (
              <Button
                className="tools-trigger"
                aria-expanded={Boolean(activeTool)}
                onClick={() => openTool?.(activeTool ? null : 'dock')}
              >
                <Folder size={14} />
                Tools
              </Button>
            )}
            <div className="menu-container">
              <IconButton label="Chat actions" aria-expanded={menu} onClick={() => setMenu(!menu)}>
                <MoreHorizontal size={18} />
              </IconButton>
              {menu && (
                <>
                  <div className="menu-dismiss" onClick={() => setMenu(false)} />
                  <div className="dropdown-menu" role="menu">
                    {mode === 'chat' && (
                      <button role="menuitem" onClick={() => { setMenu(false); openTool?.('browser'); }}>
                        <Globe size={16} aria-hidden="true" /> Open browser
                      </button>
                    )}
                    {/* In an agent's conversation "Local notes" reads like its status, so there it names the action. */}
                    {!chat.agentSessionId && useAI && !auto.open && (
                      <button role="menuitem" title={agentChat ? 'Add a note of your own here without sending it to the agent' : undefined} onClick={() => { setMenu(false); setAI(false); }}>
                        <NotebookPen size={16} aria-hidden="true" /> {agentChat ? 'Write a note' : 'Local notes'}
                      </button>
                    )}
                    {agentChat && !secret && (
                      <>
                        <button role="menuitem" onClick={() => { setMenu(false); setRecord(true); }}>
                          <ListChecks size={16} aria-hidden="true" /> Decisions and open work
                        </button>
                        <button
                          role="menuitem"
                          title="Milo writes down how this was made and uses it when you ask for something similar"
                          onClick={() => {
                            setMenu(false);
                            void attempt(async () => notify(`Kept as the recipe “${(await request('recipe.make', { chatId: id })).title}”. You find it under Settings, Memory.`));
                          }}
                        >
                          <BookMarked size={16} aria-hidden="true" /> Keep as a recipe
                        </button>
                      </>
                    )}
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
                        void request('clipboard.write', {
                          text: messages.map((m) => `${m.role}: ${m.content}`).join('\n\n'),
                        }).then(() => notify('Conversation copied.'));
                      }}
                    >
                      <Copy size={16} aria-hidden="true" /> Copy conversation
                    </button>
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
                        void attempt(async () => {
                          await request('chat.export', { id, format: 'markdown' });
                        });
                      }}
                    >
                      <Download size={16} aria-hidden="true" /> Export conversation
                    </button>
                    {!secret && <>
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
                        void attempt(() => update({ pinned: !chat.pinned }));
                      }}
                    >
                      {chat.pinned ? <PinOff size={16} aria-hidden="true" /> : <Pin size={16} aria-hidden="true" />} {chat.pinned ? 'Unpin chat' : 'Pin chat'}
                    </button>
                    <button
                      role="menuitem"
                      onClick={() => {
                        setTitle(chat.title);
                        setRenaming(true);
                        setMenu(false);
                      }}
                    >
                      <PenLine size={16} aria-hidden="true" /> Rename chat
                    </button>
                    {!secret && (
                      <button role="menuitem" onClick={() => { setMenu(false); setSharing('page'); }}>
                        <Link2 size={16} aria-hidden="true" /> Share
                      </button>
                    )}
                    {!secret && (
                      <button role="menuitem" onClick={() => { setMenu(false); setSharing('people'); }}>
                        <Users size={16} aria-hidden="true" /> Collaborators
                      </button>
                    )}
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
                        void attempt(async () => {
                          if (await request('chat.remove', { id })) {
                            await refresh();
                            removed();
                          }
                        });
                      }}
                    >
                      <Trash2 size={16} aria-hidden="true" /> Delete chat
                    </button>
                    </>}
                  </div>
                </>
              )}
            </div>
            {secret && (
              <IconButton label="Close and delete" title="Close this incognito chat and delete it" disabled={busy} onClick={() => { setBusy(true); void attempt(async () => { await request('incognito.close', { id }); await refresh(); }).finally(() => setBusy(false)); }}>
                <X size={18} aria-hidden="true" />
              </IconButton>
            )}
          </div>
        </header>
        {secret && !messages.length && <IncognitoNote />}
        {!secret && <SharedAnswerNote chatId={id} />}
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        {auto.view?.parent && (
          <p className="auto-parent">
            <Button variant="primary" onClick={() => opened(auto.view!.parent!)}><ArrowLeft size={15} aria-hidden="true" /> Back to Milo</Button>
            This agent works for Milo. You can read along and write to it here.
          </p>
        )}
        {auto.open ? (
          <>
          <MemoryCard chatId={id} turn={messages.at(-1)?.id || ''} />
          <AutoPanel chatId={id} auto={auto} messages={messages} openChat={opened} reload={async () => { setDetail(await request('chat.get', { id })); await refresh(); }} />
          </>
        ) : chat.agentSessionId || useAI ? (
          <ChatScope.Provider value={id}>
            <ComposerProject.Provider value={inBox ? projectChip : null}>
            <ComposerMentions.Provider value={calls.mentions.length ? (
              <div className="mention-bar">
                {calls.chips}
                <small role="status">{calls.tasks ? (mode === 'work' ? (calls.tasks.length > 1 ? 'Each works in its own copy of the project.' : 'It works in its own copy of the project.') : calls.tasks.length > 1 ? 'They read and answer here.' : 'It reads and answers here.') : `Now write what ${nameOf(calls.mentions.find((m) => !m.text)!)} should do.`}</small>
                {calls.tasks && <Button type="button" variant="primary" disabled={starting} onClick={() => void startTeam()}>{calls.tasks.length > 1 ? `Start ${calls.tasks.length} agents` : `Start ${nameOf(calls.mentions[0])}`}</Button>}
              </div>
            ) : null}>
            {pane.length > 1 && <TeamSwitch team={pane} desk={desk} split={isSplit} set={chooseSplit} main={mainWork ? { who: mainWork.who, asks: mainWork.state === 'asks' } : null} />}
            {isSplit ? <TeamSplit chatId={id} team={team} helpers={pane} desk={desk} openChat={opened} /> : <TeamBoard chatId={id} team={team} openChat={opened} />}
            <MemoryCard chatId={id} turn={messages.at(-1)?.id || ''} />
            <VaultCard chatId={id} turn={messages.at(-1)?.id || ''} />
            {!auto.view?.parent && <UnfinishedCard chatId={id} turn={messages.at(-1)?.id || ''} goOn={(go) => setText((now) => (now.trim() ? `${now}\n\n${go}` : go))} showAll={() => setRecord(true)} />}
            <div
              className={`team-scope${isSplit ? ' is-split' : ''}`}
              ref={composer}
              {...calls.handlers}
              onSubmitCapture={(e) => {
                if (!(e.target as HTMLElement).matches('.agent-configuration, .agent-composer')) return;
                // Meant for the main agent: its answer comes in the conversation.
                if (!calls.mentions.length) return void (isSplit && setSplit(false));
                e.preventDefault();
                e.stopPropagation();
                void startTeam();
              }}
              onKeyDownCapture={(e) => {
                if (calls.key(e)) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                // The main agent may be at work, when its own box does not send.
                if (!calls.mentions.length || e.key !== 'Enter' || e.nativeEvent.isComposing || !(e.target as HTMLElement).matches('textarea') || !(e.ctrlKey || (data.preferences.sendWithEnter && !e.shiftKey))) return;
                e.preventDefault();
                e.stopPropagation();
                void startTeam();
              }}
            >
            <AgentPanel
              initialChoice={detail.pendingConfiguration || undefined}
              chatId={id}
              interfaceMode={mode}
              draft={text}
              onDraft={setText}
              openSettings={openSettings}
              reopenPicker={reopenPicker}
              openChat={opened}
              archivedMessages={messages}
            />
            </div>
            {calls.popups}
            </ComposerMentions.Provider>
            </ComposerProject.Provider>
          </ChatScope.Provider>
        ) : (
          <>
            <div className="message-scroll">
              {messages.length ? (
                <ConversationMessages messages={messages} />
              ) : (
                <div className="conversation-empty">
                  <Milo size={homeSize} move="plan" />
                  <h2>A place to think.</h2>
                  <p>
                    Local notes stay on this device. Choose OpenCode in a new empty conversation for
                    AI.
                  </p>
                </div>
              )}
            </div>
            <div className="composer-area">
              <form
                className="chat-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save();
                }}
              >
                <div className="attachment-slot" ref={setFileSlot} />
                <AutoTextarea
                  aria-label="Write a local note"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write a local note…"
                />
                <div className="composer-toolbar">
                  <AttachmentTray slot={fileSlot} chatId={id} onChange={setAttachmentIds} disabled={busy} />

                  <small>Local note · Markdown supported</small>
                  <div className="composer-end">
                    <VoiceButton />
                    <Button variant="primary" aria-label="Save local note" disabled={busy || !text.trim()}>
                      Save
                    </Button>
                  </div>
                </div>
              </form>
            </div>
          </>
        )}
        {sharing === 'page' && <SharePageDialog chat={chat} close={() => setSharing(null)} collaborators={() => setSharing('people')} />}
        {sharing === 'people' && <ShareDialog chat={chat} close={() => setSharing(null)} />}
        {record && <ChatRecordDialog chatId={id} close={() => setRecord(false)} />}
        {renaming && (
          <Dialog title="Rename conversation" close={() => setRenaming(false)}>
            <form
              className="dialog-form"
              onSubmit={(e) => {
                e.preventDefault();
                void attempt(async () => {
                  await update({ title });
                  setRenaming(false);
                });
              }}
            >
              <label>
                Chat title
                <input
                  autoFocus
                  value={title}
                  maxLength={100}
                  required
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <div className="dialog-actions">
                <Button type="button" onClick={() => setRenaming(false)}>
                  Cancel
                </Button>
                <Button variant="primary">Save title</Button>
              </div>
            </form>
          </Dialog>
        )}
      </div>
      {hubOpen && hubButton.current && (
        <AnchoredPopover anchor={hubButton.current} close={closeHub} label="Workspace Hub" width={420} className="hub-popover">
          <WorkspaceHub
            variant="popover"
            chatId={id}
            openTool={openTool}
            openChat={opened}
            onAttention={setAttention}
            onClose={() => closeHub()}
            onOpenFull={() => {
              setHubOpen(false);
              unfold();
              showPanel({ open: true, tab: 'hub' });
            }}
          />
        </AnchoredPopover>
      )}
      {panel.open && (
        <RightDock
          tab={panel.tab}
          tabs={[
            ['side', 'Side Chat'],
            ['hub', 'Workspace Hub'],
          ]}
          attention={{ hub: attention }}
          folded={fold.on}
          work={panel.tab === 'side' ? sideWork : null}
          news={panel.tab === 'side' && sideNews}
          onFold={(on, auto = false) => {
            // Width that comes back opens again only what the missing width had folded.
            if (auto && !on && !fold.auto) return;
            if (auto && on && fold.on) return;
            if (on) setFold({ on, auto });
            else unfold();
          }}
          onTab={(tab) => showPanel({ open: true, tab })}
          onClose={() => showPanel({ open: false, tab: panel.tab })}
        >
          {panel.tab === 'side' ? (
            <SideChatPanel parentId={id} mainLabel={kind === 'milo' ? 'Milo' : runtimeLabel[mainRuntime as 'codex'] || 'OpenCode'} openSettings={openSettings} openFull={opened} onActive={setSideId} />
          ) : (
            <WorkspaceHub variant="full" chatId={id} openTool={openTool} openChat={opened} onAttention={setAttention} />
          )}
        </RightDock>
      )}
    </div>
  );
}
