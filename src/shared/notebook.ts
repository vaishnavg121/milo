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
