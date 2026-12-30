import { lazy, Suspense } from 'react';
import { AgentEventView } from './AgentEventView';
import { AgentSteps } from './AgentSteps';
import { replySteps, type ReplySteps } from '../../../shared/agentSteps';
import { normalizeToolEvent } from '../../../shared/agentEvents';
import { ArrowLeftRight, Check, X } from 'lucide-react';
import { Milo } from '../mascot/Milo';
import { AgentLogo } from './AgentLogo';
import { FileIcon, fileSize } from './AttachmentTray';
import type { Attachment } from '../../../shared/attachments';
import type { Message } from '../../../shared/contracts';
import type { AgentTool } from '../../../shared/agent';
import { fullDate, request, useMilo } from '../state';
import { limitOf } from '../../../shared/limitWords';
import { splitNotice } from '../../../shared/notices';
import { besideAgent, modelTitle } from '../../../shared/modelNames';
import { answersOf, isPart, type Part } from '../../../shared/oneReply';
import { plainly } from '../../../shared/doing';
import { ChatNotice } from './ChatNotice';
import { isGoOn } from '../../../shared/workLimits';
const Markdown = lazy(() => import('./Markdown').then((m) => ({ default: m.Markdown })));
/** "Switched from Codex to Claude Code": one quiet line, details on request. */
function HandoffEvent({ message }: { message: Message }) {
  let detail: any = null;
  try {
    detail = JSON.parse(String((message.toolEvents[0] as any)?.detail || 'null'));
  } catch {
    detail = null;
  }
  if ((message.toolEvents[0] as any)?.status === 'project-changed' || detail?.status === 'project-changed')
    return (
      <div className="handoff-event is-project" id={`message-${message.id}`}>
        <ChatNotice tone="project" title={detail?.to ? `${detail.from ? 'Project changed to' : 'Project:'} ${message.content.slice(9).split('. The agent')[0]}` : 'No project from here on'}>
          {detail?.to ? <span title={detail.to}>{detail.from ? 'From here on, the agent works in this project’s folder. Earlier messages stay here.' : 'The agent works in this folder.'}</span> : message.content.replace(/^Project: .*?\. (?=The agent)/, '')}
        </ChatNotice>
      </div>
    );
  // The same agent with another model: nothing had to be handed over.
  if (detail?.kind === 'limit')
    return (
      <div className="handoff-event is-plain" id={`message-${message.id}`}>
        <span className="handoff-line"><ArrowLeftRight size={14} aria-hidden="true" /><strong>{message.content}</strong></span>
      </div>
    );
  const included = detail?.included || {};
  return (
    <details className="handoff-event" id={`message-${message.id}`}>
      <summary>
        <span className="handoff-line">
          <ArrowLeftRight size={14} aria-hidden="true" />
          <strong>{message.content}</strong>
        </span>
        <small>
          {detail?.incremental ? 'Update since its last turn' : 'Conversation context'}
          {detail?.status === 'delivered' ? ' delivered' : detail?.status === 'discarded' ? ' discarded after the project changed' : ' goes with your next message'}
        </small>
      </summary>
      <dl>
        <dt>When</dt>
        <dd>{fullDate(message.createdAt)}</dd>
        <dt>Native session</dt>
        <dd>{detail?.resumed ? 'Resumed its earlier session in this conversation' : 'A new session for this conversation'}</dd>
        <dt>Included</dt>
        <dd>
          {[
            included.objective ? 'objective' : '',
            included.instructions ? `${included.instructions} instruction(s)` : '',
            included.messages ? `${included.messages} message(s)` : '',
            included.changedFiles !== null && included.changedFiles !== undefined ? `${included.changedFiles} changed file(s)` : '',
            included.toolEvents ? `${included.toolEvents} tool result(s)` : '',
            included.uncertain ? `${included.uncertain} possibly incomplete operation(s)` : '',
          ]
            .filter(Boolean)
            .join(', ') || 'conversation context'}
          {detail?.edited ? ' (edited by you)' : ''}
        </dd>
        <dt>Size</dt>
        <dd>about {detail?.estimateTokens ?? '?'} tokens (estimate)</dd>
        {Array.isArray(detail?.omitted) && detail.omitted.length > 0 && (
          <>
            <dt>Not sent in full</dt>
            <dd>{detail.omitted.join(' ')}</dd>
          </>
        )}
      </dl>
    </details>
  );
}

/** Keep something you wrote for every agent and every later conversation in this project. */
function RememberButton({ message }: { message: Message }) {
  const { attempt, notify } = useMilo();
  return (
    <button
      type="button"
      className="copy-message"
      title="Tell this to every agent in every conversation of this project. Select a part of the message first to keep only that part."
      // Keep the selection while clicking.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() =>
        void attempt(async () => {
          const selection = getSelection();
          const inside = selection && !selection.isCollapsed && document.getElementById(`message-${message.id}`)?.contains(selection.anchorNode);
          const text = (inside ? selection.toString() : message.content).trim();
          if (text.length > 500) throw Error('A project note has up to 500 characters. Select the important part of the message, then choose Remember again.');
          notify(`Every agent in ${await request('project.remember', { chatId: message.chatId, text })} will be told this. Edit the notes in Settings, Memory.`);
        })
      }
    >
      Remember for this project
    </button>
  );
}

/** How a step of a free model stands, in plain words. */
const toolStand = (status: string) => (/^(completed|done)$/i.test(status) ? 'Done' : /^(error|failed)$/i.test(status) ? 'Did not work' : /^(streaming|running|pending)$/i.test(status) ? 'Running' : status);
/** The messages of a conversation. OpenCode's reply is several of them, with one task list at the newest. */
export function ConversationMessages({ messages, working = false }: { messages: Message[]; working?: boolean }) {
  const replies = replySteps(messages, working);
  const answers = answersOf(messages);
  return answers.map((a, i) => (
    <ConversationMessage key={a.message.id} message={a.message} part={a} open={working && i === answers.length - 1} reply={a.last ? replies.get(a.message.id.replace(/\/steps$/, '')) : isPart(a.message) ? null : undefined} />
  ));
}

/** The step in plain words. What exactly was called stands inside. */
function stepWords(tool: AgentTool) {
  if ((tool.kind || 'tool') !== 'tool' || !/^[a-z_]+$/i.test(tool.name)) return tool;
  // It has only just begun, and what it is about is not known yet.
  if (!tool.target) return { ...tool, name: plainly(tool.name.toLowerCase()).words };
  const { words } = plainly(`${tool.name.toLowerCase()}: ${tool.target}`);
  return words === tool.name ? tool : { ...tool, name: words, detail: [tool.paths?.includes(tool.target) ? '' : tool.target, tool.detail].filter(Boolean).join('\n\n') };
}

export function ConversationMessage({ message, reply, part, open = false }: { message: Message; reply?: ReplySteps | null; part?: Part<Message>; /** The agent still works on this answer. */ open?: boolean }) {
  if (message.role === 'system' && message.agentId === 'milo:handoff') return <HandoffEvent message={message} />;
  if (message.role === 'user' && isGoOn(message.content))
    return <p className="milo-go-on" id={`message-${message.id}`} title={message.content}>Milo asked the next agent to go on from here.</p>;
  const agent = message.role === 'assistant',
    connected = Boolean(message.agentId);
  // Messages from CLI runtimes carry the runtime id as their agent.
  const runtimeName = message.agentId === 'codex' ? 'Codex' : message.agentId === 'claude-code' ? 'Claude Code' : message.agentId === 'cursor' ? 'Cursor' : message.agentId === 'milo:auto' ? 'Milo' : message.agentId === 'opencode' ? 'OpenCode' : message.agentId === 'milo:team' ? 'Several agents' : null;
  const model = message.execution?.modelId || message.modelId || '';
  const ownName = !runtimeName || runtimeName === 'OpenCode';
  const { body, notice } = agent
    ? message.state === 'error' && runtimeName && !/_\s*$/.test(message.content)
      ? { body: '', notice: { tone: 'error' as const, title: `${runtimeName} could not finish`, text: message.content } }
      : splitNotice(message.content, message.state === 'error')
    : { body: message.content, notice: null };
  const { first, last } = part || { first: true, last: true };
  const all = part?.said ?? message.content;
  const name = !agent ? 'You' : ownName && model ? modelTitle(model) : runtimeName || 'OpenCode';
  // A service's own words that are long or full of codes stand behind a click. A plain sentence stays as it is.
  const atLimit = notice?.tone === 'error' && (notice.text.length > 160 || /[{}\[\]]|https?:|\b[45]\d\d\b/.test(notice.text)) && Boolean(limitOf(`${notice.title}: ${notice.text}`));
  // An answer without a word looks like a fault of Milo, so it is said.
  const silent = agent && last && !open && !notice && message.state === 'complete' && !all.trim() && !message.agentId?.startsWith('milo:');
  const did = (reply?.steps || (message.toolEvents as AgentTool[])).length;
  return (
    <article className={`message ${agent ? 'agent-message' : connected ? 'own-message' : 'own-message is-note'}${first ? '' : ' is-more'}`} id={`message-${message.id}`}>
      {agent && first && (
        <div className="note-avatar">
          {message.agentId?.startsWith('milo:') ? <Milo face size={2} /> : <AgentLogo runtime={['codex', 'claude-code', 'cursor'].includes(message.agentId || '') ? message.agentId! : 'opencode'} model={message.execution?.modelId || message.modelId || ''} size={34} />}
        </div>
      )}
      <div className="message-body">
        {part?.also.map((id) => <span key={id} id={`message-${id}`} />)}
        {first && <div className="message-meta">
          <strong title={agent && model ? `${message.execution ? `${message.execution.providerId}/` : ''}${model}` : undefined}>{name}</strong>
          {/* Beside Codex, Claude Code and Cursor stands the model that answered; OpenCode's models answer under their own name. */}
          {agent && !ownName && message.modelId && <span>{besideAgent(message.modelId)}</span>}
          {!agent && !connected && <span>Local note</span>}
          <time title={fullDate(message.createdAt)}>
            {new Date(message.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </time>
        </div>}
        {/* Files first, then what you wrote about them. */}
        {Boolean(message.contextRefs.length) && (
          <div className="message-attachments">
            {(message.contextRefs as Attachment[])
              .filter((a) => a.name && a.kind)
              .map((a) => (
                <span key={a.id} title={a.name}>
                  <FileIcon kind={a.kind} />
                  <strong>{a.name}</strong>
                  <small>{fileSize(a.size)}</small>
                </span>
              ))}
          </div>
        )}
        {/* What the agent did comes before its answer, as it did while it was working. */}
        <AgentSteps
          steps={message.toolEvents as AgentTool[]}
          reply={reply}
          live={message.state === 'streaming'}
          outcome={
            message.state === 'error'
              ? 'failed'
              : /\bStopped by you\b|\bInterrupted:/i.test(message.content)
                ? 'stopped'
                : 'complete'
          }
          startedAt={Number.isFinite(Date.parse(message.createdAt)) ? Date.parse(message.createdAt) : null}
          render={(tool) =>
            // Runtime tools carry a kind (v0.10.2) and render by it; older OpenCode tool rows keep their plain view.
            tool.kind ? (
              <AgentEventView event={normalizeToolEvent(stepWords(tool), message.agentId)} />
            ) : (
              <details className="agent-tool">
                <summary>
                  <span>{tool.name}</span>
                  <small>{toolStand(tool.status)}</small>
                </summary>
                {tool.target && <pre>{tool.target}</pre>}
                {tool.detail && <pre>{tool.detail}</pre>}
              </details>
            )
          }
        />
        {body && (
          <Suspense
            fallback={
              <p className="markdown" style={{ whiteSpace: 'pre-wrap' }}>
                {body}
              </p>
            }
          >
            <Markdown content={body} />
          </Suspense>
        )}
        {notice && (
          <ChatNotice tone={notice.tone} title={atLimit ? `${name} reached its limit here.` : notice.title}>
            {atLimit ? <details><summary>What the service said</summary><p>{notice.text}</p></details> : notice.text}
          </ChatNotice>
        )}
        {silent && (
          <ChatNotice tone="info" title={did ? `${name} ended without an answer` : `${name} gave an empty answer`}>
            {did ? 'It took its steps and then said nothing.' : 'Nothing came back from the service.'} Ask again, or choose another model.
          </ChatNotice>
        )}
        {last && !open && Boolean(all.trim()) && <button
          className="copy-message"
          aria-label="Copy message"
          title="Copy message"
          onClick={() => void request('clipboard.write', { text: all })}
        >
          Copy
        </button>}
        {!agent && connected && <RememberButton message={message} />}
        {/* Only what you would not know already: a turn that failed or is still arriving, or when a note was saved. */}
        {(!connected || (message.state !== 'complete' && !open)) && !notice && (
          <div className="message-detail">
            {message.state === 'error' ? <X size={10} /> : <Check size={10} />}
            {message.state === 'streaming'
              ? `${name} is writing…`
              : message.state === 'error'
                ? all.trim() ? 'It stopped before the end' : 'No answer: the service reported an error'
                : `Saved ${fullDate(message.createdAt)}`}
          </div>
        )}
      </div>
    </article>
  );
}
