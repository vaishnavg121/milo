import type { Heard } from '../video/words';
import type { ElevenVoice } from '../../shared/media';
import type { Fetch } from './pictures';
import type { Spoken } from './speech';

/** Voices of ElevenLabs, with the user's own key. Every text costs them credits, so nothing here runs without their choice of such a voice. */
const AT = 'https://api.elevenlabs.io';
/** It costs one credit for each character, and keeps its voice steady over several scenes. */
const MODEL = 'eleven_multilingual_v2';
const RATE = 24_000;
/** Characters that spaces and line breaks do not add to. */
export const creditsFor = (text: string) => text.trim().length;

async function reason(r: Response): Promise<string> {
  const said = (await r.text().catch(() => '')).slice(0, 4000);
  if (/quota_exceeded/.test(said)) return 'Your credits at ElevenLabs are used up, or too few for this text. Choose another voice, or wait for the new ones.';
  if (/missing_permissions/.test(said)) return 'This key of ElevenLabs lacks a permission. It needs Text to Speech, Voices (read) and User (read).';
  if (/paid_plan_required|payment_required|library voices/i.test(said) || r.status === 402) return 'ElevenLabs allows this voice only on a paid plan. Choose another one.';
  if (r.status === 401 || r.status === 403) return 'ElevenLabs does not accept the key.';
  if (r.status === 404) return 'ElevenLabs no longer has this voice in your account. Choose another one.';
  if (r.status === 429) return 'ElevenLabs is busy or has too many requests from you. Try again in a moment.';
  return `ElevenLabs answered with an error (${r.status}). Try again later.`;
}
async function ask(fetch: Fetch, key: string, path: string, signal: AbortSignal, body?: unknown): Promise<any> {
  const r = await fetch(AT + path, {
    method: body ? 'POST' : 'GET', signal,
    headers: { 'xi-api-key': key, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).catch((e: Error) => { throw signal.aborted ? e : Error('Milo could not reach ElevenLabs. Check your internet connection.'); });
  if (!r.ok) throw Error(await reason(r));
  return r.json().catch(() => { throw Error('ElevenLabs sent something that Milo does not understand.'); });
}

const text = (x: unknown, most: number) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, most) : '');
/** The voices that the key may use. Shared ones from the library need a paid plan there. */
export async function elevenVoices(fetch: Fetch, key: string, paid: boolean, signal: AbortSignal): Promise<ElevenVoice[]> {
  const { voices } = await ask(fetch, key, '/v1/voices', signal);
  return (Array.isArray(voices) ? voices : []).flatMap((v: any) => {
    const id = text(v?.voice_id, 40), name = text(v?.name, 60);
    if (!/^[A-Za-z0-9]{10,40}$/.test(id) || !name) return [];
    if (!paid && v.category === 'professional') return [];
    const about = [v.labels?.gender, v.labels?.accent, v.labels?.descriptive].map((x) => text(x, 20)).filter(Boolean).join(', ');
    return [{ id, name: about && !name.includes(' - ') ? `${name} (${about})` : name }];
  }).slice(0, 60);
}
/** What is left this month. */
export async function elevenCredits(fetch: Fetch, key: string, signal: AbortSignal) {
  const s = await ask(fetch, key, '/v1/user/subscription', signal);
  const all = Number(s?.character_limit) || 0;
  const again = Number(s?.next_character_count_reset_unix);
  return { free: s?.tier === 'free', left: Math.max(0, all - (Number(s?.character_count) || 0)), all, again: again > 0 ? new Date(again * 1000).toISOString() : null };
}

/** The words with their moments, from the moments of the letters. */
export function wordsFrom(alignment: any): Heard[] {
  const letters: unknown = alignment?.characters, starts: unknown = alignment?.character_start_times_seconds;
  if (!Array.isArray(letters) || !Array.isArray(starts) || letters.length !== starts.length) return [];
  const out: Heard[] = [];
  let open = false;
  letters.forEach((c, i) => {
    if (typeof c !== 'string' || /^\s*$/.test(c)) return void (open = false);
    if (open) out.at(-1)!.text += c;
    else out.push({ text: c, at: Number(starts[i]) || 0 });
    open = true;
  });
  return out;
}
/** Around the text: what was said before and after, so that the scenes sound like one talk. It costs nothing. */
export async function askEleven(fetch: Fetch, key: string, voice: string, words: string, around: { before?: string; after?: string }, signal: AbortSignal): Promise<Spoken & { heard: Heard[] }> {
  const r = await ask(fetch, key, `/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=pcm_${RATE}`, signal, {
    text: words.trim(), model_id: MODEL,
    ...(around.before ? { previous_text: around.before.slice(-600) } : {}), ...(around.after ? { next_text: around.after.slice(0, 600) } : {}),
  });
  const data = Buffer.from(typeof r?.audio_base64 === 'string' ? r.audio_base64 : '', 'base64');
  const samples = new Float32Array(Math.floor(data.length / 2));
  for (let i = 0; i < samples.length; i++) samples[i] = data.readInt16LE(i * 2) / 32768;
  if (!samples.length) throw Error('ElevenLabs sent a sound without content.');
  return { samples, rate: RATE, heard: wordsFrom(r.alignment) };
}
