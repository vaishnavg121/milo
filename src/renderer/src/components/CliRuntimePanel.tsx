import { useEffect, useMemo, useRef, useState } from 'react';
import type { CliActivity, CliModel, CliRuntimeId, CliRuntimeState } from '../../../shared/runtimes';
import { runtimeLabel } from '../../../shared/runtimes';
import type { CodingRuntime } from '../../../shared/antigravity';
import type { Message } from '../../../shared/contracts';
import type { RuntimeControl } from './SessionToolbar';
import { useAgent } from '../agentState';
import { request, useMilo } from '../state';
import { AutoTextarea } from './AutoTextarea';
import { ComposerPopover } from './ComposerPopover';
import { ConversationMessage } from './ConversationMessage';
import { ConnectionRecovery } from './ConnectionRecovery';
import { CliConnect } from './CliConnect';
import { Brand, Button } from './ui';

const RUNTIMES: [CodingRuntime, string][] = [
  ['opencode', 'OpenCode'],
  ['antigravity', 'Antigravity'],
  ['codex', 'Codex'],
  ['claude-code', 'Claude Code'],
];

function DiffBlock({ diff }: { diff: string }) {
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

function ActivityCard({ item }: { item: CliActivity }) {
  return (
    <details className={`agent-tool cli-activity cli-${item.kind}`} open={item.kind === 'file' || item.kind === 'plan'}>
      <summary>
        <span>{item.title}</span>
        {item.status && <small>{item.status}</small>}
      </summary>
      {item.diff ? <DiffBlock diff={item.diff} /> : item.text ? <pre>{item.text}</pre> : null}
    </details>
  );
}

/** The model chip and picker for a CLI runtime: runtime switch, search, models, thinking level. */
function CliPicker({
  state,
  control,
  onConfigure,
  onConnect,
  disabled,
}: {
  state: CliRuntimeState | null;
  control: RuntimeControl;
  onConfigure: (input: { model?: string; effort?: string }) => Promise<void>;
  onConnect: () => void;
  disabled: boolean;
}) {
  const runtime = control.runtime as CliRuntimeId;
  const name = runtimeLabel[runtime];
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'models' | 'effort'>('models');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  const { data } = useMilo();
  const model = state?.models.find((m) => m.id === state.model) || null;
  const ready = Boolean(state?.detection.installed && state.account.signedIn);
  const rows = useMemo(
    () => (state?.models || []).filter((m) => `${m.name} ${m.id}`.toLowerCase().includes(query.trim().toLowerCase())),
    [state?.models, query],
  );
  const recent = (data.preferences as { cliRecent?: string[] }).cliRecent || [];
  const label = `${name} · ${model?.name || state?.model || 'Choose model'} · ${state?.effort ? state.effort[0].toUpperCase() + state.effort.slice(1) : 'Default'}`;
  async function choose(input: { model?: string; effort?: string }) {
    setNotice('');
    try {
      await onConfigure(input);
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  return (
    <div className="session-toolbar" aria-label={`${name} session configuration`}>
      <button
        ref={button}
        type="button"
        className="model-chip"
        aria-label={`Choose ${name} model`}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          setStep('models');
          setQuery('');
          setOpen((v) => !v);
        }}
      >
        {label}
      </button>
      {open && button.current && (
        <ComposerPopover anchor={button.current} close={() => setOpen(false)} title="Choose model">
          <div className="quick-picker">
            {step === 'effort' && model ? (
              <div className="quick-model-list" role="listbox" aria-label="Thinking level">
                <button type="button" onClick={() => setStep('models')}>Back</button>
                {[null, ...model.efforts].map((effort) => (
                  <button
                    key={effort || 'default'}
                    type="button"
                    role="option"
                    aria-selected={(state?.effort || null) === effort}
                    onClick={() => void choose({ effort: effort || undefined }).then(() => setOpen(false))}
                  >
                    {effort ? effort[0].toUpperCase() + effort.slice(1) : `Default${model.defaultEffort ? ` (${model.defaultEffort})` : ''}`}
                  </button>
                ))}
              </div>
            ) : (
              <>
                <div className="quick-segments" role="group" aria-label="Runtime">
                  {RUNTIMES.map(([id, title]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={id === runtime}
                      disabled={state?.turn === 'running'}
                      onClick={() => {
                        if (id === runtime) return;
                        void control.select(id).catch((e) => setNotice((e as Error).message));
                      }}
                    >
                      {title}
                    </button>
                  ))}
                </div>
                {!ready ? (
                  <div className="quick-empty">
                    <p>
                      {!state?.detection.installed
                        ? `${name} is not installed.`
                        : state.account.checked
                          ? `${name} is not signed in.`
                          : `Connect ${name} to see its models.`}
                    </p>
                    <button type="button" onClick={() => { setOpen(false); onConnect(); }}>
                      Connect {name}
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      autoFocus
                      className="picker-search-input"
                      aria-label="Search models"
                      placeholder="Search models…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    <div className="quick-model-list" role="listbox" aria-label="Models">
                      {[...rows].sort((a, b) => Number(recent.includes(b.id)) - Number(recent.includes(a.id))).map((m: CliModel) => (
                        <button
                          key={m.id}
                          type="button"
                          role="option"
                          aria-selected={m.id === state?.model}
                          onClick={() => void choose({ model: m.id }).then(() => (m.efforts.length ? setStep('effort') : setOpen(false)))}
                        >
                          <strong>{m.name}</strong>
                          <span>{m.verified ? name : `${name} · not verified yet`}</span>
                        </button>
                      ))}
                      {!rows.length && <p>No matching models.</p>}
                    </div>
                    <div className="quick-actions">
                      {Boolean(model?.efforts.length) && (
                        <button type="button" onClick={() => setStep('effort')}>
                          Thinking · {state?.effort || 'Default'}
                        </button>
                      )}
                      <button type="button" onClick={() => { setOpen(false); onConnect(); }}>
                        Connection
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
            {notice && <p className="selection-notice" role="status">{notice}</p>}
          </div>
        </ComposerPopover>
      )}
    </div>
  );
}

/** Conversation and composer for a CLI runtime (Codex or Claude Code). */
export function CliRuntimePanel({
  control,
  draft,
  onDraft,
  archivedMessages = [],
  continued,
}: {
  control: RuntimeControl;
  draft?: string;
  onDraft?: (text: string) => void;
  archivedMessages?: Message[];
  continued?: (id: string) => void;
}) {
  const runtime = control.runtime as CliRuntimeId;
  const name = runtimeLabel[runtime];
  const { workspace } = useAgent();
  const { refresh } = useMilo();
  const [state, setState] = useState<CliRuntimeState | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [localText, setLocalText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const text = draft ?? localText,
    setText = onDraft || setLocalText;
  const running = state?.turn === 'running';
  const input = { runtime, chatId: control.chatId, ...(workspace ? { workspaceId: workspace.id } : {}) };

  const pollNow = useRef<() => void>(() => {});
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let lastTurn: CliRuntimeState['turn'] | null = null;
    async function poll() {
      clearTimeout(timer);
      try {
        const next = await request('cliRuntime.state', { runtime, chatId: control.chatId });
        if (!live) return;
        setState(next);
        // Any change of turn state may have saved messages: refresh the conversation.
        if (lastTurn !== null && next.turn !== lastTurn) void refresh();
        lastTurn = next.turn;
        timer = setTimeout(poll, next.turn === 'running' ? 400 : 2500);
      } catch (e) {
        if (live) {
          setError((e as Error).message);
          timer = setTimeout(poll, 4000);
        }
      }
    }
    pollNow.current = () => void poll();
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
      pollNow.current = () => {};
    };
  }, [runtime, control.chatId]);

  async function act(work: () => Promise<CliRuntimeState | void>) {
    setBusy(true);
    setError('');
    try {
      const next = await work();
      if (next) setState(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      // Follow the run closely right after the user acts (send, stop, approve).
      pollNow.current();
    }
  }
  const send = () =>
    act(async () => {
      const next = await request('cliRuntime.send', { ...input, text });
      setText('');
      void refresh();
      return next;
    });
  const gate = state?.gate;
  const usage = state?.usage;

  return (
    <div className="opencode-panel conversation-agent cli-runtime-panel" aria-label={`${name} coding agent`}>
      <div className="agent-history" aria-live="polite">
        {archivedMessages.map((m) => (
          <ConversationMessage key={m.id} message={m} />
        ))}
        {running && (
          <article className="message agent-message cli-live" aria-label={`${name} is working`}>
            <div className="note-avatar"><Brand size={22} /></div>
            <div className="message-body">
              {state!.activity.map((item) => (
                <ActivityCard key={item.id} item={item} />
              ))}
              {state!.text ? <p className="cli-stream">{state!.text}</p> : <p className="muted">{name} is working…</p>}
            </div>
          </article>
        )}
      </div>
      {!archivedMessages.length && !running && (
        <div className="conversation-welcome">
          <Brand size={42} />
          <h2>Build with {name}</h2>
          <p>
            {!state?.detection.installed
              ? `Install ${name}, then connect it from the model picker below.`
              : state.account.signedIn
                ? 'Chat mode reads only. Switch to Work mode to let it edit files and run commands, with your approval.'
                : `Choose the model picker below and select Connect ${name}.`}
          </p>
        </div>
      )}
      {state?.approvals.map((a) => (
        <section key={a.id} className="permission-content cli-approval" aria-label={`${name} approval request`}>
          <h3>{a.title}</h3>
          {a.detail && <p>{a.detail}</p>}
          {Boolean(a.paths.length) && <pre>{a.paths.join('\n')}</pre>}
          <div className="settings-actions">
            {a.choices.includes('accept') && (
              <Button variant="primary" onClick={() => void act(() => request('cliRuntime.approve', { ...input, approvalId: a.id, decision: 'accept' }))}>
                Approve once
              </Button>
            )}
            {a.choices.includes('acceptForSession') && (
              <Button onClick={() => void act(() => request('cliRuntime.approve', { ...input, approvalId: a.id, decision: 'acceptForSession' }))}>
                Approve for this session
              </Button>
            )}
            <Button onClick={() => void act(() => request('cliRuntime.approve', { ...input, approvalId: a.id, decision: 'decline' }))}>
              Deny
            </Button>
          </div>
        </section>
      ))}
      {state?.issue && !running && (
        <ConnectionRecovery chatId={control.chatId} workspaceId={workspace?.id} issue={state.issue} continued={continued} />
      )}
      <form
        className="agent-configuration"
        onSubmit={(e) => {
          e.preventDefault();
          if (!running && text.trim()) void send();
        }}
      >
        <label className="setup-draft">
          Message
          <AutoTextarea aria-label={`${name} draft message`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Draft a message…" />
        </label>
        <div className="composer-bottom">
          <CliPicker
            state={state}
            control={control}
            disabled={busy}
            onConnect={() => setConnecting(true)}
            onConfigure={async (choice) => {
              setState(await request('cliRuntime.configure', { ...input, ...choice }));
            }}
          />
          <span className="cli-usage" title="Reported by the runtime for the last turn">
            {usage?.contextWindow && usage.inputTokens !== null
              ? `${Math.round((usage.inputTokens / usage.contextWindow) * 100)}% context`
              : 'Context unknown'}
          </span>
          {running ? (
            <Button type="button" onClick={() => void act(() => request('cliRuntime.stop', input))}>
              Stop
            </Button>
          ) : (
            <Button variant="primary" disabled={busy || !text.trim() || !gate?.executionEnabled || Boolean(state?.account.checked && !state.account.signedIn)}>
              Send
            </Button>
          )}
        </div>
        {gate && !gate.executionEnabled && (
          <p className="muted cli-gate" role="status">
            {gate.reason}{' '}
            {state?.detection.installed && workspace && (
              <button
                type="button"
                className="link-button"
                onClick={() => void request('cliRuntime.terminal', { runtime, purpose: 'interactive', workspaceId: workspace.id }).catch((e) => setError(e.message))}
              >
                Open {name} in a Work terminal
              </button>
            )}
          </p>
        )}
        {error && <p role="alert" className="inline-error">{error}</p>}
        {state?.error && !running && !state.issue && <p role="alert" className="inline-error">{state.error}</p>}
      </form>
      {connecting && (
        <CliConnect
          runtime={runtime}
          chatId={control.chatId}
          close={() => setConnecting(false)}
          onReady={() => {
            setConnecting(false);
            void request('cliRuntime.state', { runtime, chatId: control.chatId }).then(setState);
          }}
        />
      )}
    </div>
  );
}
