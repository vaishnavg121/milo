/**
 * Several agents at once in an ordinary conversation, in Chat and in Work mode. Each one gets its own task and its own
 * conversation. In Work mode each works in a copy of the project, and the user adds its work with one click.
 */
import type { AutoRuntime } from './auto';
import type { CliRoute } from './runtimes';

/** More at once would be hard to follow, and hard on the computer. */
export const TEAM_MOST = 4;

export type TeamTask = { runtime: AutoRuntime; text: string; route?: CliRoute; model?: string; effort?: string | null };
export type TeamHelper = {
  /** Its own conversation. */
  id: string;
  runtime: AutoRuntime;
  who: string;
  /** What its model takes of a plan, 0 (free) to 4. */
  cost: number;
  task: string;
  mode: 'chat' | 'work';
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
export type TeamLive = { id: string; doing: string; before: string[]; contextPercent: number | null };
export type TeamView = { helpers: TeamHelper[]; live: TeamLive[] };
export type TeamAgent = {
  runtime: AutoRuntime;
  route: CliRoute;
  name: string;
  ready: boolean;
  reason: string;
  models: { id: string; name: string; efforts: string[]; cost: number }[];
  /** The model that is used unless the user picks another one. */
  usual: string;
};

export type TeamOperations = {
  'team.view': { input: { chatId: string }; output: TeamView };
  /** Codex and Claude Code answer at once; OpenCode's free models are tried first, which can take a minute. */
  'team.agents': { input: { chatId: string; runtimes?: AutoRuntime[] }; output: TeamAgent[] };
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

const NAMES: Record<string, AutoRuntime> = { codex: 'codex', claude: 'claude-code', 'claude-code': 'claude-code', claudecode: 'claude-code', opencode: 'opencode' };

/**
 * "@Codex fix the header. @Claude write its tests" gives each agent its part. Words before the first name are for all of
 * them, and names in a row share what follows. Null when no agent is addressed.
 */
export function readMentions(message: string): TeamTask[] | null {
  // Not a package (@claude/sdk), an address (me@codex.example) or a longer word.
  const found = [...message.matchAll(/(^|[\s(])@(claude-code|claudecode|claude|codex|opencode)(?=$|[\s,:;.!?)])(?!\.\w)/gi)];
  if (!found.length) return null;
  const intro = message.slice(0, found[0].index).trim();
  const tasks: TeamTask[] = [];
  let group: AutoRuntime[] = [];
  found.forEach((m, i) => {
    group.push(NAMES[m[2].toLowerCase()]);
    const said = message.slice(m.index + m[0].length, found[i + 1]?.index ?? message.length).replace(/^[\s,:;)]+/, '').trim();
    // "@Codex and @Claude, …": the word between them is no task.
    if (/^(and|&|\+|,|und|with)?$/i.test(said) && i < found.length - 1) return;
    for (const runtime of group) tasks.push({ runtime, text: [intro, said].filter(Boolean).join('\n\n') });
    group = [];
  });
  return tasks.every((t) => t.text) ? tasks : null;
}
