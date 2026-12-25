import type { AutoRun, AutoRuntime } from '../shared/auto';
import type { CliRateLimit } from '../shared/runtimes';

/**
 * How much of a plan one project uses. Codex and Claude Code report only how full each limit is, so Milo reads that
 * before and after every turn and adds up the differences. What the user does at the same moment counts in.
 */
type Reading = Record<string, { used: number; resetsAt: string | null }>;

const long = (label: string) => /\b(7-day|week)/i.test(label) || Number(/(\d+)-day/i.exec(label)?.[1] || 0) >= 5;
export const reading = (limits: CliRateLimit[]): Reading =>
  Object.fromEntries(limits.filter((l) => l.usedPercent !== null && !/extra usage/i.test(l.label)).map((l) => [l.label, { used: l.usedPercent!, resetsAt: l.resetsAt }]));

/** The rise between two readings, of the week and of the short limit. Null where nothing is reported. */
export function rise(before: Reading, after: Reading): { week: number | null; short: number | null } {
  let week: number | null = null;
  let short: number | null = null;
  for (const [label, now] of Object.entries(after)) {
    const was = before[label];
    // Seen for the first time: how much of it this turn used is not known.
    if (!was) continue;
    // It started again in between: at least what stands there now was used since.
    const again = now.used < was.used && was.resetsAt !== now.resetsAt;
    const more = again ? now.used : Math.max(0, now.used - was.used);
    if (long(label)) week = Math.max(week ?? 0, more);
    else short = Math.max(short ?? 0, more);
  }
  return { week, short };
}

export function spend(run: AutoRun, runtime: AutoRuntime, week: number | null, tokens: number | null) {
  const s = ((run.spent ||= {})[runtime] ||= { week: 0, turns: 0, tokens: 0, known: false });
  s.turns++;
  s.week = Math.round((s.week + (week ?? 0)) * 10) / 10;
  s.tokens += tokens ?? 0;
  s.known ||= week !== null;
}

/** Whether one more ordinary turn would go over what the user allowed for this project. */
export function overBudget(run: AutoRun, runtime: AutoRuntime) {
  const allowed = run.options.budget;
  const s = run.spent?.[runtime];
  if (!allowed || runtime === 'opencode' || !s?.known) return false;
  return s.week + s.week / Math.max(1, s.turns) > allowed;
}

/** What a turn of this model took of the short limit so far, as a running average. */
export type TurnCost = { short: number; n: number };
export const costAfter = (known: TurnCost | null, short: number): TurnCost => ({ short: known ? known.short * 0.7 + short * 0.3 : short, n: (known?.n || 0) + 1 });
