/** Files and folders one message can carry. */
export const MAX_ATTACHMENTS = 50;
export type Attachment = {
  id: string;
  name: string;
  size: number;
  mime: string;
  kind: 'text' | 'image' | 'pdf' | 'archive' | 'directory';
  preview?: string;
  entries?: { name: string; size: number; supported: boolean }[];
};
export interface AttachmentOperations {
  'attachment.paste': {
    input: { chatId: string; mime: 'image/png'; base64: string };
    output: Attachment;
  };
  'attachment.pick': { input: { chatId: string; kind: 'files' | 'folder' }; output: Attachment[] };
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
