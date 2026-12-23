import { useEffect, useState } from 'react';
import { Check, Circle, CircleDot, Copy, Info, Maximize2, X } from 'lucide-react';
import type { AgentEvent } from '../../../shared/agentEvents';
import { request } from '../state';
import { useAgent } from '../agentState';
import { relativeTo, useChatScope, useConversationRoot } from '../chatScope';

/** Terminal colour and cursor codes are removed; the text itself is kept. */
export const stripAnsi = (text: string) => text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07/g, '');

export function DiffBlock({ diff }: { diff: string }) {
  return (
    <pre className="cli-diff" aria-label="Changes">
      {diff.split('\n').slice(0, 4000).map((line, i) => (
        <span
          key={i}
          className={line.startsWith('+') && !line.startsWith('+++') ? 'diff-add' : line.startsWith('-') && !line.startsWith('---') ? 'diff-del' : line.startsWith('@@') ? 'diff-hunk' : undefined}
        >
          {line}
          {'\n'}
        </span>
      ))}
    </pre>
  );
}

/** An image from inside the open folder, loaded through the workspace service (never a raw file path). */
export function WorkspaceImage({ path, caption }: { path: string; caption?: string }) {
  const { workspace } = useAgent();
  const chatId = useChatScope();
  const [image, setImage] = useState<{ dataUrl: string; path: string; bytes: number } | null>(null);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const name = path.split(/[\\/]/).pop() || path;
  useEffect(() => {
    let live = true;
    setImage(null);
    setError('');
    // In a conversation: its own folder. Elsewhere: the folder open in the tools.
    if (!chatId && !workspace) {
      setError('Open the conversation’s folder to see this image.');
      return;
    }
    void (chatId ? request('project.image', { chatId, path }) : request('workspace.image', { workspaceId: workspace!.id, path }))
      .then((r) => live && setImage(r))
      .catch((e) => live && setError((e as Error).message));
    return () => void (live = false);
  }, [path, workspace?.id, chatId]);
  if (error)
    return (
      <p className="event-image-missing" role="note">
        Image <strong>{name}</strong>: {error}
      </p>
    );
  if (!image) return <p className="muted">Loading {name}…</p>;
  return (
    <figure className="event-image">
      <button type="button" className="event-image-frame" aria-label={`Expand ${name}`} onClick={() => setExpanded(true)}>
        <img src={image.dataUrl} alt={caption || name} />
        <Maximize2 size={14} />
      </button>
      <figcaption>
        {caption ? `${caption} · ` : ''}
        {image.path} · {(image.bytes / 1024).toFixed(0)} KB
      </figcaption>
      {expanded && (
        <div className="image-viewer" role="dialog" aria-label={`Image ${name}`} onClick={() => setExpanded(false)} onKeyDown={(e) => e.key === 'Escape' && setExpanded(false)}>
          <img src={image.dataUrl} alt={caption || name} onClick={(e) => e.stopPropagation()} />
          <button type="button" className="icon-button" aria-label="Close image" autoFocus onClick={() => setExpanded(false)}>
            <X size={18} />
          </button>
        </div>
      )}
    </figure>
  );
}

const STEP_ICON = { completed: Check, in_progress: CircleDot, pending: Circle };

/** One normalized agent event, presented by kind. Ordinary detail stays collapsed; decisions and plans stay visible. */
export function AgentEventView({ event }: { event: AgentEvent }) {
  const [copied, setCopied] = useState(false);
  const { workspace } = useAgent();
  const conversationRoot = useConversationRoot(useChatScope());
  // Paths inside the conversation's folder (or the open folder) are shown relative to it.
  const relative = (p: string) => relativeTo(p, conversationRoot, workspace?.path);
  if (event.kind === 'question')
    return (
      <div className="event-decision" role="note" aria-label="Decision">
        <span className="event-label">{event.status === 'dismissed' ? 'Question dismissed' : 'Your answer'}</span>
        {event.text.split('\n').map((line, i) => {
          const [q, a] = line.split(' → ');
          return (
            <p key={i}>
              <span className="muted">{q}</span> <strong>{a}</strong>
            </p>
          );
        })}
      </div>
    );
  if (event.kind === 'plan' && event.steps?.length)
    return (
      <div className="event-plan" aria-label="Plan">
        <span className="event-label">
          Plan · {event.steps.filter((s) => s.status === 'completed').length} of {event.steps.length} done
        </span>
        <ol>
          {event.steps.map((s, i) => {
            const Icon = STEP_ICON[s.status];
            return (
              <li key={i} data-status={s.status}>
                <Icon size={13} aria-label={s.status.replace('_', ' ')} />
                <span>{s.text}</span>
              </li>
            );
          })}
        </ol>
      </div>
    );
  if (event.kind === 'image')
    return (
      <div className="event-image-block">
        <span className="event-label">{event.title}</span>
        {event.image ? <WorkspaceImage path={event.image.path} caption={event.text || undefined} /> : event.text && <p className="muted">{event.text}</p>}
      </div>
    );
  if (event.kind === 'notice')
    return (
      <p className="event-notice" role="note">
        <Info size={13} aria-hidden="true" />
        <span>
          <strong>{event.title}</strong> {event.text}
        </span>
      </p>
    );
  const output = event.kind === 'command' ? stripAnsi(event.text) : event.text;
  const exit = typeof event.exitCode === 'number' ? event.exitCode : null;
  return (
    <details className={`agent-tool cli-activity event-${event.kind}`} open={event.kind === 'file-change' && Boolean(event.diff) && event.diff!.length < 6000}>
      <summary>
        <span className="event-title">
          {event.kind === 'command' && <code className="event-prompt">$</code>}
          {event.kind === 'reasoning' ? 'Reasoning summary' : event.kind === 'file-change' && event.paths?.length ? event.paths.map(relative).join(', ') : event.command || event.title}
        </span>
        <span className="event-badges">
          {exit !== null && (
            <small className={`event-exit${exit === 0 ? ' is-ok' : ' is-error'}`} title="The command’s exit code (not the task’s success)">
              exit {exit}
            </small>
          )}
          {event.status && <small>{event.status}</small>}
        </span>
      </summary>
      {event.paths?.length && event.kind !== 'file-change' ? <p className="event-paths">{event.paths.map(relative).join(' · ')}</p> : null}
      {event.diff ? <DiffBlock diff={event.diff} /> : output ? (
        <div className="event-output">
          <pre>{output}</pre>
          <button
            type="button"
            className="event-copy"
            aria-label="Copy output"
            onClick={() =>
              void request('clipboard.write', { text: output }).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              })
            }
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </div>
      ) : null}
    </details>
  );
}
