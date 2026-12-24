import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Circle, CircleAlert, LoaderCircle, Minus } from 'lucide-react';
import { autoLabel, type AutoAgent, type AutoPick, type AutoRun, type AutoStep, type AutoView } from '../../../shared/auto';
import type { Message } from '../../../shared/contracts';
import type { CliRoute } from '../../../shared/runtimes';
import { request, useMilo } from '../state';
import { AutoTextarea } from './AutoTextarea';
import { ConversationMessage } from './ConversationMessage';
import { ProjectChip } from './ProjectPicker';
import { Button } from './ui';

export type AutoControl = { view: AutoView | null; open: boolean; show: (open: boolean) => Promise<void>; set: (view: AutoView) => void };

/** Auto Mode's state for one conversation; read often only while its screen is open. */
export function useAuto(chatId: string): AutoControl {
  const [view, setView] = useState<AutoView | null>(null);
  const open = Boolean(view?.open);
  useEffect(() => {
    let live = true;
    const read = () => {
      if (document.visibilityState !== 'visible') return;
      void request('auto.state', { chatId }).then((v) => live && setView(v)).catch(() => {});
    };
    read();
    const t = open ? setInterval(read, 1500) : null;
    return () => {
      live = false;
      if (t) clearInterval(t);
    };
  }, [chatId, open]);
  const show = useCallback(
    async (next: boolean) => {
      await request('auto.open', { chatId, open: next });
      setView(await request('auto.state', { chatId }));
    },
    [chatId],
  );
  return { view, open, show, set: setView };
}

const STATUS: Record<AutoRun['status'], string> = { working: 'Working', waiting: 'Waiting', 'needs-you': 'Needs you', paused: 'Paused', finished: 'Finished', stopped: 'Stopped' };
const PHASE: Record<AutoRun['phase'], string> = { plan: 'The lead is planning', work: 'An agent is working on the step', check: 'Milo is running the checks', review: 'The lead is judging the result', test: 'The finished prototype is being tested', finish: 'Finishing' };
const who = (p: AutoPick) => `${autoLabel[p.runtime]} ${p.modelName}${p.effort ? ` · ${p.effort}` : ''}`;
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });

export function AutoPanel({ chatId, auto, messages, openChat, reload }: { chatId: string; auto: AutoControl; messages: Message[]; openChat: (id: string) => void; reload: () => Promise<void> }) {
  const { data } = useMilo();
  const { view } = auto;
  const run = view?.run || null;
  const [text, setText] = useState('');
  const [installs, setInstalls] = useState(false);
  const [openCode, setOpenCode] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  // What Auto wrote into the conversation shows up with the state that wrote it.
  useEffect(() => {
    if (run) void reload().catch(() => {});
  }, [run?.status, run?.phase, run?.steps.length]);
  useEffect(() => {
    const last = scroll.current?.querySelector('.message:last-of-type');
    last?.scrollIntoView({ block: 'nearest' });
  }, [messages.length]);

  async function act(work: () => Promise<AutoView>) {
    if (busy) return false;
    setBusy(true);
    setError('');
    try {
      auto.set(await work());
      await reload();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  // Offered only where OpenCode is there to use.
  const hasOpenCode = Boolean(view?.agents.some((a) => a.runtime === 'opencode' && a.ready));
  async function send() {
    const value = text.trim();
    if (!value) return;
    if (await act(() => (run ? request('auto.say', { chatId, text: value }) : request('auto.start', { chatId, statement: value, options: { installs, openCode: openCode && hasOpenCode } })))) setText('');
  }
  if (!view) return <div className="view-loading">Opening Auto Mode…</div>;
  const active = run && ['working', 'waiting'].includes(run.status);
  const composer = (
    <form
      className="chat-composer"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <AutoTextarea
        aria-label={run ? 'Message to Auto Mode' : 'Project statement'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={!run ? 'Describe the project: what it should do, for whom, and anything it must have…' : active ? 'Add something. The lead reads it with its next turn…' : 'Say what should change, or answer the question…'}
        onKeyDown={(e) => {
          // A project statement often has several lines, so Enter alone never starts a project.
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && (e.ctrlKey || (run && data.preferences.sendWithEnter && !e.shiftKey))) {
            e.preventDefault();
            void send();
          }
        }}
      />
      <div className="composer-toolbar">
        {run ? (
          <small>{active ? 'It keeps working meanwhile.' : run.status === 'paused' ? 'It is read when you continue.' : 'Sending starts the work again.'}</small>
        ) : (
          <div className="auto-switches">
            <label className="check-row auto-installs">
              <input type="checkbox" checked={installs} onChange={(e) => setInstalls(e.target.checked)} />
              <span>
                Agents may install npm packages <small>Packages run code from the internet on this computer.</small>
              </span>
            </label>
            {hasOpenCode && (
              <label className="check-row auto-installs">
                <input type="checkbox" checked={openCode} onChange={(e) => setOpenCode(e.target.checked)} />
                <span>
                  OpenCode’s free models may help <small>Your prompts and code then also go to the providers you connected in OpenCode.</small>
                </span>
              </label>
            )}
          </div>
        )}
        <Button variant="primary" disabled={busy || !text.trim()}>
          {run ? 'Send' : 'Start'}
        </Button>
      </div>
    </form>
  );
  const agents = <Agents view={view} run={run} busy={busy} choose={(runtime, route) => void act(() => request('auto.account', { chatId, runtime, route }))} />;
  if (!run)
    return (
      <div className="auto-panel auto-setup">
        <div className="auto-setup-body">
          <h2>What should be built?</h2>
          <p>
            Agents plan it, build it, check it and test it, and you get the finished prototype. They ask you only when they cannot go on without you. They work inside the project folder, and they never delete files,
            push to Git or use paid extras.
          </p>
          <div className="auto-folder">
            <span>Project folder</span>
            <ProjectChip chatId={chatId} mode="work" />
          </div>
          {composer}
          {error && <p className="inline-error" role="alert">{error}</p>}
          {agents}
        </div>
      </div>
    );
  return (
    <div className="auto-panel">
      <div className={`auto-status is-${run.status}`} role="status">
        <strong>{STATUS[run.status]}</strong>
        <span>
          {run.status === 'working' ? PHASE[run.phase] : run.note}
          {run.status === 'working' && view.live && <small title={view.live.doing}>{`${autoLabel[view.live.runtime]}: ${view.live.doing}`}</small>}
          {run.status === 'waiting' && run.until && <small>{`Next try ${day(run.until)}. Keep Milo open.`}</small>}
        </span>
        <div className="auto-actions">
          {run.status === 'working' && <Button disabled={busy} onClick={() => void act(() => request('auto.pause', { chatId }))}>Pause</Button>}
          {run.status === 'waiting' && <Button disabled={busy} onClick={() => void act(() => request('auto.resume', { chatId }))}>Try now</Button>}
          {['paused', 'stopped', 'needs-you'].includes(run.status) && <Button variant="primary" disabled={busy} onClick={() => void act(() => request('auto.resume', { chatId }))}>Continue</Button>}
          {['working', 'waiting', 'paused', 'needs-you'].includes(run.status) && <Button disabled={busy} onClick={() => void act(() => request('auto.stop', { chatId }))}>Stop</Button>}
        </div>
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <div className="auto-body">
        <div className="auto-talk">
          <div className="message-scroll" ref={scroll}>
            {messages.map((m) => <ConversationMessage key={m.id} message={m} />)}
          </div>
          <div className="composer-area">{composer}</div>
        </div>
        <aside className="auto-side" aria-label="Progress">
          <h3>Steps</h3>
          {run.steps.length ? (
            <ol className="auto-steps">
              {run.steps.filter((s) => s.status !== 'replaced' || s.attempts.length).map((s) => <Step key={s.id} step={s} current={s.id === run.current && run.status === 'working'} openChat={openChat} />)}
            </ol>
          ) : (
            <p className="auto-quiet">The plan appears here.</p>
          )}
          {run.lead && (
            <p className="auto-lead">
              <span>Lead: {who(run.lead)}</span>
              <Button onClick={() => openChat(run.lead!.chatId)}>Open</Button>
              <small>{run.lead.why}</small>
            </p>
          )}
          {agents}
          <details className="auto-log">
            <summary>What happened</summary>
            <ol>
              {[...run.log].reverse().map((l, i) => (
                <li key={run.log.length - i}>
                  <time>{time(l.at)}</time> {l.text}
                </li>
              ))}
            </ol>
          </details>
        </aside>
      </div>
    </div>
  );
}

const ICON = { waiting: Circle, working: LoaderCircle, done: Check, failed: CircleAlert, replaced: Minus };
const WORD = { waiting: 'Not started', working: 'In progress', done: 'Done', failed: 'Not solved', replaced: 'Planned differently' };

function Step({ step, current, openChat }: { step: AutoStep; current: boolean; openChat: (id: string) => void }) {
  const Icon = ICON[step.status];
  return (
    <li className={`auto-step is-${step.status}${current ? ' is-current' : ''}`}>
      <Icon size={15} aria-label={WORD[step.status]} />
      <details open={current || step.status === 'failed' || undefined}>
        <summary>{step.title}</summary>
        {step.verdict && <p>{step.verdict}</p>}
        {step.attempts.map((a, i) => (
          <div className="auto-attempt" key={i}>
            <div>
              <span>
                {i ? `Try ${i + 1}: ` : ''}
                {who(a.pick)}
              </span>
              <Button onClick={() => openChat(a.chatId)}>Open</Button>
            </div>
            <small>{a.pick.why}</small>
            {a.interrupted && <small>Interrupted, not counted.</small>}
            {!a.interrupted && a.problem && <small className="is-bad">{a.problem}</small>}
            {a.checks.map((c, n) => (
              <details className="auto-check" key={n}>
                <summary className={c.status === 'passed' ? 'is-good' : 'is-bad'}>
                  {c.status === 'passed' ? 'Passed' : c.status === 'failed' ? 'Failed' : 'Not allowed'}: <code>{c.check.type === 'command' ? c.check.command : `${c.check.path} exists`}</code>
                </summary>
                {c.detail && <pre>{c.detail}</pre>}
              </details>
            ))}
            {a.refused.length > 0 && <small>Refused by Milo: {a.refused.join('; ')}</small>}
          </div>
        ))}
        {!step.attempts.length && <p>{step.goal}</p>}
      </details>
    </li>
  );
}

function Agents({ view, run, busy, choose }: { view: AutoView; run: AutoRun | null; busy: boolean; choose: (runtime: AutoAgent['runtime'], route: CliRoute | null) => void }) {
  return (
    <section className="auto-agents" aria-label="Agents">
      <h3>Agents</h3>
      {!view.agents.length && <p className="auto-quiet">Checking the agents…</p>}
      {view.agents.map((a) => {
        const accounts = a.accounts.filter((x) => x.signedIn);
        const used = accounts.map((x) => x.usedPercent).filter((n): n is number => n !== null);
        return (
          <div className="auto-agent" key={a.runtime}>
            <strong>{autoLabel[a.runtime]}</strong>
            <span>{a.until ? `Limit reached until ${day(a.until)}` : a.reason || [accounts.length > 1 ? `${accounts.length} accounts` : 'Ready', used.length ? `${Math.round(Math.max(...used))}% used` : '', a.runtime === 'opencode' ? 'free models only' : ''].filter(Boolean).join(' · ')}</span>
            {run && accounts.length > 1 && (
              <select aria-label={`${autoLabel[a.runtime]} account`} disabled={busy} value={run.accounts[a.runtime] || ''} onChange={(e) => choose(a.runtime, (e.target.value || null) as CliRoute | null)}>
                <option value="">Jev picks the account</option>
                {accounts.map((x) => (
                  <option key={x.route} value={x.route}>
                    {x.name}
                    {x.until ? ' (limit reached)' : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
        );
      })}
      <p className="auto-quiet">{view.jevKey ? 'Jev picks the lead and the model for each step.' : 'No Jev key is saved, so Milo picks the models with fixed rules. Add one in Settings > AI & Agents.'}</p>
    </section>
  );
}
