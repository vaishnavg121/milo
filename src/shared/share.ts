import { z } from 'zod';
import { bytesOf, textOf } from '../../relay/src/shareProtocol';
import { relayAddress } from './phone';

/** Sharing one conversation with another person's Milo (docs/architecture/SHARING.md). */
export const INVITE_MS = 24 * 60 * 60_000;
/** A longer message is cut, and says so. */
export const LONGEST_MESSAGE = 150_000;

export type SharePerson = { key: string; name: string; at: string };
export type ShareInvite = { token: string; until: number; /** Only as long as nobody came with it. */ link: string | null; /** Who came, and the digits both screens show. */ guest: { name: string; digits: string | null } | null };
export type ShareState = 'connecting' | 'ready' | 'away' | 'old' | 'wrong';
/** A conversation of the user that others may read. */
export type MyShare = {
  box: string; chatId: string; title: string; people: SharePerson[]; invites: ShareInvite[]; state: ShareState; error: string;
  /** Bytes in the user's Cloudflare, and messages that still wait to go. */
  size: number; waiting: number; address: string;
  /** Turned off, and the online copy is not confirmed to be gone yet. */
  ending: boolean;
};
/** A conversation of somebody else. `asking`: not let in yet. */
export type TheirShare = {
  box: string; title: string; by: string; at: string; state: ShareState; error: string;
  phase: 'asking' | 'reading' | 'ended' | 'removed' | 'declined'; digits: string | null; news: boolean;
};
export type SharedMessage = { id: string; role: 'user' | 'assistant'; by: string; text: string; at: string; did?: { commands: string[]; files: string[] }; /** Attachments that stayed with their owner. */ kept?: number };
export type ShareView = { name: string; address: string; mine: MyShare[]; theirs: TheirShare[] };
export type SharePreview = { messages: number; hidden: number; files: number; size: number };
export type ShareOperations = {
  'share.view': { input: undefined; output: ShareView };
  'share.set': { input: { name?: string; address?: string }; output: ShareView };
  'share.preview': { input: { chatId: string }; output: SharePreview };
  'share.start': { input: { chatId: string }; output: ShareView };
  'share.invite': { input: { box: string }; output: ShareView };
  'share.uninvite': { input: { box: string; token: string }; output: ShareView };
  'share.decide': { input: { box: string; token: string; yes: boolean }; output: ShareView };
  'share.remove': { input: { box: string; key: string }; output: ShareView };
  /** `anyway`: takes it off the list although the online copy could not be deleted. */
  'share.stop': { input: { box: string; anyway?: true }; output: ShareView };
  'share.join': { input: { link: string }; output: { box: string } };
  'share.read': { input: { box: string }; output: { share: TheirShare; messages: SharedMessage[] } };
  'share.leave': { input: { box: string }; output: ShareView };
};

const text = (most: number) => z.string().max(most);
const key = z.string().regex(/^[\w-]{43}$/);
/** What a member's Milo puts into the box, before it is encrypted. Read as strictly as anything from outside. */
export const shareContent = z.discriminatedUnion('t', [
  z.object({ t: z.literal('about'), title: text(300), by: text(60) }),
  z.object({
    t: z.literal('message'), id: text(80), role: z.enum(['user', 'assistant']), by: text(60), text: text(LONGEST_MESSAGE + 200), at: text(40),
    did: z.object({ commands: z.array(text(300)).max(20), files: z.array(text(300)).max(40) }).optional(), kept: z.number().int().min(0).max(1000).optional(),
  }),
  z.object({ t: z.literal('gone'), ids: z.array(text(80)).max(500) }),
]);
export type ShareContent = z.infer<typeof shareContent>;

export type ShareLink = { name: string; address: string; box: string; sign: string; lock: string; code: string };
const link = z.object({ v: z.literal(1), n: text(60), w: text(200), b: z.string().regex(/^[0-9a-f]{40}$/), s: key, l: key, c: z.string().regex(/^[\w-]{22}$/) });
export const shareLink = (l: ShareLink) => `milo://share#${textOf(new TextEncoder().encode(JSON.stringify({ v: 1, n: l.name, w: l.address, b: l.box, s: l.sign, l: l.lock, c: l.code })))}`;
/** null for anything that is not an invitation of Milo. */
export function readShareLink(said: string): ShareLink | null {
  try {
    const [, part] = /milo:\/\/share#([\w-]{50,2000})/.exec(said)!;
    const l = link.parse(JSON.parse(new TextDecoder().decode(bytesOf(part))));
    const address = relayAddress(l.w);
    return address ? { name: plainName(l.n) || 'Someone', address, box: l.b, sign: l.s, lock: l.l, code: l.c } : null;
  } catch {
    return null;
  }
}
/** A name from outside: one short line without signs that turn the text around. */
export const plainName = (name: string) => name.replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 40);
