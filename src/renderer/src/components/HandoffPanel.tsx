import { sure } from './Asks';
import { useEffect, useRef, useState } from 'react';
import type { CodingRuntime } from '../../../shared/antigravity';
import { HANDOFF_LAYERS, HANDOFF_LAYER_LABEL, HANDOFF_STRATEGIES, type HandoffLayer, type HandoffOptions, type HandoffPreview, type HandoffStrategy } from '../../../shared/handoff';
import { request } from '../state';
import { useAgent } from '../agentState';
import { Button } from './ui';

const LABEL: Record<CodingRuntime, string> = { opencode: 'OpenCode', antigravity: 'Antigravity', codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor' };
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k` : String(n));
const CLI = new Set<CodingRuntime>(['codex', 'claude-code', 'cursor']);

/**
 * Switch the conversation to another agent: a compact summary of what Milo will pass on (strategy,
 * size, resumed or new session, limitations), with the exact text available to review and edit.
 * Nothing is shared until Continue; nothing is sent until the user's next message.
 */
export function HandoffPanel({
  chatId,
  target,
  model,
  onDone,
  onCancel,
}: {
  chatId: string;
  target: CodingRuntime;
  /** The model picked for it, as “service/model”: its own window counts, and its name stands in the conversation. */
  model?: string;
  /** The destination now handles the conversation; `continueTask` fills the composer to resume. */
  onDone: (runtime: CodingRuntime, continueTask: boolean) => void;
  onCancel: () => void;
}) {
  const { workspace, state: agent } = useAgent();
  const [preview, setPreview] = useState<HandoffPreview | null>(null);
  const [options, setOptions] = useState<HandoffOptions>({});
  const [text, setText] = useState('');
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<'finish' | 'stop' | null>(null);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<{ id: string; role: string; text: string }[]>([]);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const prepare = (next: HandoffOptions = options) => {
    const all = { ...next, ...(model ? { model } : {}) };
    return request('handoff.prepare', { chatId, runtime: target, ...(workspace ? { workspaceId: workspace.id } : {}), ...(Object.keys(all).length ? { options: all } : {}) });
  };
  const load = (next: HandoffOptions = options) => {
    setError('');
    void prepare(next)
      .then((p) => {
        if (!alive.current) return;
        setPreview(p);
        setText(p.text);
      })
      .catch((e) => setError((e as Error).message));
  };
  useEffect(() => load({}), [chatId, target, model]);
  useEffect(() => {
    if (options.strategy !== 'custom' || messages.length) return;
    void request('chat.get', { id: chatId })
      .then((d) => setMessages(d.messages.filter((m) => m.role === 'user' || m.role === 'assistant').map((m) => ({ id: m.id, role: m.role, text: m.content.trim().split(/\r?\n/)[0].slice(0, 120) }))))
      .catch(() => {});
  }, [options.strategy]);

  function choose(next: HandoffOptions) {
    setOptions(next);
    load(next);
  }
  const to = LABEL[target];

  /** Wait (without polling the runtime itself) until the conversation can switch, then show the fresh preview. */
  async function untilFree(reason: 'finish' | 'stop') {
    setWaiting(reason);
    const started = Date.now();
    while (alive.current && Date.now() - started < (reason === 'stop' ? 90_000 : 30 * 60_000)) {
      const p = await prepare().catch(() => null);
      if (p && !p.busy) {
        setPreview(p);
        setText(p.text);
        setWaiting(null);
        return;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    if (alive.current) {
      setWaiting(null);
      setError(reason === 'stop' ? 'The agent did not confirm it stopped. Nothing was switched; check the conversation before trying again.' : 'Still working. Nothing was switched.');
    }
  }
  async function stopAndSwitch() {
    const source = preview?.checkpoint.source.runtime;
    if (!source || !(await sure(`Stop ${LABEL[source]} now?`, 'Stop it', `Its partial work is kept and listed as possibly incomplete for ${to}.`))) return;
    setError('');
    try {
      if (CLI.has(source)) await request('cliRuntime.stop', { runtime: source as 'codex', chatId, ...(workspace ? { workspaceId: workspace.id } : {}) });
      else if (source === 'opencode' && workspace && agent?.selected) await request('agent.stop', { workspaceId: workspace.id, id: agent.selected.id });
      await untilFree('stop');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function approve(continueTask: boolean) {
    if (!preview || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await request('handoff.approve', { id: preview.id, ...(text === preview.text ? {} : { text }) });
      onDone(result.runtime, continueTask);
    } catch (e) {
      setError((e as Error).message);
      if (/changed after this preview|expired/i.test((e as Error).message)) load();
    } finally {
      setBusy(false);
    }
  }
  function cancel() {
    setWaiting(null);
    alive.current = false;
    if (preview) void request('handoff.cancel', { id: preview.id }).catch(() => {});
    onCancel();
  }

  const c = preview?.checkpoint;
  const from = c ? LABEL[c.source.runtime] : '';
  const strategy = preview?.strategy || 'maximum';
  const layers = options.layers || [...HANDOFF_LAYERS];
  const included = c
    ? [
        c.objective.first ? 'the objective' : '',
        c.constraints.length ? `${c.constraints.length} instruction${c.constraints.length === 1 ? '' : 's'} (verbatim)` : '',
        c.recent.length ? `${c.recent.length} ${preview!.incremental ? 'new ' : ''}message${c.recent.length === 1 ? '' : 's'}${c.compression.shortened ? ` (${c.compression.shortened} shortened)` : ''}` : '',
        c.notes?.lines.length ? `${c.notes.lines.length} note${c.notes.lines.length === 1 ? '' : 's'} on earlier answers` : '',
        c.documents ? 'attached files' : '',
        c.workOutput?.length ? `output of ${c.workOutput.length} recent step${c.workOutput.length === 1 ? '' : 's'}` : '',
        c.git ? `${c.git.files.length} changed file${c.git.files.length === 1 ? '' : 's'}` : '',
        c.evidence.length ? `${c.evidence.length} reported result${c.evidence.length === 1 ? '' : 's'}` : '',
        c.uncertain.length ? `${c.uncertain.length} possibly incomplete operation${c.uncertain.length === 1 ? '' : 's'}` : '',
      ].filter(Boolean)
    : [];
  const keepRecord = options.record === false ? { record: false } : {};
  return (
    <section className="handoff-panel" aria-label={`Continue with ${to}`}>
      <h3>Continue with {to}</h3>
      {!preview && !error && <p role="status">Preparing what {to} needs…</p>}
      {waiting && (
        <p role="status">
          {waiting === 'stop' ? `Stopping ${from} and checking it really stopped…` : `Waiting for ${from} to finish. You can keep this open; nothing is switched until you continue.`}
        </p>
      )}
      {preview?.blocked && !waiting ? (
        <>
          <p role="alert" className="inline-error">{preview.blocked}</p>
          {preview.busy && (
            <div className="settings-actions">
              <Button onClick={() => void untilFree('finish')}>Switch when finished</Button>
              <Button onClick={() => void stopAndSwitch()}>Stop and switch</Button>
            </div>
          )}
        </>
      ) : preview && !waiting ? (
        <>
          <p>
            {c!.destination.resumeNativeSessionId
              ? preview.incremental
                ? `${to} resumes its earlier session in this conversation and gets only what changed since.`
                : `${to} resumes its earlier session in this conversation.`
              : `${to} starts a new session with context from ${from}.`}{' '}
            It goes with your next message; nothing starts on its own.
          </p>
          <div className="handoff-strategy" role="radiogroup" aria-label="Context strategy">
            {HANDOFF_STRATEGIES.map((s) => (
              <label key={s.id} title={s.description}>
                <input type="radio" name={`handoff-strategy-${chatId}`} checked={strategy === s.id} onChange={() => choose({ ...(s.id === 'custom' ? { strategy: 'custom', layers } : { strategy: s.id as HandoffStrategy }), ...keepRecord })} />
                {s.label}
                {preview.suggested === s.id ? ' (suggested)' : ''}
              </label>
            ))}
          </div>
          <p className="muted">
            Includes {included.join(', ') || 'the conversation so far'}{preview.memory ? ', and notes from Milo’s memory' : ''}. About {compact(preview.estimate.tokens)} of {compact(preview.budget.tokens)} tokens
            {preview.budget.contextWindow ? ` (a window of ${compact(preview.budget.contextWindow)}, ${Math.round(preview.budget.headroom * 100)}% kept free)` : ' (window not reported yet; conservative budget)'}.{' '}
            <Button variant="ghost" className="inline-toggle" disabled={busy} aria-expanded={review} onClick={() => setReview((v) => !v)}>
              {review ? 'Hide context' : 'Review context'}
            </Button>
          </p>
          {(c!.record || options.record === false) && (
            <label className="handoff-record">
              <input
                type="checkbox"
                checked={options.record !== false}
                disabled={busy}
                onChange={(e) => choose({ ...options, strategy, ...(strategy === 'custom' ? { layers } : {}), record: e.target.checked })}
              />
              <span>
                Let {to} look up the {strategy === 'custom' && options.messageIds ? 'chosen messages' : 'whole conversation'} when it needs more
                <small>{c!.record ? `All ${c!.record.messages} messages in full, with command output and edits, from a file Milo keeps on this PC.` : `${to} gets only the context above.`}</small>
              </span>
            </label>
          )}
          {Boolean(c!.warnings.length) && (
            <ul className="handoff-warnings">
              {c!.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {strategy === 'custom' && (
            <details className="handoff-custom" open>
              <summary>Custom context</summary>
              <fieldset>
                <legend>Layers</legend>
                {HANDOFF_LAYERS.map((l) => (
                  <label key={l} className="check-row">
                    <input
                      type="checkbox"
                      checked={layers.includes(l)}
                      onChange={(e) => choose({ ...options, strategy: 'custom', layers: e.target.checked ? [...layers, l] : layers.filter((x: HandoffLayer) => x !== l) })}
                    />
                    {HANDOFF_LAYER_LABEL[l]}
                  </label>
                ))}
              </fieldset>
              {messages.length > 0 && (
                <fieldset className="handoff-messages">
                  <legend>Messages ({options.messageIds ? options.messageIds.length : messages.length} of {messages.length})</legend>
                  {messages.map((m) => (
                    <label key={m.id} className="check-row">
                      <input
                        type="checkbox"
                        checked={!options.messageIds || options.messageIds.includes(m.id)}
                        onChange={(e) => {
                          const current = options.messageIds || messages.map((x) => x.id);
                          choose({ ...options, strategy: 'custom', layers, messageIds: e.target.checked ? [...current, m.id] : current.filter((x) => x !== m.id) });
                        }}
                      />
                      <span>{m.role === 'user' ? 'You' : 'Agent'}: {m.text}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              <label>
                Extra instructions for {to}
                <textarea
                  aria-label={`Extra instructions for ${to}`}
                  rows={2}
                  defaultValue={options.note || ''}
                  onBlur={(e) => e.target.value !== (options.note || '') && choose({ ...options, strategy: 'custom', layers, note: e.target.value })}
                />
              </label>
            </details>
          )}
          {review && (
            <div className="handoff-review">
              <label>
                Text {to} receives (edit to remove anything you do not want to share)
                <textarea aria-label={`Context for ${to}`} value={text} onChange={(e) => setText(e.target.value)} rows={14} spellCheck={false} />
              </label>
              <p className="muted">
                {c!.redactions ? `${c!.redactions} secret-looking value${c!.redactions === 1 ? ' was' : 's were'} replaced with [redacted]. ` : ''}
                Environment variables and saved credentials are never included. Editing this text does not change the conversation file above. Size limit: {preview.budget.source}.
              </p>
              {preview.memory && (
                <details className="handoff-memory">
                  <summary>Milo’s memory also goes along</summary>
                  <p className="muted">You can change it, or keep projects apart, under Settings, Memory. Lines that fit your next message may be added.</p>
                  {preview.memory.text && <pre tabIndex={0} aria-label="From Milo’s memory">{preview.memory.text}</pre>}
                  {Boolean(preview.memory.files.length) && (
                    <>
                      <p>{to} may also look into these notes on this PC:</p>
                      <ul>{preview.memory.files.map((f) => <li key={f}>{f}</li>)}</ul>
                    </>
                  )}
                </details>
              )}
              {Boolean(preview.omitted.length) && (
                <ul className="handoff-omitted" aria-label="Shortened or left out">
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
        {preview && !preview.blocked && !waiting && (
          <>
            <Button variant="primary" disabled={busy || !text.trim()} onClick={() => void approve(false)}>
              Continue
            </Button>
            <Button disabled={busy || !text.trim()} onClick={() => void approve(true)} title="Switch, then put a request to continue the unfinished task in the composer">
              Continue current task
            </Button>
          </>
        )}
        <Button variant="ghost" className="push-end" disabled={busy} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </section>
  );
}
