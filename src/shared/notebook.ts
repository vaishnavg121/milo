/**
 * The notebook of a project: one short note for each answer in its conversations, and all of their text to search.
 * Milo writes it from its own records on this computer, so it costs no agent turn and may grow without a limit.
 */
export type NotebookNote = {
  /** The user's message that the note is about. */
  id: string;
  /** Its number in the conversation. */
  n: number;
  at: string;
  by: string;
  text: string;
  /** Every new agent in the project gets it. */
  pinned: boolean;
  edited: boolean;
};
export type NotebookConversation = {
  id: string;
  title: string;
  at: string;
  notes: number;
  /** Agents of other conversations neither get nor find anything of it. */
  out: boolean;
};
/** A part of a conversation that fits a search. */
export type NotebookHit = { chatId: string; title: string; n: number; at: string; by: string; text: string };
export type NotebookPage = { conversations: NotebookConversation[]; total: number; hits: NotebookHit[] | null };
export type NotebookChange =
  | { action: 'edit'; id: string; text: string }
  | { action: 'reset'; id: string }
  | { action: 'pin'; id: string; pinned: boolean };

export type NotebookOperations = {
  /** `project`: the id of the project in the memory. With `search`, the best parts of its conversations. */
  'notebook.page': { input: { project: string; search?: string }; output: NotebookPage };
  'notebook.notes': { input: { chatId: string }; output: NotebookNote[] };
  'notebook.change': { input: { chatId: string; change: NotebookChange }; output: NotebookNote[] };
  'notebook.keep': { input: { chatId: string; out: boolean }; output: boolean };
};

/**
 * The record of one conversation: what was decided, what the user corrected, what was turned down or failed, and what
 * is still open. Lines that are done or no longer true stay in it and say so, so that nobody takes them for new.
 */
export type PointKind = 'decided' | 'corrected' | 'rejected' | 'open';
export type PointState = 'holds' | 'done' | 'outdated';
export type Point = { id: string; kind: PointKind; text: string; state: PointState; /** The message it is from; 0 for a line of the user's own. */ n: number; at: string; by: string };
export const POINT_LABEL: Record<PointKind, string> = { open: 'Still open', decided: 'Decided', corrected: 'You corrected', rejected: 'Turned down, or did not work' };
export type PointChange =
  | { action: 'add'; kind: PointKind; text: string }
  | { action: 'edit'; id: string; text: string }
  | { action: 'state'; id: string; state: PointState }
  | { action: 'remove'; id: string };
/** What is open when the user comes back to a conversation after a while. */
export type Unfinished = { points: Point[]; /** The last message, to close the note until there is a new one. */ last: string; at: string } | null;
export type RecordOperations = {
  'record.points': { input: { chatId: string }; output: Point[] };
  'record.change': { input: { chatId: string; change: PointChange }; output: Point[] };
  'record.unfinished': { input: { chatId: string }; output: Unfinished };
  'record.close': { input: { chatId: string; last: string }; output: boolean };
};

/** How something the user liked was made, so that it can be made again. The user reads and changes it as plain text. */
export type Recipe = { id: string; title: string; text: string; at: string; by: string; /** Where it was made. */ project: string; used: number };
export const RECIPE_MOST = 4000;
/** An agent's own words about how it was made. */
export type RecipeReport = { goal: string; settings: string[]; steps: string[]; style: string[]; rejected: string[] };
export type RecipeChange = { action: 'edit'; id: string; title: string; text: string } | { action: 'remove'; id: string };
export type RecipeOperations = {
  /** From Milo's records of the conversation, at once and without an agent. */
  'recipe.make': { input: { chatId: string }; output: Recipe };
  'recipe.list': { input: undefined; output: Recipe[] };
  'recipe.change': { input: RecipeChange; output: Recipe[] };
};
