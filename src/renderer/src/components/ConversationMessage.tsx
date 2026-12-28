import { lazy, Suspense } from 'react';
import { AgentEventView } from './AgentEventView';
import { AgentSteps } from './AgentSteps';
import { replySteps, type ReplySteps } from '../../../shared/agentSteps';
import { normalizeToolEvent } from '../../../shared/agentEvents';
import { ArrowLeftRight, Check } from 'lucide-react';
import { Milo } from '../mascot/Milo';
import { AgentLogo } from './AgentLogo';
import { FileIcon, fileSize } from './AttachmentTray';
import type { Attachment } from '../../../shared/attachments';
import type { Message } from '../../../shared/contracts';
import type { AgentTool } from '../../../shared/agent';
import { fullDate, request, useMilo } from '../state';
import { splitNotice } from '../../../shared/notices';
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
        <ChatNotice tone="project" title={detail?.to ? `Project changed to ${message.content.slice(9).split('. The agent')[0]}` : 'No project from here on'}>
          {message.content.replace(/^Project: .*?\. (?=The agent)/, '')}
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

/** The messages of a conversation. OpenCode's reply is several of them, with one task list at the newest. */
export function ConversationMessages({ messages, working = false }: { messages: Message[]; working?: boolean }) {
  const replies = replySteps(messages, working);
  return messages.map((m) => <ConversationMessage key={m.id} message={m} reply={replies.get(m.id)} />);
}

export function ConversationMessage({ message, reply }: { message: Message; reply?: ReplySteps | null }) {
  if (message.role === 'system' && message.agentId === 'milo:handoff') return <HandoffEvent message={message} />;
  if (message.role === 'user' && isGoOn(message.content))
    return <p className="milo-go-on" id={`message-${message.id}`} title={message.content}>Milo asked the next agent to go on from here.</p>;
  const agent = message.role === 'assistant',
    connected = Boolean(message.agentId);
  // Messages from CLI runtimes carry the runtime id as their agent.
  const runtimeName = message.agentId === 'codex' ? 'Codex' : message.agentId === 'claude-code' ? 'Claude Code' : message.agentId === 'cursor' ? 'Cursor' : message.agentId === 'milo:auto' ? 'Milo' : message.agentId === 'opencode' ? 'OpenCode' : message.agentId === 'milo:team' ? 'Several agents' : null;
  const { body, notice } = agent
    ? message.state === 'error' && runtimeName && !/_\s*$/.test(message.content)
      ? { body: '', notice: { tone: 'error' as const, title: `${runtimeName} could not finish`, text: message.content } }
      : splitNotice(message.content, message.state === 'error')
    : { body: message.content, notice: null };
  return (
    <article className={`message ${agent ? 'agent-message' : connected ? 'own-message' : 'own-message is-note'}`} id={`message-${message.id}`}>
      {agent && (
        <div className="note-avatar">
          {message.agentId?.startsWith('milo:') ? <Milo face size={2} /> : <AgentLogo runtime={['codex', 'claude-code', 'cursor'].includes(message.agentId || '') ? message.agentId! : 'opencode'} model={message.execution?.modelId || message.modelId || ''} size={34} />}
        </div>
      )}
      <div className="message-body">
        <div className="message-meta">
          <strong>{agent ? runtimeName || 'OpenCode' : 'You'}</strong>
          {/* The model that answered. Your own messages and a runtime's default model need no label. */}
          {(!runtimeName || (agent && message.modelId)) && (
            <span
              title={
                message.execution
                  ? `${message.execution.providerId}/${message.execution.modelId} · ${message.execution.agentId} · ${message.execution.variantId || 'Default'}`
                  : undefined
              }
            >
              {runtimeName
                ? message.modelId
                : connected
                ? `${message.execution?.agentId || message.agentId} · ${(message.execution?.modelId || message.modelId || '').split('/').at(-1)}`
                : 'Local note'}
            </span>
          )}
          <time title={fullDate(message.createdAt)}>
            {new Date(message.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </time>
        </div>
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
              <AgentEventView event={normalizeToolEvent(tool, message.agentId)} />
            ) : (
              <details className="agent-tool">
                <summary>
                  <span>{tool.name}</span>
                  <small>{tool.status}</small>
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
          <ChatNotice tone={notice.tone} title={notice.title}>
            {notice.text}
          </ChatNotice>
        )}
        {message.execution && (
          <details className="execution-details">
            <summary>Response details</summary>
            <p>
              {message.execution.providerId}/{message.execution.modelId} ·{' '}
              {message.execution.agentId} · {message.execution.variantId || 'Default'}
            </p>
            <p>
              Source: {message.execution.source}. Reported connection at submission:{' '}
              {message.execution.profileAtSubmission || 'Not exposed'}. Provider billing identity is
              not exposed per response.
            </p>
          </details>
        )}
        <button
          className="copy-message"
          aria-label="Copy message"
          title="Copy message"
          onClick={() => void request('clipboard.write', { text: message.content })}
        >
          Copy
        </button>
        {!agent && connected && <RememberButton message={message} />}
        {/* Only what you would not know already: a turn that failed or is still arriving, or when a note was saved. */}
        {(!connected || message.state !== 'complete') && !notice && (
          <div className="message-detail">
            <Check size={10} />
            {message.state === 'streaming'
              ? 'Receiving from OpenCode…'
              : message.state === 'error'
                ? 'Provider error'
                : `Saved ${fullDate(message.createdAt)}`}
          </div>
        )}
      </div>
    </article>
  );
}
