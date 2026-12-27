import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Circle, CircleAlert, ClipboardCheck, Gauge, GitCommitHorizontal, Globe, Layers, ListChecks, LoaderCircle, MessagesSquare, Minus, Package, Pause, Play, SlidersHorizontal, Square, Users, X, Zap } from 'lucide-react';
import { AUTO_AGENTS, AUTO_BUDGET, autoLabel, type AutoAgent, type AutoPick, type AutoPart, type AutoRun, type AutoStep, type AutoView } from '../../../shared/auto';
import type { Message } from '../../../shared/contracts';
import type { CliRoute } from '../../../shared/runtimes';
import { onPhone } from '../device';
import { request, useMilo } from '../state';
import { AttachmentTray, takesFiles } from './AttachmentTray';
import { LiveBoard, Logins, Usage } from './AutoLive';
import { partNow, partOfStep, standOf, stepsOf, timeIn, timeOn, wayOf } from '../../../shared/autoProgress';
import { plainly } from '../../../shared/doing';
import { ProjectClock } from './ProjectClock';
import { NOW, Trail, WaySoFar } from './WaySoFar';
import { PixelIcon } from '../mascot/PixelIcon';
import { useOnStage } from './AutoPopups';
import { AutoControls } from './AutoControls';
import { AutoRecap } from './AutoRecap';
import { AutoTextarea } from './AutoTextarea';
import { VoiceButton } from './VoiceButton';
import { ConversationMessage } from './ConversationMessage';
import { PROJECT_CHANGED, ProjectChip } from './ProjectPicker';
import { Button, Dialog, IconButton } from './ui';
import { PlanSkills, StepSkills } from './Skills';
import { Milo } from '../mascot/Milo';
import { readTyping, useActor, type Short } from '../mascot/reactions';
import { MiloStage, type Job } from './MiloStage';
import { AgentLogo } from './AgentLogo';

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
/** Milo's questions before a start, answered as last time. */
type Answers = { discuss: boolean; free: boolean; openCode: boolean; git: boolean; installs: boolean; findSkills: boolean; budget: number; together: number };
const USUAL: Answers = { discuss: true, free: false, openCode: true, git: true, installs: false, findSkills: true, budget: AUTO_BUDGET, together: AUTO_AGENTS };
const KEPT = 'milo-start-answers';
function kept(): Answers | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEPT) || 'null');
    return saved && typeof saved === 'object' ? { ...USUAL, ...Object.fromEntries(Object.entries(saved).filter(([k, v]) => k in USUAL && typeof v === typeof USUAL[k as keyof Answers])) } : null;
  } catch {
    return null;
  }
}
/** Building, repairing and polishing are kept apart in the list of steps. */
const GROUP: Record<AutoPart, string> = { discuss: '', plan: '', build: 'Build', repair: 'Repair', polish: 'Polish', test: 'Final test' };
/** What an agent's work is called on the stage. */
const TITLE: Record<AutoRun['phase'], string> = { discuss: 'Your project', plan: 'The plan', work: 'The project', check: 'The checks', review: 'The review', polish: 'The whole product', test: 'The final test', finish: 'The result' };

export function AutoPanel({ chatId, auto, messages, openChat, reload }: { chatId: string; auto: AutoControl; messages: Message[]; openChat: (id: string) => void; reload: () => Promise<void> }) {
  const { data } = useMilo();
  const { view } = auto;
  useOnStage(chatId);
  const run = view?.run || null;
  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const [files, setFiles] = useState<string[]>([]);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [side, setSide] = useState<'progress' | 'controls' | 'recap' | null>(null);
  const [answers, setAnswers] = useState<Answers>(() => kept() || USUAL);
  const choose = (next: Partial<Answers>) => {
    const all = { ...answers, ...next };
    setAnswers(all);
    localStorage.setItem(KEPT, JSON.stringify(all));
  };
  /** The conversation has the stage: because the user writes (`warm`), asked for it (`held`), or Milo needs an answer. */
  const [warm, setWarm] = useState(false);
  const [held, setHeld] = useState(false);
  const [room, setRoom] = useState(true);
  const [wide, setWide] = useState(true);
  const [typing, setTyping] = useState<{ n: number; what: Short }>({ n: 0, what: 'typing' });
  const back = useRef<ReturnType<typeof setTimeout>>(undefined);
  const linger = useRef(900);
  const talk = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const drafted = Boolean(text.trim()) || files.length > 0;
  const before = useRef({ text: '', files: -1 });
  const leave = (ms: number) => {
    clearTimeout(back.current);
    back.current = setTimeout(() => (talk.current?.matches(':hover') || talk.current?.contains(document.activeElement) ? leave(1500) : setWarm(false)), ms);
  };
  useEffect(() => {
    const was = before.current;
    before.current = { text, files: files.length };
    clearTimeout(back.current);
    // Files that were there when the project opened are not something the user just did.
    if ((text !== was.text && text.trim()) || (was.files >= 0 && files.length > was.files)) return setWarm(true);
    if (drafted) return;
    leave(linger.current);
    linger.current = 900;
  }, [text, files.length]);
  useEffect(() => () => clearTimeout(back.current), []);
  const needs = run?.status === 'needs-you';
  const answering = view?.answering || null;
  const talking = !room || held || needs || warm || Boolean(answering);
  // Once Milo has his answer he goes back to work, also when an unsent draft is left in the box.
  const asked = useRef(needs);
  useEffect(() => {
    // The pointer still rests on the button that was just pressed, so it does not hold the conversation open here.
    if (asked.current && !needs) {
      clearTimeout(back.current);
      back.current = setTimeout(() => setWarm(false), linger.current);
    }
    asked.current = needs;
  }, [needs]);
  // An answer stays in view long enough to read it, and as long as the pointer or the cursor is there.
  const replying = useRef(false);
  useEffect(() => {
    if (answering) setWarm(true);
    else if (replying.current) leave(12_000);
    replying.current = Boolean(answering);
  }, [Boolean(answering)]);
  const scroll = useRef<HTMLDivElement>(null);
  // What Auto wrote into the conversation shows up with the state that wrote it.
  useEffect(() => {
    if (run) void reload().catch(() => {});
  }, [run?.status, run?.phase, run?.steps.length, run?.discussion?.length, Boolean(view?.answering)]);
  useEffect(() => {
    // What the user has to read starts at the top; news from a working run only comes into view.
    const all = scroll.current?.querySelectorAll('.message');
    // A talk with the primary agent goes on at its end.
    const talked = answering || (messages.at(-1)?.role === 'assistant' && messages.at(-1)?.modelId);
    const target = run?.awaiting === 'approval' || talked ? scroll.current?.lastElementChild : all?.[all.length - 1];
    // Messages take their full height a moment after they appear.
    const t = setTimeout(() => target?.scrollIntoView({ block: talked && run?.awaiting !== 'approval' ? 'end' : run?.awaiting || run?.status === 'finished' ? 'start' : 'nearest' }), 120);
    return () => clearTimeout(t);
  }, [messages.length, run?.awaiting, run?.status, talking, Boolean(answering)]);
  // What needs reading is in the conversation.
  // Whoever stands at the end of the talk stays there when its place changes: a panel opens, the box grows.
  const started = Boolean(run);
  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    let atEnd = true;
    const note = () => {
      atEnd = el.scrollHeight - el.clientHeight - el.scrollTop < 60;
    };
    const stay = new ResizeObserver(() => {
      if (atEnd) el.scrollTop = el.scrollHeight;
    });
    note();
    el.addEventListener('scroll', note, { passive: true });
    stay.observe(el);
    return () => {
      el.removeEventListener('scroll', note);
      stay.disconnect();
    };
  }, [started]);
  useEffect(() => {
    if (run?.awaiting || run?.status === 'finished' || run?.status === 'needs-you') setSide((now) => (now === 'progress' ? null : now));
  }, [run?.awaiting, run?.status]);
  // A project that ended shows how it ended, until the user closes it or work starts again.
  const ended = Boolean(run?.recap && run.status === 'finished');
  useEffect(() => setSide((now) => (ended ? 'recap' : now === 'recap' ? null : now)), [ended]);
  // The first time the project has a page, Milo's browser shows it next to the conversation.
  const hadPage = useRef<boolean | null>(null);
  useEffect(() => {
    // A page that was there before the project started is not news.
    if (!view || !run) return void (hadPage.current = null);
    const appeared = view.page && hadPage.current === false && run?.status === 'working';
    hadPage.current = view.page;
    if (appeared && !onPhone) void request('auto.preview', { chatId }).catch(() => {});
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
  const taking = takesFiles(chatId);
  // A phone cannot reach a page that runs on the computer; it shows Milo's pictures of it.
  const openPage = () => (onPhone ? setSide('progress') : void request('auto.preview', { chatId }).catch((e: Error) => setError(e.message)));
  // Offered only where OpenCode is there to use.
  const hasOpenCode = Boolean(view?.agents.some((a) => a.runtime === 'opencode' && a.ready));
  /** From the start questions, so a project without a folder can go on right there. */
  async function chooseFolder() {
    try {
      if (!(await request('project.chooseFolder', { chatId }))) return;
      setError('');
      window.dispatchEvent(new CustomEvent(PROJECT_CHANGED, { detail: { chatId } }));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function send(answers?: Answers) {
    const value = text.trim();
    if (!value) return;
    if (!run && !answers) return setAsking(true);
    const a = answers || USUAL;
    const freeOnly = a.free && hasOpenCode;
    const sent = await act(async () => {
      if (run) return request('auto.say', { chatId, text: value, attachments: files });
      // As in Work mode, a conversation without a project takes the open folder, which the project button already names.
      await request('chat.mode', { id: chatId, mode: 'work' });
      window.dispatchEvent(new CustomEvent('milo:interface-mode', { detail: { id: chatId, mode: 'work' } }));
      window.dispatchEvent(new CustomEvent(PROJECT_CHANGED, { detail: { chatId } }));
      return request('auto.start', { chatId, statement: value, options: { installs: a.installs, findSkills: a.discuss && a.findSkills, openCode: (a.openCode || freeOnly) && hasOpenCode, discuss: a.discuss, free: freeOnly, git: a.git, budget: freeOnly ? 0 : a.budget, agents: a.together }, attachments: files });
    });
    if (!sent) return;
    setAsking(false);
    setTyping((t) => ({ n: t.n + 1, what: 'send' }));
    // The message stays in view for a moment before the work comes back.
    linger.current = 3500;
    window.dispatchEvent(new Event('milo:attachments'));
    setText((now) => (now.trim() === value ? '' : now));
  }
  if (!view) return <div className="view-loading">Opening Milo…</div>;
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
        aria-label={run ? 'Message to Milo' : 'Project statement'}
        value={text}
        onChange={(e) => {
          const now = e.target.value;
          setText(now);
          setTyping((t) => ({ n: t.n + 1, what: readTyping(text, now) }));
        }}
        placeholder={
          !run
            ? 'A term planner with my classes, deadlines and grades…'
            : run.awaiting === 'reply'
              ? 'Describe it in as much detail as you like. Add pictures, files and examples with +…'
              : run.awaiting === 'approval'
                ? 'Say what should change in the plan…'
                : active
                  ? 'Ask how it is going, or say what should change. The team keeps working…'
                  : needs
                    ? 'Answer the question, or say what should change…'
                    : 'Ask anything about the project, or say what should change…'
        }
        onKeyDown={(e) => {
          if (e.key === 'Escape' && run) {
            // Back to the work at once. The draft stays in the box.
            clearTimeout(back.current);
            setWarm(false);
            setHeld(false);
          }
        }}
      />
      <div className="composer-toolbar">
        <AttachmentTray slot={slot} chatId={chatId} onChange={setFiles} disabled={busy} />
        {!run && <ProjectChip chatId={chatId} mode="work" />}
        {run && !run.awaiting && <small className="auto-hint">{active ? 'The primary agent answers. The team keeps working.' : run.status === 'paused' ? 'The primary agent answers. Changes wait until you continue.' : needs ? 'Sending starts the work again.' : 'The primary agent answers. Work starts only when you ask for a change.'}</small>}
        <VoiceButton />
        <Button variant="primary" disabled={busy || !text.trim()}>
          {run ? 'Send' : 'Start'}
        </Button>
      </div>
    </form>
  );
  const agents = <Agents view={view} run={run} busy={busy} choose={(runtime, route) => void act(() => request('auto.account', { chatId, runtime, route }))} />;
  if (!run)
    return (
      <div className="auto-panel auto-setup" {...taking}>
        <div className="auto-setup-body">
          <SetupMilo typing={typing} />
          <h2>What are we building?</h2>
          <p>Tell me the idea. I plan it, hand the work to your agents, check it and show you the result.</p>
          {composer}
          <StartOptions a={answers} set={choose} hasOpenCode={hasOpenCode} />
          {error && !asking && <p className="inline-error" role="alert">{error}</p>}
          {agents}
        </div>
        {asking && <StartQuestions a={answers} set={choose} hasOpenCode={hasOpenCode} busy={busy} error={error} chooseFolder={() => void chooseFolder()} close={() => setAsking(false)} start={(a) => void send(a)} />}
      </div>
    );
  const stepOf = (id: string | null) => run.steps.find((s) => s.id === id);
  const jobs: Job[] =
    run.status !== 'working' ? [] : view.live.filter((l) => l.role !== 'worker' || !(stepOf(l.stepId)?.held || stepOf(l.stepId)?.mine)).map((l) => ({
      id: `${l.chatId}${l.stepId || ''}`, runtime: l.runtime, who: l.who, title: l.role === 'tryout' ? 'A small test' : stepOf(l.stepId)?.title || TITLE[run.phase], doing: l.doing || 'Thinking', role: l.role, chatId: l.chatId,
    }));
  const waits = run.steps.filter((s) => s.kind === 'build' && s.status === 'waiting').length;
  const part = partNow(run);
  const reason = part === 'repair' ? wayOf(run).at(-1)?.why : '';
  const phase = run.phase === 'work' && jobs.length ? `${jobs.length === 1 ? 'One agent' : `${jobs.length} agents`} at work${waits ? `, ${waits} piece${waits === 1 ? '' : 's'} waiting` : ''}` : run.phase === 'plan' && part === 'repair' ? 'The primary agent plans the repair' : PHASE[run.phase];
  const building = stepsOf(run).filter((s) => s.status === 'working');
  const head = (
    <div className={`auto-status is-${run.status}`} role="status">
      <div>
        <strong>{run.status === 'working' ? <><PixelIcon name={part} size={22} />{NOW[part]}</> : run.awaiting && run.status === 'needs-you' ? 'Your turn' : (run.status === 'finished' && run.recap?.title) || STATUS[run.status]}</strong>
        <Trail run={run} />
        <span title={run.status === 'working' ? undefined : run.note}>
          {run.status === 'working' ? [reason, phase].filter(Boolean).join('. ') : run.note}
          {run.status === 'waiting' && run.until && <small>{` Next try ${day(run.until)}. Keep Milo open.`}</small>}
        </span>
        <span className="auto-clock">
          {standOf(run) && <b>{standOf(run)}</b>}
          <span title={run.clock ? 'Only the time in which the team worked. Pauses and waiting do not count.' : 'Since the project started, pauses included'}>{run.clock ? 'Worked' : 'Started'} <ProjectClock time={(now) => timeIn(run, now)} runs={run.clock ? Boolean(run.clock.since) : !['finished', 'stopped'].includes(run.status)} />{!run.clock && (['finished', 'stopped'].includes(run.status) ? ' before it ended' : ' ago')}</span>
          {building.length === 1 && timeOn(building[0]) !== null && <span title={`Work on “${building[0].title}”`}>This step <ProjectClock time={(now) => timeOn(building[0], now)} runs={!building[0].clock || Boolean(building[0].clock.since)} /></span>}
        </span>
      </div>
      <div className="auto-actions">
        {run.awaiting === 'budget' && run.status === 'needs-you' && <><Button variant="primary" disabled={busy} onClick={() => void act(() => request('auto.budget', { chatId, budget: (run.options.budget || 0) + 10 }))}>Allow 10% more</Button>{hasOpenCode && <Button disabled={busy} onClick={() => void act(() => request('auto.budget', { chatId, budget: 'free' }))}>Go on with free models</Button>}</>}
        {(['paused', 'stopped'].includes(run.status) || (run.status === 'needs-you' && !run.awaiting)) && <Button variant="primary" disabled={busy} onClick={() => void act(() => request('auto.resume', { chatId }))}><Play size={15} aria-hidden="true" /> Continue</Button>}
        {run.status === 'waiting' && <Button disabled={busy} onClick={() => void act(() => request('auto.resume', { chatId }))}>Try now</Button>}
        {(onPhone ? run.looked : view.page) && <Button aria-label={onPhone ? 'How it looks' : 'Open in browser'} title={onPhone ? 'Pictures of the page' : 'Open the page in Milo’s browser'} variant={run.status === 'finished' ? 'primary' : 'secondary'} onClick={openPage}><Globe size={15} aria-hidden="true" /> {run.status === 'finished' && !onPhone ? 'Try it' : 'Look'}</Button>}
        <Button aria-pressed={side === 'controls'} title="Models, limits, and a word to each agent" onClick={() => setSide(side === 'controls' ? null : 'controls')}><SlidersHorizontal size={15} aria-hidden="true" /> Controls</Button>
        <Button aria-pressed={side === 'progress'} onClick={() => setSide(side === 'progress' ? null : 'progress')}><ListChecks size={15} aria-hidden="true" /> Progress</Button>
        {ended && <Button aria-pressed={side === 'recap'} onClick={() => setSide(side === 'recap' ? null : 'recap')}><ClipboardCheck size={15} aria-hidden="true" /> Summary</Button>}
        {room && !needs && <Button aria-pressed={held} onClick={() => { setHeld(!held); if (held) setWarm(false); }}><MessagesSquare size={15} aria-hidden="true" /> Conversation</Button>}
        {run.status === 'working' && <Button disabled={busy} onClick={() => void act(() => request('auto.pause', { chatId }))}><Pause size={15} aria-hidden="true" /> Pause</Button>}
        {['working', 'waiting', 'paused', 'needs-you'].includes(run.status) && <Button className="is-stop" disabled={busy} onClick={() => void act(() => request('auto.stop', { chatId }))}><Square size={13} aria-hidden="true" /> Stop</Button>}
      </div>
    </div>
  );
  const tryIt = (onPhone ? run.looked : view.page) && <Button variant="primary" onClick={openPage}><Globe size={15} aria-hidden="true" /> {onPhone ? 'See how it looks' : 'Try it now'}</Button>;
  return (
    <div className="auto-panel milo-mode" {...taking}>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <Logins chatId={chatId} run={run} act={act} />
      {!(wide && room) && <LiveBoard chatId={chatId} view={view} run={run} act={act} openChat={openChat} />}
      <div className={`auto-body${side ? ' shows-progress' : ''}`}>
        <div className={`milo-main${wide && room ? ' is-wide' : ''}`}>
          <MiloStage run={run} view={view} jobs={jobs} talking={talking} typing={typing} busy={busy} composer={box} onRoom={(enough, wide) => { setRoom(enough); setWide(wide); }} team={<LiveBoard chatId={chatId} view={view} run={run} act={act} openChat={openChat} />} open={openChat} head={head} ready={tryIt || <Button variant="primary" onClick={() => setHeld(true)}>How to try it</Button>}>
            <div className="auto-talk" ref={talk} inert={!talking}>
              <div className="message-scroll" ref={scroll}>
                {messages.map((m) => <ConversationMessage key={m.id} message={m} />)}
                {answering && (
                  <p className="auto-answering" role="status">
                    <LoaderCircle className="spin" size={15} aria-hidden="true" /> {answering.who} answers you. <span>{plainly(answering.doing).words}</span>
                  </p>
                )}
                {run.status === 'finished' && !answering && tryIt && <p className="auto-try">{tryIt}</p>}
                {run.awaiting === 'reply' && run.status === 'needs-you' && (
                  <Replies key={run.discussion?.length} run={run} busy={busy} plan={() => void act(() => request('auto.next', { chatId }))} add={(answer) => setText((t) => (t.trim() ? `${t.trimEnd()}\n\n${answer}` : answer))} />
                )}
                {run.awaiting === 'approval' && run.status === 'needs-you' && <Plan run={run} busy={busy} approve={() => void act(() => request('auto.next', { chatId }))} skills={<PlanSkills run={run} chatId={chatId} busy={busy} act={act} />} />}
              </div>
            </div>
          </MiloStage>
          <div className="composer-area" ref={box}>{composer}</div>
        </div>
        {side === 'recap' && run.recap && (
          <aside className="auto-side" aria-label="Summary">
            <header><h2>{run.recap.title}</h2><IconButton label="Close summary" onClick={() => setSide(null)}><X size={18} aria-hidden="true" /></IconButton></header>
            <AutoRecap key={run.recap.full} recap={run.recap} tryIt={tryIt} busy={busy} say={(text) => act(() => request('auto.say', { chatId, text }))} />
          </aside>
        )}
        {side === 'controls' && (
          <aside className="auto-side" aria-label="Controls">
            <header><h2>Controls</h2><IconButton label="Close controls" onClick={() => setSide(null)}><X size={18} aria-hidden="true" /></IconButton></header>
            <AutoControls chatId={chatId} view={view} run={run} busy={busy} act={act} openChat={openChat} hasOpenCode={hasOpenCode} />
            {agents}
          </aside>
        )}
        {side === 'progress' && <aside className="auto-side" aria-label="Progress">
          <header><h2>Progress</h2><IconButton label="Close progress" onClick={() => setSide(null)}><X size={18} aria-hidden="true" /></IconButton></header>
          <Team view={view} run={run} openChat={openChat} />
          <Usage chatId={chatId} run={run} act={act} />
          {run.looked && <Looks chatId={chatId} at={run.looked} open={openPage} />}
          <WaySoFar run={run} />
          {run.approved !== undefined || !run.options.discuss || run.steps.length > 0 ? (
            <section className="auto-progress">
              <h3>Steps</h3>
              {run.steps.length ? (
                <ol className="auto-steps">
                  {run.steps.filter((s) => s.status !== 'replaced' || s.attempts.length).map((s, i, all) => <Step key={s.id} step={s} group={i && partOfStep(run, all[i - 1]) === partOfStep(run, s) ? '' : GROUP[partOfStep(run, s)]} skills={<StepSkills run={run} ids={s.skills} />} current={s.status === 'working' && run.status === 'working'} openChat={openChat} />)}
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
        </aside>}
      </div>
    </div>
  );
}

/** Milo above the box where a project starts. He watches you write. */
function SetupMilo({ typing }: { typing: { n: number; what: Short } }) {
  const [act, react] = useActor('idle');
  useEffect(() => {
    const t = setTimeout(() => react('hello'), 500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (typing.n) react(typing.what);
  }, [typing.n]);
  return <Milo size={7} {...act} />;
}

/** The same choices as in Milo's questions, always in sight: each says what it is set to, and opens to change it. */
function StartOptions({ a, set, hasOpenCode }: { a: Answers; set: (next: Partial<Answers>) => void; hasOpenCode: boolean }) {
  const free = a.free && hasOpenCode;
  const option = ({ icon, label, value, choices, pick }: { icon: React.ReactNode; label: string; value: string; choices: [string, string][]; pick: (v: string) => void }) => (
    <label className="start-option" title={label}>
      {icon}
      <select aria-label={label} value={value} onChange={(e) => pick(e.target.value)}>
        {choices.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    </label>
  );
  return (
    <div className="start-options" role="group" aria-label="How Milo works on it">
      {option({ icon: a.discuss ? <MessagesSquare size={15} aria-hidden="true" /> : <Zap size={15} aria-hidden="true" />, label: 'How Milo starts', value: a.discuss ? 'discuss' : 'quick', choices: [['discuss', 'Discuss first'], ['quick', 'Quick start']], pick: (v) => set({ discuss: v === 'discuss' }) })}
      {a.discuss && option({ icon: <BookOpen size={15} aria-hidden="true" />, label: 'Look online for skills that fit', value: a.findSkills ? 'on' : 'off', choices: [['on', 'Finds skills online'], ['off', 'Only your skills']], pick: (v) => set({ findSkills: v === 'on' }) })}
      {hasOpenCode && option({ icon: <Users size={15} aria-hidden="true" />, label: 'Who may help', value: free ? 'free' : a.openCode ? 'all' : 'plans', choices: [['all', 'All agents'], ['plans', 'Without OpenCode'], ['free', 'Free models only']], pick: (v) => set({ free: v === 'free', openCode: v !== 'plans' }) })}
      {!free && option({ icon: <Gauge size={15} aria-hidden="true" />, label: 'Plan this project may use, of each service', value: String(a.budget), choices: [...[5, 10, 15, 25, 40, 60].map((n): [string, string] => [String(n), `${n}% of a week`]), ['0', 'No limit']], pick: (v) => set({ budget: Number(v) }) })}
      {option({ icon: <Layers size={15} aria-hidden="true" />, label: 'Agents at the same time', value: String(a.together), choices: [1, 2, 3, 4].map((n): [string, string] => [String(n), n === 1 ? 'One at a time' : `Up to ${n} at once`]), pick: (v) => set({ together: Number(v) }) })}
      {option({ icon: <GitCommitHorizontal size={15} aria-hidden="true" />, label: 'Save each step in Git', value: a.git ? 'on' : 'off', choices: [['on', 'Saves steps in Git'], ['off', 'No Git steps']], pick: (v) => set({ git: v === 'on' }) })}
      {!onPhone && option({ icon: <Package size={15} aria-hidden="true" />, label: 'Agents may install npm packages', value: a.installs ? 'on' : 'off', choices: [['off', 'No installs'], ['on', 'May install packages']], pick: (v) => set({ installs: v === 'on' }) })}
    </div>
  );
}

/** What Milo asks before he starts: one thing at a time, answered as last time. */
function StartQuestions({ a, set, hasOpenCode, busy, error, chooseFolder, close, start }: { a: Answers; set: (next: Partial<Answers>) => void; hasOpenCode: boolean; busy: boolean; error: string; chooseFolder: () => void; close: () => void; start: (answers: Answers) => void }) {
  const [usual] = useState(kept);
  const [page, setPage] = useState(0);
  const free = a.free && hasOpenCode;
  const go = (answers: Answers) => {
    set(answers);
    start(answers);
  };
  const pages = [
    {
      title: 'Shall we talk it through first?',
      body: (
        <fieldset className="auto-modes">
          <legend className="sr-only">How Milo starts</legend>
          <ModeCard icon={<MessagesSquare size={20} aria-hidden="true" />} title="Discuss first" checked={a.discuss} choose={() => set({ discuss: true })}>We settle the plan together. Nothing is built before you say yes.</ModeCard>
          <ModeCard icon={<Zap size={20} aria-hidden="true" />} title="Quick" checked={!a.discuss} choose={() => set({ discuss: false })}>I decide the details and show you a first version.</ModeCard>
        </fieldset>
      ),
    },
    {
      title: 'Who may help?',
      body: (
        <div className="start-rows">
          {hasOpenCode && <Switch checked={free} set={(on) => set({ free: on })} title="Use free models only">No Codex or Claude plan is used. It takes longer, and results vary more.</Switch>}
          {hasOpenCode && !free && <Switch checked={a.openCode} set={(on) => set({ openCode: on })} title="OpenCode’s free models may help">Your prompts and code then also go to the providers you connected there.</Switch>}
          {!free && (
            <label className="start-row">
              <span>Plan this project may use<small>Of each service. I ask before I go over.</small></span>
              <select value={a.budget} onChange={(e) => set({ budget: Number(e.target.value) })}>
                {[5, 10, 15, 25, 40, 60].map((n) => <option key={n} value={n}>{n}% of a week</option>)}
                <option value={0}>No limit</option>
              </select>
            </label>
          )}
          <label className="start-row">
            <span>Agents at the same time<small>{a.together > 1 && !a.git ? 'More than one needs “Save each step in Git”.' : 'Only on parts that do not depend on each other.'}</small></span>
            <select value={a.together} onChange={(e) => set({ together: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n === 1 ? 'One' : `Up to ${n}`}</option>)}
            </select>
          </label>
        </div>
      ),
    },
    {
      title: 'What may they do?',
      body: (
        <div className="start-rows">
          <Switch checked={a.git} set={(on) => set({ git: on })} title="Save each step in Git">On this computer only. Nothing is ever pushed.</Switch>
          {!onPhone && <Switch checked={a.installs} set={(on) => set({ installs: on })} title="Agents may install npm packages">Packages run code from the internet on this computer.</Switch>}
          {a.discuss && <Switch checked={a.findSkills} set={(on) => set({ findSkills: on })} title="Look online for skills that fit">I search with a few general words and show you what I found in the plan. Agents get it only after your yes.</Switch>}
          <p className="auto-quiet">Agents stay inside the project folder. They never delete files, push to Git or use paid extras.</p>
        </div>
      ),
    },
  ];
  const last = page === pages.length - 1;
  return (
    <Dialog title={pages[page].title} close={close}>
      <div className="start-questions">
        <Milo size={3} move="talk" />
        <div key={page} className="start-page">{pages[page].body}</div>
        {error && <p className="inline-error" role="alert">{error}</p>}
        {error.startsWith('Choose a project folder') && !onPhone && <Button type="button" onClick={chooseFolder}>Choose a folder</Button>}
        <footer>
          <span className="pips" role="img" aria-label={`Question ${page + 1} of ${pages.length}`}>{pages.map((p, i) => <i key={p.title} className={i === page ? 'is-on' : ''} />)}</span>
          {page > 0 ? <Button type="button" onClick={() => setPage(page - 1)}>Back</Button> : <Button type="button" disabled={busy} onClick={() => go(a)}>{usual ? 'Use my usual answers' : 'Decide for me'}</Button>}
          <Button type="button" variant="primary" disabled={busy} onClick={() => (last ? go(a) : setPage(page + 1))}>{last ? (a.discuss ? 'Start the talk' : 'Build it') : 'Next'}</Button>
        </footer>
      </div>
    </Dialog>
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
function Plan({ run, busy, approve, skills }: { run: AutoRun; busy: boolean; approve: () => void; skills: React.ReactNode }) {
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
      {skills}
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
      {!onPhone && <Button onClick={open}><Globe size={14} aria-hidden="true" /> Try it in Milo’s browser</Button>}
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

function Step({ step, group, skills, current, openChat }: { step: AutoStep; /** The first of its kind names what follows. */ group: string; skills: React.ReactNode; current: boolean; openChat: (id: string) => void }) {
  const Icon = ICON[step.status];
  return (
    <>
      {group && <li className="auto-group">{group}</li>}
    <li className={`auto-step is-${step.status}${current ? ' is-current' : ''}`}>
      <Icon size={15} aria-label={WORD[step.status]} />
      <details open={current || step.status === 'failed' || undefined}>
        <summary>{step.title}</summary>
        {skills}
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
    </>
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
            <AgentLogo runtime={a.runtime} size={30} />
            <strong>{autoLabel[a.runtime]}</strong>
            <span>{a.until ? `Limit reached until ${day(a.until)}` : a.reason || [accounts.length > 1 ? `${accounts.length} accounts` : 'Ready', used.length ? `${Math.round(Math.max(...used))}% used` : '', a.runtime === 'opencode' ? 'free models only' : ''].filter(Boolean).join(' · ')}</span>
            {run && accounts.length > 1 && !onPhone && (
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
      <p className="auto-quiet auto-jev">{view.jevKey ? 'Jev picks the primary agent and the model for each step.' : 'No Jev key is saved, so Milo picks the models with fixed rules. Add one in Settings > AI & Agents.'}</p>
    </section>
  );
}
