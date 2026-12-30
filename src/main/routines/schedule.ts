import type { Routine, RoutineDue, RoutineTime } from '../../shared/routines';

/** Times of a routine: which ones come, which were missed, and what the user's rules say about those. No clock of its own. */
const HOUR = 3_600_000;
/** Milo looks twice a minute; a computer that was busy for a moment missed nothing. */
export const LATE_MS = 10 * 60_000;
/** Looked back at most this far: after a long holiday nobody wants a hundred old runs. */
const BACK_DAYS = 31;

const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const at = (d: Date, clock: string) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number(clock.slice(0, 2)), Number(clock.slice(3)));
const plusDay = (d: Date, n = 1) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Whether this day is one of the routine's, by the user's own calendar. */
export function onDay(time: RoutineTime, d: Date) {
  const text = dayOf(d);
  if (time.pauses.some((p) => p.from <= text && text <= p.to)) return false;
  if (time.repeat === 'week') return time.days.includes(d.getDay() || 7);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  // The 31st of a shorter month is its last day.
  return time.days.some((n) => Math.min(n, last) === d.getDate());
}
/** Every planned time after `from`, up to and including `to`. */
export function slots(time: RoutineTime, from: Date, to: Date): Date[] {
  const out: Date[] = [];
  for (let d = plusDay(from, 0); d <= to; d = plusDay(d)) if (onDay(time, d)) for (const t of time.times) {
    const s = at(d, t);
    if (s > from && s <= to) out.push(s);
  }
  return out;
}
export function nextSlot(time: RoutineTime, after: Date): Date | null {
  // Four years hold every day of a month and every weekday.
  for (let d = plusDay(after, 0), n = 0; n < 1500; d = plusDay(d), n++) if (onDay(time, d)) for (const t of time.times) if (at(d, t) > after) return at(d, t);
  return null;
}
/** How long a run usually takes, with some room. Before the first one nobody knows, so it gets plenty. */
export function expectedMs(r: Pick<Routine, 'runs'>) {
  const times = r.runs.filter((x) => x.status === 'done' && x.ms).slice(-5).map((x) => x.ms!).sort((a, b) => a - b);
  return times.length ? Math.min(6 * HOUR, Math.round(times[Math.floor(times.length / 2)] * 1.3) + 5 * 60_000) : 45 * 60_000;
}
/** When the work for this time begins. */
export const beginOf = (time: RoutineTime, slot: Date, expected: number) => (time.mode === 'ready' ? new Date(slot.getTime() - expected) : slot);

export type Verdict = {
  due: RoutineDue[];
  /** Given up, and why. */
  skipped: { slot: string; why: string }[];
  /** The user decides about these. */
  ask: string[];
  /** Everything up to here is dealt with. */
  seen: string;
};
const OFF = 'Milo was not running at that time.';

/**
 * What came due since the last look. A time that Milo saw in time only waits its turn; one that came while the PC was
 * off goes by the user's rule. `seen` never goes back, so nothing is done twice.
 */
export function look(r: Pick<Routine, 'time' | 'rules' | 'seen' | 'due' | 'runs'>, now: Date, expected = expectedMs(r)): Verdict {
  const time = r.time!;
  const ahead = time.mode === 'ready' ? expected : 0;
  const reach = new Date(now.getTime() + ahead);
  const seen = new Date(Math.max(Date.parse(r.seen), now.getTime() - BACK_DAYS * 24 * HOUR));
  const fresh = slots(time, seen, reach);
  const out: Verdict = { due: [...r.due], skipped: [], ask: [], seen: new Date(Math.max(Date.parse(r.seen), reach.getTime())).toISOString() };
  const endOfDay = (d: Date) => new Date(plusDay(d).getTime() - 1);
  const missed: Date[] = [];
  for (const slot of fresh) {
    const late = now.getTime() - beginOf(time, slot, expected).getTime() > LATE_MS;
    if (late && slot <= now) missed.push(slot);
    // Busy with something else is not missed: it has the rest of the day, and at least three hours.
    else out.due.push({ slot: slot.toISOString(), onTime: true, from: now.toISOString(), until: new Date(Math.max(endOfDay(slot).getTime(), slot.getTime() + 3 * HOUR)).toISOString() });
  }
  if (!missed.length) return out;
  const several = missed.length > 1 ? r.rules.several : null;
  if (several === 'none') return { ...out, skipped: missed.map((s) => ({ slot: s.toISOString(), why: OFF })) };
  const take = several === 'newest' ? missed.slice(-1) : missed;
  for (const s of missed) if (!take.includes(s)) out.skipped.push({ slot: s.toISOString(), why: `${OFF} A newer one takes its place.` });
  // A question about each of ten missed times helps nobody: the newest stands for all.
  if (several === 'ask') {
    for (const s of missed.slice(0, -1)) out.skipped.push({ slot: s.toISOString(), why: OFF });
    return { ...out, ask: [missed.at(-1)!.toISOString()] };
  }
  const rule = r.rules.missed;
  let busy = now;
  for (const s of take) {
    const slot = s.toISOString();
    const due = (from: Date, until: Date) => out.due.push({ slot, onTime: false, from: from.toISOString(), until: until.toISOString() });
    const all = several === 'all';
    if (rule === 'skip') out.skipped.push({ slot, why: OFF });
    else if (rule === 'ask') out.ask.push(slot);
    else if (rule === 'later' || rule === 'day') {
      const end = rule === 'day' ? endOfDay(s) : new Date(s.getTime() + 3 * HOUR);
      // “All of them” means also those of earlier days.
      if (all || now <= end) due(now, all ? endOfDay(plusDay(now)) : end);
      else out.skipped.push({ slot, why: `${OFF} It was too late for it when Milo started again.` });
    } else if (rule === 'next') {
      let d = onDay(time, now) ? plusDay(busy) : plusDay(busy, busy === now ? 0 : 1);
      for (let n = 0; n < 60 && onDay(time, d); n++) d = plusDay(d);
      busy = d;
      due(new Date(Math.max(now.getTime(), at(d, time.times[0]).getTime())), endOfDay(d));
    } else {
      const next = nextSlot(time, now);
      if (next) due(beginOf(time, next, expected), endOfDay(next));
      else out.skipped.push({ slot, why: OFF });
    }
  }
  return out;
}
/** Those that may begin now, oldest first, and those whose time is over. */
export function ripe(due: RoutineDue[], now: Date) {
  const is = now.toISOString();
  return { over: due.filter((d) => d.until < is), now: due.filter((d) => d.from <= is && d.until >= is).sort((a, b) => a.slot.localeCompare(b.slot)) };
}
/** When the user is asked for their word: at six in the evening before, or at once when that has passed. */
export function askAt(slot: Date) {
  const evening = new Date(slot.getFullYear(), slot.getMonth(), slot.getDate() - 1, 18);
  return slot.getTime() - evening.getTime() < 2 * HOUR ? new Date(slot.getTime() - 2 * HOUR) : evening;
}
export const quietNow = (now: Date) => now.getHours() >= 22 || now.getHours() < 7;
/** A folder's name for this time, which sorts by itself. */
export const stamp = (d: Date) => `${dayOf(d)} ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
