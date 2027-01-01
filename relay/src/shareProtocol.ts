/** What Milo and a shared chat's box (share.ts) say to each other. Shared with the desktop app, so nothing of Cloudflare is in here. */
export const SHARE_VERSION = 1;
export const SHARE_ROUTE = /^\/share\/([0-9a-f]{40})$/;
/** One entry before it is encrypted. */
export const LARGEST_ENTRY = 700_000;
/** One part of a file before it is encrypted, and how large a file may be. */
export const FILE_PART = 700_000;
export const LARGEST_FILE = 100 * 1024 * 1024;
export const MOST_MEMBERS = 20;
export const MOST_INVITES = 10;

/** One piece that a member put in. `sealed` is encrypted; `sig` binds it to its writer, its place and its box. */
export type Entry = { writer: string; seq: number; epoch: number; sealed: string; sig: string };
/** The three steps in which two people get the same six digits. The box passes them on and lets nobody make one twice. */
export type Knock = { ask?: string; answer?: string; reveal?: string };
export type Lock = { epoch: number; lock: string };
export type ToBox =
  | { t: 'enter'; as: 'owner' | 'member' | 'guest'; key: string; sig: string; salt?: string; token?: string; make?: boolean }
  | { t: 'since'; id: number; n: number }
  | { t: 'put'; id: number; entry: Entry }
  | { t: 'store'; id: number; file: string; part: number; sealed: string }
  | { t: 'load'; id: number; writer: string; file: string; part: number }
  | { t: 'erase'; id: number; file: string }
  | { t: 'knock'; id: number; token?: string; text: string }
  | { t: 'invite'; id: number; token: string; until: number }
  | { t: 'uninvite'; id: number; token: string }
  | { t: 'members'; id: number; epoch: number; locks: { member: string; lock: string; before?: Lock[] }[] }
  | { t: 'end'; id: number };
export const OWNER_ASKS = ['invite', 'uninvite', 'members', 'end'] as const;
export type FromBox =
  | { t: 'hello'; nonce: string }
  | { t: 'in'; as: 'owner' | 'member' | 'guest'; last: number; size: number; locks: Lock[]; /** The last number of one's own entries. */ mine: number }
  | { t: 'new'; entry: Entry & { n: number } }
  | { t: 'locks'; locks: Lock[] }
  | { t: 'knock'; token: string; knock: Knock }
  | { t: 'done'; id: number; value: unknown }
  | { t: 'failed'; id: number; error: string };
/** Why the box closed a connection. */
export const CLOSED = { gone: 4404, removed: 4401, over: 4410, used: 4411, denied: 4403, again: 4409 } as const;

const utf8 = new TextEncoder();
export const textOf = (bytes: Uint8Array) => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(out).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
};
export const bytesOf = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
export const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', utf8.encode(text)));

/** The name of a box: only who holds the owner's private key can prove that it is theirs. */
export const boxOf = async (owner: string, salt: string) => [...(await digest(`milo share box 1 ${owner} ${salt}`))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
/** The box keeps this of an invitation, never what opens it. */
export const tokenOf = async (door: string) => textOf(await digest(`milo share invite 1 ${door}`));
export const proofText = (box: string, nonce: string, as: string) => utf8.encode(`milo share enter 1 ${box} ${nonce} ${as}`);
export const entryText = (box: string, e: Omit<Entry, 'sig'>) => utf8.encode(`milo share entry 1 ${box} ${e.writer} ${e.seq} ${e.epoch} ${e.sealed}`);
export async function signedBy(key: string, sig: string, said: Uint8Array) {
  try {
    const known = await crypto.subtle.importKey('raw', bytesOf(key), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify('Ed25519', known, bytesOf(sig), said as Uint8Array<ArrayBuffer>);
  } catch {
    return false;
  }
}
