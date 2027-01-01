import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { bytesOf, entryText, proofText, textOf, type Entry, type Lock } from '../../../relay/src/shareProtocol';

/**
 * The locks of a shared chat. Unlike the line to a phone, what is written here stays in a box online, so every piece is
 * encrypted for itself: with the key of its epoch, bound to its box, writer and place, and signed by who wrote it.
 * Removing a person starts a new epoch, whose key they never get.
 *
 * Nothing here is new: XChaCha20-Poly1305 with a random 24-byte nonce, X25519, Ed25519 and HKDF-SHA-256 of @noble.
 */
export type Identity = { secret: Uint8Array; sign: string; lock: string };
const part = (secret: Uint8Array, use: string) => hkdf(sha256, secret, undefined, utf8ToBytes(`milo share 1 ${use}`), 32);
/** One secret for everything here. It is its own, not the one that phones know this computer by. */
export const identityOf = (secret: Uint8Array): Identity => ({ secret, sign: textOf(ed25519.getPublicKey(part(secret, 'sign'))), lock: textOf(x25519.getPublicKey(part(secret, 'lock'))) });
export const sign = (me: Identity, said: Uint8Array) => textOf(ed25519.sign(said, part(me.secret, 'sign')));
export const isSigned = (key: string, sig: string, said: Uint8Array) => {
  try {
    return ed25519.verify(bytesOf(sig), said, bytesOf(key), { zip215: false });
  } catch {
    return false;
  }
};
export const proof = (me: Identity, box: string, nonce: string, as: string) => sign(me, proofText(box, nonce, as));

function seal(key: Uint8Array, plain: Uint8Array, bound: string) {
  const nonce = randomBytes(24);
  return textOf(concatBytes(nonce, xchacha20poly1305(key, nonce, utf8ToBytes(bound)).encrypt(plain)));
}
function open(key: Uint8Array, sealed: string, bound: string) {
  const bytes = bytesOf(sealed);
  return xchacha20poly1305(key, bytes.subarray(0, 24), utf8ToBytes(bound)).decrypt(bytes.subarray(24));
}
const json = (value: unknown) => utf8ToBytes(JSON.stringify(value));
const parsed = (bytes: Uint8Array): unknown => JSON.parse(new TextDecoder().decode(bytes));

/** The owner makes these from the one secret, so that none of them has to be kept. */
export const epochKey = (me: Identity, box: string, epoch: number) => part(me.secret, `epoch ${box} ${epoch}`);
/** What opens a page for everybody. It stands in its link. */
export const pageKey = (me: Identity, page: string) => part(me.secret, `page ${page}`);
export const inviteCode = (me: Identity, box: string, n: number) => textOf(part(me.secret, `invite ${box} ${n}`).slice(0, 16));

/** The key of an epoch for one person. Only the two of them can make or open it, so it is also proof of who sent it. */
const between = (me: Identity, theirs: string, box: string) => hkdf(sha256, x25519.getSharedSecret(part(me.secret, 'lock'), bytesOf(theirs)), utf8ToBytes(box), utf8ToBytes('milo share 1 between'), 32);
export const lockFor = (me: Identity, theirs: string, box: string, epoch: number, key: Uint8Array): Lock => ({ epoch, lock: seal(between(me, theirs, box), key, `lock ${box} ${epoch}`) });
export const unlock = (me: Identity, theirs: string, box: string, { epoch, lock }: Lock) => open(between(me, theirs, box), lock, `lock ${box} ${epoch}`);

const place = (box: string, e: Pick<Entry, 'writer' | 'seq' | 'epoch'>) => `entry ${box} ${e.writer} ${e.seq} ${e.epoch}`;
export function sealEntry(me: Identity, box: string, seq: number, epoch: number, key: Uint8Array, content: unknown): Entry {
  const e = { writer: me.sign, seq, epoch };
  const sealed = seal(key, json(content), place(box, e));
  return { ...e, sealed, sig: sign(me, entryText(box, { ...e, sealed })) };
}
/** Throws when anything about it is not as its writer made it. */
export function openEntry(box: string, e: Entry, key: Uint8Array): unknown {
  if (!isSigned(e.writer, e.sig, entryText(box, e))) throw Error('This piece was not signed by its writer.');
  return parsed(open(key, e.sealed, place(box, e)));
}

// ---------- files ----------

/** Each file has a key of its own, which stands in the message it belongs to. */
export const fileKey = (me: Identity, box: string, file: string) => textOf(part(me.secret, `file ${box} ${file}`));
const filePlace = (box: string, file: string, n: number, of: number) => `file ${box} ${file} ${n} ${of}`;
export const sealPart = (key: string, box: string, file: string, n: number, of: number, bytes: Uint8Array) => seal(bytesOf(key), bytes, filePlace(box, file, n, of));
export const openPart = (key: string, box: string, file: string, n: number, of: number, sealed: string) => open(bytesOf(key), sealed, filePlace(box, file, n, of));

// ---------- the invitation ----------

const codeKey = (code: string, use: string) => hkdf(sha256, bytesOf(code), undefined, utf8ToBytes(`milo share 1 code ${use}`), 32);
/** What a guest shows the box. The code itself stays in the link. */
export const doorOf = (code: string) => textOf(codeKey(code, 'door'));
export const sealKnock = (code: string, box: string, step: string, content: unknown) => seal(codeKey(code, 'words'), json(content), `knock ${box} ${step}`);
export const openKnock = (code: string, box: string, step: string, sealed: string) => parsed(open(codeKey(code, 'words'), sealed, `knock ${box} ${step}`));
export const newNumber = () => textOf(randomBytes(32));
export const promiseOf = (number: string) => textOf(sha256(utf8ToBytes(`milo share promise ${number}`)));
/**
 * Six digits that are the same on both screens only when nobody stands in between. The guest first promises a number,
 * then the owner names one, then the guest shows theirs: so nobody can try numbers until the digits fit.
 */
export function digitsOf(box: string, owner: Pick<Identity, 'sign' | 'lock'>, guest: Pick<Identity, 'sign' | 'lock'>, ownerNumber: string, guestNumber: string) {
  const hash = sha256(utf8ToBytes(['milo share digits 1', box, owner.sign, owner.lock, guest.sign, guest.lock, ownerNumber, guestNumber].join(' ')));
  return String(new DataView(hash.buffer, hash.byteOffset).getUint32(0) % 1_000_000).padStart(6, '0');
}
export const answerText = (box: string, ask: string, number: string) => utf8ToBytes(`milo share answer 1 ${box} ${ask} ${number}`);
