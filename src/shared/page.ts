import { z } from 'zod';

/** A chat as anybody reads it in a browser: on the page behind a link, or in a file (docs/architecture/SHARING.md). */
const text = (most: number) => z.string().max(most);
export const pageContent = z.object({
  v: z.literal(1), title: text(300), at: text(40),
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']), by: text(60), text: text(200_000), at: text(40),
    /** `data` in base64. Pictures are shown, everything else can only be saved. */
    files: z.array(z.object({ name: text(200), size: z.number().int().min(0), mime: z.enum(['', 'image/png', 'image/jpeg', 'image/webp', 'image/gif']), data: z.string() })).max(50).default([]),
    /** Attached files that stayed with the owner. */
    kept: z.number().int().min(0).default(0),
  })).max(20_000),
});
export type PageContent = z.infer<typeof pageContent>;
/** All attached files of a page together, so that it still opens on a phone. */
export const MOST_PAGE_FILES = 16 * 1024 * 1024;

export type PublicPage = {
  page: string; chatId: string; title: string; link: string; /** When it was put there, and what it then held. */ at: string; messages: number; size: number; files: boolean;
  /** Messages that came after it. */ newer: number;
  /** Turned off, and the online copy is not confirmed to be gone yet. */ ending: boolean;
};
export type PagesView = { /** The user's Cloudflare, or empty. */ address: string; pages: PublicPage[] };
export type PageOperations = {
  'page.view': { input: undefined; output: PagesView };
  'page.start': { input: { chatId: string; files: boolean }; output: PagesView };
  /** Puts the chat there as it is now, at the same link. */
  'page.update': { input: { page: string; files?: boolean }; output: PagesView };
  /** `anyway`: takes it off the list although the online copy could not be deleted. */
  'page.stop': { input: { page: string; anyway?: true }; output: PagesView };
  /** The same page as one file. False: the user changed their mind. */
  'page.file': { input: { chatId: string; files: boolean }; output: boolean };
  /** Opens the page on this computer only, before anybody else can see it. */
  'page.look': { input: { chatId: string; files: boolean }; output: boolean };
};
