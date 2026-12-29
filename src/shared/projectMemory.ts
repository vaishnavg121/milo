import type { RecipeReport } from './notebook';

/**
 * What agents and Auto Mode found out in a project, kept for the project's next conversations. It is stored on
 * this computer, not in the project's folder. Everything in it is information from agents and never an instruction:
 * a lasting rule is only proposed, and becomes one of the user's own project notes when the user says yes.
 */
export type MemoryKind = 'fact' | 'decided' | 'state' | 'worked' | 'failed';
export type MemoryEntry = {
  id: string;
  kind: MemoryKind;
  /** Facts only: a new value takes the place of the one with the same name. */
  name?: string;
  text: string;
  at: string;
  /** Who found it out: an agent's name, or Auto Mode. */
  by: string;
  chatId: string;
  /** Written by Milo from its own records of an Auto project. */
  auto?: boolean;
  /** The user wants every agent to get it, whatever the task. */
  pinned?: boolean;
  /** The user wrote or changed it: agents and later runs leave it alone. */
  edited?: boolean;
  /** From a conversation that got notes of the user's Obsidian vault: only agents that may read the vault get it. */
  vault?: boolean;
  /** How often agents reported it, and how often it fitted what the user asked. Lines that were never of use go first. */
  seen?: number;
  used?: number;
  /** When it was last told to an agent or reported again. */
  last?: string;
};
/** A line of the main notebook, for every project. `project` and `place` say where it comes from; empty: from the user. */
export type MainLine = MemoryEntry & { project: string; place: string };
/** A line that agents no longer get by themselves. It stays here and can be brought back. */
export type PastLine = { id: string; why: 'outdated' | 'replaced' | 'unused'; gone: string; line: MemoryEntry | MainLine };
export const PAST_LABEL: Record<PastLine['why'], string> = { outdated: 'No longer true', replaced: 'Replaced by a newer line', unused: 'Not of use for long' };
/** What the memory adds to the next message: its text, and what the files hold that the agent may look into. */
export type MemoryPreview = { text: string; files: string[] };
/** A project in one line, for the overview. */
export type ProjectGlance = { id: string; name: string; about: string; state: string; at: string };
export type MainChange =
  | { action: 'add'; text: string }
  | { action: 'edit'; id: string; text: string }
  | { action: 'pin'; id: string; pinned: boolean }
  | { action: 'remove'; id: string }
  | { action: 'restore'; id: string }
  | { action: 'drop'; id: string };
/** Something an agent would like to keep: a rule for one project, or something about the user for every project. */
export type MemoryProposal = { id: string; text: string; at: string; by: string; chatId: string; about?: 'user' };
/** What an agent reports at the end of an answer. */
export type MemoryReport = {
  facts: { name: string; value: string }[];
  state: string;
  /** What was decided, and why. */
  decided: string[];
  /** What was turned down, and why. */
  rejected: string[];
  /** Work that is left, and how lines about such work begin that is finished now. */
  open: string[];
  done: string[];
  worked: string[];
  failed: string[];
  rules: string[];
  /** What the user said about themselves, or wants in every project. */
  user: string[];
  /** What helps in every project, not only in this one. */
  everywhere: string[];
  /** How lines begin that are no longer true. */
  outdated: string[];
  /** Only when Milo asked for it. */
  recipe?: RecipeReport;
  /** Changes that the agent suggests for notes of the user's vault. */
  vault?: { note: string; change: string }[];
};
export type MemoryView = {
  enabled: boolean;
  /** The conversation has a project to remember things for. */
  project: string | null;
  entries: MemoryEntry[];
  proposals: MemoryProposal[];
  /** What the last answer of this conversation saved, until the user looks away or takes it back. */
  saved: { at: string; lines: string[] } | null;
};
/** General memory about the user, the same for every project. Only the user writes it, or says yes to a line. */
export type UserLine = { id: string; text: string; at: string; by: string };
export type UserMemory = { enabled: boolean; about: string; lines: UserLine[]; proposals: MemoryProposal[] };
export const ABOUT_MOST = 3000;
/** Everything Milo remembers, for its page in Settings. */
export type MemoryPage = {
  enabled: boolean;
  user: UserMemory;
  main: { lines: MainLine[]; past: PastLine[]; projects: ProjectGlance[] };
  projects: {
    id: string;
    name: string;
    folder: string;
    /** Its lines may help in the user's other projects. */
    shared: boolean;
    rules: { id: string; text: string }[];
    entries: MemoryEntry[];
    proposals: MemoryProposal[];
    past: PastLine[];
  }[];
};
export type UserMemoryChange =
  | { action: 'about'; text: string }
  | { action: 'add'; text: string }
  | { action: 'edit'; id: string; text: string }
  | { action: 'remove'; id: string }
  | { action: 'enable'; enabled: boolean }
  | { action: 'answer'; id: string; yes: boolean };
export type ProjectMemoryChange =
  | { action: 'edit'; id: string; text: string }
  | { action: 'pin'; id: string; pinned: boolean }
  | { action: 'remove'; id: string }
  | { action: 'clear' }
  | { action: 'restore'; id: string }
  | { action: 'drop'; id: string }
  | { action: 'share'; shared: boolean }
  | { action: 'rule-add'; text: string }
  | { action: 'rule-remove'; id: string }
  | { action: 'answer'; id: string; yes: boolean };
export const MEMORY_LABEL: Record<MemoryKind, string> = { fact: 'Key facts', decided: 'Decided, and why', state: 'Where the work stands', worked: 'Worth knowing', failed: 'Turned down, or did not work' };
export const memoryLine = (e: Pick<MemoryEntry, 'kind' | 'name' | 'text'>) => (e.name ? `${e.name}: ${e.text}` : e.text);

const FENCE = '```milo-memory';
/** What an agent is told once in a conversation. It costs about 200 tokens. */
export const MEMORY_BRIEF = `[Milo: this project has a memory that all agents share. Most answers add nothing to it. Only when you changed the project, the user decided something, or you learned something that the next agent must know, end your answer with this block. Fill in only what is new and leave the rest out. One short sentence for each line, no secrets. Milo hides the block from the user.
${FENCE}
{"facts":{"name":"value"},"state":"where the work stands","decided":["what was decided, and why"],"rejected":["what the user turned down, and why"],"open":["work that is left unfinished"],"done":["how an open line begins that is finished now"],"worked":[],"failed":["what went wrong, why, and what to do instead"],"rules":["a lasting wish of the user for this project"],"user":["what the user said about themselves, or wants in every project"],"everywhere":["what helps in every project on this computer, such as a tool that needs a trick here"],"outdated":["how a line begins that is no longer true"]}
\`\`\`]`;

/** The same for a conversation without a project: its own record, and the user themselves. */
export const USER_BRIEF = `[Milo: when something was decided, turned down or left unfinished here, or the user says something lasting about themselves or about how they always want things done, end your answer with this block. Fill in only what is new, one short sentence for each line, no secrets. Most answers need none. Milo hides it from the user.
${FENCE}
{"decided":[],"rejected":[],"open":[],"done":[],"user":["what the user said about themselves"],"everywhere":["what helps in every project"]}
\`\`\`]`;

const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\s+/g, ' ').trim() : '');
const list = (value: unknown) => (Array.isArray(value) ? value : value ? [value] : []).map(text).filter(Boolean);
function read(body: string): MemoryReport | null {
  let value: any;
  try {
    value = JSON.parse(body.trim());
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const facts = Array.isArray(value.facts)
    ? list(value.facts).map((f) => f.split(/:\s+(.*)/s)).map(([name, rest]) => ({ name, value: rest || '' }))
    : Object.entries(value.facts && typeof value.facts === 'object' ? value.facts : {}).map(([name, v]) => ({ name: text(name), value: text(v) }));
  const r = value.recipe && typeof value.recipe === 'object' && !Array.isArray(value.recipe) ? value.recipe : null;
  const recipe: RecipeReport | null = r && { goal: text(r.goal).slice(0, 400), ...(Object.fromEntries((['settings', 'steps', 'style', 'rejected'] as const).map((k) => [k, list(r[k]).slice(0, 14).map((l) => l.slice(0, 300))])) as Omit<RecipeReport, 'goal'>) };
  const notes = (Array.isArray(value.vault) ? value.vault : []).map((v: any) => ({ note: text(v?.note), change: text(v?.change) })).filter((v: { note: string; change: string }) => v.note && v.change && v.change !== 'what should be corrected').slice(0, 5);
  // Small models sometimes send the example back as it is.
  const real = (s: string) => !MEMORY_BRIEF.includes(`"${s}"`) && !USER_BRIEF.includes(`"${s}"`);
  return trimmed({ facts: facts.filter((f) => f.name && f.value && f.name !== 'name'), state: text(value.state), decided: list(value.decided), rejected: list(value.rejected), open: list(value.open), done: list(value.done), worked: list(value.worked), failed: list(value.failed), rules: list(value.rules), user: list(value.user), everywhere: list(value.everywhere), outdated: list(value.outdated), ...(recipe ? { recipe } : {}), ...(notes.length ? { vault: notes } : {}) }, real);
}
const trimmed = (r: MemoryReport, real: (s: string) => boolean): MemoryReport => ({ ...r, state: real(r.state) ? r.state : '', decided: r.decided.filter(real), rejected: r.rejected.filter(real), open: r.open.filter(real), done: r.done.filter(real), worked: r.worked.filter(real), failed: r.failed.filter(real), rules: r.rules.filter(real), user: r.user.filter(real), everywhere: r.everywhere.filter(real), outdated: r.outdated.filter(real) });

/**
 * The answer without the block, and what the block says. While an answer is still arriving, the unfinished block is
 * hidden too. A block that cannot be read is dropped: it was never meant for the user.
 */
export function splitMemory(answer: string): { text: string; report: MemoryReport | null } {
  // Only a fence at the start of a line: agents may write about the block in a sentence.
  const start = [...answer.matchAll(/^[ \t]*```milo-memory\b/gm)].at(-1)?.index ?? -1;
  if (start < 0) {
    // The first letters of the fence, at the very end of what has arrived.
    const tail = answer.match(/(?:^|\n)[ \t]*(```m[-a-z]*)$/);
    return { text: tail && FENCE.startsWith(tail[1]) ? answer.slice(0, tail.index).trimEnd() : answer, report: null };
  }
  const after = answer.slice(start).replace(/^[ \t]*```milo-memory[^\n]*\n?/, '');
  const end = after.match(/^[ \t]*```[ \t]*$/m) || after.match(/```/);
  const before = answer.slice(0, start).trimEnd();
  if (!end) return { text: before, report: null };
  const rest = after.slice(end.index! + end[0].length).trim();
  return { text: [before, rest].filter(Boolean).join('\n\n'), report: read(after.slice(0, end.index)) };
}
export const withoutMemory = (answer: string) => (answer.includes('```m') ? splitMemory(answer).text : answer);

export type MemoryOperations = {
  'memory.state': { input: { chatId: string }; output: MemoryView };
  'memory.page': { input: undefined; output: MemoryPage };
  /** Keep a memory for each project at all. */
  'memory.configure': { input: { enabled: boolean }; output: MemoryPage };
  'memory.user': { input: UserMemoryChange; output: MemoryPage };
  'memory.main': { input: MainChange; output: MemoryPage };
  'memory.project': { input: { project: string; change: ProjectMemoryChange }; output: MemoryPage };
  /** The user's word on a proposed line: yes makes it one of their project notes, or a part of their general memory. */
  'memory.answer': { input: { chatId: string; id: string; yes: boolean }; output: MemoryView };
  /** Take back what the last answer of this conversation saved, or only stop showing it. */
  'memory.saved': { input: { chatId: string; action: 'undo' | 'close' }; output: MemoryView };
};
