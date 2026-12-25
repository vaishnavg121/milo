import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Check, Circle, CircleAlert, GitCommitHorizontal, Globe, LoaderCircle, MessagesSquare, Minus, Zap } from 'lucide-react';
import { AUTO_AGENTS, AUTO_BUDGET, autoLabel, type AutoAgent, type AutoPick, type AutoRun, type AutoStep, type AutoView } from '../../../shared/auto';
import type { Message } from '../../../shared/contracts';
import type { CliRoute } from '../../../shared/runtimes';
import { request, useMilo } from '../state';
import { AttachmentTray, dropped, pasted } from './AttachmentTray';
import { LiveBoard, Logins, Usage } from './AutoLive';
import { AutoTextarea } from './AutoTextarea';
import { ConversationMessage } from './ConversationMessage';
import { ProjectChip } from './ProjectPicker';
import { Button, Dialog } from './ui';

const Markdown = lazy(() => import('./Markdown').then((m) => ({ default: m.Markdown })));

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
    const t = open ? setInterval(read, 1000) : null;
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
const PHASE: Record<AutoRun['phase'], string> = {
  discuss: 'The primary agent is thinking about your project', plan: 'The primary agent is planning', work: 'The team is building', check: 'Milo is running the checks', review: 'The primary agent is judging the result',
  polish: 'The primary agent is looking at the whole product', test: 'The finished prototype is being tested', finish: 'Finishing',
};
const who = (p: AutoPick) => `${autoLabel[p.runtime]} ${p.modelName}${p.effort ? ` · ${p.effort}` : ''}`;
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
/** Where the project is, as a row of stages. */
function Stages({ run }: { run: AutoRun }) {
  const names = [...(run.options.discuss ? ['Discuss'] : []), 'Plan', 'Build', 'Polish', 'Test', 'Ready'];
  const now = run.status === 'finished' ? 'Ready' : run.awaiting === 'approval' ? 'Plan' : { discuss: 'Discuss', plan: 'Plan', work: 'Build', check: 'Build', review: 'Build', polish: 'Polish', test: 'Test', finish: 'Ready' }[run.phase];
  const at = names.indexOf(now);
  return (
    <ol className="auto-stages" aria-label="Stages">
      {names.map((n, i) => (
        <li key={n} className={i < at || run.status === 'finished' ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}>
          {n}
        </li>
      ))}
    </ol>
  );
}

export function AutoPanel({ chatId, auto, messages, openChat, reload }: { chatId: string; auto: AutoControl; messages: Message[]; openChat: (id: string) => void; reload: () => Promise<void> }) {
  const { data } = useMilo();
  const { view } = auto;
  const run = view?.run || null;
  const [text, setText] = useState('');
  const [discuss, setDiscuss] = useState(true);
  const [free, setFree] = useState(false);
  const [git, setGit] = useState(true);
  const [installs, setInstalls] = useState(false);
  const [openCode, setOpenCode] = useState(true);
  const [budget, setBudget] = useState(AUTO_BUDGET);
  const [together, setTogether] = useState(AUTO_AGENTS);
  const [files, setFiles] = useState<string[]>([]);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** In a narrow window the conversation and the progress take turns. */
  const [progress, setProgress] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  // What Auto wrote into the conversation shows up with the state that wrote it.
  useEffect(() => {
    if (run) void reload().catch(() => {});
  }, [run?.status, run?.phase, run?.steps.length, run?.discussion?.length]);
  useEffect(() => {
    // What the user has to read starts at the top; news from a working run only comes into view.
    const all = scroll.current?.querySelectorAll('.message');
    const target = run?.awaiting === 'approval' ? scroll.current?.lastElementChild : all?.[all.length - 1];
    // Messages take their full height a moment after they appear.
    const t = setTimeout(() => target?.scrollIntoView({ block: run?.awaiting || run?.status === 'finished' ? 'start' : 'nearest' }), 120);
    return () => clearTimeout(t);
  }, [messages.length, run?.awaiting, run?.status]);
  // What needs reading is in the conversation.
  useEffect(() => {
    if (run?.awaiting || run?.status === 'finished' || run?.status === 'needs-you') setProgress(false);
  }, [run?.awaiting, run?.status]);
  // The first time the project has a page, Milo's browser shows it next to the conversation.
  const hadPage = useRef<boolean | null>(null);
  useEffect(() => {
    // A page that was there before the project started is not news.
    if (!view || !run) return void (hadPage.current = null);
    const appeared = view.page && hadPage.current === false && run?.status === 'working';
    hadPage.current = view.page;
    if (appeared) void request('auto.preview', { chatId }).catch(() => {});
  }, [view?.page, run?.status, chatId]);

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
  const taking = {
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      void dropped(chatId, Array.from(e.dataTransfer.files)).catch((x: Error) => setError(x.message));
    },
    onPaste: (e: React.ClipboardEvent) => {
      const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      e.stopPropagation();
      void pasted(chatId, file).catch((x: Error) => setError(x.message));
    },
  };
  const openPage = () => void request('auto.preview', { chatId }).catch((e: Error) => setError(e.message));
  // Offered only where OpenCode is there to use.
  const hasOpenCode = Boolean(view?.agents.some((a) => a.runtime === 'opencode' && a.ready));
  const freeOnly = free && hasOpenCode;
  async function send(value = text.trim()) {
    if (!value) return;
    const sent = await act(() =>
      run
        ? request('auto.say', { chatId, text: value, attachments: files })
        : request('auto.start', { chatId, statement: value, options: { installs, openCode: (openCode || freeOnly) && hasOpenCode, discuss, free: freeOnly, git, budget: freeOnly ? 0 : budget, agents: together }, attachments: files }),
    );
    if (!sent) return;
    window.dispatchEvent(new Event('milo:attachments'));
    if (value === text.trim()) setText('');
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
      <div className="attachment-slot" ref={setSlot} />
      <AutoTextarea
        aria-label={run ? 'Message to Auto Mode' : 'Project statement'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          !run
            ? discuss
              ? 'What do you want to make? A sentence is enough: the primary agent asks about the rest…'
              : 'Describe the project: what it should do, for whom, how it should look, and anything it must have…'
            : run.awaiting === 'reply'
              ? 'Describe it in as much detail as you like. Add pictures, files and examples with +…'
              : run.awaiting === 'approval'
                ? 'Say what should change in the plan…'
                : active
                  ? 'Add something. The primary agent reads it with its next turn…'
                  : 'Say what should change, or answer the question…'
        }
        onKeyDown={(e) => {
          // A project statement often has several lines, so Enter alone never starts a project.
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && (e.ctrlKey || (run && data.preferences.sendWithEnter && !e.shiftKey))) {
            e.preventDefault();
            void send();
          }
        }}
      />
      <div className="composer-toolbar">
        <AttachmentTray slot={slot} chatId={chatId} onChange={setFiles} disabled={busy} />
        {run && !run.awaiting && <small className="auto-hint">{active ? 'It keeps working meanwhile.' : run.status === 'paused' ? 'It is read when you continue.' : 'Sending starts the work again.'}</small>}
        <Button variant="primary" disabled={busy || !text.trim()}>
          {run ? 'Send' : discuss ? 'Start the talk' : 'Start'}
        </Button>
      </div>
    </form>
  );
  const agents = <Agents view={view} run={run} busy={busy} choose={(runtime, route) => void act(() => request('auto.account', { chatId, runtime, route }))} />;
  if (!run)
    return (
      <div className="auto-panel auto-setup" {...taking}>
        <div className="auto-setup-body">
          <h2>What should be built?</h2>
          <fieldset className="auto-modes">
            <legend className="sr-only">How Auto Mode starts</legend>
            <ModeCard icon={<MessagesSquare size={18} aria-hidden="true" />} title="Discuss first" checked={discuss} choose={() => setDiscuss(true)}>
              Jev picks a primary agent for your project. Talk it through, share pictures and files, and approve the plan before anything is built.
            </ModeCard>
            <ModeCard icon={<Zap size={18} aria-hidden="true" />} title="Quick" checked={!discuss} choose={() => setDiscuss(false)}>
              Your statement is enough. The agents plan it, build it, check it and test it, and ask only when they cannot go on without you.
            </ModeCard>
          </fieldset>
          <div className="auto-folder">
            <span>Project folder</span>
            <ProjectChip chatId={chatId} mode="work" />
          </div>
          {composer}
          {error && <p className="inline-error" role="alert">{error}</p>}
          <div className="auto-switches">
            {hasOpenCode && (
              <Switch checked={freeOnly} set={setFree} title="Use free models only">
                OpenCode’s free models do everything, and no Codex or Claude plan is used. It takes longer, and results vary more. Connect more of them in Settings &gt; AI &amp; Agents &gt; Free models.
              </Switch>
            )}
            {hasOpenCode && !freeOnly && (
              <Switch checked={openCode} set={setOpenCode} title="OpenCode’s free models may help">
                Your prompts and code then also go to the providers you connected in OpenCode.
              </Switch>
            )}
            <Switch checked={git} set={setGit} title="Save each step in Git">
              On this computer only. Nothing is ever pushed.
            </Switch>
            <Switch checked={installs} set={setInstalls} title="Agents may install npm packages">
              Packages run code from the internet on this computer.
            </Switch>
          </div>
          <div className="auto-limits">
            {!freeOnly && (
              <label>
                <span>Plan this project may use</span>
                <select value={budget} onChange={(e) => setBudget(Number(e.target.value))}>
                  {[5, 10, 15, 25, 40, 60].map((n) => <option key={n} value={n}>{n}% of a week</option>)}
                  <option value={0}>No limit</option>
                </select>
                <small>Of each service. Milo asks you before it goes over.</small>
              </label>
            )}
            <label>
              <span>Agents at the same time</span>
              <select value={together} onChange={(e) => setTogether(Number(e.target.value))}>
                {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n === 1 ? 'One' : `Up to ${n}`}</option>)}
              </select>
              <small>{together > 1 && !git ? 'More than one needs “Save each step in Git”.' : 'Only on parts that do not depend on each other.'}</small>
            </label>
          </div>
          <p className="auto-quiet">Agents work inside the project folder. They never delete files, push to Git or use paid extras.</p>
          {agents}
        </div>
      </div>
    );
  return (
    <div className="auto-panel" {...taking}>
      <div className={`auto-status is-${run.status}`} role="status">
        <Stages run={run} />
        <strong>{run.awaiting && run.status === 'needs-you' ? 'Your turn' : STATUS[run.status]}</strong>
        <span>
          {run.status === 'working' ? PHASE[run.phase] : run.note}
          {run.status === 'working' && view.live.length > 0 && <small className="auto-now">{view.live.map((l) => `${l.who}: ${l.doing || 'Thinking'}`).join(' · ')}</small>}
          {run.status === 'waiting' && run.until && <small>{`Next try ${day(run.until)}. Keep Milo open.`}</small>}
        </span>
        <div className="auto-actions">
          <Button className="auto-turns" aria-pressed={progress} onClick={() => setProgress(!progress)}>{progress ? 'Conversation' : 'Progress'}</Button>
          {view.page && <Button onClick={openPage}>Open in browser</Button>}
          {run.status === 'working' && <Button disabled={busy} onClick={() => void act(() => request('auto.pause', { chatId }))}>Pause</Button>}
          {run.status === 'waiting' && <Button disabled={busy} onClick={() => void act(() => request('auto.resume', { chatId }))}>Try now</Button>}
          {run.awaiting === 'budget' && run.status === 'needs-you' && <><Button variant="primary" disabled={busy} onClick={() => void act(() => request('auto.budget', { chatId, budget: (run.options.budget || 0) + 10 }))}>Allow 10% more</Button>{hasOpenCode && <Button disabled={busy} onClick={() => void act(() => request('auto.budget', { chatId, budget: 'free' }))}>Go on with free models</Button>}</>}
          {(['paused', 'stopped'].includes(run.status) || (run.status === 'needs-you' && !run.awaiting)) && <Button variant="primary" disabled={busy} onClick={() => void act(() => request('auto.resume', { chatId }))}>Continue</Button>}
          {['working', 'waiting', 'paused', 'needs-you'].includes(run.status) && <Button disabled={busy} onClick={() => void act(() => request('auto.stop', { chatId }))}>Stop</Button>}
        </div>
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <Logins chatId={chatId} run={run} act={act} />
      <LiveBoard chatId={chatId} view={view} run={run} act={act} openChat={openChat} />
      <div className={`auto-body${progress ? ' shows-progress' : ''}`}>
        <div className="auto-talk">
          <div className="message-scroll" ref={scroll}>
            {messages.map((m) => <ConversationMessage key={m.id} message={m} />)}
            {run.awaiting === 'reply' && run.status === 'needs-you' && (
              <Replies key={run.discussion?.length} run={run} busy={busy} plan={() => void act(() => request('auto.next', { chatId }))} add={(answer) => setText((t) => (t.trim() ? `${t.trimEnd()}\n\n${answer}` : answer))} />
            )}
            {run.awaiting === 'approval' && run.status === 'needs-you' && <Plan run={run} busy={busy} approve={() => void act(() => request('auto.next', { chatId }))} />}
          </div>
          <div className="composer-area">{composer}</div>
        </div>
        <aside className="auto-side" aria-label="Progress">
          <Team view={view} run={run} openChat={openChat} />
          <Usage chatId={chatId} run={run} act={act} />
          {run.looked && <Looks chatId={chatId} at={run.looked} open={openPage} />}
          {run.approved !== undefined || !run.options.discuss || run.steps.length > 0 ? (
            <section className="auto-progress">
              <h3>Steps</h3>
              {run.steps.length ? (
                <ol className="auto-steps">
                  {run.steps.filter((s) => s.status !== 'replaced' || s.attempts.length).map((s) => <Step key={s.id} step={s} current={s.status === 'working' && run.status === 'working'} openChat={openChat} />)}
                </ol>
              ) : (
                <p className="auto-quiet">The plan appears here.</p>
              )}
              {run.git?.note && <p className="auto-quiet">{run.git.note}</p>}
            </section>
          ) : null}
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

function ModeCard({ icon, title, checked, choose, children }: { icon: React.ReactNode; title: string; checked: boolean; choose: () => void; children: React.ReactNode }) {
  return (
    <label className={`auto-mode${checked ? ' is-chosen' : ''}`}>
      <input type="radio" name="auto-mode" checked={checked} onChange={choose} aria-label={title} />
      {icon}
      <strong>{title}</strong>
      <span>{children}</span>
    </label>
  );
}
function Switch({ checked, set, title, children }: { checked: boolean; set: (on: boolean) => void; title: string; children: React.ReactNode }) {
  return (
    <label className="check-row auto-installs">
      <input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} />
      <span>
        {title} <small>{children}</small>
      </span>
    </label>
  );
}

/** Ready answers to the lead's questions. They go into the message box, so the user can add to them. */
function Replies({ run, busy, add, plan }: { run: AutoRun; busy: boolean; add: (answer: string) => void; plan: () => void }) {
  const [chosen, setChosen] = useState<Record<number, string>>({});
  const asked = (run.questions || []).filter((q) => q.options.length);
  return (
    <section className="auto-replies" aria-label="Quick answers">
      {asked.map((q, i) => (
        <div key={i} role="group" aria-label={q.question}>
          <p>{q.question}</p>
          {q.options.map((o) => (
            <button
              key={o}
              type="button"
              className="auto-reply"
              aria-pressed={chosen[i] === o}
              disabled={busy || chosen[i] !== undefined}
              onClick={() => {
                setChosen((c) => ({ ...c, [i]: o }));
                add(`${q.question} ${o}`);
              }}
            >
              {o}
            </button>
          ))}
        </div>
      ))}
      <div className="auto-replies-end">
        <small>Said enough?</small>
        <Button type="button" disabled={busy} onClick={plan}>Show me the plan</Button>
      </div>
    </section>
  );
}

/** The plan the user approves: everything that decides the result, before anything is built. */
function Plan({ run, busy, approve }: { run: AutoRun; busy: boolean; approve: () => void }) {
  const colours = [...new Set((run.design?.match(/#[0-9a-f]{6}\b/gi) || []).map((c) => c.toLowerCase()))].slice(0, 12);
  const steps = run.steps.filter((s) => s.status === 'waiting');
  return (
    <section className="auto-plan" aria-label="The plan">
      <header>
        <h3>The plan</h3>
        <p>{run.summary}</p>
      </header>
      {Boolean(run.features?.length) && (
        <div>
          <h4>What it does</h4>
          <ul className="auto-ticks">{run.features!.map((f) => <li key={f}><Check size={14} aria-hidden="true" />{f}</li>)}</ul>
        </div>
      )}
      {run.design && (
        <div>
          <h4>Look and feel</h4>
          {colours.length > 0 && (
            <ul className="auto-colours" aria-label="Colours">
              {colours.map((c) => <li key={c} title={c}><span style={{ background: c }} />{c}</li>)}
            </ul>
          )}
          <details>
            <summary>Read the whole design</summary>
            <Suspense fallback={<p>{run.design}</p>}><Markdown content={run.design} /></Suspense>
          </details>
        </div>
      )}
      <div>
        <h4>{steps.length === 1 ? 'One step' : `${steps.length} steps`}</h4>
        <ol className="auto-plan-steps">
          {steps.map((s) => (
            <li key={s.id}>
              <details>
                <summary>{s.title}</summary>
                <p>{s.goal}</p>
                <small>Checked with: {s.checks.map((c) => (c.type === 'command' ? c.command : `${c.path} exists`)).join(', ')}</small>
              </details>
            </li>
          ))}
        </ol>
      </div>
      {Boolean(run.acceptance?.length) && (
        <details>
          <summary>What must be true at the end ({run.acceptance!.length})</summary>
          <ul>{run.acceptance!.map((a) => <li key={a}>{a}</li>)}</ul>
        </details>
      )}
      {run.assumptions.length > 0 && (
        <details open>
          <summary>Assumptions</summary>
          <ul>{run.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
        </details>
      )}
      <footer>
        <Button variant="primary" disabled={busy} onClick={approve}>Approve and build</Button>
        <small>Or say below what should change. Nothing is built before you approve.</small>
      </footer>
    </section>
  );
}

/** Everyone who has helped so far. Whoever works right now has a card of their own above. */
function Team({ view, run, openChat }: { view: AutoView; run: AutoRun; openChat: (id: string) => void }) {
  const leads = run.status === 'working' && view.live.some((l) => l.role === 'lead');
  const helped = new Map<string, { pick: AutoPick; done: number; tested: boolean; chatId: string; tokens: number }>();
  for (const s of run.steps)
    for (const a of s.attempts) {
      const key = `${a.pick.runtime}/${a.pick.model}`;
      const known = helped.get(key) || { pick: a.pick, done: 0, tested: false, chatId: a.chatId, tokens: 0 };
      helped.set(key, { ...known, chatId: a.chatId, tested: known.tested || s.kind === 'test', tokens: known.tokens + (a.used?.tokens || 0), done: known.done + (s.kind === 'build' && a.endedAt && !a.interrupted ? 1 : 0) });
    }
  return (
    <section className="auto-team" aria-label="Team">
      <h3>Team</h3>
      <article className="auto-member is-lead">
        <small>Primary agent</small>
        {run.lead ? (
          <>
            <div>
              <strong>{who(run.lead)}</strong>
              <Button onClick={() => openChat(run.lead!.chatId)}>Open</Button>
            </div>
            <p>{leads ? 'Works right now' : run.awaiting ? 'Waits for you' : 'Plans, writes the prompts and judges the results'}</p>
            <small>{run.lead.why}</small>
          </>
        ) : (
          <div><strong>{run.tried ? (view.jevKey ? 'Jev is choosing…' : 'Milo is choosing…') : 'Milo looks at the models…'}</strong></div>
        )}
      </article>
      {helped.size > 0 && (
        <ul className="auto-helpers" aria-label="Helpers so far">
          {[...helped.values()].map((h) => (
            <li key={`${h.pick.runtime}/${h.pick.model}`}>
              <button type="button" onClick={() => openChat(h.chatId)} title="Open its conversation">{who({ ...h.pick, effort: null })}</button>
              <small>{[h.done ? `${h.done} turn${h.done === 1 ? '' : 's'} of building` : '', h.tested ? 'testing' : '', h.tokens ? `${Math.round(h.tokens / 1000).toLocaleString()}k tokens` : ''].filter(Boolean).join(', ') || 'just started'}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** What the page looks like right now, on a desktop and on a phone. */
function Looks({ chatId, at, open }: { chatId: string; at: string; open: () => void }) {
  const [looks, setLooks] = useState<{ name: string; image: string }[]>([]);
  const [large, setLarge] = useState<{ name: string; image: string } | null>(null);
  useEffect(() => {
    let live = true;
    void request('auto.looks', { chatId }).then((l) => live && setLooks(l)).catch(() => {});
    return () => void (live = false);
  }, [chatId, at]);
  if (!looks.length) return null;
  return (
    <section className="auto-looks" aria-label="How it looks">
      <h3>How it looks <small>{time(at)}</small></h3>
      <div>
        {looks.map((l) => (
          <button type="button" key={l.name} className={`is-${l.name}`} onClick={() => setLarge(l)} aria-label={`Enlarge the ${l.name} picture`}>
            <img src={l.image} alt={`The page on a ${l.name}`} />
          </button>
        ))}
      </div>
      <Button onClick={open}><Globe size={14} aria-hidden="true" /> Try it in Milo’s browser</Button>
      {large && (
        <Dialog title={large.name === 'phone' ? 'On a phone' : 'On a desktop'} close={() => setLarge(null)}>
          <img className="attachment-preview" src={large.image} alt={`The page on a ${large.name}`} />
        </Dialog>
      )}
    </section>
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
        {step.commit && <small className="auto-commit"><GitCommitHorizontal size={13} aria-hidden="true" /> Saved in Git as {step.commit}</small>}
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
      <p className="auto-quiet">{view.jevKey ? 'Jev picks the primary agent and the model for each step.' : 'No Jev key is saved, so Milo picks the models with fixed rules. Add one in Settings > AI & Agents.'}</p>
    </section>
  );
}
