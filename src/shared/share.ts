import { z } from 'zod';
import { bytesOf, LARGEST_FILE, textOf } from '../../relay/src/shareProtocol';
import { relayAddress } from './phone';

/** Sharing one conversation with another person's Milo (docs/architecture/SHARING.md). */
export const INVITE_MS = 24 * 60 * 60_000;
/** A longer message is cut, and says so. */
export const LONGEST_MESSAGE = 150_000;

export type SharePerson = { key: string; name: string; at: string; /** Their account, where the copy lies at GitHub. */ login?: string };
export type ShareInvite = { token: string; login?: string; until: number; /** Only as long as nobody came with it. */ link: string | null; /** Who came, and the digits both screens show. */ guest: { name: string; digits: string | null } | null };
export type ShareState = 'connecting' | 'ready' | 'away' | 'old' | 'wrong';
/** Where the copy for the others lies: in the user's Cloudflare, on this computer, or in a private repository at GitHub. */
export type ShareWay = 'cloud' | 'own' | 'github';
export const GIT_LOGIN = /^[A-Za-z\d](?:-?[A-Za-z\d]){0,38}$/;
/** Only what Milo itself made: an invitation can name any repository, and the wrong one must never be written to. */
export const GIT_ADDRESS = /^github:([A-Za-z\d](?:-?[A-Za-z\d]){0,38})\/(milo-shared-[0-9a-f]{12})$/;
/** More than one conversation: a folder of the sidebar, or a project. */
export type ShareGroup = 'folder' | 'project';
/** A conversation of the user that others may read, or several. Then `chatId` is the folder or the project. */
export type MyShare = {
  box: string; chatId: string; title: string; people: SharePerson[]; invites: ShareInvite[]; state: ShareState; error: string;
  /** Bytes in the user's Cloudflare, and messages that still wait to go. */
  size: number; waiting: number; address: string; way: ShareWay;
  /** Conversations in which others went on from this one, and whether something in them is new. */
  answers: number; news: boolean;
  /** Attached files go along, which the user switched on. */
  files: boolean;
  group: ShareGroup | null; /** What lies in a group, and whether the others read it. */ chats: { chatId: string; title: string; on: boolean }[];
  /** Turned off, and the online copy is not confirmed to be gone yet. */
  ending: boolean;
};
/** A conversation of somebody else. `asking`: not let in yet. */
export type TheirShare = {
  box: string; title: string; by: string; at: string; state: ShareState; error: string;
  phase: 'asking' | 'reading' | 'ended' | 'removed' | 'declined'; digits: string | null; news: boolean;
  /** The user's own conversation, read together with the answers of the others. */
  own: boolean;
  way: ShareWay;
  group: ShareGroup | null;
  /** The others can see what the user writes: the owner's Milo named them as a member. */
  canAnswer: boolean;
};
export type SharedMessage = { id: string; role: 'user' | 'assistant'; by: string; text: string; at: string; did?: { commands: string[]; files: string[] }; /** Attachments that stayed with their owner. */ kept?: number; files?: SharedFile[] };
/** An attachment that went along. `key` and `hash` open and check it. */
export type SharedFile = { id: string; name: string; size: number; /** Only of pictures. */ mime: '' | 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'; parts: number; key: string; hash: string };
/** Larger pictures are not shown by themselves. */
export const LARGEST_SHOWN = 10 * 1024 * 1024;
/** A conversation in which somebody went on from a shared one. Each has one writer: who started it. */
export type SharedBranch = {
  /** `<writer>.<id>`, as `after` of other branches and with a message behind a second dot, names a place. */
  ref: string; /** The message it goes on from: an id in the shared conversation, or `<ref>.<id>` in a branch. */ after: string | null;
  by: string; title: string; at: string; messages: SharedMessage[]; /** The user's own conversation. */ chatId?: string;
  /** Not an answer: one of the conversations in a shared folder or project. */ room?: boolean;
};
/** A conversation of the user that others see as an answer. */
export type MyBranch = {
  chatId: string; box: string; title: string; by: string; waiting: number; files: boolean;
  /** It lies in a shared folder or project. `new`: it came there later, already with messages, and stays with the user until they decide. */
  group?: { kind: ShareGroup; state: 'on' | 'new' };
};
export type ShareView = { name: string; address: string; mine: MyShare[]; theirs: TheirShare[]; branches: MyBranch[]; /** Emptied repositories that only the user can delete. */ left: { title: string; url: string }[] };
/** What would go along: one conversation, or each one of a folder or project. */
export type SharePreview = { chatId: string; title: string; messages: number; hidden: number; files: number; fileSize: number; size: number }[];
export type ShareOperations = {
  'share.view': { input: undefined; output: ShareView };
  'share.set': { input: { name?: string; address?: string }; output: ShareView };
  'share.preview': { input: { chatId: string; group?: ShareGroup }; output: SharePreview };
  'share.start': { input: { chatId: string; files: boolean; way: ShareWay; /** The GitHub account of the first person, where the copy lies there. */ login?: string; group?: ShareGroup; /** Conversations of the group that stay with the user. */ out?: string[] }; output: ShareView };
  /** Whether the others read this conversation of a shared folder or project. */
  'share.room': { input: { box: string; chatId: string; on: boolean }; output: ShareView };
  'share.invite': { input: { box: string; login?: string }; output: ShareView };
  /** The user deleted an emptied repository. */
  'share.left': { input: { url: string }; output: ShareView };
  'share.uninvite': { input: { box: string; token: string }; output: ShareView };
  'share.decide': { input: { box: string; token: string; yes: boolean }; output: ShareView };
  'share.remove': { input: { box: string; key: string }; output: ShareView };
  /** `anyway`: takes it off the list although the online copy could not be deleted. */
  'share.stop': { input: { box: string; anyway?: true }; output: ShareView };
  'share.join': { input: { link: string }; output: { box: string } };
  'share.read': { input: { box: string }; output: { share: TheirShare; messages: SharedMessage[]; branches: SharedBranch[] } };
  /** A new conversation of the user's own, with everything up to this message as a document. `back`: the others see it. */
  'share.branch': { input: { box: string; after: string | null; back: boolean }; output: { chatId: string } };
  /** Whether attached files of this conversation go along: a shared one, or an answer. Off takes them out of the box. */
  'share.files': { input: { chatId: string; on: boolean }; output: ShareView };
  /** A picture to show. `place`: the message it belongs to. */
  'share.picture': { input: { box: string; place: string; file: string }; output: { url: string } };
  /** Asks where to, and saves it there. False: the user changed their mind. */
  'share.save': { input: { box: string; place: string; file: string }; output: boolean };
  /** The others do not see it any more. The conversation itself stays. */
  'share.unbranch': { input: { chatId: string }; output: ShareView };
  'share.leave': { input: { box: string }; output: ShareView };
};

const text = (most: number) => z.string().max(most);
const key = z.string().regex(/^[\w-]{43}$/);
/** What a member's Milo puts into the box, before it is encrypted. Read as strictly as anything from outside. */
export const shareContent = z.discriminatedUnion('t', [
  z.object({ t: z.literal('about'), title: text(300), by: text(60), group: z.enum(['folder', 'project']).optional(), people: z.array(z.object({ key, name: text(60) })).max(40).optional(), /** Where the writer's own computer is now, for a box that lies there. */ near: z.array(text(60)).max(6).optional() }),
  z.object({ t: z.literal('branch'), id: text(80), title: text(300), after: text(220).nullable(), at: text(40), /** One of the conversations in a group, which only the owner puts in. */ room: z.literal(true).optional() }),
  z.object({
    t: z.literal('message'), /** The branch it belongs to; none: the shared conversation itself. */ branch: text(80).optional(), id: text(80), role: z.enum(['user', 'assistant']), by: text(60), text: text(LONGEST_MESSAGE + 200), at: text(40),
    did: z.object({ commands: z.array(text(300)).max(20), files: z.array(text(300)).max(40) }).optional(), kept: z.number().int().min(0).max(1000).optional(),
    files: z.array(z.object({ id: text(80), name: text(200), size: z.number().int().min(0).max(LARGEST_FILE), mime: z.enum(['', 'image/png', 'image/jpeg', 'image/webp', 'image/gif']), parts: z.number().int().min(1).max(200), key, hash: key })).max(50).optional(),
  }),
  z.object({ t: z.literal('gone'), ids: z.array(text(80)).max(500) }),
]);
export type ShareContent = z.infer<typeof shareContent>;

export type ShareLink = { name: string; address: string; /** Instead of an address online: where the other computer is in a network of one's own. */ near?: string[]; box: string; sign: string; lock: string; code: string };
const link = z.object({ v: z.literal(1), n: text(60), w: text(200), a: z.array(text(60)).max(6).optional(), b: z.string().regex(/^[0-9a-f]{40}$/), s: key, l: key, c: z.string().regex(/^[\w-]{22}$/) });
export const shareLink = (l: ShareLink) => `milo://share#${textOf(new TextEncoder().encode(JSON.stringify({ v: 1, n: l.name, w: l.address, a: l.near, b: l.box, s: l.sign, l: l.lock, c: l.code })))}`;
/** null for anything that is not an invitation of Milo. */
export function readShareLink(said: string): ShareLink | null {
  try {
    const [, part] = /milo:\/\/share#([\w-]{50,2000})/.exec(said)!;
    const l = link.parse(JSON.parse(new TextDecoder().decode(bytesOf(part))));
    const near = l.a && nearAddresses(l.a);
    const address = near ? near[0] : GIT_ADDRESS.test(l.w) ? l.w : relayAddress(l.w);
    return address ? { name: plainName(l.n) || 'Someone', address, ...(near ? { near } : {}), box: l.b, sign: l.s, lock: l.l, code: l.c } : null;
  } catch {
    return null;
  }
}
/** Only addresses that exist inside a home or private network, such as Tailscale's. */
export const nearAddresses = (list: string[]) => list.filter((a) => {
  const [, ip, port] = /^ws:\/\/(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})$/.exec(a) || [];
  const [x, y, ...rest] = (ip || '').split('.').map(Number);
  return ip && Number(port) > 0 && Number(port) < 65_536 && [x, y, ...rest].every((n) => n < 256) && (x === 10 || x === 127 || (x === 192 && y === 168) || (x === 172 && y > 15 && y < 32) || (x === 100 && y > 63 && y < 128));
});
/** A name from outside: one short line without signs that turn the text around. */
export const plainName = (name: string) => name.replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 40);
