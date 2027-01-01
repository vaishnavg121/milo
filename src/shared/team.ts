/**
 * Several agents at once in an ordinary conversation, in Chat and in Work mode. Each one gets its own task and its own
 * conversation. In Work mode each works in a copy of the project, and the user adds its work with one click.
 */
import { autoLabel, type AutoRuntime } from './auto';
import type { PlanStep } from './agentEvents';
import type { CliRoute } from './runtimes';

/** More at once would be hard to follow, and hard on the computer. */
export const TEAM_MOST = 4;

/** Everyone who can be called in a conversation. Cursor only reads and answers, so it is there in Chat mode. */
export type TeamRuntime = AutoRuntime | 'cursor';
export const TEAM_RUNTIMES = ['codex', 'claude-code', 'opencode', 'cursor'] as const satisfies readonly TeamRuntime[];
export const teamLabel: Record<TeamRuntime, string> = { ...autoLabel, cursor: 'Cursor' };

/** What a person sees when calling one: the free models are found under what they are, not under the program that runs them. */
export const callLabel: Record<TeamRuntime, string> = { ...teamLabel, opencode: 'Free models' };

export type TeamTask = { runtime: TeamRuntime; text: string; route?: CliRoute; model?: string; effort?: string | null };
export type TeamHelper = {
  /** Its own conversation. */
  id: string;
  runtime: TeamRuntime;
  who: string;
  /** What its model takes of a plan, 0 (free) to 4. Null when that is not known. */
  cost: number | null;
  task: string;
  mode: 'chat' | 'work';
  /** The message it was called in: those of one message stand side by side. */
  round?: string;
  status: 'working' | 'done' | 'failed' | 'stopped';
  startedAt: string;
  endedAt: string | null;
  /** Its latest answer. */
  text: string;
  /** Why it did not finish. */
  problem: string;
  /** What Milo did not let it do, because nobody was asked. */
  refused: string[];
  /** Changed files in its copy that are not in the project yet. */
  files: string[];
  /** Files it removed in its copy. Milo never removes them from the project. */
  removed: string[];
  /** Added to the project at this time. */
  addedAt: string | null;
  /** Files that also changed in the project meanwhile, on the same lines. */
  conflicts: string[];
};
/** `text` is the answer as far as it is written. */
export type TeamLive = { id: string; doing: string; text: string; before: string[]; contextPercent: number | null; tasks?: PlanStep[]; taskSource?: 'plan' | 'actions'; taskStartedAt?: number | null };
export type TeamView = { helpers: TeamHelper[]; live: TeamLive[] };
export type TeamAgent = {
  runtime: TeamRuntime;
  route: CliRoute;
  name: string;
  /** The name of the account, when there are several. */
  account: string;
  ready: boolean;
  reason: string;
  /** Its plan is used up until then. */
  full?: string | null;
  models: { id: string; name: string; efforts: string[]; cost: number | null; service?: string }[];
  /** The model that is used unless the user picks another one. */
  usual: string;
};

export type TeamOperations = {
  'team.view': { input: { chatId: string }; output: TeamView };
  /** Codex and Claude Code answer at once; OpenCode's free models are tried first, which can take a minute. */
  'team.agents': { input: { chatId: string; runtimes?: TeamRuntime[] }; output: TeamAgent[] };
  'team.start': { input: { chatId: string; tasks: TeamTask[]; message?: string; attachments?: string[] }; output: TeamView };
  /** A word to one agent: while it works it stops, reads it and goes on; afterwards it is its next task. */
  'team.tell': { input: { chatId: string; helper: string; text: string }; output: TeamView };
  'team.stop': { input: { chatId: string; helper: string }; output: TeamView };
  /** Puts its changes into the project. Nothing is written when lines clash; `sort` lets the agent bring both together. */
  'team.add': { input: { chatId: string; helper: string; sort?: boolean }; output: TeamView };
  'team.diff': { input: { chatId: string; helper: string }; output: string };
  /** Takes its card away, and its copy of the project with it. */
  'team.dismiss': { input: { chatId: string; helper: string }; output: TeamView };
};

const NAMES: Record<string, TeamRuntime> = { codex: 'codex', claude: 'claude-code', 'claude-code': 'claude-code', claudecode: 'claude-code', opencode: 'opencode', free: 'opencode', cursor: 'cursor' };
/** What Milo writes into the message for an agent. */
export const TOKEN: Record<TeamRuntime, string> = { codex: '@Codex', 'claude-code': '@Claude', opencode: '@Free', cursor: '@Cursor' };

export type Mention = { /** As it stands in the message: "@Codex", or "@Codex-2" for a second one. */ token: string; runtime: TeamRuntime; /** Its task; empty while the user has not written it yet. */ text: string };

/**
 * "@Codex fix the header. @Claude write its tests" gives each agent its part. Words before the first name are for all of
 * them, and names in a row share what follows.
 */
export function mentionsIn(message: string): Mention[] {
  // Not a package (@claude/sdk), an address (me@codex.example) or a longer word.
  const found = [...message.matchAll(/(^|[\s(])(@(claude-code|claudecode|claude|codex|opencode|free|cursor)(?:-[2-9])?)(?=$|[\s,:;.!?)])(?!\.\w)/gi)];
  if (!found.length) return [];
  const intro = message.slice(0, found[0].index).trim();
  const mentions: Mention[] = [];
  let group: Omit<Mention, 'text'>[] = [];
  found.forEach((m, i) => {
    group.push({ token: m[2], runtime: NAMES[m[3].toLowerCase()] });
    const said = message.slice(m.index + m[0].length, found[i + 1]?.index ?? message.length).replace(/^[\s,:;)]+/, '').trim();
    // "@Codex and @Claude, …": the word between them is no task.
    if (/^(and|&|\+|,|und|with)?$/i.test(said) && i < found.length - 1) return;
    for (const one of group) mentions.push({ ...one, text: [intro, said].filter(Boolean).join('\n\n') });
    group = [];
  });
  return mentions;
}
/** The same as tasks. Null when no agent is addressed, or one has nothing to do. */
export function readMentions(message: string): TeamTask[] | null {
  const mentions = mentionsIn(message);
  return mentions.length && mentions.every((m) => m.text) ? mentions.map(({ runtime, text }) => ({ runtime, text })) : null;
}

/** Whether the beginning of a name, "op" or "free", means this one. */
export const isCalled = (r: TeamRuntime, query: string) => [callLabel[r], teamLabel[r], r].some((name) => name.toLowerCase().startsWith(query));

/** The "@…" that is being written right before the cursor, and where it starts. */
export function mentionAt(message: string, cursor: number): { start: number; query: string } | null {
  const m = /(^|[\s(])@([a-z][a-z -]{0,11})?$/i.exec(message.slice(0, cursor));
  if (!m) return null;
  const query = (m[2] || '').toLowerCase();
  // "@Free " and "@Claude " are finished, although "free models" and "claude code" begin like that.
  if (query.endsWith(' ') && NAMES[query.trim()]) return null;
  if (/^[a-z]/.test(message.slice(cursor)) || !('milo'.startsWith(query) || TEAM_RUNTIMES.some((r) => isCalled(r, query) || TOKEN[r].slice(1).toLowerCase() === query))) return null;
  return { start: m.index + m[1].length, query };
}
/** The name for one more agent: a second Codex is "@Codex-2", so that each keeps its own model. */
export function freeToken(message: string, runtime: TeamRuntime): string {
  const used = new Set(mentionsIn(message).map((m) => m.token.toLowerCase()));
  for (let n = 1; ; n++) {
    const token = n === 1 ? TOKEN[runtime] : `${TOKEN[runtime]}-${n}`;
    if (!used.has(token.toLowerCase())) return token;
  }
}
