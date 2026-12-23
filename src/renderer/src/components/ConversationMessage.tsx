import { lazy, Suspense } from 'react';
import { AgentEventView } from './AgentEventView';
import { AgentSteps } from './AgentSteps';
import { normalizeToolEvent } from '../../../shared/agentEvents';
import { Check, User } from 'lucide-react';
import { Brand } from './ui';
import type { Attachment } from '../../../shared/attachments';
import type { Message } from '../../../shared/contracts';
import type { AgentTool } from '../../../shared/agent';
import { fullDate, request } from '../state';
const Markdown = lazy(() => import('./Markdown').then((m) => ({ default: m.Markdown })));
/** "Switched from Codex to Claude Code": one quiet line, details on request. */
function HandoffEvent({ message }: { message: Message }) {
  let detail: any = null;
  try {
    detail = JSON.parse(String((message.toolEvents[0] as any)?.detail || 'null'));
  } catch {
    detail = null;
  }
  const included = detail?.included || {};
  return (
    <details className="handoff-event" id={`message-${message.id}`}>
      <summary>
        <span aria-hidden="true">⇄</span> {message.content}
        <small>
          {' · '}
          {detail?.incremental ? 'update since its last turn' : 'task context'}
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

export function ConversationMessage({ message }: { message: Message }) {
  if (message.role === 'system' && message.agentId === 'milo:handoff') return <HandoffEvent message={message} />;
  const agent = message.role === 'assistant',
    connected = Boolean(message.agentId);
  // Messages from CLI runtimes carry the runtime id as their agent.
  const runtimeName = message.agentId === 'codex' ? 'Codex' : message.agentId === 'claude-code' ? 'Claude Code' : message.agentId === 'cursor' ? 'Cursor' : null;
  return (
    <article className={`message ${agent ? 'agent-message' : ''}`} id={`message-${message.id}`}>
      <div className="note-avatar">{agent ? <Brand size={22} /> : <User size={16} />}</div>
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
        {/* What the agent did comes before its answer, as it did while it was working. */}
        <AgentSteps
          steps={message.toolEvents as AgentTool[]}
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
        <Suspense
          fallback={
            <p className="markdown" style={{ whiteSpace: 'pre-wrap' }}>
              {message.content}
            </p>
          }
        >
          <Markdown content={message.content} />
        </Suspense>
        {Boolean(message.contextRefs.length) && (
          <div className="message-attachments">
            {(message.contextRefs as Attachment[])
              .filter((a) => a.name && a.kind)
              .map((a) => (
                <span key={a.id}>
                  {a.name} · {a.kind} · {(a.size / 1024).toFixed(1)} KB
                </span>
              ))}
          </div>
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
        {/* Only what you would not know already: a turn that failed or is still arriving, or when a note was saved. */}
        {(!connected || message.state !== 'complete') && (
          <div className="message-detail">
            <Check size={10} />
            {message.state === 'streaming'
              ? 'Receiving from OpenCode…'
              : message.state === 'error'
                ? message.content.startsWith('_Interrupted:')
                  ? 'Interrupted turn'
                  : 'Provider error'
                : `Saved ${fullDate(message.createdAt)}`}
          </div>
        )}
      </div>
    </article>
  );
}
