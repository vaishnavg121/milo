import { z } from 'zod';
import type { AutoTeam } from './auto';
import type { PlanPlugin } from './miloPlugins';
import { PLACES, POST_PLACES, type PostAccount, type PostMoney, type PostPlace, type RoutinePost } from './posts';
import type { PlanSkill, SkillText } from './skills';
import { WORK_KINDS } from './workModels';

/**
 * Routines: work that repeats at the times the user chose. The user decides the rules once, in a conversation; Milo keeps
 * them as settings and follows them itself, so no model can forget or bend one.
 */
export const ROUTINE_LIMITS = { all: 40, steps: 6, times: 6, runs: 60, sources: 5, /** Of all files that a run gets to read. */ sourceBytes: 200_000_000, sourceFiles: 2000 } as const;

const line = (max: number) => z.string().trim().min(1).max(max);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const day = z.string().regex(/^\d{4}-\d\d-\d\d$/);

/** When it runs. `ready`: the result is there by then; `start`: the work begins then. */
export const routineTimeSchema = z.object({
  mode: z.enum(['ready', 'start']),
  times: z.array(clock).min(1).max(ROUTINE_LIMITS.times).transform((t) => [...new Set(t)].sort()),
  repeat: z.enum(['week', 'month']),
  /** Of the week, 1 is Monday; or of the month, where 31 also means the last day of a shorter one. */
  days: z.array(z.number().int().min(1).max(31)).min(1).max(31).transform((d) => [...new Set(d)].sort((a, b) => a - b)),
  /** No runs from the first to the last of these days, such as exams. */
  pauses: z.array(z.object({ from: day, to: day })).max(20).default([]),
}).refine((t) => t.repeat === 'month' || t.days.every((d) => d <= 7), 'A week has seven days.')
  .refine((t) => t.pauses.every((p) => p.from <= p.to), 'A pause ends after it begins.');
export type RoutineTime = z.infer<typeof routineTimeSchema>;

/** What the user decides. The first choice of each is what Milo suggests. */
export const RULES = {
  missed: { ask: 'If the PC was off at that time, what then?', name: 'A missed time', options: { later: 'Do it later that day, up to 3 hours after', day: 'Do it any time later that day', skip: 'Skip it', next: 'Do it on the next day without a run', double: 'Do two the next time', ask: 'Ask me' } },
  several: { ask: 'And if several times were missed?', name: 'Several missed times', options: { newest: 'Do only the newest', all: 'Do all of them, one after another', none: 'Do none of them', ask: 'Ask me' } },
  fails: { ask: 'If a part does not work, even after more tries with another model?', name: 'A part that fails', options: { ask: 'Ask me', without: 'Leave that part out and go on', stop: 'Stop this run and tell me' } },
  limit: { ask: 'If the models are at their limit?', name: 'Models at their limit', options: { other: 'Use another one that I allow, or wait for one', skip: 'Skip this time', paid: 'Use Codex or Claude for the rest', ask: 'Ask me' } },
  check: { ask: 'How strictly should the result be checked?', name: 'The check', options: { judge: 'A second model checks style and facts', faults: 'Only that it is complete', me: 'A second model checks it, and I look at it too' } },
  input: { ask: 'Do you want to say something before each run, such as the subject?', name: 'Input from you', options: { never: 'No, work alone', before: 'Yes, ask me the evening before' } },
  silent: { ask: 'And if you do not answer in time?', name: 'No answer from you', options: { without: 'Go on without me', skip: 'Skip this time' } },
  busy: { ask: 'If Milo mode is at work on something else at that time?', name: 'Milo is busy', options: { routine: 'The routine waits', work: 'The other work pauses until the routine is done' } },
  tell: { ask: 'What should Milo tell you?', name: 'Notifications', options: { all: 'When it is done, and when it needs me', asks: 'Only when it needs me or something failed', none: 'Nothing. I look myself' } },
  post: { ask: 'Who posts what it writes?', name: 'Posting', options: { yes: 'Milo, after my yes to each one', me: 'I post it myself', self: 'Milo by itself, half an hour after I could see it' } },
  unsaid: { ask: 'And if you do not say yes in time?', name: 'No yes from you', options: { hold: 'Keep it and remind me once', post: 'Post it after 3 hours', drop: 'Drop it after a day' } },
  learn: { ask: 'Should it learn from what you change in a post?', name: 'Your changes to posts', options: { yes: 'Learn from them for the next ones', no: 'Do not use them' } },
  quiet: { ask: 'Should it be quiet at night, from 22:00 to 7:00?', name: 'Quiet at night', options: { night: 'Yes, tell me in the morning', no: 'No, tell me at once' } },
} as const;
export type RuleKey = keyof typeof RULES;
export type RoutineRules = { [K in RuleKey]: keyof (typeof RULES)[K]['options'] };
export const RULE_KEYS = Object.keys(RULES) as RuleKey[];
export const SUGGESTED = Object.fromEntries(RULE_KEYS.map((k) => [k, Object.keys(RULES[k].options)[0]])) as RoutineRules;
export const ruleText = (key: RuleKey, value: string) => (RULES[key].options as Record<string, string>)[value] || value;
const rules = z.object(Object.fromEntries(RULE_KEYS.map((k) => [k, z.enum(Object.keys(RULES[k].options) as [string, ...string[]])])));
export const routineRulesSchema = rules.partial().strict() as unknown as z.ZodType<Partial<RoutineRules>>;

/** One part of the work, the same every time. Its result is a file, so that Milo can see that it is there. */
export const routineStepSchema = z.object({
  title: line(120),
  /** Everything an agent needs to know that never saw the conversation. */
  goal: line(4000),
  /** The file it writes, inside the folder of the run. */
  file: line(120).transform((f) => f.replaceAll('\\', '/').replace(/^(\.?\/)+/, '')).refine((f) => !/(^|\/)\.\.(\/|$)|[:*?"<>|]/.test(f) && /\.\w{1,8}$/.test(f), 'Give a plain file name with an ending, such as news.md.'),
  work: z.enum(WORK_KINDS).nullish().catch(null),
  difficulty: z.enum(['easy', 'normal', 'hard']).catch('normal').default('normal'),
  plugins: z.array(line(100)).max(3).nullish().catch(null),
  /** Guides that its agent gets, by their ids. */
  skills: z.array(line(100)).max(4).nullish().catch(null),
});
export type RoutineStep = z.infer<typeof routineStepSchema>;

/** Where a routine posts: a step writes the file for it. */
export const placesOf = (steps: Pick<RoutineStep, 'file'>[]): PostPlace[] => PLACES.filter((p) => steps.some((s) => s.file.toLowerCase() === POST_PLACES[p].file));
/** The rules that mean something for this routine. */
export const rulesFor = (r: { steps: Pick<RoutineStep, 'file'>[]; rules: RoutineRules }): RuleKey[] => {
  const posts = placesOf(r.steps).length > 0;
  return RULE_KEYS.filter((k) => (k === 'silent' ? r.rules.input === 'before' : k === 'post' || k === 'learn' ? posts : k === 'unsaid' ? posts && r.rules.post === 'yes' : true));
};

export type RoutineModels = { team: AutoTeam; share: boolean; /** Percent of a week's plan that one run may use of each service. */ budget: number };
export type RoutineQuestion = { id: string; text: string; options: string[]; /** One of the rules: the options are its choices. */ rule?: RuleKey; answer?: string };
export type RoutineRunStatus = 'running' | 'waiting' | 'asks' | 'done' | 'failed' | 'skipped' | 'stopped';
export type RoutineRun = {
  id: string;
  /** Its conversation, where everything can be read. Null when it never began. */
  chatId: string | null;
  /** The planned time; for one that the user began, that moment. */
  slot: string;
  trial?: boolean;
  status: RoutineRunStatus;
  startedAt: string;
  endedAt?: string;
  /** Working time, without waiting for the user. */
  ms?: number;
  note: string;
  /** Its folder inside the routine's own, such as `results/2026-12-30_07.00`. */
  folder?: string;
  files: string[];
  /** The beginning of the result, when it is a text. */
  text?: string;
  /** Who worked on it. */
  used?: string[];
  /** The user wants to look at each one. */
  look?: 'open' | 'good';
  /** What the user said for this one. */
  input?: string;
  /** Other work that was paused for it. */
  paused?: string;
};
/** A time that came and is not done yet. */
export type RoutineDue = { slot: string; /** Seen when it was time, so only other work held it up. */ onTime: boolean; /** Not before this. */ from: string; /** Given up after this. */ until: string; input?: string; asked?: boolean; decided?: boolean };
/** Something that waits for the user. */
export type RoutineAsk = { id: string; routineId: string; runId?: string; slot?: string; kind: 'missed' | 'input' | 'problem' | 'limit' | 'look' | 'post'; /** The post that waits. */ post?: string; text: string; options: { value: string; label: string }[]; /** An answer in their own words is possible. */ free?: boolean; at: string };
/** What a routine told its user: Windows shows it at once, a phone asks for it later. */
export type RoutineNews = { id: string; at: string; kind: 'ready' | 'failed' | 'asks'; routineId?: string; /** The question it is about. Once that is answered, nobody needs to hear of it. */ ask?: string; title: string; text: string };
/** `due`: when a phone should have heard of the next result, so that it can say if the computer stays silent. */
export type RoutinesForPhone = { news: RoutineNews[]; asks: string[]; due: { id: string; at: string }[]; /** Everything else that the user wants to hear of on the phone. */ more?: import('./tells').PhoneTell[]; /** Without a sound. */ silent?: boolean };
export type RoutineChange = { message: string; name?: string; about?: string; time?: RoutineTime; rules?: Partial<RoutineRules>; steps?: RoutineStep[]; style?: string };
export type RoutineState = 'planning' | 'asking' | 'summary' | 'off' | 'on';
export type Routine = {
  id: string;
  /** A conversation of its own that holds its folder and its planning. */
  chatId: string;
  name: string;
  wish: string;
  state: RoutineState;
  /** A model reads what the user said. */
  thinking?: boolean;
  /** Why the planning stopped, in plain words. */
  problem?: string;
  /** The planning goes on by itself then: every model was at its limit, or Milo was closed. */
  again?: string | null;
  talk: { by: 'user' | 'milo'; text: string }[];
  questions: RoutineQuestion[];
  /** How often the planning came back with more questions. */
  rounds: number;
  about: string;
  time: RoutineTime | null;
  rules: RoutineRules;
  /** Those the user decided themselves. */
  decided: RuleKey[];
  steps: RoutineStep[];
  /** Tone, length, look, words to avoid, examples: agents fill it in and do not invent it again. */
  style: string;
  plugins: PlanPlugin[];
  /** Chosen once, while it was planned, and the same in every run. */
  skills?: PlanSkill[];
  /** What Milo looked for on the internet. */
  skillWords?: string[];
  /** Milo looks for skills and reads them right now. */
  looking?: boolean;
  models: RoutineModels;
  /** Folders of the user that each run gets a fresh copy of. The originals are never touched. */
  sources: string[];
  /** What of the user's own files the work needs, in a few words, such as "your lecture notes". Empty when it needs none. */
  needs?: string;
  /** Finished results are copied there too. */
  deliver: string | null;
  /** The user saw the summary and said yes to it. */
  approved?: string;
  change?: RoutineChange | null;
  /** Every planned time up to here is dealt with. */
  seen: string;
  due: RoutineDue[];
  runs: RoutineRun[];
  createdAt: string;
};
export type RoutineShown = Omit<Routine, 'due' | 'seen' | 'chatId'> & { folder: string | null; next: string | null; /** When it begins, if that is earlier. */ begins: string | null; waits: string; expected: number; };
export type RoutinesView = {
  routines: RoutineShown[];
  asks: RoutineAsk[];
  /** What routines wrote for LinkedIn and X, the newest first. */
  posts: RoutinePost[];
  accounts: PostAccount[];
  money: PostMoney;
  /** Milo starts with Windows; null where that cannot be set, such as in a test build. */
  startsWithWindows: boolean | null;
  /** Seen from a phone: folders are chosen and opened on the computer, and only their names are here. */
  away?: true;
};
export interface RoutineOperations {
  'routines.view': { input: undefined; output: RoutinesView };
  'routines.create': { input: { wish: string; models?: RoutineModels }; output: RoutinesView };
  /** Words of the user: in the planning, or a change later on. */
  'routines.say': { input: { id: string; text: string }; output: RoutinesView };
  'routines.answer': { input: { id: string; answers: { id: string; text: string }[]; /** Milo's suggestions for everything that is still open. */ rest?: boolean }; output: RoutinesView };
  'routines.set': { input: { id: string; name?: string; time?: RoutineTime; rules?: Partial<RoutineRules>; models?: RoutineModels; style?: string; steps?: RoutineStep[]; plugin?: { id: string; on: boolean }; skill?: { id: string; on?: boolean; scripts?: boolean } }; output: RoutinesView };
  /** Shows Windows' own window for choosing a folder. */
  'routines.source': { input: { id: string; remove?: string }; output: RoutinesView };
  'routines.deliver': { input: { id: string; on: boolean }; output: RoutinesView };
  /** The yes to the summary, or to a change; `no` drops the change. */
  'routines.approve': { input: { id: string; change?: 'yes' | 'no' }; output: RoutinesView };
  'routines.switch': { input: { id: string; on: boolean }; output: RoutinesView };
  'routines.run': { input: { id: string; trial?: boolean }; output: RoutinesView };
  /** The planning that stopped, once more now. */
  'routines.again': { input: { id: string }; output: RoutinesView };
  'routines.stop': { input: { id: string }; output: RoutinesView };
  'routines.decide': { input: { ask: string; value: string; text?: string }; output: RoutinesView };
  /** Shows the folder of the routine, or a file of a run, in Windows. */
  'routines.open': { input: { id: string; run?: string; file?: string }; output: boolean };
  /** The whole text of a result. */
  'routines.read': { input: { id: string; run: string; file: string }; output: string };
  /** The whole text of a skill in its plan. */
  'routines.skill': { input: { id: string; skill: string }; output: SkillText };
  'routines.remove': { input: { id: string }; output: RoutinesView };
  'routines.windows': { input: { on: boolean }; output: RoutinesView };
  'posts.save': { input: { id: string; text: string }; output: RoutinesView };
  /** Goes out now, with these words when there are new ones. */
  'posts.send': { input: { id: string; text?: string }; output: RoutinesView };
  /** `done`: the user posted it, or it is there. `missing`: it is not there. `look`: Milo looks itself. `bare`: without its picture. */
  'posts.set': { input: { id: string; to: 'hold' | 'drop' | 'done' | 'missing' | 'look' | 'bare' }; output: RoutinesView };
  /** As a data address, small enough for a phone. */
  'posts.picture': { input: { id: string }; output: string | null };
  /** The service's own page, with the text filled in or copied. */
  'posts.page': { input: { id: string }; output: boolean };
  /** With the user's own app there; without `app`, the one that is known. */
  'posts.connect': { input: { place: PostPlace; app?: { id: string; secret?: string } }; output: RoutinesView };
  'posts.cancel': { input: undefined; output: RoutinesView };
  'posts.disconnect': { input: { place: PostPlace }; output: RoutinesView };
  'posts.money': { input: { most: number }; output: RoutinesView };
  /** Where the user makes their app. */
  'posts.console': { input: { place: PostPlace }; output: boolean };
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const list = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
export const dayName = (n: number) => DAYS[n - 1];
/** The times in words, such as “Ready by 07:00 every weekday”. */
export function timeText(t: RoutineTime) {
  const days = t.repeat === 'month' ? `on the ${list(t.days.map((d) => `${d}${d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'}`))} of each month`
    : t.days.length === 7 ? 'every day' : t.days.join() === '1,2,3,4,5' ? 'every weekday' : t.days.join() === '6,7' ? 'on weekends' : `on ${list(t.days.map(dayName))}`;
  return `${t.mode === 'ready' ? 'Ready by' : 'Starts at'} ${list(t.times)} ${days}`;
}
