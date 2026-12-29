import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { AutoPart, AutoRun, AutoView } from '../../../shared/auto';
import { isWhole, partNow, partOfStep, standOf, stepsNow, stepsOf, waitFor, wayOf, whyWaits } from '../../../shared/autoProgress';
import { ART, Landscape, groundAt, type World } from '../mascot/Landscape';
import { isGliding } from '../composerGlide';
import { Milo, isStill } from '../mascot/Milo';
import { useActor, type Lasting, type Short } from '../mascot/reactions';
import { HEIGHT, WIDTH } from '../mascot/sprite';
import { newsOf, sceneOf, scoresOf, visit, type Scene } from '../mascot/story';
import { ROBOT, Robot, type RobotRole } from '../mascot/Robot';
import { useMilo } from '../state';
import { WaySoFar } from './WaySoFar';

export type Job = { id: string; runtime: string; who: string; title: string; doing: string; role: RobotRole; chatId: string };
type Place = { x: number; y: number };
type Size = { w: number; h: number; /** Where the card and its buttons end. */ top: number; /** The buttons stand at the left edge, and nobody stands or talks there. */ railed: boolean; seat: Place; wide: boolean; /** Room for Milo beside the message box while the user talks; without it he sits on the box. */ beside: boolean };

const SCENE_MS = 4200;
const VISIT_MS = 5200;
/** The column at the side that says what is happening. Narrower stages have the row of pills above them instead. */
const SIDE = 292;
const WIDE = 940;
/** Below this the landscape would only be in the way, so the conversation has the room to itself. */
const ROOM = { w: 620, h: 400 };
/** Between what someone says and the buttons above. */
const CLEAR = 10;
/** The buttons at the left edge: the room they take, and one of them with its gap. */
const RAIL = 52;
const RAIL_STEP = 48;

/** Where on the stage he works, from left to right. A repair happens where it was built. */
const SPOT: Record<AutoPart, number> = { discuss: 0.08, plan: 0.25, build: 0.42, repair: 0.42, polish: 0.58, test: 0.75 };
const FAR: Record<AutoPart, number> = { discuss: 0, plan: 0.2, build: 0.4, repair: 0.4, polish: 0.6, test: 0.8 };
/** How far the project got at best. The day in the landscape never goes backwards. */
const farOf = (run: AutoRun) => (run.status === 'finished' ? 1 : Math.max(...wayOf(run).map((s) => FAR[s.part]), FAR[partNow(run)]));

/** The place where this part of the work happens. */
function worldOf(run: AutoRun, view: AutoView, way: number, talking: boolean, inset: number): World {
  const built = run.steps.filter((s) => s.kind === 'build' && s.status !== 'replaced' && partOfStep(run, s) === 'build');
  const part = partNow(run);
  const done = built.filter((s) => s.status === 'done').length;
  return {
    place: isWhole(run) ? 'ready' : run.status === 'finished' ? 'lab' : part === 'polish' ? 'paint' : ({ discuss: 'camp', plan: 'board', work: 'site', check: 'lab', review: 'lab', polish: 'paint', test: 'lab', finish: 'ready' } as const)[run.phase],
    way,
    floors: { done: run.status === 'finished' ? built.length : done, working: run.status === 'working' ? built.filter((s) => s.status === 'working').length : 0, total: built.length },
    weather: run.status === 'waiting' ? 'rain' : ['paused', 'stopped'].includes(run.status) ? 'night' : 'clear',
    talking,
    inset,
    lively: run.status === 'working' && (view.live.length > 0 || view.checking.length > 0),
  };
}

/** What Milo does, from what the project really does. */
function partOf(run: AutoRun, view: AutoView): Lasting {
  if (run.status === 'finished') return isWhole(run) ? 'ready' : 'asking';
  if (run.status === 'needs-you') return 'asking';
  if (run.status !== 'working') return 'sleeping';
  if (view.checking.length) return 'testing';
  return ({ discuss: 'thinking', plan: 'planning', work: view.live.length ? 'handing' : 'judging', check: 'testing', review: 'thinking', polish: 'planning', test: 'testing', finish: 'answering' } as const)[run.phase];
}
/** The same in his own words. */
function lineOf(run: AutoRun, view: AutoView) {
  if (run.status === 'finished') return isWhole(run) ? 'It is ready! Try it, and tell me what should change.' : `${run.recap!.title}. You can try it, and I wrote down what is still open.`;
  if (run.status === 'needs-you') return 'I need you for this one.';
  if (run.status === 'waiting') return run.until ? `We go on at ${new Date(run.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. I will wait here.` : 'I am waiting. We go on as soon as we can.';
  if (run.status === 'paused') return 'Taking a nap. Press Continue when you are ready.';
  if (run.status === 'stopped') return 'We stopped here. Write to me to go on.';
  if (view.checking.length) return 'I am running the checks myself.';
  const n = view.live.length;
  if (n === 1 && run.phase === 'work') {
    const [l] = view.live;
    const name = l.who.replace(/ \([a-z]+\)$/, '');
    const verb = { repair: 'repairing', polish: 'improving' }[partNow(run) as string] || 'building';
    const step = run.steps.find((s) => s.id === l.stepId) || run.steps.find((s) => s.phase === 'review' && s.status === 'working');
    if (step) return l.role === 'lead' ? `${name} looks at what came back for “${step.title}”.` : `${name} is ${l.role === 'tester' ? 'testing' : verb} “${step.title}”.`;
  }
  // Between two turns the step is still named: what came back, or who gets it.
  const next = n ? undefined : run.steps.find((s) => s.status === 'working' && !s.held && !s.mine);
  if (next && run.phase === 'work') {
    if (next.phase === 'review') return `Let me see what came back for “${next.title}”.`;
    const last = next.attempts.at(-1);
    return last && !last.endedAt && last.pick ? `${last.pick.modelName || last.pick.model} gets “${next.title}”.` : `Who does “${next.title}” best? Let me choose.`;
  }
  const repair = partNow(run) === 'repair';
  if (!run.lead && ['discuss', 'plan'].includes(run.phase)) return run.options.free ? 'Everyone gets a tiny task. Let me see who leads best.' : 'Who leads this best? Let me choose.';
  return {
    discuss: 'Let me think about your project.', plan: repair ? 'The test found something. We look at how to repair it.' : 'The plan is being written.', work: n > 1 ? `${n} agents work at the same time.` : n ? 'One agent is at work.' : repair ? 'I am getting the next repair ready.' : 'I am getting the next piece ready.',
    check: 'I am running the checks myself.', review: 'We are looking at what came back.', polish: 'Now a look at the whole thing.', test: 'Now everything gets tried out.', finish: 'Almost there.',
  }[run.phase];
}

/** Why it happens, and what depends on it. */
function whyOf(run: AutoRun, view: AutoView) {
  if (run.status !== 'working' || run.phase !== 'work') return '';
  const [now, ...others] = stepsOf(run).filter((s) => s.status === 'working' && !s.held && !s.mine);
  if (!now) return '';
  if (others.length) return 'They need nothing of each other, so they go side by side.';
  if (view.live.some((l) => l.role === 'lead') || now.phase === 'review') return ['A step only counts when the primary agent agrees.', waitFor(run, now)].filter(Boolean).join(' ');
  const tries = now.attempts.filter((a) => !a.interrupted).length;
  return [tries > 1 ? `This is attempt ${tries}: the last one was not good enough yet.` : '', waitFor(run, now)].filter(Boolean).join(' ');
}

const HOP_PX = 110;
/** From place to place in hops, as a small dinosaur goes. */
function hops(from: number, to: number, y: number): Keyframe[] {
  const n = Math.max(1, Math.min(6, Math.round(Math.abs(to - from) / HOP_PX)));
  const frames: Keyframe[] = [];
  for (let i = 0; i < n; i++) {
    const x = (part: number) => from + ((to - from) * (i + part)) / n;
    frames.push({ transform: `translate(${x(0)}px, ${y}px)`, offset: i / n, easing: 'ease-out' }, { transform: `translate(${x(0.5)}px, ${y - 38}px)`, offset: (i + 0.5) / n, easing: 'ease-in' });
  }
  return [...frames, { transform: `translate(${to}px, ${y}px)`, offset: 1 }];
}

/** What someone says, never over the card and its buttons: with little room he says less, and with none the card alone speaks. */
function Speech({ room, className, style, children }: { /** How tall it may be. */ room: number; className: string; style?: React.CSSProperties; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const e = el.current!;
    for (const fit of ['', 'short', 'brief', 'none']) {
      e.dataset.fit = fit;
      if (e.offsetHeight <= room) return;
    }
  });
  return <div ref={el} className={className} style={style}>{children}</div>;
}

/**
 * Milo at work. He walks along the stages and hands the agents their work; `talking` makes room for the conversation,
 * and he sits on the message box meanwhile. docs/architecture/UI_REDESIGN.md has the rules and the edge cases.
 */
export function MiloStage({ run, view, jobs, talking, typing, busy, panelOpen, composer, onRoom, open, team, head, rail, ready, children }: { run: AutoRun; view: AutoView; jobs: Job[]; talking: boolean; typing: { n: number; what: Short }; busy: boolean; panelOpen: boolean; composer: RefObject<HTMLElement | null>; onRoom: (enough: boolean, wide: boolean, tight: boolean) => void; /** Everyone at work, for the column at the side. */ team: ReactNode; open: (chatId: string) => void; head: ReactNode; /** The buttons that are always there. A phone has them in the head. */ rail: ReactNode; /** What the user can do with a finished project, right where Milo says so. */ ready: ReactNode; children: ReactNode }) {
  const scenery = useMilo().data.preferences.miloScene || 'subtle';
  const stage = useRef<HTMLElement>(null);
  const milo = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const again = useRef(() => {});
  const reacting = useRef<(what: Short) => void>(() => {});
  const [walking, setWalking] = useState(false);
  const stroll = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(stroll.current), []);
  // On a phone he is smaller while the user reads and answers, so that he covers none of it.
  const art = size && size.w < 480 && talking ? 3 : size && size.h < 520 ? 4 : ART;
  const [bodyW, bodyH] = [WIDTH * art, HEIGHT * art];

  useLayoutEffect(() => {
    const measure = () => {
      const s = stage.current?.getBoundingClientRect();
      const box = composer.current?.querySelector('form');
      // On its way to a new place: measured when it has arrived.
      if (!s?.width || !box || isGliding(box)) return;
      const c = box.getBoundingClientRect();
      // The head takes one line or several; what stands below it, also beside this stage, starts where it ends.
      const head = stage.current!.querySelector('.auto-status')?.getBoundingClientRect();
      const buttons = stage.current!.querySelectorAll('.milo-rail button').length;
      const card = head ? Math.round(head.bottom - s.top) : 0;
      // A low window has no room for them below each other: then they are one row, right below the card.
      const tight = buttons > 0 && s.height - card - 12 < buttons * RAIL_STEP + 24;
      const top = tight ? card + RAIL_STEP + 4 : card;
      const body = stage.current!.closest<HTMLElement>('.auto-body');
      if (head) body?.style.setProperty('--card', `${card + 12}px`);
      if (head) body?.style.setProperty('--head', `${Math.max(84, top + 12)}px`);
      const enough = s.width >= ROOM.w && s.height >= ROOM.h;
      // A conversation and an open panel each need the same column as the composer.
      const wide = enough && s.width >= WIDE && !talking && !panelOpen;
      onRoom(enough, wide, tight);
      setSize((now) => {
        const beside = enough && s.right - c.right > WIDTH * ART + 56;
        const next = { w: Math.round(s.width), h: Math.round(s.height), top, railed: buttons > 0 && !tight, wide, beside, seat: beside ? { x: Math.round(s.width - 28), y: Math.round(c.bottom - s.top) } : { x: Math.round(c.right - s.left - 40), y: Math.round(c.top - s.top + 4) } };
        return now && now.w === next.w && now.h === next.h && now.top === next.top && now.railed === next.railed && now.seat.x === next.seat.x && now.seat.y === next.seat.y && now.wide === wide && now.beside === beside ? now : next;
      });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(stage.current!);
    const form = composer.current?.querySelector('form');
    if (form) watch.observe(form);
    const status = stage.current!.querySelector('.auto-status');
    if (status) watch.observe(status);
    const rail = stage.current!.querySelector('.milo-rail');
    if (rail) watch.observe(rail);
    again.current = measure;
    window.addEventListener('milo:composer-settled', measure);
    return () => {
      watch.disconnect();
      window.removeEventListener('milo:composer-settled', measure);
    };
  }, [talking, panelOpen]);
  // The message box moves when the side column comes or goes, without changing its size.
  useLayoutEffect(() => {
    const f = requestAnimationFrame(() => again.current());
    return () => cancelAnimationFrame(f);
  }, [size?.wide]);

  // What just happened comes first, one scene after another; in between he looks in on everyone at work.
  const seen = useRef(run.log.length);
  const queue = useRef<Scene[]>([]);
  const [scene, setScene] = useState<Scene | null>(null);
  const round = useRef(0);
  const latest = useRef({ run, view });
  latest.current = { run, view };
  const acting = run.status === 'working' && !talking;
  useEffect(() => {
    // The log is cut at its old end now and then.
    const news = run.log.slice(Math.min(seen.current, run.log.length)).map((l) => sceneOf(l, run)).filter((x): x is Scene => Boolean(x));
    seen.current = run.log.length;
    // A long line of news would be old by the time it is told.
    queue.current = [...queue.current, ...news].slice(-4);
  }, [run.log.length, run.log.at(-1)?.text]);
  useEffect(() => {
    if (!acting) return setScene(null);
    let t: ReturnType<typeof setTimeout>;
    let quiet = 0;
    const next = () => {
      const news = queue.current.shift();
      const { run, view } = latest.current;
      // He stays with the project for a moment before he goes round again.
      const now = news || (++quiet % 2 ? null : visit(run, view, round.current++));
      setScene(now);
      if (now?.react) reacting.current(now.react);
      t = setTimeout(next, news ? SCENE_MS : now ? VISIT_MS : queue.current.length ? 200 : 2600);
    };
    t = setTimeout(next, 400);
    return () => clearTimeout(t);
  }, [acting]);
  const scores = scoresOf(run.log);
  const scoring = run.status === 'working' && scores.length > 0 && (!run.lead || view.live.some((l) => l.role === 'tryout'));
  const part = partNow(run);
  const [act, react] = useActor(talking && run.status === 'working' ? (busy ? 'thinking' : 'talking') : talking && busy ? 'thinking' : scene?.part || partOf(run, view));
  reacting.current = react;
  const was = useRef(run.status);
  useEffect(() => {
    if (was.current !== run.status) {
      if (run.status === 'finished') react(isWhole(run) ? 'done' : 'awake');
      else if (run.status === 'stopped' || run.status === 'paused') react('stopped');
      else if (run.status === 'needs-you' && !run.awaiting) react('failed');
      else if (run.status === 'working') react('awake');
    }
    was.current = run.status;
  }, [run.status]);
  useEffect(() => {
    if (typing.n) react(typing.what);
  }, [typing.n]);
  const ground = size ? groundAt(size.h) : 0;
  const inset = size?.wide ? SIDE : 0;
  const edge = size?.railed ? RAIL : 0;
  const free = (size?.w || 0) - inset;
  const spot = free * (run.status === 'finished' ? 0.92 : SPOT[part]);
  const clampX = (x: number) => Math.min(Math.max(x, 12 + edge), Math.max(12 + edge, free - bodyW - 12));
  const home = { x: clampX(spot - bodyW / 2), y: ground - bodyH + art * 2 };
  // The agents stand between the place of work and the house. Who finds no room there is still named at the side.
  const robotW = ROBOT.width * art;
  const right = free - (run.steps.some((s) => s.kind === 'build') ? 250 : 40);
  const left = Math.max(30 + edge, Math.min(free < 860 ? 30 : 300, right - jobs.length * (robotW + 44)));
  const shown = jobs.slice(0, Math.max(0, Math.floor((right - left) / (robotW + 14))));
  const robots = shown.map((job, i) => ({ job, x: left + ((right - left) / shown.length) * (i + 0.5) - robotW / 2 + bodyW * 0.3, y: ground - ROBOT.height * art + art * 2 }));
  // He stands at the left of the one he talks to.
  const visited = scene?.at ? robots.find((r) => r.job.chatId === scene.at) : undefined;
  const post = visited ? { x: clampX(visited.x - bodyW * 0.9), y: home.y } : robots.length ? { x: clampX(robots[0].x - bodyW * 1.15), y: home.y } : home;
  const seat = size ? { x: size.seat.x - bodyW, y: size.seat.y - bodyH } : home;
  const to = talking ? seat : post;

  // Every way he goes starts from where he is, so typing again on the way back simply turns him round.
  const settled = useRef<{ talking: boolean; post: string } | null>(null);
  const spotName = `${run.status === 'finished' ? 'ready' : part}/${visited?.job.id || ''}`;
  useLayoutEffect(() => {
    const el = milo.current;
    if (!el || !size) return;
    const from = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    const moved = settled.current && (settled.current.talking !== talking || settled.current.post !== spotName);
    settled.current = { talking, post: spotName };
    el.getAnimations().forEach((a) => a.cancel());
    el.style.transform = `translate(${to.x}px, ${to.y}px)`;
    if (!moved || isStill()) return;
    const dx = to.x - from.e;
    const jump = Math.min(from.f, to.y) - (Math.abs(to.y - from.f) > 20 ? 34 : 0);
    const flat = Math.abs(to.y - from.f) < 20;
    const steps = flat
      ? hops(from.e, to.x, to.y)
      : [
          { transform: `translate(${from.e}px, ${from.f}px)`, easing: 'ease-in' },
          { transform: `translate(${from.e + dx * (talking ? 0.55 : 0.2)}px, ${from.f}px)`, offset: talking ? 0.45 : 0.12, easing: 'ease-out' },
          { transform: `translate(${from.e + dx * (talking ? 0.8 : 0.42)}px, ${jump}px)`, offset: talking ? 0.7 : 0.42, easing: 'ease-in' },
          { transform: `translate(${from.e + dx * (talking ? 1 : 0.6)}px, ${to.y}px)`, offset: talking ? 0.98 : 0.68, easing: 'ease-out' },
          { transform: `translate(${to.x}px, ${to.y}px)` },
        ];
    const ms = flat ? Math.min(1500, 260 * Math.max(1, Math.round(Math.abs(dx) / HOP_PX))) : talking ? 560 : 680;
    setWalking(true);
    clearTimeout(stroll.current);
    stroll.current = setTimeout(() => setWalking(false), ms);
    el.animate(steps, { duration: ms, easing: 'linear' });
  }, [talking, spotName, to.x, to.y]);
  const { move, look } = walking ? { move: 'run' as const, look: act.look } : act;
  const line = scene?.line || lineOf(run, view);
  const why = scene ? scene.why : whyOf(run, view);

  const mouth = post.x + bodyW * 0.72;
  // Above his head, and to the left of an agent, so that both can speak.
  const flip = visited ? post.x > 120 : mouth > free - 300;
  // His bubble clears the names over their heads.
  const above = { bottom: (size?.h || 0) - post.y + (robots.length ? 34 : -2 * art) };
  const news = newsOf(run.log);
  const steps = stepsNow(run);
  const waiting = run.status === 'finished' ? [] : steps.filter((s) => s.status === 'waiting' || (s.status === 'working' && (s.held || s.mine)));

  return (
    <section ref={stage} className={`milo-stage${talking ? ' is-talking' : ''}${size?.wide ? ' is-wide' : ''}${size?.beside ? ' has-room' : ''}${size?.railed ? ' is-railed' : ''}`} style={{ '--side': `${inset}px` } as React.CSSProperties} aria-label="Milo at work">
      {scenery !== 'off' && <Landscape world={worldOf(run, view, farOf(run), talking, inset)} stage={stage} strong={scenery === 'full'} />}
      {head}
      {rail}
      {robots.map((r) => (
        // The same agents stand at the side with everything one can do; these are their pictures.
        <div key={r.job.id} className={`stage-agent${visited?.job.id === r.job.id ? ' is-visited' : ''}`} aria-hidden="true" title={`${r.job.who}: open its conversation`} onClick={() => open(r.job.chatId)} style={{ left: r.x, top: r.y }}>
          {visited?.job.id === r.job.id && scene?.reply ? <Speech key={scene.id} className="agent-says" room={r.y - 6 - (size?.top || 0) - CLEAR}><p>{scene.reply}</p></Speech> : <span className="agent-name">{r.job.who.split(' ')[0]}</span>}
          <Robot runtime={r.job.runtime} model={r.job.who} role={r.job.role} busy size={art} greeted={visited?.job.id === r.job.id} />
        </div>
      ))}
      {size?.wide && (
        <aside className="milo-side" aria-label="What is happening">
          {run.status !== 'finished' && <h3>Happening now</h3>}
          {team}
          {run.status !== 'finished' && !jobs.length && !view.checking.length && <p className="side-quiet">{lineOf(run, view)}</p>}
          {scoring && (
            <section className="score-board" aria-label="Scores of the small tests">
              <h3>Who is good at what?</h3>
              <ol>{scores.slice(0, 5).map((s) => <li key={s.name} title={s.name}><span>{s.name}</span><i style={{ width: `${s.points}%` }} /><b>{s.points}</b></li>)}</ol>
            </section>
          )}
          {!scoring && steps.length > 0 && run.status !== 'finished' && (
            <section className="side-steps" aria-label="Progress of the steps">
              <h3>{standOf(run)}</h3>
              <ol className="step-blocks" aria-hidden="true">{steps.map((s) => <li key={s.id} className={`is-${s.status}`} title={s.title} />)}</ol>
              {waiting.length > 0 && <ul>{waiting.slice(0, 3).map((s) => <li key={s.id}><b>{s.title}</b> {whyWaits(run, s)}</li>)}</ul>}
              {waiting.length > 3 && <small>and {waiting.length - 3} more</small>}
            </section>
          )}
          {!scoring && size.h > 620 && <WaySoFar run={run} most={size.h > 760 ? 5 : 3} />}
          {news.length > 0 && !scoring && size.h > 700 && (
            <>
              <h3>Just before</h3>
              <ol className="side-news">{news.slice(0, waiting.length || size.h < 860 ? 2 : 4).map((n) => <li key={`${n.at}${n.text}`}>{n.text}</li>)}</ol>
            </>
          )}
        </aside>
      )}
      {/* The panel beside it says the same, and the line would cover the buttons above Milo. */}
      {size && !talking && !(panelOpen && run.status === 'finished') && <Speech key={line} room={size.h - above.bottom - size.top - CLEAR} className={`milo-line${flip ? ' is-left' : ''}`} style={flip ? { right: Math.min(size.w - mouth, size.w - 296 - edge), ...above } : { left: mouth - 24, ...above }}><p>{line}</p>{why && <small>{why}</small>}{run.status === 'finished' && !scene && ready}</Speech>}
      {children}
      <div ref={milo} className="milo-walker"><Milo size={art} move={move} look={look} /></div>
    </section>
  );
}
