/** A question, warning or note that Milo shows in its own window instead of a plain box of Windows. */
export type Ask = {
  id: string;
  title: string;
  message: string;
  detail: string;
  /** None: only a note, until Milo takes it away or ends. */
  buttons: string[];
  /** This one has the focus. */
  first: number;
  /** What Escape and the cross mean. */
  cancel: number;
  serious: boolean;
  checkbox?: string;
};
export interface AskOperations {
  /** The window shows it. Until then the main process may still use a box of Windows. */
  'ask.seen': { input: { id: string }; output: boolean };
  'ask.answer': { input: { id: string; response: number; checked: boolean }; output: boolean };
}
