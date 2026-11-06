import { z } from 'zod';
const id = z.uuid();
const name = z
  .string()
  .trim()
  .min(1, 'A name is required.')
  .max(100)
  .refine((s) => !/[\x00-\x1f]/.test(s), 'Control characters are not allowed.');
const description = z.string().trim().max(4000);
const empty = z.undefined();
const projectId = id.nullable();
export const schemas = {
  snapshot: empty,
  'project.create': z.strictObject({ name, description, directoryToken: id.optional() }),
  'project.update': z.strictObject({ id, name, description, directoryToken: id.optional() }),
  'project.remove': z.strictObject({ id }),
  'directory.choose': empty,
  'chat.create': z.strictObject({ title: name.optional(), projectId: projectId.optional() }),
  'chat.update': z.strictObject({
    id,
    title: name.optional(),
    pinned: z.boolean().optional(),
    projectId: projectId.optional(),
  }),
  'chat.remove': z.strictObject({ id }),
  'chat.get': z.strictObject({ id }),
  'message.save': z.strictObject({ chatId: id, content: z.string().trim().min(1).max(100000) }),
  search: z.strictObject({ query: z.string().trim().max(200) }),
  'preferences.update': z.strictObject({
    theme: z.enum(['obsidian', 'warm']).optional(),
    motion: z.enum(['system', 'reduced']).optional(),
    sidebarCollapsed: z.boolean().optional(),
    sendWithEnter: z.boolean().optional(),
  }),
  'app.info': empty,
  'window.control': z.strictObject({ action: z.enum(['minimize', 'maximize', 'close']) }),
  'window.state': empty,
  'link.open': z.strictObject({ url: z.string().max(2048).url() }),
  'clipboard.write': z.strictObject({ text: z.string().max(100000) }),
} as const;
