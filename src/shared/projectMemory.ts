/**
 * What agents and Auto Mode found out in a project, kept for the project's next conversations. It is stored on
 * this computer, not in the project's folder. Everything in it is information from agents and never an instruction:
 * a lasting rule is only proposed, and becomes one of the user's own project notes when the user says yes.
 */
export type MemoryKind = 'fact' | 'state' | 'worked' | 'failed';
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
};
export type MemoryProposal = { id: string; text: string; at: string; by: string; chatId: string };
/** What an agent reports at the end of an answer. */
export type MemoryReport = {
  facts: { name: string; value: string }[];
  state: string;
  worked: string[];
  failed: string[];
  rules: string[];
  /** How lines begin that are no longer true. */
  outdated: string[];
};
export type MemoryView = {
  enabled: boolean;
  /** The conversation or folder has a project to remember things for. */
  project: string | null;
  entries: MemoryEntry[];
  proposals: MemoryProposal[];
  /** What the last answer of this conversation saved, until the user looks away or takes it back. */
  saved: { at: string; lines: string[] } | null;
};
export const MEMORY_LABEL: Record<MemoryKind, string> = { fact: 'Key facts', state: 'Where the work stands', worked: 'What worked', failed: 'Tried, and did not work' };
export const memoryLine = (e: Pick<MemoryEntry, 'kind' | 'name' | 'text'>) => (e.name ? `${e.name}: ${e.text}` : e.text);

const FENCE = '```milo-memory';
/** What an agent is told once in a conversation. It costs about 200 tokens. */
export const MEMORY_BRIEF = `[Milo: this project has a memory that all agents share. Most answers add nothing to it. Only when you changed the project, the user decided something, or you learned something that the next agent must know, end your answer with this block. Fill in only what is new and leave the rest out. One short sentence for each line, no secrets. Milo hides the block from the user.
${FENCE}
{"facts":{"name":"value"},"state":"where the work stands","worked":[],"failed":["what was tried, and why it did not work"],"rules":["a lasting wish of the user for this project"],"outdated":["how a line begins that is no longer true"]}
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
  // Small models sometimes send the example back as it is.
  const real = (s: string) => !MEMORY_BRIEF.includes(`"${s}"`);
  return trimmed({ facts: facts.filter((f) => f.name && f.value && f.name !== 'name'), state: text(value.state), worked: list(value.worked), failed: list(value.failed), rules: list(value.rules), outdated: list(value.outdated) }, real);
}
const trimmed = (r: MemoryReport, real: (s: string) => boolean): MemoryReport => ({ ...r, state: real(r.state) ? r.state : '', worked: r.worked.filter(real), failed: r.failed.filter(real), rules: r.rules.filter(real), outdated: r.outdated.filter(real) });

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
  'memory.state': { input: { chatId: string } | { workspaceId: string }; output: MemoryView };
  'memory.configure': { input: { enabled: boolean }; output: { enabled: boolean } };
  'memory.remove': { input: { workspaceId: string; id: string }; output: MemoryView };
  'memory.clear': { input: { workspaceId: string }; output: MemoryView };
  /** The user's word on a proposed rule: yes makes it one of their project notes. */
  'memory.answer': { input: { chatId: string; id: string; yes: boolean }; output: MemoryView };
  /** Take back what the last answer of this conversation saved, or only stop showing it. */
  'memory.saved': { input: { chatId: string; action: 'undo' | 'close' }; output: MemoryView };
};
