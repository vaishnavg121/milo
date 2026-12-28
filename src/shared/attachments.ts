/** Files and folders one message can carry. */
export const MAX_ATTACHMENTS = 50;
export const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024;
/** Something dropped or pasted: a file on this computer, the content of one that is not, or why there is neither. */
export type DroppedFile = { path: string } | { name: string; data: Uint8Array } | { name: string; why: string };
export type Attachment = {
  id: string;
  name: string;
  size: number;
  mime: string;
  /** `document`: Word, PowerPoint, Excel and the like, which Milo reads for the agents. `file`: anything else, which goes along as it is. */
  kind: 'text' | 'image' | 'pdf' | 'document' | 'file' | 'archive' | 'directory';
  /** One line about it: "12 pages, scanned". */
  about?: string;
  /** It usually holds passwords or keys. `ask`: it waits until the user says that the agents may read it. */
  secret?: 'ask' | 'allowed';
  /** For text quoted from a conversation: its beginning, so it can be shown and handed over without the file. */
  preview?: string;
  entries?: { name: string; size: number; supported: boolean }[];
};
export interface AttachmentOperations {
  'attachment.paste': {
    input: { chatId: string; mime: 'image/png'; base64: string };
    output: Attachment;
  };
  /** Text from the main or side conversation, attached to the other one. */
  'attachment.excerpt': {
    input: { chatId: string; from: 'main' | 'side'; source: string; text: string };
    output: Attachment;
  };
  /** `picture` is for the phone, which makes photos smaller before it sends them. */
  'attachment.pick': { input: { chatId: string; kind: 'files' | 'folder' | 'picture' }; output: Attachment[] };
  /** The user's word that agents may read a file with passwords or keys. */
  'attachment.allow': { input: { chatId: string; id: string }; output: boolean };
  'attachment.list': { input: { chatId: string }; output: Attachment[] };
  'attachment.remove': { input: { chatId: string; id: string }; output: boolean };
  'attachment.preview': {
    input: { chatId: string; id: string };
    output: { text?: string; image?: string };
  };
  'attachment.extract': {
    input: { chatId: string; id: string; names: string[] };
    output: Attachment[];
  };
}
