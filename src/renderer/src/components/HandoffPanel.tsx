import { useEffect, useState } from 'react';
import type { CodingRuntime } from '../../../shared/antigravity';
import type { HandoffPreview } from '../../../shared/handoff';
import { request } from '../state';
import { useAgent } from '../agentState';
import { Button } from './ui';

const LABEL: Record<CodingRuntime, string> = { opencode: 'OpenCode', antigravity: 'Antigravity', codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor' };
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

/**
 * Switch the conversation to another agent: a short confirmation of what Milo will pass on, with
 * the exact text available to review and edit. Nothing is shared until Continue; nothing is sent
 * until the user's next message.
 */
export function HandoffPanel({
  chatId,
  target,
  onDone,
  onCancel,
}: {
  chatId: string;
  target: CodingRuntime;
  /** The destination now handles the conversation; `continueTask` fills the composer to resume. */
  onDone: (runtime: CodingRuntime, continueTask: boolean) => void;
  onCancel: () => void;
}) {
  const { workspace } = useAgent();
  const [preview, setPreview] = useState<HandoffPreview | null>(null);
  const [text, setText] = useState('');
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = () => {
    setError('');
    setPreview(null);
    void request('handoff.prepare', { chatId, runtime: target, ...(workspace ? { workspaceId: workspace.id } : {}) })
      .then((p) => {
        setPreview(p);
        setText(p.text);
      })
      .catch((e) => setError((e as Error).message));
  };
  useEffect(load, [chatId, target]);
  const to = LABEL[target];
  async function approve(continueTask: boolean) {
    if (!preview || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await request('handoff.approve', { id: preview.id, text });
      onDone(result.runtime, continueTask);
    } catch (e) {
      setError((e as Error).message);
      if (/changed after this preview|expired/i.test((e as Error).message)) load();
    } finally {
      setBusy(false);
    }
  }
  function cancel() {
    if (preview) void request('handoff.cancel', { id: preview.id }).catch(() => {});
    onCancel();
  }
  const c = preview?.checkpoint;
  const from = c ? LABEL[c.source.runtime] : '';
  const included = c
    ? [
        c.objective.first ? 'the task objective' : '',
        c.constraints.length ? `${c.constraints.length} of your instructions (verbatim)` : '',
        c.recent.length ? `${c.recent.length} ${preview!.incremental ? 'new ' : ''}message${c.recent.length === 1 ? '' : 's'}` : '',
        c.git ? `${c.git.files.length} changed file${c.git.files.length === 1 ? '' : 's'} (paths and Git status)` : '',
        c.toolActivity.length ? `${c.toolActivity.length} recorded tool result${c.toolActivity.length === 1 ? '' : 's'}` : '',
        c.uncertain.length ? `${c.uncertain.length} possibly incomplete operation${c.uncertain.length === 1 ? '' : 's'}` : '',
      ].filter(Boolean)
    : [];
  return (
    <section className="handoff-panel" aria-label={`Continue with ${to}`}>
      <h3>Continue with {to}</h3>
      {!preview && !error && <p role="status">Preparing what {to} needs…</p>}
      {preview?.blocked ? (
        <p role="alert" className="inline-error">{preview.blocked}</p>
      ) : preview ? (
        <>
          <p>
            {preview.incremental
              ? `${to} resumes its earlier session in this conversation, with an update of what changed since.`
              : c!.destination.resumeNativeSessionId
                ? `${to} resumes its earlier session in this conversation.`
                : `Milo passes the relevant task context from ${from} to a new ${to} session.`}{' '}
            It goes with your next message; nothing starts on its own.
          </p>
          <p className="muted">Included: {included.join(', ') || 'the conversation so far'}. About {compact(preview.estimate.tokens)} tokens ({preview.estimate.method}).</p>
          {Boolean(c!.warnings.length) && (
            <ul className="handoff-warnings">
              {c!.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {review && (
            <div className="handoff-review">
              <label>
                Text {to} receives (edit to remove anything you do not want to share)
                <textarea aria-label={`Context for ${to}`} value={text} onChange={(e) => setText(e.target.value)} rows={14} spellCheck={false} />
              </label>
              <p className="muted">
                {c!.redactions ? `${c!.redactions} secret-looking value${c!.redactions === 1 ? ' was' : 's were'} replaced with [redacted]. ` : ''}
                File contents, environment variables and credentials are never included. Budget: {compact(preview.estimate.budgetTokens)} tokens.
              </p>
              {Boolean(preview.omitted.length) && (
                <ul className="handoff-omitted">
                  {preview.omitted.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      ) : null}
      {error && <p role="alert" className="inline-error">{error}</p>}
      <div className="settings-actions">
        {preview && !preview.blocked && (
          <>
            <Button variant="primary" disabled={busy || !text.trim()} onClick={() => void approve(false)}>
              Continue
            </Button>
            <Button disabled={busy || !text.trim()} onClick={() => void approve(true)} title="Switch, then put a request to continue the unfinished task in the composer">
              Continue current task
            </Button>
            <Button disabled={busy} aria-expanded={review} onClick={() => setReview((v) => !v)}>
              {review ? 'Hide context' : 'Review context'}
            </Button>
          </>
        )}
        <Button disabled={busy} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </section>
  );
}
