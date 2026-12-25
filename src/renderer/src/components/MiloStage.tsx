import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Check } from 'lucide-react';
import type { AutoRun, AutoView } from '../../../shared/auto';
import { ART, Landscape, groundAt } from '../mascot/Landscape';
import { Milo, isStill, useMoment, type Move } from '../mascot/Milo';
import { HEIGHT, WIDTH } from '../mascot/sprite';
import { AgentLogo } from './AgentLogo';

export type Job = { id: string; runtime: string; who: string; title: string; doing: string; back: boolean; chatId: string };
type Place = { x: number; y: number };
type Size = { w: number; h: number; seat: Place };

const CARD = { w: 262, h: 122, small: 0.8, top: 92 };
/** Below this the landscape would only be in the way, so the conversation has the room to itself. */
const ROOM = { w: 620, h: 400 };

/** Where the project is, as the places along Milo's way. */
function stagesOf(run: AutoRun) {
  const names = [...(run.options.discuss ? ['Discuss'] : []), 'Plan', 'Build', 'Polish', 'Test', 'Ready'];
  const now = run.status === 'finished' ? 'Ready' : run.awaiting === 'approval' ? 'Plan' : { discuss: 'Discuss', plan: 'Plan', work: 'Build', check: 'Build', review: 'Build', polish: 'Polish', test: 'Test', finish: 'Ready' }[run.phase];
  return { names, at: Math.max(0, names.indexOf(now)) };
}

/** What Milo does, from what the project really does. */
function moveOf(run: AutoRun, view: AutoView): Move {
  if (run.status === 'finished') return 'idle';
  if (run.status === 'needs-you') return 'ask';
  if (run.status !== 'working') return 'sleep';
  if (view.checking.length) return 'test';
  return ({ discuss: 'think', plan: 'plan', work: view.live.length ? 'deliver' : 'build', check: 'test', review: 'think', polish: 'plan', test: 'test', finish: 'run' } as const)[run.phase];
}
/** The same in his own words. */
function lineOf(run: AutoRun, view: AutoView, fresh: Job | null) {
  if (run.status === 'finished') return 'It is ready! Try it, and tell me what should change.';
  if (run.status === 'needs-you') return 'I need you for this one.';
  if (run.status === 'waiting') return run.until ? `We go on at ${new Date(run.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. I will wait here.` : 'I am waiting. We go on as soon as we can.';
  if (run.status === 'paused') return 'Taking a nap. Press Continue when you are ready.';
  if (run.status === 'stopped') return 'We stopped here. Write to me to go on.';
  if (fresh) return `${fresh.who}, “${fresh.title}” is yours.`;
  if (view.checking.length) return 'I am running the checks myself.';
  const n = view.live.length;
  return {
    discuss: 'Let me think about your project.', plan: 'The plan is being written.', work: n > 1 ? `${n} agents are building at the same time.` : n ? 'One agent is building.' : 'I am getting the next piece ready.',
    check: 'I am running the checks myself.', review: 'We are looking at what came back.', polish: 'Now a look at the whole thing.', test: 'Now everything gets tried out.', finish: 'Almost there.',
  }[run.phase];
}

/** Points along a curve from Milo to a card, for a parcel to travel. */
const curve = (from: Place, to: Place) => {
  const bend = { x: (from.x + to.x) / 2, y: to.y + 60 };
  const at = (t: number) => ({ x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * bend.x + t ** 2 * to.x, y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * bend.y + t ** 2 * to.y });
  return { path: `M${from.x} ${from.y}Q${bend.x} ${bend.y} ${to.x} ${to.y}`, points: Array.from({ length: 11 }, (_, i) => at(i / 10)) };
};
function Parcel({ points, back, delay, tint }: { points: Place[]; back: boolean; delay: number; tint: boolean }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (isStill()) return;
    const way = (back ? [...points].reverse() : points).map((p, i) => ({ transform: `translate(${p.x - 13}px, ${p.y - 9}px)`, opacity: i === 0 || i === points.length - 1 ? 0 : 1 }));
    const trip = el.current!.animate(way, { duration: 3200, delay, iterations: Infinity });
    return () => trip.cancel();
  }, [points[0].x, points[0].y, points[10].x, points[10].y, back]);
  return <span ref={el} className={`parcel${tint ? ' is-second' : ''}`} />;
}

/**
 * Milo at work. He walks along the stages and hands the agents their work; `talking` makes room for the conversation,
 * and he sits on the message box meanwhile. docs/architecture/UI_REDESIGN.md has the rules and the edge cases.
 */
export function MiloStage({ run, view, jobs, talking, typing, busy, composer, onRoom, open, head, children }: { run: AutoRun; view: AutoView; jobs: Job[]; talking: boolean; typing: number; busy: boolean; composer: RefObject<HTMLElement | null>; onRoom: (enough: boolean) => void; open: (chatId: string) => void; head: ReactNode; children: ReactNode }) {
  const stage = useRef<HTMLElement>(null);
  const milo = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [moment, play] = useMoment();
  const art = size && size.h < 520 ? 4 : ART;
  const [bodyW, bodyH] = [WIDTH * art, HEIGHT * art];

  useLayoutEffect(() => {
    const measure = () => {
      const s = stage.current?.getBoundingClientRect();
      const c = composer.current?.querySelector('form')?.getBoundingClientRect();
      if (!s?.width || !c) return;
      onRoom(s.width >= ROOM.w && s.height >= ROOM.h);
      setSize((now) => {
        const next = { w: Math.round(s.width), h: Math.round(s.height), seat: { x: Math.round(c.right - s.left - 40), y: Math.round(c.top - s.top + 4) } };
        return now && now.w === next.w && now.h === next.h && now.seat.x === next.seat.x && now.seat.y === next.seat.y ? now : next;
      });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(stage.current!);
    const form = composer.current?.querySelector('form');
    if (form) watch.observe(form);
    return () => watch.disconnect();
  }, []);

  // Someone new at work: Milo names them for a moment, and brings the card over.
  const known = useRef(new Set(jobs.map((j) => j.id)));
  const [fresh, setFresh] = useState<Job | null>(null);
  useEffect(() => {
    const arrived = jobs.find((j) => !known.current.has(j.id));
    known.current = new Set(jobs.map((j) => j.id));
    if (arrived) setFresh(arrived);
  }, [jobs.map((j) => j.id).join()]);
  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => setFresh(null), 7000);
    return () => clearTimeout(t);
  }, [fresh?.id]);
  const was = useRef(run.status);
  useEffect(() => {
    if (run.status === 'finished' && was.current !== 'finished') play('yay', 4000);
    was.current = run.status;
  }, [run.status]);
  useEffect(() => {
    if (typing) play('typing', 900);
  }, [typing]);

  const { names, at } = stagesOf(run);
  const ground = size ? groundAt(size.h) : 0;
  const spot = size ? (size.w / names.length) * (at + 0.5) : 0;
  const home = { x: Math.min(Math.max(spot - bodyW / 2, 12), Math.max(12, (size?.w || 0) - bodyW - 12)), y: ground - bodyH + art * 2 };
  const seat = size ? { x: size.seat.x - bodyW, y: size.seat.y - bodyH } : home;
  const to = talking ? seat : home;

  // Every way he goes starts from where he is, so typing again on the way back simply turns him round.
  const settled = useRef<{ talking: boolean; at: number } | null>(null);
  useLayoutEffect(() => {
    const el = milo.current;
    if (!el || !size) return;
    const from = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    const moved = settled.current && (settled.current.talking !== talking || settled.current.at !== at);
    settled.current = { talking, at };
    el.getAnimations().forEach((a) => a.cancel());
    el.style.transform = `translate(${to.x}px, ${to.y}px)`;
    if (!moved || isStill()) return;
    const dx = to.x - from.e;
    const jump = Math.min(from.f, to.y) - (Math.abs(to.y - from.f) > 20 ? 34 : 0);
    const flat = Math.abs(to.y - from.f) < 20;
    const steps = flat
      ? [{ transform: `translate(${from.e}px, ${from.f}px)` }, { transform: `translate(${to.x}px, ${to.y}px)` }]
      : [
          { transform: `translate(${from.e}px, ${from.f}px)`, easing: 'ease-in' },
          { transform: `translate(${from.e + dx * (talking ? 0.55 : 0.2)}px, ${from.f}px)`, offset: talking ? 0.45 : 0.12, easing: 'ease-out' },
          { transform: `translate(${from.e + dx * (talking ? 0.8 : 0.42)}px, ${jump}px)`, offset: talking ? 0.7 : 0.42, easing: 'ease-in' },
          { transform: `translate(${from.e + dx * (talking ? 1 : 0.6)}px, ${to.y}px)`, offset: talking ? 0.98 : 0.68, easing: 'ease-out' },
          { transform: `translate(${to.x}px, ${to.y}px)` },
        ];
    const ms = flat ? 900 : talking ? 560 : 680;
    play('run', ms);
    el.animate(steps, { duration: ms, easing: flat ? 'ease-in-out' : 'linear' });
  }, [talking, at, to.x, to.y]);
  // A jump for every new card.
  useEffect(() => {
    const el = milo.current;
    if (!fresh || talking || !el || isStill() || el.getAnimations().length) return;
    const p = (y: number) => ({ transform: `translate(${home.x}px, ${home.y - y}px)` });
    el.animate([{ ...p(0), easing: 'ease-out' }, { ...p(44), easing: 'ease-in' }, { ...p(0), easing: 'ease-out' }, { ...p(16), easing: 'ease-in' }, p(0)], { duration: 760 });
  }, [fresh?.id]);

  const base = moveOf(run, view);
  const move: Move = talking ? (moment || (busy ? 'think' : run.status === 'needs-you' ? 'ask' : run.status === 'working' ? 'talk' : 'idle')) : moment || base;
  const line = lineOf(run, view, fresh);

  // Cards only where they have room; every agent has its pill above in any case.
  const shown = size && jobs.length <= 4 ? jobs : [];
  const space = size ? size.w - 56 : 0;
  const width = Math.min(CARD.w, (space - (shown.length - 1) * 18) / Math.max(1, shown.length));
  const fits = size && width >= 186 && ground > 330 ? shown : [];
  const cards = fits.map((job, i) => {
    const x = 28 + (fits.length === 1 ? (space - width) * (spot > (size!.w / 2) ? 0.2 : 0.75) : (i * (space - width)) / (fits.length - 1));
    const low = fits.length > 1 && i % 2 ? 0 : 1;
    const y = CARD.top + 8 + Math.min(74, Math.max(0, ground - bodyH - 330)) * (fits.length > 1 ? (i === fits.length - 1 ? 1 : low * 0.25) : 0.5);
    const row = fits.length * width * CARD.small + (fits.length - 1) * 12;
    const small = { x: (size!.w - row) / 2 + i * (width * CARD.small + 12), y: 82 };
    return { job, x, y, small, ...curve({ x: spot + 20, y: home.y - 6 }, { x: x + width / 2, y: y + CARD.h + 4 }) };
  });
  const travels = run.status === 'working' && !talking;
  const bubble = size && { left: Math.min(Math.max(spot + bodyW / 2 + 6, 16), size.w - 296), top: Math.max(home.y - 4, 90) };
  const flip = size && spot + bodyW / 2 + 6 > size.w - 296;

  return (
    <section ref={stage} className={`milo-stage${talking ? ' is-talking' : ''}${cards.length ? ' has-cards' : ''}`} aria-label="Milo at work">
      <Landscape moving={travels && ['run', 'deliver'].includes(move)} />
      {travels && cards.length > 0 && (
        <svg className="paths" aria-hidden="true">
          {cards.map((c) => <path key={c.job.id} d={c.path} />)}
        </svg>
      )}
      {travels && cards.map((c, i) => [0, 1].map((n) => <Parcel key={`${c.job.id}${n}`} points={c.points} back={c.job.back} delay={-n * 1600 - i * 900} tint={i % 2 === 1} />))}
      {head}
      {cards.map((c, i) => (
        // The same agents stand in the row of pills, with everything one can do; this is their picture.
        <div
          key={c.job.id} className="job" aria-hidden="true" title="Open its conversation" onClick={() => open(c.job.chatId)}
          style={{ left: c.x, top: c.y, width, '--tx': `${c.small.x - c.x}px`, '--ty': `${c.small.y - c.y}px`, '--i': i } as React.CSSProperties}
        >
          <div>
            <AgentLogo runtime={c.job.runtime} model={c.job.who} size={34} busy />
            <span><b>{c.job.title}</b><small>{c.job.who}</small></span>
          </div>
          <p>{c.job.doing}</p>
          <i className="wave" />
        </div>
      ))}
      <ol className="auto-stages" aria-label="Stages" style={{ top: ground + 34 }}>
        {names.map((n, i) => (
          <li key={n} className={i < at || run.status === 'finished' ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}>
            <span>{(i < at || run.status === 'finished') && <Check size={14} aria-hidden="true" />}{n}</span>
          </li>
        ))}
      </ol>
      {bubble && !talking && <p key={line} className={`milo-line${flip ? ' is-left' : ''}`} style={flip ? { right: size.w - spot + bodyW / 2 + 6, top: bubble.top } : bubble}>{line}</p>}
      {children}
      <div ref={milo} className="milo-walker"><Milo size={art} move={move} /></div>
    </section>
  );
}
