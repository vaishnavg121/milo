import { useEffect, useState } from 'react';
import type { ConnectionIssue } from '../../../shared/connections';
import type { RecoveryCheckpoint } from '../../../shared/recovery';
import { request } from '../state';
import { Button, Dialog } from './ui';
export function ConnectionRecovery({
  chatId,
  workspaceId,
  issue,
  continued,
}: {
  chatId: string;
  workspaceId?: string;
  issue?: ConnectionIssue | null;
  continued?: (id: string) => void;
}) {
  const [target, setTarget] = useState<'opencode' | 'codex' | 'claude-code' | 'cursor'>('opencode');
  const [open, setOpen] = useState(false),
    [review, setReview] = useState<RecoveryCheckpoint | null>(null),
    [approved, setApproved] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (issue) {
      setOpen(true);
      setReview(null);
      setApproved(false);
    }
  }, [chatId, issue?.kind, issue?.message]);
  async function prepare() {
    if (!workspaceId) return;
    setBusy(true);
    setApproved(false);
    setError('');
    try {
      setReview(await request('recovery.prepare', { chatId, workspaceId }));
      setApproved(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        disabled={!workspaceId}
        onClick={() => {
          setOpen(true);
          void prepare();
        }}
      >
        Review continuation
      </Button>
      {open && (
        <Dialog
          title={issue?.title || 'Review task continuation'}
          close={() => setOpen(false)}
          wide
        >
          {issue && (
            <>
              <p>{issue.message}</p>
              <p>
                {issue.retryAfterSeconds === null
                  ? 'Provider retry time unknown.'
                  : `Provider retry delay: ${issue.retryAfterSeconds} seconds.`}{' '}
                {issue.resetAt && `Reported reset: ${issue.resetAt}`}
              </p>
            </>
          )}
          <p>
            Your original session, draft and project files are preserved. No retry, account change,
            file edit or provider request runs automatically.
          </p>
          {!review ? (
            <Button disabled={busy || !workspaceId} onClick={() => void prepare()}>
              Inspect project and prepare handoff
            </Button>
          ) : (
            <>
              <h3>New OpenCode conversation</h3>
              <p>
                This creates a local continuation draft. Choose and verify your authorized OpenCode
                model before sending. No native session or paid request is created by this step.
              </p>
              <textarea
                aria-label="Reviewed task handoff"
                className="recovery-review"
                value={review.text}
                readOnly
              />
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={approved}
                  onChange={(e) => setApproved(e.target.checked)}
                />{' '}
                I approve preparing this context for a new {{ opencode: 'OpenCode', codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor' }[target]} conversation.
              </label>
              <div className="quick-segments" role="group" aria-label="Continue with">
                {(['opencode', 'codex', 'claude-code', 'cursor'] as const).map((id) => (
                  <button key={id} type="button" aria-pressed={target === id} disabled={busy} onClick={() => { setTarget(id); setApproved(false); }}>
                    {{ opencode: 'OpenCode', codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor' }[id]}
                  </button>
                ))}
              </div>
              <div className="connection-heading">
                <Button
                  disabled={busy || !approved}
                  onClick={() => {
                    setBusy(true);
                    void request('recovery.accept', {
                      id: review.id,
                      runtime: target,
                      approved: true,
                    })
                      .then((result) => {
                        setOpen(false);
                        continued?.(result.chatId);
                      })
                      .catch((e) => setError(e.message))
                      .finally(() => setBusy(false));
                  }}
                >
                  Create continuation draft
                </Button>
                <Button disabled={busy} onClick={() => void prepare()}>
                  Recheck files
                </Button>
              </div>
            </>
          )}
          <Button onClick={() => setOpen(false)}>Keep current session</Button>
          {error && <p role="alert">{error}</p>}
        </Dialog>
      )}
    </>
  );
}
