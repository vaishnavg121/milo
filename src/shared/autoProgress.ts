import { AUTO_AGENTS, type AutoClock, type AutoPart, type AutoRun, type AutoStep, type AutoStretch } from './auto';

/** Where a project really stands: finished steps, times and reasons. Nothing here is estimated. */
export const stepsOf = (run: AutoRun) => run.steps.filter((s) => s.kind === 'build' && s.status !== 'replaced');

/** Finished, and nothing is known to be missing or unchecked. */
export const isWhole = (run: AutoRun) => run.status === 'finished' && run.recap?.complete !== false;

/** What a step is for. In projects of an earlier version, what came after a final test was a repair. */
export function partOfStep(run: AutoRun, step: AutoStep): AutoPart {
  if (step.kind === 'test') return 'test';
  if (step.part) return step.part === 'routine' ? 'build' : step.part;
  return run.steps.slice(0, run.steps.indexOf(step)).some((s) => s.kind === 'test') ? 'repair' : 'build';
}
/** What the work is about right now. */
export function partNow(run: AutoRun): AutoPart {
  const last = run.way?.at(-1);
  if (last && (!last.to || run.status !== 'working')) return last.part;
  if (run.phase === 'discuss' || run.phase === 'polish' || run.phase === 'test') return run.phase;
  if (run.phase === 'plan') return run.finalRounds ? 'repair' : 'plan';
  const step = run.steps.find((s) => s.status === 'working') || run.steps.find((s) => s.id === run.current) || run.steps.at(-1);
  return step ? partOfStep(run, step) : 'plan';
}
/** The way so far: what really happened, one stretch after another. Nothing in it is a guess about what comes. */
export function wayOf(run: AutoRun): AutoStretch[] {
  if (!run.way?.length) return derived(run);
  // A project of an earlier version that went on keeps what can be told of the time before.
  const [first] = run.way;
  const before = Date.parse(first.from) - Date.parse(run.startedAt) < 5000 ? [] : derived(run).filter((s) => s.from < first.from).map((s) => ({ ...s, to: s.to && s.to < first.from ? s.to : first.from }));
  return before.length ? [...before, ...run.way] : run.way;
}
function derived(run: AutoRun): AutoStretch[] {
  const way: AutoStretch[] = [{ part: run.options.discuss ? 'discuss' : 'plan', from: run.startedAt }];
  const go = (part: AutoPart, from: string) => {
    const last = way.at(-1)!;
    if (last.part === part) return;
    last.to = from;
    way.push({ part, from });
  };
  const begun = run.steps.filter((s) => s.attempts.length).sort((a, b) => a.attempts[0].startedAt.localeCompare(b.attempts[0].startedAt));
  for (const s of begun) go(partOfStep(run, s), s.attempts[0].startedAt);
  if (['finished', 'stopped'].includes(run.status)) way.at(-1)!.to = run.updatedAt;
  // Between two steps the time of the change is not known, so it counts from the last thing that was saved.
  else go(partNow(run), run.updatedAt);
  return way;
}
const USUAL: AutoPart[] = ['discuss', 'plan', 'build', 'polish', 'test'];
/**
 * The whole project in one line: what was done, what goes on, and what usually comes next. Each part stands there once;
 * a repair only when there is one, and after it the test comes again.
 */
export function trailOf(run: AutoRun): { part: AutoPart; state: 'done' | 'now' | 'next' }[] {
  const now = run.status === 'finished' ? null : partNow(run);
  const next = now ? USUAL.slice(now === 'repair' ? USUAL.indexOf('test') : USUAL.indexOf(now) + 1) : [];
  const done = [...new Set(wayOf(run).map((s) => s.part))].filter((p) => p !== now && !next.includes(p));
  return [...done.map((part) => ({ part, state: 'done' as const })), ...(now ? [{ part: now, state: 'now' as const }] : []), ...next.map((part) => ({ part, state: 'next' as const }))];
}
/** The steps of the work that goes on now: those of a repair are counted apart from those of the building before. */
export function stepsNow(run: AutoRun): AutoStep[] {
  const part = partNow(run);
  const since = wayOf(run).at(-1)?.from || '';
  return stepsOf(run).filter((s) => partOfStep(run, s) === part && (part === 'build' || s.status !== 'done' || (s.attempts.at(-1)?.endedAt || '') >= since));
}
/** How many steps were finished in a stretch of the way. */
export function doneIn(run: AutoRun, stretch: AutoStretch): number {
  return stepsOf(run).filter((s) => {
    const end = s.status === 'done' ? s.attempts.at(-1)?.endedAt : null;
    return end && partOfStep(run, s) === stretch.part && end >= stretch.from && (!stretch.to || end <= stretch.to);
  }).length;
}

const wordOf = (part: AutoPart) => (part === 'repair' ? 'repair' : part === 'polish' ? 'improvement' : 'step');
/** "Step 2", "Repair 1": counted as in `standOf`. */
export function numberOf(run: AutoRun, step: AutoStep): string {
  const n = stepsNow(run).indexOf(step);
  const word = wordOf(partOfStep(run, step));
  return n < 0 ? '' : `${word[0].toUpperCase()}${word.slice(1)} ${n + 1}`;
}
/** "Step 2 of 6", or how many are done while several are built at once. While Milo repairs, the repairs are counted. */
export function standOf(run: AutoRun): string {
  const part = partNow(run);
  const all = stepsNow(run);
  if (!all.length || run.status === 'finished') return '';
  const one = wordOf(part);
  const One = one[0].toUpperCase() + one.slice(1);
  const done = all.filter((s) => s.status === 'done').length;
  const working = all.flatMap((s, i) => (s.status === 'working' ? [i + 1] : []));
  if (done === all.length) return all.length === 1 ? `The ${one} is done` : `All ${all.length} ${one}s done`;
  if (working.length > 1) return `${One}s ${working.slice(0, -1).join(', ')} and ${working.at(-1)} of ${all.length}`;
  return working.length ? `${One} ${working[0]} of ${all.length}` : `${done} of ${all.length} ${one}s done`;
}

const counted = (clock: AutoClock, now: number) => clock.ms + (clock.since ? Math.max(0, now - Date.parse(clock.since)) : 0);
/** Milliseconds of work on a step. In projects of an earlier version: from its first attempt until it was done, or until now. */
export function timeOn(step: AutoStep, now = Date.now()): number | null {
  const from = step.attempts[0]?.startedAt;
  if (!from) return null;
  if (step.clock) return counted(step.clock, now);
  const end = step.status === 'done' || step.status === 'failed' ? step.attempts.at(-1)?.endedAt : null;
  return Math.max(0, (end ? Date.parse(end) : now) - Date.parse(from));
}
/** Milliseconds of work on the project. Without a clock (an earlier version): since its start, pauses included. */
export function timeIn(run: AutoRun, now = Date.now()) {
  if (run.clock) return counted(run.clock, now);
  return Math.max(0, (['finished', 'stopped'].includes(run.status) ? Date.parse(run.updatedAt) : now) - Date.parse(run.startedAt));
}
/** The same for one stretch of the way. */
export function timeOf(run: AutoRun, stretch: AutoStretch, now = Date.now()) {
  if (stretch.clock) return counted(stretch.clock, now);
  const end = stretch.to || (['finished', 'stopped'].includes(run.status) ? run.updatedAt : null);
  return Math.max(0, (end ? Date.parse(end) : now) - Date.parse(stretch.from));
}
/** 42 s, 3 min 5 s, 1 h 4 min. */
export function spell(ms: number) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60} s`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}

const list = (names: string[]) => (names.length < 2 ? names[0] || '' : names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const quoted = (steps: AutoStep[]) => list(steps.map((s) => `“${s.title}”`));

/** The steps that a step still needs. */
function needs(run: AutoRun, step: AutoStep) {
  const all = stepsOf(run);
  const before = step.after ? all.filter((s) => step.after!.includes(s.id)) : all.slice(0, all.indexOf(step));
  return before.filter((s) => s.status !== 'done');
}
/** Why a step has not started, in words the user can act on. */
export function whyWaits(run: AutoRun, step: AutoStep): string {
  if (step.mine) return 'is in your hands';
  if (step.held) return 'was paused by you';
  const login = run.logins?.find((l) => l.id === step.login && l.state === 'open');
  if (login) return `needs your sign-in to ${login.service}`;
  const open = needs(run, step);
  if (open.length) return `needs ${quoted(open)} first`;
  const working = stepsOf(run).filter((s) => s.status === 'working');
  if (working.length >= Math.max(1, Math.min(4, run.options.agents ?? AUTO_AGENTS))) return 'starts when an agent is free';
  // Milo builds two steps side by side only when each has its own files and its own copy of the project.
  if (working.length) return `starts after ${quoted(working)}, to keep their files apart`;
  return 'is next';
}
/** What depends on a step that is being built. */
export function waitFor(run: AutoRun, step: AutoStep): string {
  const later = stepsOf(run).filter((s) => s.status === 'waiting' && needs(run, s).includes(step));
  return later.length ? `${quoted(later)} ${later.length === 1 ? 'needs' : 'need'} it first.` : '';
}
