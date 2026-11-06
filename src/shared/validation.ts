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
export const themeStudioSchema = z.strictObject({
  version: z.literal(1),
  base: z.enum(['dark', 'light', 'black', 'system']),
  palette: z.enum([
    'aurora',
    'forest',
    'oceanic',
    'sunset',
    'cosmic',
    'arctic',
    'obsidian',
    'custom',
  ]),
  accentMode: z.enum(['single', 'dual', 'triple']),
  colors: z.tuple([
    z.string().regex(/^#[0-9a-fA-F]{6}$/),
    z.string().regex(/^#[0-9a-fA-F]{6}$/),
    z.string().regex(/^#[0-9a-fA-F]{6}$/),
  ]),
  background: z.enum(['solid', 'waves', 'aurora', 'mesh', 'radial']),
  glass: z.enum(['off', 'subtle', 'frosted']),
  motion: z.enum(['off', 'subtle', 'normal']),
  gradientIntensity: z.number().int().min(0).max(100),
  animationSpeed: z.number().int().min(10).max(100),
});
const workspaceLayoutSchema = z.strictObject({
  explorer: z.number().min(15).max(32),
  agent: z.number().min(20).max(38),
  terminal: z.number().min(18).max(48),
  focus: z.boolean(),
  preview: z.boolean(),
  projectId: id.nullable(),
});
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
    chatHistoryCollapsed: z.boolean().optional(),
    themeStudio: themeStudioSchema.optional(),
    workspaceLayout: workspaceLayoutSchema.optional(),
  }),
  'app.info': empty,
  'window.control': z.strictObject({ action: z.enum(['minimize', 'maximize', 'close']) }),
  'window.state': empty,
  'link.open': z.strictObject({ url: z.string().max(2048).url() }),
  'clipboard.write': z.strictObject({ text: z.string().max(100000) }),
} as const;
