import type { PlanStep, PlanStepStatus } from './agentEvents';
import { settlePlanSteps } from './agentEvents';
import { plainly } from './doing';
import { isPart } from './oneReply';

/**
 * How a turn's activity is laid out (v0.11.0). Routine steps (commands, tools, file edits,
 * reasoning) that follow each other fold into one group; plans, answers, images and notices stay
 * on their own, because you act on those.
 */
const ROUTINE = new Set(['command', 'tool', 'file', 'file-change', 'reasoning']);
const ACTION_KINDS = new Set(['command', 'tool', 'file', 'file-change']);
const META_TASK_TOOLS = /^(?:todowrite|todoread|todo_write|todo_read|taskcreate|taskupdate|tasklist|taskget)(?:\s*:|$)/i;

/** A saved or live step, as far as grouping needs it. Rows without a kind are older tool rows. */
export type Step = {
  id?: string;
  kind?: string;
  status?: string;
  exitCode?: number | null;
  paths?: string[];
  title?: string;
  name?: string;
  command?: string;
  target?: string;
  steps?: PlanStep[];
  startedAt?: number;
  endedAt?: number;
};
export type StepGroup<T> = { steps: T[]; folded: boolean };

export const isMetaTaskTool = (step: Step) =>
  step.kind !== 'plan' && META_TASK_TOOLS.test(String(step.name || step.title || '').trim());

export function groupSteps<T extends Step>(steps: T[]): StepGroup<T>[] {
  const groups: StepGroup<T>[] = [];
  for (const step of steps) {
    const routine = !step.kind || ROUTINE.has(step.kind);
    const last = groups.at(-1);
    if (routine && last?.folded) last.steps.push(step);
    else groups.push({ steps: [step], folded: routine });
  }
  // One step on its own is already one line. A command is folded all the same: its line says in plain words what it does.
  return groups.map((g) => ({ ...g, folded: g.folded && (g.steps.length > 1 || g.steps[0].kind === 'command') }));
}

export const stepFailed = (step: Step) =>
  typeof step.exitCode === 'number' ? step.exitCode !== 0 : /^(failed|error)$/i.test(step.status || '');

/** "6 steps · 2 files changed · 3 failed" */
/** Everything that changed, together, after the single changes: something to read, not a step. */
export const TURN_DIFF = 'All changes in this turn';
const isTurnDiff = (s: Step) => s.name === TURN_DIFF || s.title === TURN_DIFF;

export function stepsSummary(all: Step[]) {
  const steps = all.filter((s) => !isTurnDiff(s));
  const files = new Set(steps.filter((s) => s.kind === 'file' || s.kind === 'file-change').flatMap((s) => s.paths || [])).size;
  const failed = steps.filter(stepFailed).length;
  return [`${steps.length} step${steps.length === 1 ? '' : 's'}`, files ? `${files} file${files === 1 ? '' : 's'} changed` : '', failed ? `${failed} failed` : ''].filter(Boolean).join(' · ');
}

/** Real elapsed time as m:ss or h:mm:ss. Never estimates time left. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export type TaskListView = {
  /** 'plan' = agent's own checklist; 'actions' = real actions so far (when no plan has 2+ steps). */
  source: 'plan' | 'actions';
  steps: PlanStep[];
  done: number;
  total: number;
  failed: number;
  skipped: number;
  stopped: number;
  /** The line to show when folded (active step while running, else problem or summary). */
  current: string;
  /** Real elapsed duration in ms when timestamps exist. */
  elapsedMs: number | null;
  startedAt: number | null;
  endedAt: number | null;
  live: boolean;
  /** ID of the plan event that feeds this list (excluded from duplicate rendering below). */
  planEventId: string | null;
};

function actionStatus(step: Step, live: boolean, outcome: 'complete' | 'stopped' | 'failed'): PlanStepStatus {
  if (stepFailed(step)) return 'failed';
  const s = String(step.status || '').toLowerCase();
  if (s === 'completed' || s === 'done' || s === 'ok') return 'completed';
  if (s === 'skipped' || s === 'cancelled' || s === 'canceled') return 'skipped';
  if (s === 'stopped' || s === 'interrupted') return 'stopped';
  if (live) return 'in_progress';
  return outcome === 'failed' ? 'failed' : outcome === 'stopped' ? 'stopped' : 'pending';
}

/** What an action is called. OpenCode keeps the tool and what it works on apart; the others have both in the title. */
function actionLine(step: Step) {
  if (step.command) return step.command;
  const name = step.title || step.name || '';
  return step.target && /^[a-z_]+$/i.test(name) ? `${name}: ${step.target}` : name || step.target || '';
}

function actionBucket(words: string): { key: string; plural: (n: number) => string } | null {
  if (/^Reads\b/.test(words)) return { key: 'read', plural: (n) => `Reads ${n} files` };
  if (/^Looks through the folder\b/.test(words)) return { key: 'list', plural: (n) => `Checks ${n} folders` };
  if (/^Searches the files\b/.test(words)) return { key: 'search', plural: (n) => `Searches files (${n})` };
  if (/^Searches the web\b/.test(words)) return { key: 'websearch', plural: (n) => `Searches the web (${n})` };
  if (/^Reads a web page\b/.test(words)) return { key: 'webfetch', plural: (n) => `Reads ${n} web pages` };
  return null;
}

/**
 * Derive plain-word checklist rows from real recorded actions (no invented future steps).
 * Consecutive identical buckets fold together (e.g. 4 reads → "Reads 4 files").
 */
export function actionsToTaskSteps(steps: Step[], live: boolean, outcome: 'complete' | 'stopped' | 'failed' = 'complete'): PlanStep[] {
  const raw = steps.filter((s) => {
    if (s.kind === 'plan' || isMetaTaskTool(s) || isTurnDiff(s)) return false;
    return !s.kind || ACTION_KINDS.has(s.kind);
  });
  const rows: { key: string; text: string; bucket: ReturnType<typeof actionBucket>; count: number; statuses: PlanStepStatus[]; id: string }[] = [];
  for (let i = 0; i < raw.length; i++) {
    const step = raw[i];
    const text = plainly(actionLine(step)).words;
    const status = actionStatus(step, live, outcome);
    const bucket = actionBucket(text);
    const prev = rows.at(-1);
    if (bucket && prev?.bucket?.key === bucket.key) {
      prev.count += 1;
      prev.statuses.push(status);
      prev.text = bucket.plural(prev.count);
    } else if (!bucket && prev && !prev.bucket && prev.text === text) {
      prev.count += 1;
      prev.statuses.push(status);
    } else {
      rows.push({ key: bucket?.key || text, text, bucket, count: 1, statuses: [status], id: step.id || `act-${i}` });
    }
  }
  return rows.map((r) => {
    const status: PlanStepStatus = r.statuses.includes('in_progress')
      ? 'in_progress'
      : r.statuses.includes('failed')
        ? 'failed'
        : r.statuses.includes('stopped')
          ? 'stopped'
          : r.statuses.every((s) => s === 'completed')
            ? 'completed'
            : r.statuses.every((s) => s === 'skipped')
              ? 'skipped'
              : 'pending';
    const text = !r.bucket && r.count > 1 ? `${r.text} (${r.count})` : r.text;
    return { id: r.id, text, status };
  });
}

/**
 * Unified checklist for a single reply. Returns null for quick replies (fewer than 2 plan steps
 * and fewer than 2 real actions), so short answers stay clean.
 */
export function deriveTaskList(
  activity: Step[],
  options: { live?: boolean; outcome?: 'complete' | 'stopped' | 'failed'; startedAt?: number | null; endedAt?: number | null; now?: number } = {},
): TaskListView | null {
  const live = Boolean(options.live);
  const outcome = options.outcome || 'complete';
  const planEvent = [...activity].reverse().find((s) => s.kind === 'plan' && s.steps && s.steps.length >= 2) || null;
  const latestEnded = activity.reduce<number | null>((max, s) => (typeof s.endedAt === 'number' && (max === null || s.endedAt > max) ? s.endedAt : max), null);
  const earliestStarted = activity.reduce<number | null>((min, s) => (typeof s.startedAt === 'number' && (min === null || s.startedAt < min) ? s.startedAt : min), null);
  // A finished answer may carry the time of its end; its first step was before that.
  const starts = [options.startedAt ?? planEvent?.startedAt, earliestStarted].filter((t): t is number => typeof t === 'number');
  const startedAt = starts.length ? Math.min(...starts) : null;
  const endedAt = live ? null : options.endedAt ?? planEvent?.endedAt ?? latestEnded ?? null;
  const now = options.now ?? Date.now();
  const elapsedMs = live
    ? startedAt != null
      ? Math.max(0, now - startedAt)
      : null
    : startedAt != null && endedAt != null
      ? Math.max(0, endedAt - startedAt)
      : null;

  let source: 'plan' | 'actions';
  let steps: PlanStep[];
  if (planEvent) {
    source = 'plan';
    steps = live ? planEvent.steps! : settlePlanSteps(planEvent.steps!, outcome);
  } else {
    const rawCount = activity.filter((s) => s.kind !== 'plan' && !isMetaTaskTool(s) && (!s.kind || ACTION_KINDS.has(s.kind))).length;
    if (rawCount < 2) return null;
    source = 'actions';
    steps = actionsToTaskSteps(activity, live, outcome);
  }

  const done = steps.filter((s) => s.status === 'completed').length;
  const failed = steps.filter((s) => s.status === 'failed').length;
  const skipped = steps.filter((s) => s.status === 'skipped').length;
  const stopped = steps.filter((s) => s.status === 'stopped').length;
  const total = steps.length;
  const activeStep = steps.find((s) => s.status === 'in_progress');
  const problemStep = steps.find((s) => s.status === 'failed') || steps.find((s) => s.status === 'stopped');
  const current = activeStep
    ? activeStep.activeText || activeStep.text
    : problemStep
      ? problemStep.text
      : done === total && total > 0
        ? 'All done'
        : steps.at(-1)?.text || '';

  return { source, steps, done, total, failed, skipped, stopped, current, elapsedMs, startedAt, endedAt, live, planEventId: planEvent?.id ?? null };
}

/** All that one reply did, for its task list. */
export type ReplySteps = { steps: Step[]; live: boolean; outcome: 'complete' | 'stopped' | 'failed'; startedAt: number | null; endedAt: number | null };
type ReplyMessage = { id: string; role: string; agentId?: string | null; state?: string; content: string; createdAt: string; toolEvents: unknown };

/**
 * OpenCode writes a new message for each request to its model, so one reply is many messages with a step or two each.
 * Its task list belongs to the whole reply and stands at the newest message. Returns that list by message id, and null
 * for the earlier messages of the same reply. Messages that are a reply of their own are left out.
 * `working`: the agent still works on the last reply, also between two of its messages.
 */
export function replySteps(messages: ReplyMessage[], working = false): Map<string, ReplySteps | null> {
  const found = new Map<string, ReplySteps | null>();
  let reply: ReplyMessage[] = [];
  const close = (last: boolean) => {
    const live = last && working;
    if (reply.length > 1 || (reply.length && live)) {
      const newest = reply.at(-1)!;
      const steps = reply.flatMap((m) => (Array.isArray(m.toolEvents) ? (m.toolEvents as Step[]) : []).filter(Boolean).map((s) => (s.kind === 'plan' ? s : { ...s, id: `${m.id}/${s.id}` })));
      const ends = [Date.parse(newest.createdAt), ...steps.map((s) => s.endedAt ?? NaN)].filter(Number.isFinite);
      const from = Date.parse(reply[0].createdAt);
      for (const m of reply) found.set(m.id, null);
      found.set(newest.id, {
        steps,
        live: live || newest.state === 'streaming',
        outcome: newest.state !== 'error' ? 'complete' : steps.at(-1)?.status === 'stopped' ? 'stopped' : 'failed',
        startedAt: Number.isFinite(from) ? from : null,
        endedAt: ends.length ? Math.max(...ends) : null,
      });
    }
    reply = [];
  };
  for (const m of messages) {
    if (isPart(m)) reply.push(m);
    else close(false);
  }
  close(true);
  return found;
}
