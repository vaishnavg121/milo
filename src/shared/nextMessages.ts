import type { Attachment } from './attachments';

/** A message that waits until the agent has finished what it does now. */
export type NextMessage = { id: string; text: string; at: string; attachments: Attachment[] };
export type NextView = {
  items: NextMessage[];
  /** Why they do not go by themselves, or empty while they simply wait for the agent. */
  held: string;
  /** The one that is on its way to the agent right now. */
  sending: string | null;
};
export const MOST_NEXT = 10;

export type NextOperations = {
  'next.view': { input: { chatId: string }; output: NextView };
  'next.add': { input: { chatId: string; text: string; workspaceId?: string; attachments?: string[] }; output: NextView };
  /** Take one back. With `edit`, its files return to the message box and its text comes back; otherwise it is gone. */
  'next.take': { input: { chatId: string; id: string; edit: boolean }; output: { text: string; view: NextView } };
  /** Send the first one now, after they were held. */
  'next.send': { input: { chatId: string }; output: NextView };
};
