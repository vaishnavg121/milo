import type { Ask } from './asks';

/** What the main process tells the window by itself. */
export type Push =
  /** The user clicked a notification, or a conversation in the menu by the clock. */
  | { type: 'open'; chatId: string; auto: boolean }
  /** A question of Milo for its own window; `ask-over`: it is not wanted any more. */
  | { type: 'ask'; ask: Ask }
  | { type: 'ask-over'; id: string }
  /** The same, for something on a page of its own. */
  | { type: 'page'; page: 'routines' | 'videos' }
  /** A routine changed: its plan, a run or a question. */
  | { type: 'routines' }
  | { type: 'videos' }
  /** Something about shared chats changed. */
  | { type: 'share' }
  /** Waiting messages of this conversation changed; `sent`: one of them went to the agent. */
  | { type: 'next'; chatId: string; sent: boolean }
  /** What the vault gave to this conversation changed, or the vault itself. */
  | { type: 'vault'; chatId?: string }
  | { type: 'brain' }
  /** The user pressed “Show in second brain” in Obsidian. */
  | { type: 'brain-note'; id: number }
  /** The agent of this conversation reached its limit, or another one took over (`moved`), also by a choice on the phone. */
  | { type: 'limits'; chatId: string; moved: boolean }
  /** Milo gave this conversation a folder, because its agent needs one. */
  | { type: 'project'; chatId: string }
  /** The window closes now for an update, and opens again by itself. */
  | { type: 'leaving' }
  /** A newer Milo was found, or whether it is there changed. */
  | { type: 'update' }
  /** A phone changed something in the settings, or the other way round. */
  | { type: 'settings' }
  /** An agent asks for a model, or a download of one began or ended. */
  | { type: 'media' }
  /** The user chose to check for updates in the menu by the clock. */
  | { type: 'updates' }
  /** The window was closed and Milo goes on without it. */
  | { type: 'hidden' };
