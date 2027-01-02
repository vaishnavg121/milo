import { z } from 'zod';
import type { PlanPlugin, PluginClick, PlanConnect, DroppedPlugin } from './miloPlugins';
import type { Picker } from './jev';
import type { CliRoute } from './runtimes';
import { SKILL_LIMITS, type DroppedSkill, type PlanSkill } from './skills';
import type { RestingService } from './freeSources';
import { WORK_KINDS, type Privacy, type WorkKind } from './workModels';

/**
 * Auto Mode: the user gives a project statement, and Milo works until there is a finished prototype.
 * Quick starts at once. Discuss first has the lead talk the project through with the user, and nothing is
 * built until the user approved the plan.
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
  /** Design rounds over the built prototype, before the final test. */
  polishRounds: 1,
  /** One more when the first look gave the whole less than this out of ten. */
  polishScore: 8,
  /** Turns of the costliest models in one project. */
  costly: 2,
  /** One agent turn, however busy it looks. */
  turnMs: 45 * 60_000,
  /** When a step's own files are all written after this many minutes, Milo ends the polishing and runs the checks. */
  enoughMin: { free: { easy: 10, normal: 15, hard: 20 }, plan: { easy: 20, normal: 30, hard: 40 } },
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
  /** What kind of work it is: models are good at different things. */
  work: z.enum(WORK_KINDS).nullish().catch(null),
  /** The files only this step writes. Steps with separate files can run at the same time. */
  files: z.array(line(300)).max(40).nullish().catch(null),
  /** Numbers of the steps, from 1, that have to be finished first. Left out: all earlier ones. */
  after: z.array(z.number().int().min(1).max(40)).max(20).nullish().catch(null),
  /** An account of the user's that this step cannot do without. It waits for the sign-in while the others go on. */
  login: z.object({
    service: line(60),
    url: z.string().url().startsWith('https://').max(500),
    why: line(400),
    /** What the user copies from there into the project's own settings file, such as SUPABASE_URL. */
    values: z.array(z.object({ name: z.string().regex(/^[A-Z][A-Z0-9_]{1,60}$/), about: z.string().trim().max(300).catch('').default('') })).max(8).catch([]).default([]),
  }).nullish().catch(null),
  /** It decides how good the finished product looks or works, so a stronger model is worth its price. */
  matters: z.boolean().nullish().catch(null),
  /** Names of the skills its agent gets. */
  skills: z.array(line(100)).max(20).nullish().catch(null),
  /** Names of the plugins its agent gets. */
  plugins: z.array(line(100)).max(20).nullish().catch(null),
});
const steps = z.array(autoStepSchema).min(1).max(AUTO_LIMITS.steps);
const VERDICTS: Record<string, string> = { accepted: 'accept', approve: 'accept', approved: 'accept', pass: 'accept', fixes: 'fix', improvements: 'improve' };
/**
 * A clear decision is not refused over parts it does not need: empty lists and nulls count as left out, and an
 * "accept" or a "fix" needs no steps, whatever stands there.
 */
const tidy = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const v = Object.fromEntries(Object.entries(value).filter(([, x]) => x !== null && !(Array.isArray(x) && !x.length) && !(typeof x === 'string' && !x.trim())));
    if (typeof v.verdict === 'string') {
      const word = v.verdict.trim().toLowerCase();
      v.verdict = VERDICTS[word] || word;
    }
    // {"reason": "", "question": ""} asks nothing.
    if (v.ask && !(typeof v.ask === 'object' && String((v.ask as { question?: unknown }).question || '').trim())) delete v.ask;
    if (v.verdict === 'accept' || v.verdict === 'fix') delete v.steps;
    if (v.checks && !z.array(autoCheckSchema).min(1).max(8).safeParse(v.checks).success) delete v.checks;
    if (v.verdict === 'fix') delete v.checks;
    if (Array.isArray(v.prompts)) v.prompts = Object.fromEntries(v.prompts.filter((p) => p && typeof p === 'object' && 'step' in p).map((p) => [String(p.step), p.prompt]));
    for (const key of ['assumptions', 'features', 'acceptance', 'learned']) if (typeof v[key] === 'string') v[key] = [v[key]];
    return v;
  }, schema);
/** Why the lead cannot go on alone. Only `unclear` can be answered with an assumption. */
export const ASK_REASONS = ['secret', 'payment', 'account', 'publish', 'delete', 'unclear'] as const;
const ask = z.object({ reason: z.enum(ASK_REASONS), question: line(2000) });

/** Search words for skills. Never a reason to refuse an answer. */
export const words = z.array(line(80)).nullish().catch(null).transform((w) => w?.slice(0, SKILL_LIMITS.words) || []);

/** The lead's turn in the discussion with the user. */
export const autoTalkSchema = z.object({
  ask: z.null().optional(),
  message: z.string().trim().min(1).max(12_000),
  questions: z.array(z.object({ question: line(500), options: z.array(line(200)).max(6).catch([]).default([]) })).max(6).catch([]).default([]),
  /** What the lead established from the user's files, for everyone who works later. Milo keeps it in the project. */
  findings: z.string().trim().max(60_000).nullish().catch(null),
  /** The user asked for the plan, so there is nothing more to talk about. */
  ready: z.boolean().catch(false).default(false),
  /** What the user said about themselves or wants in every project. They are asked before Milo keeps it. */
  aboutUser: z.array(line(240)).max(5).nullish().catch(null),
  /** What to look for among skills on the internet. */
  findSkills: words,
});
/** The primary agent's answer to the user while or after the team works. */
export const autoAnswerSchema = z.object({
  message: z.string().trim().min(1).max(12_000),
  /** What the user wants changed or kept to, complete in itself. Without it nothing about the work changes. */
  change: z.string().trim().max(8000).nullish().catch(null),
  /** What the user said about themselves or wants in every project. They are asked before Milo keeps it. */
  aboutUser: z.array(line(240)).max(5).nullish().catch(null),
});
/** `all`: everything in the document belongs in the product. `guide`: it only shows how something should be. */
const sourceUse = z.enum(['all', 'some', 'guide']);
export const autoPlanSchema = tidy(z.object({
  ask: ask.nullish(),
  /** A direct word to the user, when they asked something about the plan. */
  message: z.string().trim().max(6000).nullish(),
  /** What the lead established from the user's files, for everyone who works later. Milo keeps it in the project. */
  findings: z.string().trim().max(60_000).nullish().catch(null),
  /** What the user will be able to do with the result. */
  features: z.array(line(300)).max(30).nullish(),
  /** The look and feel in concrete terms; every agent gets it word for word. */
  design: z.string().trim().max(12_000).nullish(),
  /** Names, data and functions that parts share. With them agents build parts at the same time that will fit together. */
  contract: z.string().trim().max(12_000).nullish().catch(null),
  /** What must be true of the finished product, as the user would judge it. */
  acceptance: z.array(line(400)).max(30).nullish(),
  /** How much of each document of the user's belongs in the product. */
  sources: z.array(z.object({ file: line(300), use: sourceUse })).max(40).nullish().catch(null),
  summary: z.string().trim().max(4000).default(''),
  assumptions: z.array(line(600)).max(20).default([]),
  /** How the user opens or runs the result. */
  howToRun: z.string().trim().max(2000).default(''),
  steps: steps.nullish(),
  /** Look for these first; the plan comes after that. */
  findSkills: words,
  /** Why each skill that a step names is worth it. */
  skills: z.array(z.object({ name: line(100), why: z.string().trim().max(400).catch('').default('') })).nullish().catch(null),
  /** The guide that the design follows. */
  designFrom: line(100).nullish().catch(null),
  /** Different looks that were weighed, and the one that was taken. */
  directions: z.array(z.object({ name: line(80), idea: line(300), taken: z.boolean().nullish().catch(null) })).max(4).nullish().catch(null),
  /** Tested parts that Milo puts into a website: a 3D scene and free fonts. */
  kit: z.object({ scene: z.boolean().nullish().catch(null), fonts: z.array(line(60)).max(6).nullish().catch(null), at: line(100).nullish().catch(null) }).nullish().catch(null),
  /** Tools that no plugin in the list gives. Milo looks for one first; the plan comes after that. */
  findPlugins: words,
  /** Why each plugin that a step names is needed, and which of its tools. */
  plugins: z.array(z.object({ name: line(100), why: z.string().trim().max(400).catch('').default(''), tools: z.array(line(120)).max(60).nullish().catch(null) })).nullish().catch(null),
  /** Those that come close to this work, and why the plan does without them. */
  pluginsLeft: z.array(z.object({ name: line(100), why: z.string().trim().min(1).max(300) })).max(20).nullish().catch(null),
  /** What the user said about themselves or wants in every project. They are asked before Milo keeps it. */
  aboutUser: z.array(line(240)).max(5).nullish().catch(null),
  /** The full prompt for the first step. */
  prompt: z.string().trim().max(40_000).nullish(),
  /** Prompts for the other steps that start at once, by their number. */
  prompts: z.record(z.string(), z.string().trim().max(40_000)).nullish().catch(null),
}));
export const autoReviewSchema = tidy(z.object({
  ask: ask.nullish(),
  verdict: z.enum(['accept', 'fix', 'replan']).nullish(),
  reason: z.string().trim().max(2000).default(''),
  /** The next step's prompt (accept), the fix prompt (fix) or the first new step's prompt (replan). */
  prompt: z.string().trim().max(40_000).nullish(),
  /** Several steps can start after this one: a prompt for each, by its number. */
  prompts: z.record(z.string(), z.string().trim().max(40_000)).nullish().catch(null),
  /** Replaces this step and everything after it (replan). */
  steps: steps.nullish(),
  /** A check that was itself wrong. */
  checks: z.array(autoCheckSchema).min(1).max(8).nullish(),
  assumptions: z.array(line(600)).max(20).nullish(),
  /** For the project's memory. Never a reason to refuse an answer. */
  learned: z.array(line(400)).max(20).nullish().catch(null),
  /** Whether the result shows what each skill of the step teaches. */
  skills: z.array(z.object({ name: line(100), helped: z.boolean() })).nullish().catch(null),
  /** Whether its plugins were of use for the step. */
  plugins: z.array(z.object({ name: line(100), helped: z.boolean() })).nullish().catch(null),
  howToRun: z.string().trim().max(2000).nullish(),
}));
/** The lead's look at the whole prototype before the final test. */
export const autoPolishSchema = tidy(z.object({
  ask: ask.nullish(),
  verdict: z.enum(['good', 'improve']).nullish(),
  /** The whole, out of ten. */
  score: z.coerce.number().min(0).max(10).nullish().catch(null),
  reason: z.string().trim().max(3000).default(''),
  title: z.string().trim().max(200).nullish(),
  goal: z.string().trim().max(4000).nullish(),
  skills: z.array(line(100)).nullish().catch(null),
  prompt: z.string().trim().max(40_000).nullish(),
}));
/** One line of a list. Some models give what, how and result as an object: it is the same line. */
const said = (max: number) => z.preprocess((v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.values(v).filter((x) => typeof x === 'string' && x.trim()).join(': ').slice(0, max) : v), line(max));
export const autoTestSchema = z.object({
  works: z.boolean(),
  summary: z.string().trim().max(4000).default(''),
  issues: z.array(z.object({ title: line(300), detail: z.string().trim().max(3000).default(''), severity: z.enum(['blocker', 'minor']).catch('minor') })).max(20).default([]),
  /** Each thing that must be true, and how the tester found out. */
  checked: z.array(said(500)).max(30).catch([]).default([]),
  untested: z.array(said(500)).max(20).default([]),
  /** Each document of the user's, compared with the product. `complete` is null when that could not be found out. */
  sources: z.array(z.object({ file: line(300), use: sourceUse.optional().catch(undefined), complete: z.boolean().nullable().catch(null), found: z.string().trim().max(600).catch('').default(''), missing: z.array(line(300)).max(30).catch([]).default([]) })).max(40).catch([]).default([]),
  /** What would make the product better next, for the user to pick from. */
  next: z.array(said(200)).max(6).catch([]).default([]).transform((all) => all.filter((t) => !/^(?:none|nothing|n\/a)\b|^no (?:further |more |other )?(?:changes?|improvements?|fix(?:es)?|work|steps?)\b/i.test(t))),
});
export type AutoCheck = z.infer<typeof autoCheckSchema>;
export type AutoPlan = z.infer<typeof autoPlanSchema>;
export type AutoReview = z.infer<typeof autoReviewSchema>;
export type AutoTalk = z.infer<typeof autoTalkSchema>;
export type AutoTest = z.infer<typeof autoTestSchema>;
export type AutoAsk = z.infer<typeof ask>;

export type AutoCheckResult = { check: AutoCheck; status: 'passed' | 'failed' | 'refused'; detail: string };

/** One model Milo may use right now, with the facts Jev is shown. */
export type AutoCandidate = {
  /** Turns this project has used of the same service so far. */
  turnsHere?: number;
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
  /** 0 (free) to 4 (a last resort): what a turn takes of a plan. */
  cost: 0 | 1 | 2 | 3 | 4;
  /** 0 to 100 from Milo's small test and real steps; null when nothing is known. */
  points: number | null;
  /** The same in words. */
  known: string;
  /** Its place in Milo's list for this kind of work, from 0. Only free models on the list have one. */
  rank?: number | null;
  /** Who sees what it is given. Only for free models. */
  privacy?: Privacy;
};
export type AutoPick = {
  runtime: AutoRuntime;
  route: CliRoute;
  model: string;
  modelName: string;
  effort: string | null;
  cost?: 0 | 1 | 2 | 3 | 4;
  by: 'jev' | 'rules';
  /** Plain words for the user. */
  why: string;
  privacy?: Privacy;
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
  /** What ended it was a used-up limit of the service, not the work. */
  limit?: boolean;
  checks: AutoCheckResult[];
  /** Why the lead sent it back. */
  why?: string;
  /** What the turn used, as far as the agent reports it: tokens, and percent of the week's plan. */
  used?: { tokens: number | null; week: number | null };
  /** The user did it, with or without the agent. */
  byUser?: boolean;
};
/** What the work on a project is about. Repairing follows a test that found something; it is not building again. */
export type AutoPart = 'discuss' | 'plan' | 'build' | 'repair' | 'polish' | 'test';
/** One stretch of the way so far. The last one, without an end, is what happens now. */
/** Counts only while the team works. `since` is set while it runs. */
export type AutoClock = { ms: number; since: string | null };
export type AutoStretch = { part: AutoPart; from: string; to?: string; why?: string; clock?: AutoClock };
export type AutoStep = {
  /** What it is for: a part of the product, a repair of what a test or Milo's measuring found, or the look of the whole. */
  part?: 'build' | 'repair' | 'polish' | 'routine';
  clock?: AutoClock;
  id: string;
  title: string;
  goal: string;
  difficulty: 'easy' | 'normal' | 'hard';
  checks: AutoCheck[];
  kind: 'build' | 'test';
  /** The kind of work, as the lead named it or as Milo read it from its files. Missing in projects of an earlier version. */
  work?: WorkKind;
  files?: string[];
  /** Steps that have to be finished first. Missing in projects of an earlier version: all before it. */
  after?: string[];
  matters?: boolean;
  /** Skills its agent gets, by their id. */
  skills?: string[];
  /** Plugins its agent gets, by their id. */
  plugins?: string[];
  /** Where its work is right now; missing: not started. */
  phase?: 'work' | 'check' | 'review';
  /** What its next agent is told. */
  prompt?: string;
  /** Its own copy of the project, while others work beside it. */
  place?: string;
  /** Finished steps that its copy holds. */
  holds?: string[];
  /** Repairs that only fitted it to what others had changed meanwhile: they are not its own faults. */
  joins?: number;
  /** The user paused this step alone, or works on it with the agent themselves. */
  held?: boolean;
  mine?: string;
  /** The model the user chose for it. */
  wanted?: AutoPick;
  /** The sign-in it needs. */
  login?: string;
  /** How often this part of the work was planned again. */
  replanned: number;
  status: 'waiting' | 'working' | 'done' | 'failed' | 'replaced';
  attempts: AutoAttempt[];
  /** Accepted by a free model while the plans rested: Codex or Claude looks at it when they are back. */
  recheck?: boolean;
  /** That second look is due or happens now. */
  rechecking?: boolean;
  /** A new lead has looked at it after two fixes did not help. */
  escalated?: boolean;
  /** The lead's last word on this step. */
  verdict: string;
  /** Where Milo saved this step in the project's own Git history. */
  commit?: string;
};
/** A sign-in that only the user can do. They do it in Milo's browser whenever it suits them. */
export type AutoLogin = { id: string; service: string; url: string; why: string; values: { name: string; about: string }[]; state: 'open' | 'done' | 'skipped' };
/** Something the user may want to know at once: shown as a popup, and kept for the list. */
export type AutoNews = { id: string; at: string; kind: 'start' | 'done' | 'fix' | 'login' | 'plugin' | 'needs-you' | 'finished'; title: string; text: string; stepId?: string };
export type AutoStatus = 'working' | 'waiting' | 'needs-you' | 'paused' | 'finished' | 'stopped';
export type AutoPhase = 'discuss' | 'plan' | 'work' | 'check' | 'review' | 'polish' | 'test' | 'finish';
/** Accounts the user chose for this run. Without a choice, Jev picks among all signed-in ones. */
export type AutoAccounts = Partial<Record<AutoRuntime, CliRoute>>;
export type AutoOptions = {
  /** Agents may install packages by name from the npm registry. */
  installs: boolean;
  /** OpenCode's free models may do steps and tests. */
  openCode?: boolean;
  /** Talk the project through and approve the plan before anything is built. */
  discuss?: boolean;
  /** Only OpenCode's free models, also as lead: no Codex or Claude plan is used. */
  free?: boolean;
  /** Save each finished step in the project's Git history, on this computer only. */
  git?: boolean;
  /** Put the finished project in a new repository on GitHub, or push it to the one it has. Only with `git`. */
  github?: import('./github').GitHubVisibility;
  /** Percent of a week's plan this project may use, of each service. Milo asks before it goes over. Missing or 0: no limit. */
  budget?: number;
  /** How many agents may build at the same time. */
  agents?: number;
  /** Milo may look for skills on the internet while the plan is made. They are used only after the user's yes. */
  findSkills?: boolean;
  /** Free services that may learn from what they are given may work here too. Missing: this project is private. */
  share?: boolean;
  /** For the user's own chats. `strict`: only services whose terms rule out learning from them. `here`: only models on this computer. */
  reads?: 'strict' | 'here';
  /** Somebody waits at the screen: who answers first is taken, and no model of this computer is loaded for it. */
  quick?: boolean;
  /** Who picks the agents of this project. Missing: as chosen in Settings. */
  picker?: Picker;
  /** While Codex and Claude rest, a free model may also plan and take the final look. */
  freeLead?: boolean;
  /** One run of a routine: its steps are agreed already, so nobody plans, and the result is not a product. */
  routine?: AutoRoutine;
};
export type AutoRoutine = {
  name: string;
  steps: { title: string; goal: string; prompt: string; file: string; difficulty: 'easy' | 'normal' | 'hard'; work?: WorkKind | null; plugins?: string[] | null; skills?: string[] | null }[];
  /** Approved with the routine. */
  plugins: PlanPlugin[];
  skills?: PlanSkill[];
  /** A second model judges each result. Otherwise it only has to be there and complete. */
  judge: boolean;
};
/** Which models work: free ones alone, the plans with the help of free ones, or the plans alone. */
export type AutoTeam = 'free' | 'helped' | 'paid';
export const teamOf = (o: Pick<AutoOptions, 'free' | 'openCode'>): AutoTeam => (o.free ? 'free' : o.openCode ? 'helped' : 'paid');
/** What a project folder was set up with, for the next project in it. */
export type AutoChoices = { team: AutoTeam; share: boolean; picker: Picker };
export const AUTO_AGENTS = 3;
/** How a plan runs when every step takes equally long: the rounds it needs, and the most agents that work in one. */
export function planRounds(steps: { after?: number[] | null }[], agents: number) {
  const done = new Set<number>();
  let rounds = 0;
  let together = 0;
  while (done.size < steps.length) {
    const now = steps.map((_s, i) => i + 1).filter((n) => !done.has(n) && (steps[n - 1].after ?? steps.slice(0, n - 1).map((_s, i) => i + 1)).every((a) => done.has(a) || a >= n || a < 1)).slice(0, Math.max(1, agents));
    if (!now.length) break;
    for (const n of now) done.add(n);
    rounds++;
    together = Math.max(together, now.length);
  }
  return { rounds, together };
}
/** Whether a step brings together parts that were built apart: two it needs, neither of which needed the other. */
export function joinsParts(steps: Pick<AutoStep, 'id' | 'after'>[], step: Pick<AutoStep, 'after'>) {
  const before = (id: string, seen = new Set<string>()): Set<string> => {
    for (const a of steps.find((s) => s.id === id)?.after || []) if (!seen.has(a)) before(a, seen.add(a));
    return seen;
  };
  const needs = (step.after || []).map((id) => ({ id, all: before(id) }));
  return needs.some((a, i) => needs.slice(i + 1).some((b) => !a.all.has(b.id) && !b.all.has(a.id)));
}
/** The usual allowance; the user can change it before the start and while it runs. */
export const AUTO_BUDGET = 15;
/** How much of a document of the user's is in the product. */
export type AutoSource = { file: string; text: string; state: 'whole' | 'missing' | 'unchecked' };
/** What the user reads when the work ends: short, with everything else in `full`. */
export type AutoRecap = {
  title: string;
  /** False when something the user asked for is missing or broken, or a document could not be checked in full. */
  complete: boolean;
  done: string[];
  sources: AutoSource[];
  open: { text: string; kind: 'problem' | 'unchecked' }[];
  /** What could come next. */
  ideas: string[];
  /** The long report, in Markdown. */
  full: string;
};
/** A file from the user in the project folder. `text` is what Milo read in it, `pictures` its pages or the pictures in it. */
export type AutoReference = { name: string; path: string; kind: string; about?: string; text?: string; pictures?: string[] };
export type AutoRun = {
  version: 1;
  /** The conversation the run belongs to. */
  chatId: string;
  statement: string;
  options: AutoOptions;
  accounts: AutoAccounts;
  /** Models that an account turned out not to offer, as runtime/route/model. */
  excluded: string[];
  /** How often each fault of the page came back after work on it. One that stays is reported, and holds up nothing. */
  faultSeen?: Record<string, number>;
  /** How many attempts there were when Milo last counted the faults. */
  faultsAt?: number;
  stuck?: string[];
  /** What the project used of each service. */
  spent?: Partial<Record<AutoRuntime, { week: number; turns: number; tokens: number; /** The service reports its weekly limit. */ known: boolean }>>;
  logins?: AutoLogin[];
  /** Skills of the plan. Agents get those that are on, for the steps that name them. */
  skills?: PlanSkill[];
  /** Skills that Milo looked at for this project and did not take, and why. */
  droppedSkills?: DroppedSkill[];
  /** Plugins of the plan. Approving it approves those that are on, for the steps that name them. */
  plugins?: PlanPlugin[];
  /** What Milo looked for among plugins on the internet, and those it did not take. */
  pluginWords?: string[];
  droppedPlugins?: DroppedPlugin[];
  /** Plugins that were there and that the plan does without. */
  leftPlugins?: { name: string; why: string }[];
  /** Changes outside the project that agents asked for. Each waits for the user's click. */
  clicks?: PluginClick[];
  /** What Milo looked for among skills on the internet. */
  skillWords?: string[];
  /** The folder holds the user's own films, recordings or pictures. */
  material?: boolean;
  /** Files of the user that are not what they were, and that the user was told about. */
  touched?: string[];
  news?: AutoNews[];
  /** The primary agent the user chose. */
  wantedLead?: AutoPick;
  /** The models were given their tiny task. */
  tried?: boolean;
  /** Turns of the costliest models so far. */
  costly?: number;
  /** When and how often a model gave no answer: it comes back after a while. */
  failures?: Record<string, { at: number; times: number }>;
  status: AutoStatus;
  /** Why it waits, paused or stopped, or what it asks. */
  note: string;
  /** When a waiting run tries again. */
  until: string | null;
  phase: AutoPhase;
  startedAt: string;
  updatedAt: string;
  /** Missing in projects of an earlier version: their pauses cannot be told apart from the work. */
  clock?: AutoClock;
  lead: (AutoPick & { chatId: string; contextPercent: number | null; /** This lead already knows the plan. */ briefed: boolean; /** A free model that judges steps while the plans rest. */ standIn?: boolean }) | null;
  /** The lead that a stand-in replaced: it goes on when its plan is back. */
  restingLead?: AutoRun['lead'];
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
  /** Written by the user and not answered yet. */
  asked?: string[];
  /** The conversation in which the primary agent answers the user, beside the work. */
  talk?: (AutoPick & { chatId: string; briefed: boolean }) | null;
  /** Everything the user asked for, for a new lead. */
  instructions: string[];
  /** Notes from Milo for the lead's next turn. */
  notices: string[];
  finalRounds: number;
  /** Agent turns since the user last said something. */
  turns: number;
  issues: string[];
  /** What the lead found worth knowing for later work on this project. */
  learned?: string[];
  /** What the last final test could not try. */
  untested?: string[];
  /** How many of `issues` are more than small ones. */
  serious?: number;
  sourceUse?: Record<string, 'all' | 'some' | 'guide'>;
  sources?: AutoSource[];
  ideas?: string[];
  /** Set when the work ends, and gone when there is something new to build. */
  recap?: AutoRecap;
  /** What the lead waits for from the user: an answer, or a yes to the plan. */
  awaiting?: 'reply' | 'approval' | 'budget' | 'login' | 'plugin' | 'held' | null;
  /** It stopped because no agent it may use can work: another choice of models starts it again. */
  noAgent?: boolean;
  approved?: boolean;
  /** The talk with the user before the plan, for a new lead. */
  discussion?: { by: 'user' | 'lead'; text: string }[];
  questions?: { question: string; options: string[] }[];
  references?: AutoReference[];
  features?: string[];
  design?: string;
  /** What parts of the product share: names, data and functions. */
  contract?: string;
  acceptance?: string[];
  polishRounds?: number;
  /** Agents that did not finish the look at the whole product. */
  polishFailed?: number;
  /** What the last look at the whole gave it, out of ten. */
  polishScore?: number;
  /** Looks that were weighed for the design. */
  directions?: { name: string; idea: string; taken: boolean }[];
  /** Tested parts that Milo put into the website, and their folder. */
  kit?: { scene: boolean; fonts: string[]; at: string };
  /** Milo saves steps in Git here; or why it does not. */
  git?: { on: boolean; note: string; branch: string };
  /** Where Milo put it on GitHub, as the user chose at the start; or why it is not there. */
  github?: { full: string | null; note: string };
  /** When Milo last took pictures of the page. */
  looked?: string;
  /** What really happened so far, in order: it only grows. Missing in projects of an earlier version. */
  way?: AutoStretch[];
  /** The final test found problems: what is planned and done now repairs them. */
  repairing?: boolean;
  /** Why it plans, builds or repairs again. */
  because?: string;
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
export type AutoLive = {
  runtime: AutoRuntime;
  chatId: string;
  role: 'lead' | 'worker' | 'tester' | 'tryout' | 'reader';
  model: string;
  /** The step it works on. */
  stepId: string | null;
  who: string;
  startedAt: string;
  doing: string;
  /** What it did before that, newest first. */
  before: string[];
  /** Files it changed so far in this turn. */
  files: string[];
  /** How full its context is. */
  contextPercent: number | null;
  /** The working agent's own task list or recent real actions, when it has 2+ items. */
  tasks?: import('./agentEvents').PlanStep[];
  taskSource?: 'plan' | 'actions';
  taskStartedAt?: number | null;
};
/** What the Auto screen shows: the run, and what its agents are doing now. */
export type AutoView = {
  open: boolean;
  run: AutoRun | null;
  /** Every agent at work right now. */
  live: AutoLive[];
  /** The primary agent answers the user right now, or is about to. */
  answering: { who: string; doing: string; startedAt: string } | null;
  /** The checks Milo is running itself. */
  checking: { stepId: string | null; command: string; output: string; startedAt: string }[];
  /** The project has a page that Milo's browser can show. */
  page: boolean;
  agents: AutoAgent[];
  /** Jev can be chosen: he has a key. */
  jevKey: boolean;
  /** Who picks the agents from now on. Without a key always Milo. */
  picker: Picker;
  /** What this project works with; before it starts, what was chosen for its folder last time. Null: a new folder. */
  choices?: AutoChoices | null;
  /** Free services at their limit right now. */
  resting?: RestingService[];
  /** This is one agent's own conversation in that Auto project. */
  parent: string | null;
};
/** One model on offer, for the user's own choice. */
export type AutoChoice = Pick<AutoCandidate, 'runtime' | 'route' | 'model' | 'modelName' | 'efforts' | 'cost' | 'points' | 'usedPercent' | 'privacy'>;
export interface AutoOperations {
  'auto.state': { input: { chatId: string }; output: AutoView };
  /** Show Auto (or the ordinary conversation) for this chat. */
  'auto.open': { input: { chatId: string; open: boolean }; output: boolean };
  'auto.start': { input: { chatId: string; statement: string; options: AutoOptions; attachments?: string[] }; output: AutoView };
  /** An instruction, feedback or an answer. A finished or stopped run continues with it. */
  'auto.say': { input: { chatId: string; text: string; attachments?: string[] }; output: AutoView };
  /** Go on from the talk to the plan, or approve the plan. */
  'auto.next': { input: { chatId: string }; output: AutoView };
  /** Use a skill of the plan or not, and whether agents get its scripts. Only before the plan is approved. */
  'auto.skill': { input: { chatId: string; id: string; on?: boolean; scripts?: boolean }; output: AutoView };
  /** Use a plugin of the plan or not, tick its tools, or add one that is not there yet. */
  'auto.plugin': { input: { chatId: string; id: string; on?: boolean; tool?: { name: string; on: boolean }; add?: boolean; get?: { tool: string; yes: boolean }; connect?: PlanConnect }; output: AutoView };
  /** Allow or refuse one change outside the project. */
  'auto.click': { input: { chatId: string; id: string; allow: boolean }; output: AutoView };
  /** Show the project's page in Milo's browser. */
  'auto.preview': { input: { chatId: string }; output: boolean };
  /** The last pictures of the page, as data addresses. */
  'auto.looks': { input: { chatId: string }; output: { name: string; image: string }[] };
  'auto.pause': { input: { chatId: string }; output: AutoView };
  'auto.resume': { input: { chatId: string }; output: AutoView };
  /** Use only this account of an agent (null: Jev or Milo picks). Only the user changes this, never a limit. */
  'auto.account': { input: { chatId: string; runtime: AutoRuntime; route: CliRoute | null }; output: AutoView };
  /** What happened in any project since then, for popups wherever the user is in Milo. */
  'auto.news': { input: { after: string }; output: { chatId: string; title: string; /** From several agents in an ordinary conversation, not from an Auto project. */ team?: boolean; items: AutoNews[] }[] };
  /** A word to one agent at work: it stops, reads it and goes on in the same conversation. */
  'auto.guide': { input: { chatId: string; agent: string; text: string }; output: AutoView };
  /** One step: rest, go on, work on it yourself, or hand it back. */
  'auto.step': { input: { chatId: string; stepId: string; action: 'hold' | 'go' | 'take' | 'back' }; output: AutoView };
  /** The models that could do this step, or lead (null). */
  'auto.models': { input: { chatId: string; stepId: string | null }; output: AutoChoice[] };
  'auto.model': { input: { chatId: string; stepId: string | null; runtime: AutoRuntime; route: CliRoute; model: string; effort: string | null }; output: AutoView };
  /** A sign-in: show its page in Milo's browser, say that it is done, or go on without it. */
  'auto.login': { input: { chatId: string; loginId: string; action: 'open' | 'done' | 'skip'; values?: Record<string, string> }; output: AutoView };
  /** More of the plan for this project, or on with free models only. */
  'auto.budget': { input: { chatId: string; budget: number | 'free' }; output: AutoView };
  /** Which models may work in this project from the next choice on. */
  'auto.choices': { input: { chatId: string; team?: AutoTeam; share?: boolean; freeLead?: boolean }; output: AutoView };
  /** Who picks the agents of this project from the next choice on. Before it starts: in new projects. */
  'auto.picker': { input: { chatId: string; picker: Picker }; output: AutoView };
  'auto.stop': { input: { chatId: string }; output: AutoView };
}

/**
 * Small slips of a model in otherwise good JSON: line breaks and quotes inside a text that are not escaped, and a
 * comma too many, a closing bracket forgotten. Nothing is guessed about the content, and the result is checked like any other answer.
 */
export function mendJson(text: string) {
  let out = '';
  let inside = false;
  /** The closing brackets that are still to come, the nearest last. */
  const open: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (!inside) {
      if (c === '{' || c === '[') open.push(c === '{' ? '}' : ']');
      if (c === '}' || c === ']') {
        if (!open.includes(c)) continue;
        // "}]" where only "]}" can stand: two brackets changed places.
        const next = c === '}' && open.at(-1) === ']' && open.at(-2) === '}' && open.at(-3) === '}' && /^\s*\]/.exec(text.slice(i + 1, i + 200));
        if (next) {
          out += ']}';
          open.splice(-2);
          i += next[0].length;
          continue;
        }
        while (open.at(-1) !== c) out += open.pop();
        open.pop();
      }
      if (c === ',' && /^\s*[}\]]/.test(text.slice(i + 1, i + 200))) continue;
      if (c === '"') inside = true;
      out += c;
    } else if (c === '\\') {
      const next = text[++i] ?? '';
      out += /["\\/bfnrtu]/.test(next) ? c + next : `\\\\${next}`;
    } else if (c === '"') {
      // A quote ends the text only where JSON goes on after it.
      const rest = text.slice(i + 1, i + 200);
      if (/^\s*(?:[}\]]|:|$|,\s*(?:["{[\]}\d-]|true|false|null))/.test(rest)) {
        inside = false;
        out += c;
      } else out += '\\"';
    } else out += c === '\n' ? '\\n' : c === '\r' ? '' : c === '\t' ? '\\t' : c;
  }
  // Brackets that are open at the end stay open: such an answer was cut off, and something may be missing.
  return out;
}

/** Of an answer that gives its object twice, one after the other, the last one. Null when that one is not complete. */
function lastObject(text: string): string | null {
  let last: string | null = null;
  for (let from = text.indexOf('{'); from >= 0; ) {
    let depth = 0;
    let inside = false;
    let end = -1;
    for (let i = from; i < text.length && end < 0; i++) {
      const c = text[i];
      if (inside) {
        if (c === '\\') i++;
        else if (c === '"') inside = false;
      } else if (c === '"') inside = true;
      else if (c === '{' || c === '[') depth++;
      else if ((c === '}' || c === ']') && --depth === 0) end = i + 1;
    }
    if (end < 0) return null;
    last = text.slice(from, end);
    from = text.indexOf('{', end);
  }
  return last;
}

/** The last JSON object in an agent's answer, checked against what was asked for. */
export function readAnswer<T>(text: string, schema: z.ZodType<T>): { ok: true; value: T } | { ok: false; error: string } {
  const blocks = [...text.matchAll(/```(?:json)?\s*\n([\s\S]*?)\n\s*```/g)].map((m) => m[1]).reverse();
  const from = text.indexOf('{');
  // Prompts inside the JSON can hold code fences of their own, so the whole span is tried as well.
  if (from >= 0) blocks.push(text.slice(from, text.lastIndexOf('}') + 1));
  const last = from >= 0 && lastObject(text);
  if (last && !blocks.includes(last)) blocks.push(last);
  let error = 'There was no JSON object in the answer.';
  for (const block of blocks) {
    let value: unknown;
    try {
      value = JSON.parse(block);
    } catch (e) {
      try {
        value = JSON.parse(mendJson(block));
      } catch {
        error = `The JSON could not be read: ${(e as Error).message}`;
        continue;
      }
    }
    const parsed = schema.safeParse(value);
    if (parsed.success) return { ok: true, value: parsed.data };
    error = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || 'answer'}: ${i.message}`).join('; ');
  }
  return { ok: false, error };
}

export const checkText = (c: AutoCheck) => (c.type === 'command' ? c.command : `${c.path} exists`);
