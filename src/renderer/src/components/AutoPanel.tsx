import { withoutSent } from '../../../shared/sentText';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, BookOpen, Check, Circle, CircleAlert, ClipboardCheck, Gauge, GitCommitHorizontal, Globe, Layers, ListChecks, LoaderCircle, MessagesSquare, Minus, Package, Pause, Play, SlidersHorizontal, Square, Users, X, Zap } from 'lucide-react';
import { autoLabel, teamOf, type AutoAgent, type AutoPick, type AutoPart, type AutoRun, type AutoStep, type AutoTeam, type AutoView } from '../../../shared/auto';
import type { Picker } from '../../../shared/jev';
import { PRIVACY } from '../../../shared/workModels';
import type { Message } from '../../../shared/contracts';
import type { CliRoute } from '../../../shared/runtimes';
import { onPhone } from '../device';
import { forProject, takenByProject } from '../askStart';
import { request, useMilo } from '../state';
import { AttachmentTray, takesFiles } from './AttachmentTray';
import { LiveBoard, Logins, Usage } from './AutoLive';
import { PlanPlugins, PluginAsks, StepPlugins } from './MiloPlugins';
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
import { ConversationMessages } from './ConversationMessage';
import { PROJECT_CHANGED, ProjectChip } from './ProjectPicker';
import { ChooseWay, PickerChoice, SetupDialog, SHARE, SetupMilo, keepAnswers, keptAnswers, useSetUp, wayName, type Answers } from './MiloSetup';
import { Button, Dialog, IconButton } from './ui';
import { FreshSkills, PlanSkills, RunSkills, StepSkills } from './Skills';
import { Milo } from '../mascot/Milo';
import { readTyping, type Short } from '../mascot/reactions';
import { MiloStage, type Job } from './MiloStage';
import { AgentLogo } from './AgentLogo';
import { LiveTaskList } from './AgentEventView';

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
/** Building, repairing and polishing are kept apart in the list of steps. */
const GROUP: Record<AutoPart, string> = { discuss: '', plan: '', build: 'Build', repair: 'Repair', polish: 'Polish', test: 'Final test' };
/** What an agent's work is called on the stage. */
const TITLE: Record<AutoRun['phase'], string> = { discuss: 'Your project', plan: 'The plan', work: 'The project', check: 'The checks', review: 'The review', polish: 'The whole product', test: 'The final test', finish: 'The result' };

export function AutoPanel({ chatId, auto, messages, openChat, reload }: { chatId: string; auto: AutoControl; messages: Message[]; openChat: (id: string) => void; reload: () => Promise<void> }) {
  const { data } = useMilo();
  const { view } = auto;
  useOnStage(chatId);
  const run = view?.run || null;
  const [text, setText] = useState(() => forProject(chatId));
  useEffect(takenByProject, []);
  /** The popup that sets the project up; the message box opens after it. */
  const [asking, setAsking] = useState(false);
  const [setUp, setSetUp] = useSetUp(chatId);
  const [files, setFiles] = useState<string[]>([]);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [side, setSide] = useState<'progress' | 'controls' | 'recap' | 'team' | null>(null);
  // Escape closes the panel beside the work, unless something lies over it.
  useEffect(() => {
    if (!side) return;
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open], .anchored-popover, .dropdown-menu, .choice-menu')) return;
      setSide(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [Boolean(side)]);
  useEffect(() => {
    if (!onPhone || !side) return;
    const close = () => setSide(null);
    window.addEventListener('milo:close-project-panel', close);
    return () => window.removeEventListener('milo:close-project-panel', close);
  }, [side]);
  const [answers, setAnswers] = useState<Answers>(keptAnswers);
  const choose = (next: Partial<Answers>) => {
    const all = { ...answers, ...next };
    setAnswers(all);
    keepAnswers(all);
  };
  /** Who picks the agents of the next project here; null: as in Settings. */
  const [chosenPicker, setChosenPicker] = useState<Picker | null>(null);
  // What was chosen for this folder last time; a new one starts private.
  const folderChoices = run ? '' : JSON.stringify(view?.choices ?? null);
  useEffect(() => {
    if (!folderChoices) return;
    const kept = JSON.parse(folderChoices) as AutoView['choices'];
    setChosenPicker(kept?.picker ?? null);
    setAnswers((a) => ({ ...a, share: kept?.share ?? false, ...(kept ? { free: kept.team === 'free', openCode: kept.team !== 'paid' } : {}) }));
  }, [folderChoices]);
  /** The conversation has the stage: because the user writes (`warm`), asked for it (`held`), or Milo needs an answer. */
  const [warm, setWarm] = useState(false);
  const [held, setHeld] = useState(false);
  const [room, setRoom] = useState(true);
  const [wide, setWide] = useState(true);
  /** Too low for the buttons at the edge: they lie in a row below the card. */
  const [tight, setTight] = useState(false);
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
  /** The talk with Milo comes before all work: it has the stage until the user said yes to the plan. */
  const early = Boolean(run?.options.discuss && !run.approved && ['working', 'waiting', 'needs-you'].includes(run.status));
  const talking = onPhone || !room || held || needs || warm || early || Boolean(answering);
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
  // A phone may be newer than the Milo on the computer.
  const knowsChoices = view?.choices !== undefined;
  const ownPicker: Picker = view?.jevKey ? chosenPicker ?? view.picker : 'milo';
  const hasOpenCode = Boolean(view?.agents.some((a) => a.runtime === 'opencode' && a.ready));
  async function send() {
    const value = text.trim();
    if (!value) return;
    const a = answers;
    const freeOnly = a.free && hasOpenCode;
    const sent = await act(async () => {
      if (run) return request('auto.say', { chatId, text: value, attachments: files });
      // As in Work mode, a conversation without a project takes the open folder, which the project button already names.
      await request('chat.mode', { id: chatId, mode: 'work' });
      window.dispatchEvent(new CustomEvent('milo:interface-mode', { detail: { id: chatId, mode: 'work' } }));
      window.dispatchEvent(new CustomEvent(PROJECT_CHANGED, { detail: { chatId } }));
      return request('auto.start', { chatId, statement: value, options: { installs: a.installs, findSkills: a.discuss && a.findSkills, openCode: (a.openCode || freeOnly) && hasOpenCode, discuss: a.discuss, free: freeOnly, git: a.git, ...(a.git && a.github !== 'off' ? { github: a.github } : {}), budget: freeOnly ? 0 : a.budget, agents: a.together, ...(knowsChoices ? { share: a.share && (a.openCode || freeOnly), picker: ownPicker } : {}) }, attachments: files });
    });
    if (!sent) return;
    setTyping((t) => ({ n: t.n + 1, what: 'send' }));
    // The message stays in view for a moment before the work comes back.
    linger.current = 3500;
    window.dispatchEvent(new Event('milo:attachments'));
    setText(withoutSent(value));
  }
  if (!view) return <div className="view-loading">Opening Milo…</div>;
  const active = run && ['working', 'waiting'].includes(run.status);
  const way = wayName(run ? run.options.discuss : answers.discuss);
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
                : active && early
                  ? 'Add anything that comes to mind…'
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
        <ProjectChip chatId={chatId} mode="work" locked={run ? 'This project stays in its folder. Start a new conversation for another project.' : undefined} />
        {run ? (
          <span className="way-chip" title={way.about}><way.icon size={13} aria-hidden="true" /> {way.name}</span>
        ) : (
          <button type="button" className="way-chip" title="Change how Milo starts" onClick={() => setSetUp(false)}><way.icon size={13} aria-hidden="true" /> {way.name}</button>
        )}
        {!run && <IconButton label="Project settings" onClick={() => setAsking(true)}><SlidersHorizontal size={16} aria-hidden="true" /></IconButton>}
        {run && !run.awaiting && <small className="auto-hint">{active && early ? 'Milo hears it with his next answer.' : active ? 'The primary agent answers. The team keeps working.' : run.status === 'paused' ? 'The primary agent answers. Changes wait until you continue.' : needs ? 'Sending starts the work again.' : 'The primary agent answers. Work starts only when you ask for a change.'}</small>}
        <div className="composer-end">
          <VoiceButton />
          {run ? (
            <Button variant="primary" className="composer-action" title="Send" disabled={busy || !text.trim()}>
              <ArrowUp size={19} strokeWidth={2.4} aria-hidden="true" />
              <span>Send</span>
            </Button>
          ) : (
            <Button variant="primary" disabled={busy || !text.trim()}>Start</Button>
          )}
        </div>
      </div>
    </form>
  );
  const picker = <PickerChoice view={run || !knowsChoices ? view : { ...view, picker: ownPicker }} busy={busy} choose={(who) => (run || !knowsChoices ? void act(() => request('auto.picker', { chatId, picker: who })) : setChosenPicker(who))} />;
  const agents = <Agents view={view} run={run} busy={busy} choose={(runtime, route) => void act(() => request('auto.account', { chatId, runtime, route }))} />;
  if (!run)
    return (
      <div className="auto-panel auto-setup" {...taking}>
        <div className="auto-setup-body">
          <SetupMilo typing={typing} />
          <h2>{setUp ? 'What are we building?' : 'How shall we start?'}</h2>
          <p>{setUp ? (answers.discuss ? 'Tell me your idea in your own words. I ask what I need to know, and we shape it together.' : 'Tell me the idea. I plan it, hand the work to your agents, check it and show you the result.') : 'Choose first. Then you tell me about your project.'}</p>
          {setUp ? composer : <ChooseWay choose={(discuss) => { choose({ discuss }); setAsking(true); }} />}
          {error && <p className="inline-error" role="alert">{error}</p>}
        </div>
        {asking && <SetupDialog chatId={chatId} a={answers} set={choose} hasOpenCode={hasOpenCode} picker={picker} shares={knowsChoices} close={() => setAsking(false)} done={() => { setAsking(false); setSetUp(true); }} />}
      </div>
    );
  const stepOf = (id: string | null) => run.steps.find((s) => s.id === id);
  const jobs: Job[] =
    run.status !== 'working' || early ? [] : view.live.filter((l) => l.role !== 'worker' || !(stepOf(l.stepId)?.held || stepOf(l.stepId)?.mine)).map((l) => ({
      id: `${l.chatId}${l.stepId || ''}`, runtime: l.runtime, who: l.who, title: l.role === 'tryout' ? 'A small test' : l.role === 'reader' ? 'Reads a skill' : stepOf(l.stepId)?.title || TITLE[run.phase], doing: l.doing || 'Thinking', role: l.role === 'reader' ? 'tester' : l.role, chatId: l.chatId,
    }));
  const waits = run.steps.filter((s) => s.kind === 'build' && s.status === 'waiting').length;
  const part = partNow(run);
  const reason = part === 'repair' ? wayOf(run).at(-1)?.why : '';
  const phase = run.phase === 'work' && jobs.length ? `${jobs.length === 1 ? 'One agent' : `${jobs.length} agents`} at work${waits ? `, ${waits} piece${waits === 1 ? '' : 's'} waiting` : ''}` : ['discuss', 'plan'].includes(run.phase) && !run.lead ? (run.options.free ? 'Milo tries out free models and chooses who leads. The first time this takes some minutes' : 'Milo chooses who leads') : run.phase === 'plan' && part === 'repair' ? 'The primary agent plans the repair' : PHASE[run.phase];
  const building = stepsOf(run).filter((s) => s.status === 'working');
  /** A button with its name: at the edge of the scene the name appears when it is pointed at. */
  const named = (name: string, icon: ReactNode, does: () => void, more: { on?: boolean; label?: string; about?: string; className?: string; primary?: boolean; busy?: boolean } = {}) => (
    <Button key={name} aria-label={more.label} aria-pressed={more.on} className={more.className} variant={more.primary ? 'primary' : 'secondary'} disabled={more.busy} title={onPhone ? more.about : tight ? more.about || name : undefined} onClick={does}>{icon} <span>{name}</span></Button>
  );
  const panel = (name: string, which: NonNullable<typeof side>, icon: ReactNode, about?: string) => named(name, icon, () => setSide(side === which ? null : which), { on: side === which, about });
  const looks = (onPhone ? run.looked : view.page) && named(run.status === 'finished' && !onPhone ? 'Try it' : 'Look', <Globe size={15} aria-hidden="true" />, openPage, { label: onPhone ? 'How it looks' : 'Open in browser', about: onPhone ? 'Pictures of the page' : 'Open the page in Milo’s browser', primary: run.status === 'finished' });
  const stays = (
    <>
      {onPhone && <Button aria-label="Team" aria-pressed={side === 'team'} onClick={() => setSide('team')}><Users size={15} aria-hidden="true" /> Team{view.live.length > 0 && ` · ${view.live.length}`}</Button>}
      {panel('Controls', 'controls', <SlidersHorizontal size={15} aria-hidden="true" />, 'Models, limits, and a word to each agent')}
      {panel('Progress', 'progress', <ListChecks size={15} aria-hidden="true" />)}
      {ended && panel('Summary', 'recap', <ClipboardCheck size={15} aria-hidden="true" />)}
      {!onPhone && room && !needs && !early && named('Conversation', <MessagesSquare size={15} aria-hidden="true" />, () => { setHeld(!held); if (held) setWarm(false); }, { on: held })}
    </>
  );
  const ends = (
    <>
      {run.status === 'working' && named('Pause', <Pause size={15} aria-hidden="true" />, () => void act(() => request('auto.pause', { chatId })), { busy })}
      {['working', 'waiting', 'paused', 'needs-you'].includes(run.status) && named('Stop', <Square size={13} aria-hidden="true" />, () => void act(() => request('auto.stop', { chatId })), { busy, className: 'is-stop' })}
    </>
  );
  /** What is always there stands at the left edge, out of the way of the project. */
  const rail = onPhone ? null : <div className="milo-rail" role="group" aria-label="Project actions"><div>{looks}{stays}</div><div>{ends}</div></div>;
  const head = (
    <div className={`auto-status is-${run.status}`} role="status">
      <div className="status-card">
        <p className="status-top">
          <strong>{run.status === 'working' ? <><PixelIcon name={part} size={18} />{NOW[part]}</> : run.awaiting && run.status === 'needs-you' ? 'Your turn' : (run.status === 'finished' && run.recap?.title) || STATUS[run.status]}</strong>
          <span className="auto-clock" title={run.clock ? 'Only the time in which the team worked. Pauses and waiting do not count.' : 'Since the project started, pauses included'}>
            {!run.clock && 'Started '}<ProjectClock time={(now) => timeIn(run, now)} runs={run.clock ? Boolean(run.clock.since) : !['finished', 'stopped'].includes(run.status)} />{!run.clock && (['finished', 'stopped'].includes(run.status) ? ' before it ended' : ' ago')}
          </span>
        </p>
        <Trail run={run} />
        <p className="status-note" title={run.status === 'working' ? undefined : run.note}>
          {run.status === 'working' ? [standOf(run), reason, early ? 'Nothing is built before you say yes' : phase].filter(Boolean).join('. ') : run.note}
          {run.status === 'waiting' && run.until && <small>{` Next try ${day(run.until)}. Keep Milo open.`}</small>}
          {building.length === 1 && timeOn(building[0]) !== null && <small title={`Work on “${building[0].title}”`}> This step: <ProjectClock time={(now) => timeOn(building[0], now)} runs={!building[0].clock || Boolean(building[0].clock.since)} /></small>}
        </p>
        {(['paused', 'stopped'].includes(run.status) || (run.status === 'needs-you' && !run.awaiting)) && <Button variant="primary" disabled={busy} onClick={() => void act(() => request('auto.resume', { chatId }))}><Play size={15} aria-hidden="true" /> Continue</Button>}
      </div>
      <div className="auto-actions" role="group" aria-label={onPhone ? 'Project actions' : 'What now'}>
        {run.awaiting === 'budget' && run.status === 'needs-you' && <><Button variant="primary" disabled={busy} onClick={() => void act(() => request('auto.budget', { chatId, budget: (run.options.budget || 0) + 10 }))}>Allow 10% more</Button>{hasOpenCode && <Button disabled={busy} onClick={() => void act(() => request('auto.budget', { chatId, budget: 'free' }))}>Go on with free models</Button>}</>}
        {run.status === 'waiting' && <Button disabled={busy} onClick={() => void act(() => request('auto.resume', { chatId }))}>Try now</Button>}
        {knowsChoices && <GoOn run={run} hasOpenCode={hasOpenCode} busy={busy} choose={(change) => void act(() => request('auto.choices', { chatId, ...change }))} />}
        {onPhone && <>{looks}{stays}{ends}</>}
      </div>
    </div>
  );
  const tryIt = (onPhone ? run.looked : view.page) && <Button variant="primary" onClick={openPage}><Globe size={15} aria-hidden="true" /> {onPhone ? 'See how it looks' : 'Try it now'}</Button>;
  return (
    <div className="auto-panel milo-mode" {...taking}>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <Logins chatId={chatId} run={run} act={act} />
      <PluginAsks chatId={chatId} run={run} busy={busy} act={act} />
      <FreshSkills chatId={chatId} run={run} busy={busy} act={act} />
      {!onPhone && !early && !(wide && room) && <LiveBoard chatId={chatId} view={view} run={run} act={act} openChat={openChat} />}
      <div className={`auto-body${side ? ' shows-progress' : ''}`}>
        <div inert={onPhone && Boolean(side)} className={`milo-main${wide && room ? ' is-wide' : ''}`}>
          <MiloStage panelOpen={Boolean(side)} run={run} view={view} jobs={jobs} talking={talking} typing={typing} busy={busy} composer={box} onRoom={(enough, wide, tight) => { setRoom(enough); setWide(wide); setTight(tight); }} rail={rail} team={!early && <LiveBoard chatId={chatId} view={view} run={run} act={act} openChat={openChat} />} open={openChat} head={head} ready={tryIt || <Button variant="primary" onClick={() => setHeld(true)}>How to try it</Button>}>
            <div className="auto-talk" ref={talk} inert={!talking}>
              <div className="message-scroll" ref={scroll}>
                <ConversationMessages messages={messages} />
                {early && active && <Thinking run={run} view={view} />}
                {answering && (
                  <p className="auto-answering" role="status">
                    <LoaderCircle className="spin" size={15} aria-hidden="true" /> {answering.who} answers you. <span>{plainly(answering.doing).words}</span>
                  </p>
                )}
                {run.status === 'finished' && !answering && tryIt && <p className="auto-try">{tryIt}</p>}
                {run.awaiting === 'reply' && run.status === 'needs-you' && (
                  <Replies key={run.discussion?.length} run={run} busy={busy} plan={() => void act(() => request('auto.next', { chatId }))} add={(answer) => setText((t) => (t.trim() ? `${t.trimEnd()}\n\n${answer}` : answer))} />
                )}
                {run.awaiting === 'approval' && run.status === 'needs-you' && <Plan run={run} busy={busy} approve={() => void act(() => request('auto.next', { chatId }))} skills={<><PlanSkills run={run} chatId={chatId} busy={busy} act={act} /><PlanPlugins run={run} chatId={chatId} busy={busy} act={act} /></>} />}
              </div>
            </div>
          </MiloStage>
          <div className="composer-area" ref={box}>{composer}</div>
        </div>
        {side === 'team' && (
          <aside className="auto-side" aria-label="Team">
            <header><h2>Team</h2><IconButton label="Close team" onClick={() => setSide(null)}><X size={18} aria-hidden="true" /></IconButton></header>
            <LiveBoard chatId={chatId} view={view} run={run} act={act} openChat={openChat} />
            <Team view={view} run={run} openChat={openChat} />
          </aside>
        )}
        {side === 'recap' && run.recap && (
          <aside className="auto-side" aria-label="Summary">
            <header><h2>{run.recap.title}</h2><IconButton label="Close summary" onClick={() => setSide(null)}><X size={18} aria-hidden="true" /></IconButton></header>
            <AutoRecap key={run.recap.full} chatId={chatId} recap={run.recap} tryIt={tryIt} busy={busy} say={(text) => act(() => request('auto.say', { chatId, text }))} />
          </aside>
        )}
        {side === 'controls' && (
          <aside className="auto-side" aria-label="Controls">
            <header><h2>Controls</h2><IconButton label="Close controls" onClick={() => setSide(null)}><X size={18} aria-hidden="true" /></IconButton></header>
            <AutoControls chatId={chatId} view={view} run={run} busy={busy} act={act} openChat={openChat} hasOpenCode={hasOpenCode} picker={picker} />
            {agents}
          </aside>
        )}
        {side === 'progress' && <aside className="auto-side" aria-label="Progress">
          <header><h2>Progress</h2><IconButton label="Close progress" onClick={() => setSide(null)}><X size={18} aria-hidden="true" /></IconButton></header>
          {!onPhone && <Team view={view} run={run} openChat={openChat} />}
          <Usage chatId={chatId} run={run} act={act} />
          {run.looked && <Looks chatId={chatId} at={run.looked} open={openPage} />}
          <WaySoFar run={run} />
          {run.approved !== undefined || !run.options.discuss || run.steps.length > 0 ? (
            <section className="auto-progress">
              <RunSkills run={run} chatId={chatId} />
              <h3>Steps</h3>
              {run.steps.length ? (
                <ol className="auto-steps">
                  {run.steps.filter((s) => s.status !== 'replaced' || s.attempts.length).map((s, i, all) => {
                    const worker = s.status === 'working' && run.status === 'working' ? view.live.find((l) => l.role === 'worker' && l.stepId === s.id) : undefined;
                    return <Step key={s.id} step={s} live={worker} group={i && partOfStep(run, all[i - 1]) === partOfStep(run, s) ? '' : GROUP[partOfStep(run, s)]} skills={<><StepSkills run={run} ids={s.skills} /><StepPlugins run={run} ids={s.plugins} /></>} current={s.status === 'working' && run.status === 'working'} openChat={openChat} />;
                  })}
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

/** Milo speaks at once, while the primary agent still thinks: what happens now, and what does not. */
function Thinking({ run, view }: { run: AutoRun; view: AutoView }) {
  const lead = view.live.find((l) => l.role === 'lead');
  const first = !run.discussion?.some((t) => t.by === 'lead');
  return (
    <div className="auto-thinking" role="status">
      <Milo size={2} move="think" />
      <p>
        {run.phase !== 'discuss' ? 'I’m writing the plan for you to read. Nothing is built yet.' : first ? 'Let me think this through. I’ll tell you how I understand it and ask you a few questions. Nothing is built before you say yes.' : 'Let me think about that.'}
        <small>{lead ? <>{lead.who} is thinking with me, <ProjectClock time={(now) => now - Date.parse(lead.startedAt)} runs /></> : run.options.free ? 'Looking for a free model that answers. The first time takes a few minutes.' : 'Choosing who thinks with me'}</small>
      </p>
    </div>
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
          {Boolean(run.directions?.length) && <ul className="auto-directions" aria-label="Looks that were weighed">{run.directions!.map((d) => <li key={d.name} className={d.taken ? 'is-taken' : ''}><strong>{d.name}{d.taken && <small> Taken</small>}</strong><span>{d.idea}</span></li>)}<li><small>Rather another one? Write its name.</small></li></ul>}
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
          <div><strong>{run.tried ? (view.picker === 'jev' ? 'Jev is choosing…' : 'Milo is choosing…') : 'Milo looks at the models…'}</strong></div>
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

function Step({ step, live, group, skills, current, openChat }: { step: AutoStep; live?: AutoView['live'][number]; /** The first of its kind names what follows. */ group: string; skills: React.ReactNode; current: boolean; openChat: (id: string) => void }) {
  const Icon = ICON[step.status];
  return (
    <>
      {group && <li className="auto-group">{group}</li>}
    <li className={`auto-step is-${step.status}${current ? ' is-current' : ''}`}>
      <Icon size={15} aria-label={WORD[step.status]} />
      <details open={current || step.status === 'failed' || undefined}>
        <summary>{step.title}</summary>
        {live?.tasks && live.tasks.length >= 2 && (
          <LiveTaskList
            compact
            label={live.taskSource === 'plan' ? 'Agent tasks' : 'Actions so far'}
            view={{
              source: live.taskSource || 'plan',
              steps: live.tasks,
              live: true,
              startedAt: live.taskStartedAt ?? Date.parse(live.startedAt),
            }}
          />
        )}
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
            <small>{a.pick.why}{a.pick.privacy ? ` ${PRIVACY[a.pick.privacy].name}.` : ''}</small>
            {a.interrupted && <small>{a.limit ? 'Stopped by a used-up limit, not counted' : 'Interrupted, not counted'}{a.problem && a.problem !== 'Interrupted.' ? `. ${a.problem}` : '.'}{step.attempts[i + 1] ? ` ${who(step.attempts[i + 1].pick)} went on from there.` : ''}</small>}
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

/** While the project waits for a limit, or finds nobody who may work: what the user can allow, one click each. */
function GoOn({ run, hasOpenCode, busy, choose }: { run: AutoRun; hasOpenCode: boolean; busy: boolean; choose: (change: { team?: AutoTeam; share?: boolean; freeLead?: boolean }) => void }) {
  const stuck = run.status === 'needs-you' && run.noAgent;
  if (run.status !== 'waiting' && !stuck) return null;
  const team = teamOf(run.options);
  return (
    <>
      {team === 'free' && <Button disabled={busy} title="For this project. Free models go on helping." onClick={() => choose({ team: 'helped' })}>Allow Codex and Claude</Button>}
      {(team === 'free' || (team === 'helped' && stuck)) && !run.options.share && <Button disabled={busy} title={SHARE.about} onClick={() => choose({ share: true })}>Allow services that may learn from it</Button>}
      {team === 'helped' && !run.options.freeLead && <Button disabled={busy} title="It plans and takes the final look until Codex or Claude is back" onClick={() => choose({ freeLead: true })}>Let a free model lead</Button>}
      {team === 'paid' && hasOpenCode && <Button disabled={busy} title="Until Codex or Claude is back" onClick={() => choose({ team: 'helped', freeLead: true })}>Go on with free models</Button>}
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
            {run && accounts.length > 1 && (
              <select aria-label={`${autoLabel[a.runtime]} account`} disabled={busy} value={run.accounts[a.runtime] || ''} onChange={(e) => choose(a.runtime, (e.target.value || null) as CliRoute | null)}>
                <option value="">{view.picker === 'jev' ? 'Jev' : 'Milo'} picks the account</option>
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
      {Boolean(run?.options.free || run?.options.openCode) && view.resting?.map((r) => <p className="auto-quiet" key={r.id}>{r.name} rests until {day(r.until)}. {r.why}.</p>)}
    </section>
  );
}
