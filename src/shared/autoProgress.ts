import { AUTO_AGENTS, type AutoRun, type AutoStep } from './auto';

/** Where a project really stands: finished steps, times and reasons. Nothing here is estimated. */
export const stepsOf = (run: AutoRun) => run.steps.filter((s) => s.kind === 'build' && s.status !== 'replaced');

/** "Step 2 of 6", or how many are done while several are built at once. */
export function standOf(run: AutoRun): string {
  const all = stepsOf(run);
  if (!all.length) return '';
  const done = all.filter((s) => s.status === 'done').length;
  const working = all.flatMap((s, i) => (s.status === 'working' ? [i + 1] : []));
  if (done === all.length) return all.length === 1 ? 'The step is done' : `All ${all.length} steps done`;
  if (working.length > 1) return `Steps ${working.slice(0, -1).join(', ')} and ${working.at(-1)} of ${all.length}`;
  return working.length ? `Step ${working[0]} of ${all.length}` : `${done} of ${all.length} steps done`;
}

/** Milliseconds from the first work on a step until it was done, or until now. */
export function timeOn(step: AutoStep, now = Date.now()): number | null {
  const from = step.attempts[0]?.startedAt;
  if (!from) return null;
  const end = step.status === 'done' || step.status === 'failed' ? step.attempts.at(-1)?.endedAt : null;
  return Math.max(0, (end ? Date.parse(end) : now) - Date.parse(from));
}
/** Milliseconds from the start of the project until it ended, or until now. Pauses count. */
export function timeIn(run: AutoRun, now = Date.now()) {
  return Math.max(0, (['finished', 'stopped'].includes(run.status) ? Date.parse(run.updatedAt) : now) - Date.parse(run.startedAt));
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
