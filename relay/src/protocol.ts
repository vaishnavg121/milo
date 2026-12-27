/** What the relay and the computer say to each other. Shared with the desktop app. */
export const FRAME = { open: 1, data: 2, close: 3 } as const;
/** One encrypted piece (src/shared/phoneChannel.ts) and the frame around it. */
export const LARGEST_FRAME = 64 * 1024;
export const MOST_PHONES = 12;

const text = new TextEncoder();
const joined = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};
/** What the computer signs to enter its room: only good for this room and this one time. */
export const claim = (room: string, nonce: string) => text.encode(`milo relay 1 ${room} ${nonce}`);

/** `proof` is the public signing key (32 bytes) and the signature (64 bytes). */
export async function roomProof(proof: Uint8Array<ArrayBuffer>, nonce: string, room: string) {
  if (proof.length !== 96) return false;
  const key = proof.slice(0, 32);
  const name = [...new Uint8Array(await crypto.subtle.digest('SHA-256', joined(text.encode('milo room'), key)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
  if (name !== room) return false;
  try {
    const known = await crypto.subtle.importKey('raw', key, { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify('Ed25519', known, proof.slice(32), claim(room, nonce));
  } catch {
    return false;
  }
}
