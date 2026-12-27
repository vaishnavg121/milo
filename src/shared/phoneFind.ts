import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';

/**
 * How a phone finds its computer again after either of them changed the network: it asks everyone there, over UDP, and only
 * its computer can answer. Both know the computer's key from pairing; to everyone else the question and the answer are
 * noise that is different every time. The answer only gives an address. Who is there is proven by the connection itself.
 */
const MARK = utf8ToBytes('MILO?1');
const NONCE = 16;
const TAG = 16;
const SIZE = MARK.length + NONCE + TAG;
const tag = (key: Uint8Array, side: 'find' | 'here', nonce: Uint8Array) => hmac(sha256, key, concatBytes(utf8ToBytes(`milo ${side}`), nonce)).slice(0, TAG);
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

export function question(key: Uint8Array) {
  const nonce = randomBytes(NONCE);
  return { bytes: concatBytes(MARK, nonce, tag(key, 'find', nonce)), isAnswer: (bytes: Uint8Array) => same(bytes, concatBytes(MARK, nonce, tag(key, 'here', nonce))) };
}
/** null when somebody else is meant, or it is not a question at all. It is never longer than the question. */
export function answerTo(bytes: Uint8Array, key: Uint8Array) {
  if (bytes.length !== SIZE || !same(bytes.slice(0, MARK.length), MARK)) return null;
  const nonce = bytes.slice(MARK.length, MARK.length + NONCE);
  return same(bytes.slice(MARK.length + NONCE), tag(key, 'find', nonce)) ? concatBytes(MARK, nonce, tag(key, 'here', nonce)) : null;
}
/** The addresses to try, the newest first. Older ones stay, for a phone that moves between networks. */
export const addressBook = (now: string[], before: string[]) => [...new Set([...now, ...before])].slice(0, 8);
