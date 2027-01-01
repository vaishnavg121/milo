import { plainly } from '../../src/shared/doing';
import { withoutSent } from '../../src/shared/sentText';
import { FolderInput, FolderOpen, Link2, PenLine, Pin, PinOff, SquarePen, Trash2, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { normalizeToolEvent } from '../../src/shared/agentEvents';
import type { Message } from '../../src/shared/contracts';
import type { PhoneAgent, PhoneChat } from '../../src/shared/phone';
import { pluginRuntimeLabel } from '../../src/shared/plugins';
import type { CliActivity } from '../../src/shared/runtimes';
import { ChatScope } from '../../src/renderer/src/chatScope';
import { AgentEventView } from '../../src/renderer/src/components/AgentEventView';
import { AgentLogo } from '../../src/renderer/src/components/AgentLogo';
import { AgentSteps } from '../../src/renderer/src/components/AgentSteps';
import { ApprovalCard } from '../../src/renderer/src/components/ApprovalCard';
import { AttachmentTray, attachmentsChanged } from '../../src/renderer/src/components/AttachmentTray';
import { AutoPanel, useAuto } from '../../src/renderer/src/components/AutoPanel';
import { AutoTextarea } from '../../src/renderer/src/components/AutoTextarea';
import { ComposerAction, ComposerStatus, HistoryFrame } from '../../src/renderer/src/components/ConversationFrame';
import { VOICE_EVENT } from '../../src/renderer/src/components/VoiceButton';
import { useGlide } from '../../src/renderer/src/glide';
import { ConversationMessages } from '../../src/renderer/src/components/ConversationMessage';
import { LimitControl, LimitNotice } from '../../src/renderer/src/components/LimitControl';
import { again, LeftRing, Meter } from '../../src/renderer/src/components/LeftRing';
import { MoreMenu } from '../../src/renderer/src/components/MoreMenu';
import { NextMessages, useNextMessages } from '../../src/renderer/src/components/NextMessages';
import { ProjectChip, PROJECT_CHANGED } from '../../src/renderer/src/components/ProjectPicker';
import { QuestionCard } from '../../src/renderer/src/components/QuestionCard';
import { IncognitoIcon, IncognitoNote } from '../../src/renderer/src/components/Incognito';
import { SharedAnswerNote } from '../../src/renderer/src/components/Sharing';
import { SharePageDialog } from '../../src/renderer/src/components/SharePage';
import { MoveToFolder } from '../../src/renderer/src/components/ChatFolders';
import { DayNight } from '../../src/renderer/src/components/DayNight';
import { Button, Dialog, IconButton } from '../../src/renderer/src/components/ui';
import { Milo } from '../../src/renderer/src/mascot/Milo';
import { Sitter } from '../../src/renderer/src/mascot/Sitter';
import { request, useMilo } from '../../src/renderer/src/state';
import { useReportWork, type Work } from '../../src/renderer/src/work';
import { shortEffort } from '../../src/shared/modelCost';
import { AgentSheet } from './AgentSheet';
import { MenuButton, useWriting } from './Bar';
import { ask, tell, usePlace, useWatch } from './bridge';
import { NEW_CHAT, type Page } from './pages';
import { confirmOwner } from './native';
import { draftOf, Host, LAST_AGENT } from './Start';

const Markdown = lazy(() => import('../../src/renderer/src/components/Markdown').then((m) => ({ default: m.Markdown })));
const NO_MESSAGES: Message[] = [];
const MORE = 60;

/** The first page is there at once; what the computer says about it follows. */
function empty(id: string): PhoneChat {
  const runtime = (localStorage.getItem(LAST_AGENT) || 'opencode') as PhoneAgent['runtime'];
  return {
    chat: { id, title: '', pinned: false, projectId: null }, kind: 'chat', mode: 'chat', messages: [], earlier: 0, project: null, next: '[]', parent: null,
    agent: { runtime, name: pluginRuntimeLabel[runtime], ready: false, reason: '', live: false, stopping: false, startedAt: null, model: null, modelName: '', effort: null, models: [], text: '', activity: [], approvals: [], questions: [], contextPercent: null, error: '' },
  };
}
type Props = {
  id: string;
  /** The empty conversation of the first page. */
  start: boolean;
  open: (id: string) => void;
  menu: () => void;
  go: (page: Page) => void;
  /** Its first message is on the way. */
  begun: () => void;
  /** Shows the files of its project. */
  files: () => void;
};
export function Conversation({ id, start, open, menu, go, begun, files }: Props) {
  const { attempt, data, refresh } = useMilo();
  const auto = useAuto(id);
  const [most, setMost] = useState(MORE);
  const { value, error } = useWatch('phone.chat', { chatId: id, most });
  // Asking for older messages starts over; what is on the screen stays until they are there.
  const last = useRef<PhoneChat | null>(null);
  if (value) last.current = value;
  const chat = value || last.current || (start ? empty(id) : null);
  const [title, setTitle] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [moving, setMoving] = useState(false);
  const [sharing, setSharing] = useState(false);
  // An older Milo on the computer has no folders.
  const listed = data.folders && data.chats.find((c) => c.id === id);
  const secret = data.incognito?.id === id;
  const wasSecret = useRef(false);
  useEffect(() => {
    // Closed, here or on the computer.
    if (wasSecret.current && !secret) go(NEW_CHAT);
    wasSecret.current = secret;
  }, [secret]);
  const milo = !start && (auto.open || chat?.kind === 'milo');
  const away = usePlace().link.at !== 'ready';
  const switchTo = (to: 'chat' | 'work') =>
    void attempt(async () => {
      await request('chat.mode', { id, mode: to });
      window.dispatchEvent(new CustomEvent(PROJECT_CHANGED, { detail: { chatId: id } }));
    });
  const update = (input: { title?: string; pinned?: boolean }) =>
    attempt(async () => {
      await request('chat.update', { id, ...input });
      setTitle(null);
      await refresh();
    });
  const forget = () =>
    attempt(async () => {
      setDeleting(false);
      await confirmOwner('Delete this conversation');
      await ask('phone.forget', { chatId: id });
      localStorage.removeItem(draftOf(id));
      go(NEW_CHAT);
      await refresh();
    });
  const name = !chat ? '' : chat.chat.title !== 'Untitled chat' ? chat.chat.title : milo ? 'Milo project' : 'New chat';
  const mode = chat?.mode || 'chat';
  return (
    <ChatScope.Provider value={id}>
    <div className="chat-layout clean-conversation phone-chat">
      <div className={`chat-view${secret ? ' is-incognito' : ''}`}>
        <header className="phone-top">
          <MenuButton open={menu} />
          {secret && <span className="incognito-mark"><IncognitoIcon size={21} /></span>}
          <div>
            <h1>{name}</h1>
            <div className="chat-context-line">
              <ProjectChip chatId={id} mode={milo ? 'work' : mode} locked={chat?.parent ? 'This conversation works in its Milo project’s folder.' : undefined} />
            </div>
          </div>
          {start && <Host go={go} />}
          {start && <span className="pill-room"><DayNight /></span>}
          {milo && <IconButton label="Milo projects" onClick={() => go({ page: 'milo' })}><Milo face size={2} /></IconButton>}
          {!start && !secret && <IconButton label="New chat" onClick={() => go(NEW_CHAT)}><SquarePen size={19} aria-hidden="true" /></IconButton>}
          {secret && !away && <IconButton label="Close and delete" onClick={() => void attempt(async () => { await request('incognito.close', { id }); await refresh(); })}><X size={20} aria-hidden="true" /></IconButton>}
          {chat && !start && !away && !secret && (
            <MoreMenu
              label="Chat actions"
              items={[
                { label: chat.chat.pinned ? 'Unpin chat' : 'Pin chat', icon: chat.chat.pinned ? <PinOff size={16} aria-hidden="true" /> : <Pin size={16} aria-hidden="true" />, action: () => void update({ pinned: !chat.chat.pinned }) },
                ...(listed ? [{ label: 'Move to folder', icon: <FolderInput size={16} aria-hidden="true" />, action: () => setMoving(true) }] : []),
                { label: 'Rename chat', icon: <PenLine size={16} aria-hidden="true" />, action: () => setTitle(name) },
                { label: 'Share', icon: <Link2 size={16} aria-hidden="true" />, action: () => setSharing(true) },
                ...(chat.project?.available ? [{ label: 'Files of this project', icon: <FolderOpen size={16} aria-hidden="true" />, action: files }] : []),
                { label: 'Delete chat', icon: <Trash2 size={16} aria-hidden="true" />, action: () => setDeleting(true) },
              ]}
            />
          )}
        </header>
        {!secret && !start && <SharedAnswerNote chatId={id} />}
        {!milo && <div className="interface-mode" role="group" aria-label="Mode">
          <Button disabled={away} aria-pressed={!milo && mode === 'chat'} onClick={() => switchTo('chat')}>Chat</Button>
          <Button disabled={away} aria-pressed={!milo && mode === 'work'} onClick={() => switchTo('work')}>Work</Button>
          {chat?.parent && <Button onClick={() => open(chat.parent!)}>Project</Button>}
        </div>}
        {!chat ? (
          <p className="view-loading">{error || (away ? 'This conversation opens once your computer answers.' : 'Opening conversation…')}</p>
        ) : milo ? (
          <AutoPanel chatId={id} auto={auto} messages={chat.messages || NO_MESSAGES} openChat={(agentId) => go({ page: 'chat', id: agentId, fromProject: true })} reload={async () => {}} />
        ) : (
          <Talk id={id} secret={secret} chat={chat} more={chat.earlier ? () => setMost(most + MORE) : null} begun={begun} />
        )}
      </div>
      {moving && listed && <MoveToFolder chat={listed} close={() => setMoving(false)} />}
      {deleting && (
        <Dialog title="Delete chat?" close={() => setDeleting(false)}>
          <p>“{name}” and its messages are deleted from your computer for good. The files in your project stay, and so does what Milo’s memory learned from it.</p>
          <div className="dialog-actions">
            <Button onClick={() => setDeleting(false)}>Keep chat</Button>
            <Button data-tone="destructive" onClick={() => void forget()}>Delete chat</Button>
          </div>
        </Dialog>
      )}
      {sharing && <SharePageDialog chat={{ id, title: name }} close={() => setSharing(false)} />}
      {title !== null && (
        <Dialog title="Rename conversation" close={() => setTitle(null)}>
          <form className="dialog-form" onSubmit={(e) => { e.preventDefault(); void update({ title }); }}>
            <label>
              Chat title
              <input autoFocus value={title} maxLength={100} required onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div className="dialog-actions">
              <Button type="button" onClick={() => setTitle(null)}>Cancel</Button>
              <Button variant="primary">Save title</Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
    </ChatScope.Provider>
  );
}

function Talk({ id, secret, chat, more, begun }: { id: string; /** Nothing of it stays on this phone. */ secret: boolean; chat: PhoneChat; more: (() => void) | null; begun: () => void; }) {
  const { agent, mode } = chat;
  const { link } = usePlace();
  const away = link.at !== 'ready';
  // The files of this message are on the computer.
  useEffect(() => {
    if (!away) attachmentsChanged();
  }, [away]);
  const [text, setText] = useState(() => localStorage.getItem(draftOf(id)) || '');
  const [files, setFiles] = useState<string[]>([]);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const [writing, written] = useWriting(form);
  /** The microphone of this box is open. */
  const [talking, setTalking] = useState(false);
  useEffect(() => {
    const box = form.current;
    const change = (e: Event) => setTalking((e as CustomEvent<boolean>).detail);
    box?.addEventListener(VOICE_EVENT, change);
    return () => box?.removeEventListener(VOICE_EVENT, change);
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [choosing, setChoosing] = useState<'all' | 'free' | null>(null);
  /** Sent, and not yet back from the computer. */
  const [sent, setSent] = useState<{ text: string; after: number } | null>(null);
  useEffect(() => {
    if (text && !secret) localStorage.setItem(draftOf(id), text);
    else localStorage.removeItem(draftOf(id));
  }, [id, text]);
  const own = chat.messages.filter((m) => m.role === 'user').length + chat.earlier;
  useEffect(() => {
    if (sent && own > sent.after) setSent(null);
  }, [own, sent]);
  const next = useNextMessages(id, () => {});
  useEffect(() => tell({ type: 'next', chatId: id, sent: false }), [id, chat.next]);
  async function act(work: () => Promise<unknown>) {
    if (busy) return false;
    setBusy(true);
    setError('');
    try {
      await work();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    const value = text.trim();
    if (!value) return;
    // The answer gets the room.
    written();
    if (agent.live) {
      // It waits on the computer, and goes when the agent is done.
      if (await next.add(value, undefined, files)) setText(withoutSent(value));
      return;
    }
    setSent({ text: value, after: own });
    setText('');
    localStorage.setItem(LAST_AGENT, agent.runtime);
    begun();
    const ok = await act(() => ask('phone.send', { chatId: id, text: value, attachments: files }));
    attachmentsChanged();
    if (ok) return;
    setSent(null);
    // Nothing the user wrote gets lost.
    setText((now) => now || value);
  }
  const stop = () => void act(() => ask('phone.stop', { chatId: id }));
  const asks = agent.approvals.length > 0 || agent.questions.length > 0;
  const doing = agent.activity.at(-1);
  const work: Work | null = agent.live
    ? {
        runtime: agent.runtime, who: agent.modelName || agent.name, mode, stop, before: [], files: [], contextPercent: agent.contextPercent,
        state: agent.stopping ? 'stopping' : asks ? 'asks' : agent.text ? 'answering' : doing && doing.kind !== 'reasoning' ? 'working' : 'thinking',
        doing: doing?.command || doing?.title || 'Thinking',
        ...(agent.startedAt ? { startedAt: new Date(agent.startedAt).toISOString() } : {}),
      }
    : null;
  useReportWork(id, work);
  const status = away
    ? { text: 'Your computer is not connected. Your draft is kept.', tone: 'warning' as const }
    : error
      ? { text: error, tone: 'error' as const }
      : agent.reason
        ? { text: agent.reason, tone: 'muted' as const }
        : null;
  useGlide(form, talking, 'height');
  /** Nothing was said here yet, so all of the context is left. */
  const fresh = agent.contextPercent == null && !chat.messages.length && !agent.live && !sent;
  const contextLeft = agent.contextPercent != null ? Math.max(0, 100 - agent.contextPercent) : fresh ? 100 : null;
  // One line at rest. What is written or added stays in sight, and so does the way to another agent when this one cannot answer.
  const open = writing || talking || Boolean(text) || files.length > 0 || (!away && Boolean(agent.reason));
  return (
    <div className="opencode-panel conversation-agent cli-runtime-panel has-history-frame" aria-label={`${agent.name} conversation`}>
      <HistoryFrame label="Conversation" attention={agent.questions.length ? 'Answer needed' : agent.approvals.length ? 'Approval needed' : undefined}>
        {more && <Button className="phone-earlier" onClick={more}>Show earlier messages ({chat.earlier})</Button>}
        <ConversationMessages messages={chat.messages} working={agent.live && agent.runtime === 'opencode'} />
        {sent && (
          <article className="message own-message is-sending">
            <div className="message-body"><div className="message-text">{sent.text}</div></div>
          </article>
        )}
        {!chat.messages.length && !agent.live && !sent && (
          <div className="conversation-welcome">
            <Sitter chatId={id} size={7} className="milo-host" />
            {secret ? <IncognitoNote /> : <h2>Build with Milo</h2>}
            <span className="welcome-runtime">{agent.name} · {mode === 'work' ? 'Work mode' : 'Chat mode'}</span>
            <p>{mode === 'work' ? 'It can change files and run commands in your project, and asks for your approval first.' : 'It reads and answers. Switch to Work to let it change files.'}</p>
          </div>
        )}
        {agent.live && <Live agent={agent} />}
        {agent.questions.map((q) => (
          <QuestionCard key={q.id} question={q} agent={agent.name} onAnswer={async (answers) => void (await ask('phone.answer', { chatId: id, questionId: q.id, answers }))} />
        ))}
        {agent.approvals.map((a) => (
          <ApprovalCard key={a.id} approval={a} agent={agent.name} chatId={id} busy={busy || away} decide={(decision) => void act(async () => {
            if (decision !== 'decline') await confirmOwner(a.title);
            await ask('phone.approve', { chatId: id, approvalId: a.id, decision });
          })} />
        ))}
        <LimitNotice chatId={id} work={mode === 'work'} live={agent.live} beat={`${agent.live}/${agent.error}/${chat.messages.length}`} pick={() => setChoosing('free')} />
        {agent.error && !chat.messages.at(-1)?.content.includes(agent.error) && <p className="history-error" role="alert">{agent.error}</p>}
      </HistoryFrame>
      <form
        ref={form}
        className={`agent-configuration ${open ? 'is-open' : 'is-line'}${writing ? ' is-writing' : ''}`}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Sitter chatId={id} />
        <NextMessages next={next} live={agent.live} edit={(message) => setText((now) => (now.trim() ? `${message}\n\n${now}` : message))} />
        <div className="attachment-slot" ref={setSlot} />
        <label className="setup-draft">
          Message
          <AutoTextarea aria-label={`Message to ${agent.name}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${agent.name}…`} />
        </label>
        <div className="composer-bottom">
          <AttachmentTray slot={slot} chatId={id} onChange={setFiles} disabled={busy || away} />
          <div className="session-toolbar">
            <button type="button" className="model-chip" aria-label="Choose agent and model" aria-haspopup="dialog" disabled={busy || away} onClick={() => setChoosing('all')}>
              <AgentLogo runtime={agent.runtime} model={agent.model || agent.modelName} size={22} />
              <span className="model-choice-label">{agent.modelName || 'Choose model'}</span>
              {agent.effort && <small>{shortEffort(agent.effort)}</small>}
            </button>
            <span className="left-rings">
              {Boolean(agent.limits?.length) && (
                <LeftRing of="plan" left={Math.min(...agent.limits!.map((l) => l.left))}>
                  <div className="model-facts">
                    {agent.limits!.map((l) => <Meter key={l.label} name={l.label} left={l.left} text={[l.left ? `${l.left}% left` : 'Used up', l.resetsAt ? `new at ${again(l.resetsAt)}` : ''].filter(Boolean).join(' · ')} />)}
                  </div>
                </LeftRing>
              )}
              <LeftRing of="context" left={contextLeft}>
                <div className="model-facts">
                  <Meter name="Context" left={contextLeft} text={contextLeft == null ? 'Shown after the next answer.' : fresh ? 'This chat has not used any yet.' : `${contextLeft}% left`} />
                </div>
              </LeftRing>
            </span>
          </div>
          <LimitControl chatId={id} work={mode === 'work'} disabled={busy || away} />
          <ComposerAction live={agent.live} stopping={agent.stopping} stopDisabled={busy || away} onStop={stop} disabled={busy || away || !text.trim() || !agent.ready} next={!busy && !away && Boolean(text.trim())} />
        </div>
        {status && <ComposerStatus text={status.text} tone={status.tone} />}
      </form>
      {choosing && <AgentSheet free={choosing === 'free'} chatId={id} agent={agent} talked={chat.messages.length > 0} close={() => setChoosing(null)} />}
    </div>
  );
}

/** The agent at work: what it did, and its answer as it is written. */
function Live({ agent }: { agent: PhoneAgent }) {
  const step = (item: CliActivity) => <AgentEventView event={normalizeToolEvent({ ...item, name: item.title, target: '', detail: item.diff || item.text, status: item.status || '' }, agent.runtime)} />;
  return (
    <article className="message agent-message cli-live" aria-label={`${agent.name} is working`}>
      <div className="note-avatar"><AgentLogo runtime={agent.runtime} model={agent.modelName} size={34} busy /></div>
      <div className="message-body">
        <AgentSteps
          steps={agent.activity}
          live={agent.live}
          startedAt={agent.startedAt}
          current={(item) => plainly(item.command || item.title).words}
          render={step}
        />
        {agent.text ? (
          <Suspense fallback={<p className="cli-stream">{agent.text}</p>}><div className="cli-stream"><Markdown content={agent.text} /></div></Suspense>
        ) : (
          <p className="muted">{agent.questions.length ? `${agent.name} is waiting for your answer.` : agent.approvals.length ? `${agent.name} is waiting for your approval.` : `${agent.name} is working…`}</p>
        )}
      </div>
    </article>
  );
}
