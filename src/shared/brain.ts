/** The second brain: a picture of the notes in the user's vault. It is for the user alone; no agent gets anything from it. */

/** From what Milo keeps short to what was really said. A note's kind is its place in this list. */
export const BRAIN_KINDS = ['Topics', 'Notes', 'Projects', 'Diary', 'Chats'] as const;
/** So many subjects have a colour of their own. The smaller ones stand together as the last one. */
export const BRAIN_SUBJECTS = 8;
/** With more notes than this, the chats of one day and subject are one dot. */
export const BRAIN_FOLD = 5000;

/** `topic`: a place in the subject's topics. Below 0 it belongs to none and stands near number -1 - topic. `day` counts from the first day of the vault. `open`: 1 when agents may be given this note, as the vault's settings say. */
export type BrainNote = [id: number, kind: number, subject: number, topic: number, day: number, open: 0 | 1, title: string];
export type BrainView = {
  /** `none`: no vault. `folders`: no folder was chosen. `away`: it cannot be reached right now. */
  state: 'none' | 'folders' | 'away' | 'ready';
  reading: boolean;
  /** `topics`: the names of its pages, which a note's `topic` points to. */
  subjects: { name: string; topics: string[] }[];
  notes: BrainNote[];
  /** Two places in `notes` for each link. */
  links: number[];
  /** The first day, as “2026-03-01”, and how many days lie between it and the last. */
  first: string;
  days: number;
};
export type BrainOperations = {
  'brain.view': { input: undefined; output: BrainView };
  /** Places in `notes` of what has all these words in its title or text, the best first. null: the shown picture with this many notes is old, and has to be read again. */
  'brain.find': { input: { words: string; notes: number }; output: number[] | null };
  /** Opens a note in Obsidian. */
  'brain.open': { input: { id: number }; output: boolean };
};
