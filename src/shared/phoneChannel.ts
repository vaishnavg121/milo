import { chacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';

/**
 * The encrypted connection between Milo on the computer and Milo on the phone: the Noise protocol, pattern IK
 * (Noise_IK_25519_ChaChaPoly_SHA256, noiseprotocol.org). The phone knows the computer's public key from the QR code,
 * and the computer sees which phone it is before it answers. Whatever carries the bytes, a relay or the home network,
 * can neither read nor change them.
 *
 * The first message of the handshake can be repeated by whoever recorded it, so it carries nothing and starts nothing:
 * the computer acts only on what comes after it, which only the real phone can send.
 */
const NAME = utf8ToBytes('Noise_IK_25519_ChaChaPoly_SHA256');
const NONE = new Uint8Array(0);

export type Keys = { secret: Uint8Array; public: Uint8Array };
export function newKeys(secret: Uint8Array = randomBytes(32)): Keys {
  return { secret, public: x25519.getPublicKey(secret) };
}

/** One direction, one key. Every message has the next number, so none can be left out, repeated or moved. */
class Cipher {
  private count = 0;
  constructor(private key: Uint8Array) {}
  private nonce() {
    // 2^48 messages would take longer than any connection lives.
    if (this.count >= 2 ** 48) throw new Error('This connection is too old. Connect again.');
    const nonce = new Uint8Array(12);
    new DataView(nonce.buffer).setBigUint64(4, BigInt(this.count++), true);
    return nonce;
  }
  seal(plain: Uint8Array, bound: Uint8Array = NONE) {
    return chacha20poly1305(this.key, this.nonce(), bound).encrypt(plain);
  }
  open(sealed: Uint8Array, bound: Uint8Array = NONE) {
    return chacha20poly1305(this.key, this.nonce(), bound).decrypt(sealed);
  }
}

class Handshake {
  private chain = NAME;
  hash = NAME;
  private cipher: Cipher | null = null;
  constructor(prologue: Uint8Array, responder: Uint8Array) {
    this.mix(prologue);
    this.mix(responder);
  }
  mix(data: Uint8Array) {
    this.hash = sha256(concatBytes(this.hash, data));
  }
  private derive(input: Uint8Array) {
    const key = hmac(sha256, this.chain, input);
    const first = hmac(sha256, key, Uint8Array.of(1));
    return [first, hmac(sha256, key, concatBytes(first, Uint8Array.of(2)))];
  }
  agree(secret: Uint8Array, other: Uint8Array) {
    const [chain, key] = this.derive(x25519.getSharedSecret(secret, other));
    this.chain = chain;
    this.cipher = new Cipher(key);
  }
  seal(plain: Uint8Array) {
    const sealed = this.cipher!.seal(plain, this.hash);
    this.mix(sealed);
    return sealed;
  }
  open(sealed: Uint8Array) {
    const plain = this.cipher!.open(sealed, this.hash);
    this.mix(sealed);
    return plain;
  }
  split(): [Cipher, Cipher] {
    const [a, b] = this.derive(NONE);
    return [new Cipher(a), new Cipher(b)];
  }
}

/** Largest piece that travels as one message, before encryption. */
const PIECE = 60_000;
/** Reads and writes whole messages after the handshake; long ones travel in pieces. */
export class Secure {
  private pieces: Uint8Array[] = [];
  private size = 0;
  /** Six digits both screens can show: they are only the same when nobody stands in between. */
  readonly check: string;
  constructor(private out: Cipher, private into: Cipher, hash: Uint8Array) {
    const n = new DataView(sha256(concatBytes(utf8ToBytes('milo check'), hash)).buffer).getUint32(0);
    this.check = String(n % 1_000_000).padStart(6, '0');
  }
  seal(message: Uint8Array): Uint8Array[] {
    const sealed: Uint8Array[] = [];
    for (let at = 0; at === 0 || at < message.length; at += PIECE) {
      const more = at + PIECE < message.length;
      sealed.push(this.out.seal(concatBytes(Uint8Array.of(more ? 1 : 0), message.subarray(at, at + PIECE))));
    }
    return sealed;
  }
  /** The whole message once its last piece is here, or null. Throws when anything was changed on the way. */
  open(sealed: Uint8Array, limit: number): Uint8Array | null {
    const piece = this.into.open(sealed);
    if (!piece.length || piece[0] > 1) throw new Error('Unreadable message.');
    this.size += piece.length - 1;
    if (this.size > limit) throw new Error('This message is too large.');
    this.pieces.push(piece.subarray(1));
    if (piece[0] === 1) return null;
    const whole = concatBytes(...this.pieces);
    this.pieces = [];
    this.size = 0;
    return whole;
  }
}

type Options = { prologue?: Uint8Array; ephemeral?: Keys; payload?: Uint8Array };
const PROLOGUE = utf8ToBytes('milo phone 1');

/** The phone's side. Send `first`, then give the answer to `finish`. */
export function callHost(own: Keys, host: Uint8Array, { prologue = PROLOGUE, ephemeral = newKeys(), payload = NONE }: Options = {}) {
  const h = new Handshake(prologue, host);
  h.mix(ephemeral.public);
  h.agree(ephemeral.secret, host);
  const identity = h.seal(own.public);
  h.agree(own.secret, host);
  const first = concatBytes(ephemeral.public, identity, h.seal(payload));
  return {
    first,
    finish(answer: Uint8Array) {
      if (answer.length < 48) throw new Error('Unreadable answer.');
      const theirs = answer.subarray(0, 32);
      h.mix(theirs);
      h.agree(ephemeral.secret, theirs);
      h.agree(own.secret, theirs);
      const said = h.open(answer.subarray(32));
      const [out, into] = h.split();
      return { secure: new Secure(out, into, h.hash), hash: h.hash, payload: said };
    },
  };
}

/** The computer's side. `phone` is the public key of whoever calls. */
export function answerPhone(own: Keys, first: Uint8Array, { prologue = PROLOGUE, ephemeral = newKeys(), payload = NONE }: Options = {}) {
  if (first.length < 96) throw new Error('Unreadable call.');
  const h = new Handshake(prologue, own.public);
  const theirs = first.subarray(0, 32);
  h.mix(theirs);
  h.agree(own.secret, theirs);
  const phone = h.open(first.subarray(32, 80));
  h.agree(own.secret, phone);
  const said = h.open(first.subarray(80));
  h.mix(ephemeral.public);
  h.agree(ephemeral.secret, theirs);
  h.agree(ephemeral.secret, phone);
  const answer = concatBytes(ephemeral.public, h.seal(payload));
  const [into, out] = h.split();
  return { answer, phone, payload: said, hash: h.hash, secure: new Secure(out, into, h.hash) };
}

/** The room on the relay where a computer waits, from its public signing key. */
export const roomOf = (signing: Uint8Array) => bytesToHex(sha256(concatBytes(utf8ToBytes('milo room'), signing))).slice(0, 40);
/** The computer's signing key for the relay, from its one secret. */
export const signingSecret = (secret: Uint8Array) => hkdf(sha256, secret, undefined, utf8ToBytes('milo relay signing'), 32);
