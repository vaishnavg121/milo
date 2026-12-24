import { z } from 'zod';
import type { CliRoute } from './runtimes';

/**
 * Auto Mode: the user gives a project statement, and Milo works until there is a finished prototype.
 * A lead agent writes the plan and every prompt, Jev picks which model does each part (Milo's own rules
 * when Jev cannot), and Milo runs the checks itself. Milo owns permissions, limits and stopping.
 */
export type AutoRuntime = 'codex' | 'claude-code' | 'opencode';
export const AUTO_RUNTIMES: readonly AutoRuntime[] = ['codex', 'claude-code', 'opencode'];
export const autoLabel: Record<AutoRuntime, string> = { codex: 'Codex', 'claude-code': 'Claude Code', opencode: 'OpenCode' };

export const AUTO_LIMITS = {
  /** Fix rounds for one step before the lead has to plan it differently. */
  fixes: 2,
  /** Times one step may be planned again before Auto stops for the user. */
  replans: 1,
  /** Test and fix rounds over the finished prototype. */
  finalRounds: 2,
  /** Agent turns in one go (a new instruction from the user starts a new count). */
  turns: 80,
  steps: 16,
  /** One agent turn, however busy it looks. */
  turnMs: 45 * 60_000,
  checkMs: 5 * 60_000,
} as const;

const line = (max: number) => z.string().trim().min(1).max(max);
export const autoCheckSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('command'), command: line(400) }),
  z.object({ type: z.literal('file'), path: line(300) }),
]);
export const autoStepSchema = z.object({
  title: line(200),
  goal: line(4000),
  difficulty: z.enum(['easy', 'normal', 'hard']).catch('normal'),
  checks: z.array(autoCheckSchema).min(1).max(8),
});
const steps = z.array(autoStepSchema).min(1).max(AUTO_LIMITS.steps);
/** Why the lead cannot go on alone. Only `unclear` can be answered with an assumption. */
export const ASK_REASONS = ['secret', 'payment', 'account', 'publish', 'delete', 'unclear'] as const;
const ask = z.object({ reason: z.enum(ASK_REASONS), question: line(2000) });

export const autoPlanSchema = z.object({
  ask: ask.nullish(),
  summary: z.string().trim().max(4000).default(''),
  assumptions: z.array(line(600)).max(20).default([]),
  /** How the user opens or runs the result. */
  howToRun: z.string().trim().max(2000).default(''),
  steps: steps.nullish(),
  /** The full prompt for the first step. */
  prompt: z.string().trim().max(40_000).nullish(),
});
export const autoReviewSchema = z.object({
  ask: ask.nullish(),
  verdict: z.enum(['accept', 'fix', 'replan']).nullish(),
  reason: z.string().trim().max(2000).default(''),
  /** The next step's prompt (accept), the fix prompt (fix) or the first new step's prompt (replan). */
  prompt: z.string().trim().max(40_000).nullish(),
  /** Replaces this step and everything after it (replan). */
  steps: steps.nullish(),
  /** A check that was itself wrong. */
  checks: z.array(autoCheckSchema).min(1).max(8).nullish(),
  assumptions: z.array(line(600)).max(20).nullish(),
  howToRun: z.string().trim().max(2000).nullish(),
});
export const autoTestSchema = z.object({
  works: z.boolean(),
  summary: z.string().trim().max(4000).default(''),
  issues: z.array(z.object({ title: line(300), detail: z.string().trim().max(3000).default(''), severity: z.enum(['blocker', 'minor']).catch('minor') })).max(20).default([]),
  untested: z.array(line(500)).max(20).default([]),
});
export type AutoCheck = z.infer<typeof autoCheckSchema>;
export type AutoPlan = z.infer<typeof autoPlanSchema>;
export type AutoReview = z.infer<typeof autoReviewSchema>;
export type AutoTest = z.infer<typeof autoTestSchema>;
export type AutoAsk = z.infer<typeof ask>;

export type AutoCheckResult = { check: AutoCheck; status: 'passed' | 'failed' | 'refused'; detail: string };

/** One model Milo may use right now, with the facts Jev is shown. */
export type AutoCandidate = {
  runtime: AutoRuntime;
  route: CliRoute;
  model: string;
  modelName: string;
  /** What the provider says about this model. */
  about: string;
  efforts: string[];
  /** 1 (small and quick) to 4 (largest), only for Milo's own rules. */
  tier: number;
  /** Highest use of a plan limit, when the agent reports it. */
  usedPercent: number | null;
  /** The context window the agent reported for this model. */
  contextWindow: number | null;
  /** A conversation that already knows this step, and how full it is. */
  session: { chatId: string; contextPercent: number | null } | null;
  passed: number;
  failed: number;
};
export type AutoPick = {
  runtime: AutoRuntime;
  route: CliRoute;
  model: string;
  modelName: string;
  effort: string | null;
  by: 'jev' | 'rules';
  /** Plain words for the user. */
  why: string;
};

export type AutoAttempt = {
  pick: AutoPick;
  chatId: string;
  startedAt: string;
  endedAt: string | null;
  /** The agent's own words at the end of its turn. */
  report: string;
  files: string[];
  /** Actions Milo refused while nobody was there to approve them. */
  refused: string[];
  problem: string;
  /** Ended by a limit, a pause or a lost connection: it says nothing about the work and is not counted. */
  interrupted: boolean;
  checks: AutoCheckResult[];
};
export type AutoStep = {
  id: string;
  title: string;
  goal: string;
  difficulty: 'easy' | 'normal' | 'hard';
  checks: AutoCheck[];
  kind: 'build' | 'test';
  /** How often this part of the work was planned again. */
  replanned: number;
  status: 'waiting' | 'working' | 'done' | 'failed' | 'replaced';
  attempts: AutoAttempt[];
  /** A new lead has looked at it after two fixes did not help. */
  escalated?: boolean;
  /** The lead's last word on this step. */
  verdict: string;
};
export type AutoStatus = 'working' | 'waiting' | 'needs-you' | 'paused' | 'finished' | 'stopped';
export type AutoPhase = 'plan' | 'work' | 'check' | 'review' | 'test' | 'finish';
/** Accounts the user chose for this run. Without a choice, Jev picks among all signed-in ones. */
export type AutoAccounts = Partial<Record<AutoRuntime, CliRoute>>;
export type AutoOptions = {
  /** Agents may install packages by name from the npm registry. */
  installs: boolean;
  /** OpenCode's free models may do steps and tests. */
  openCode?: boolean;
};
export type AutoRun = {
  version: 1;
  /** The conversation the run belongs to. */
  chatId: string;
  statement: string;
  options: AutoOptions;
  accounts: AutoAccounts;
  /** Models that an account turned out not to offer, as runtime/route/model. */
  excluded: string[];
  status: AutoStatus;
  /** Why it waits, paused or stopped, or what it asks. */
  note: string;
  /** When a waiting run tries again. */
  until: string | null;
  phase: AutoPhase;
  startedAt: string;
  updatedAt: string;
  lead: (AutoPick & { chatId: string; contextPercent: number | null; /** This lead already knows the plan. */ briefed: boolean }) | null;
  summary: string;
  assumptions: string[];
  howToRun: string;
  steps: AutoStep[];
  /** The step being worked on. */
  current: string | null;
  /** The prompt for the next agent turn. */
  prompt: string;
  /** What the user said since the lead last heard from them. */
  feedback: string[];
  /** Everything the user asked for, for a new lead. */
  instructions: string[];
  /** Notes from Milo for the lead's next turn. */
  notices: string[];
  finalRounds: number;
  /** Agent turns since the user last said something. */
  turns: number;
  issues: string[];
  /** What the last final test could not try. */
  untested?: string[];
  /** Newest last, in plain words. */
  log: { at: string; text: string }[];
};

export type AutoAgent = {
  runtime: AutoRuntime;
  ready: boolean;
  /** Why it cannot work now. */
  reason: string;
  /** Used up until then: Auto uses the other service or waits. */
  until: string | null;
  accounts: { route: CliRoute; name: string; signedIn: boolean; usedPercent: number | null; until: string | null }[];
};
/** What the Auto screen shows: the run, and what its agent is doing now. */
export type AutoView = {
  open: boolean;
  run: AutoRun | null;
  live: { runtime: AutoRuntime; chatId: string; doing: string } | null;
  agents: AutoAgent[];
  jevKey: boolean;
  /** This is one agent's own conversation in that Auto project. */
  parent: string | null;
};
export interface AutoOperations {
  'auto.state': { input: { chatId: string }; output: AutoView };
  /** Show Auto (or the ordinary conversation) for this chat. */
  'auto.open': { input: { chatId: string; open: boolean }; output: boolean };
  'auto.start': { input: { chatId: string; statement: string; options: AutoOptions }; output: AutoView };
  /** An instruction, feedback or an answer. A finished or stopped run continues with it. */
  'auto.say': { input: { chatId: string; text: string }; output: AutoView };
  'auto.pause': { input: { chatId: string }; output: AutoView };
  'auto.resume': { input: { chatId: string }; output: AutoView };
  /** Use only this account of an agent (null: Jev picks). Only the user changes this, never a limit. */
  'auto.account': { input: { chatId: string; runtime: AutoRuntime; route: CliRoute | null }; output: AutoView };
  'auto.stop': { input: { chatId: string }; output: AutoView };
}

/** The last JSON object in an agent's answer, checked against what was asked for. */
export function readAnswer<T>(text: string, schema: z.ZodType<T>): { ok: true; value: T } | { ok: false; error: string } {
  const blocks = [...text.matchAll(/```(?:json)?\s*\n([\s\S]*?)\n\s*```/g)].map((m) => m[1]).reverse();
  const from = text.indexOf('{');
  // Prompts inside the JSON can hold code fences of their own, so the whole span is tried as well.
  if (from >= 0) blocks.push(text.slice(from, text.lastIndexOf('}') + 1));
  let error = 'There was no JSON object in the answer.';
  for (const block of blocks) {
    let value: unknown;
    try {
      value = JSON.parse(block);
    } catch (e) {
      error = `The JSON could not be read: ${(e as Error).message}`;
      continue;
    }
    const parsed = schema.safeParse(value);
    if (parsed.success) return { ok: true, value: parsed.data };
    error = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || 'answer'}: ${i.message}`).join('; ');
  }
  return { ok: false, error };
}

export const checkText = (c: AutoCheck) => (c.type === 'command' ? c.command : `${c.path} exists`);
