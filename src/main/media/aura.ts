import type { VoiceId } from '../../shared/media';
import type { Access } from '../voice/online';
import type { Fetch } from './pictures';

/** Deepgram's Aura, run by Cloudflare. MeloTTS, which cost less, ended there on 2026-11-20. */
const AURA = '@cf/deepgram/aura-1';
/** 1,363.64 units for a thousand characters. */
export const spokenUnits = (text: string) => (text.length / 1000) * 1363.64;
/** The voice there that is nearest to each of Milo's own. */
export const SPEAKERS: Record<VoiceId, string> = { heart: 'asteria', bella: 'stella', nicole: 'luna', michael: 'orion', fenrir: 'zeus', emma: 'athena', george: 'helios' };

/** The samples of a WAV file with one channel of 16 bits. A file that was sent while it was made does not know its length. */
export function fromWav(data: Buffer, who = 'Cloudflare'): { samples: Float32Array; rate: number } {
  if (data.length < 44 || data.toString('latin1', 0, 4) !== 'RIFF' || data.toString('latin1', 8, 12) !== 'WAVE') throw Error(`${who} sent something that is not a WAV file.`);
  let rate = 0;
  for (let at = 12; at + 8 <= data.length; ) {
    const name = data.toString('latin1', at, at + 4);
    const size = data.readUInt32LE(at + 4);
    const body = at + 8;
    if (name === 'fmt ' && body + 16 <= data.length) {
      if (data.readUInt16LE(body) !== 1 || data.readUInt16LE(body + 2) !== 1 || data.readUInt16LE(body + 14) !== 16) throw Error(`${who} sent a kind of sound that Milo does not know.`);
      rate = data.readUInt32LE(body + 4);
    }
    if (name === 'data') {
      if (!rate) break;
      const count = Math.floor(Math.min(size || Infinity, data.length - body) / 2);
      const samples = new Float32Array(count);
      for (let i = 0; i < count; i++) samples[i] = data.readInt16LE(body + i * 2) / 32768;
      return { samples, rate };
    }
    at = body + size + (size % 2);
  }
  throw Error('Cloudflare sent a sound without content.');
}

export async function askAura(fetch: Fetch, { key, account }: Access, text: string, speaker: string, signal: AbortSignal) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${AURA}`, {
    method: 'POST', signal, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ text, speaker, encoding: 'linear16', container: 'wav', sample_rate: 24_000 }),
  });
  if (!r.ok) {
    const said = (await r.text().catch(() => '')).slice(0, 2000);
    if (/\b3036\b/.test(said)) throw Object.assign(Error('Cloudflare’s free voice is used up for today.'), { usedUp: true });
    throw Error(r.status === 401 || r.status === 403 ? 'Cloudflare does not accept the key.' : `Cloudflare’s voice did not answer (${r.status}).`);
  }
  const spoken = fromWav(Buffer.from(await r.arrayBuffer()));
  if (!spoken.samples.length) throw Error('Cloudflare sent a sound without content.');
  return spoken;
}
