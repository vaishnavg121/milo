import type { Repository } from '../database';
import type { PluginSecrets } from '../pluginSecrets';
import { ONLINE_VOICES, VOICE_LANGUAGES, VOICE_RATE, type OnlineVoiceId, type OnlineVoiceView, type VoiceText } from '../../shared/voice';
import { wav } from '../media/sounds';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
/** Cloudflare's units for a minute of speech. They come out of the same free day as its pictures. */
export const HEARD_UNITS = 46.63;
const HEARING = '@cf/openai/whisper-large-v3-turbo';
const GROQ = 'https://api.groq.com/openai/v1';
const USE = 'voice.online';
const LANGUAGE = 'voice.language';
const GROQ_THERE = 'voice.groq';

export type Access = { key: string; account: string };
/** What of Milo's work goes through the user's Cloudflare account: all of it together has one free day. */
export type CloudflareDay = {
  connected: () => boolean;
  access: () => Promise<Access | null>;
  /** Counts the units, or says that the free day does not have them any more. */
  take: (units: number) => boolean;
  giveBack: (units: number) => void;
  /** Cloudflare says that the day is used up. */
  empty: () => void;
};
type Deps = {
  repo: Pick<Repository, 'setting' | 'saveSetting'>;
  secrets: Pick<PluginSecrets, 'set' | 'get' | 'remove'>;
  fetch: Fetch;
  /** The Cloudflare key of "Pictures, voice and video", and its free day, which pictures use too. */
  cloudflare: CloudflareDay;
};

/** Voice typing through a free online service: only when the user turned it on, and only while they speak. */
export class OnlineVoice {
  constructor(private deps: Deps) {}
  private get ready() {
    return { cloudflare: this.deps.cloudflare.connected(), groq: this.deps.repo.setting<boolean>(GROQ_THERE, false) };
  }
  /** The service in use. A service without its key counts as off. */
  get use(): OnlineVoiceId | null {
    const use = this.deps.repo.setting<OnlineVoiceId | null>(USE, null);
    return use && this.ready[use] ? use : null;
  }
  view(): OnlineVoiceView {
    return { use: this.use, ready: this.ready, language: this.deps.repo.setting<string>(LANGUAGE, '') };
  }
  choose(use: OnlineVoiceId | null, language?: string) {
    if (use && !this.ready[use]) throw Error(`Connect ${ONLINE_VOICES[use].name} first.`);
    if (language !== undefined) {
      if (language && !VOICE_LANGUAGES.some((l) => l.id === language)) throw Error('Milo does not know this language.');
      this.deps.repo.saveSetting(LANGUAGE, language);
    }
    this.deps.repo.saveSetting(USE, use);
  }
  /** A key that was tried a moment ago, from “Connect all free services”. */
  async keepGroq(key: string) {
    await this.deps.secrets.set('voice', 'groq', key);
    this.deps.repo.saveSetting(GROQ_THERE, true);
  }
  async connectGroq(key: string) {
    const r = await this.deps.fetch(`${GROQ}/models`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (!r) throw Error('Milo could not reach Groq. Check your internet connection.');
    if (r.status === 401 || r.status === 403) throw Error('Groq does not accept this key.');
    if (!r.ok) throw Error(`Groq answered with an error (${r.status}). Try again later.`);
    await this.keepGroq(key);
  }
  async forgetGroq() {
    if (this.deps.repo.setting(USE, null) === 'groq') this.deps.repo.saveSetting(USE, null);
    this.deps.repo.saveSetting(GROQ_THERE, false);
    await this.deps.secrets.remove('voice', 'groq');
  }

  /** One recording. */
  talk(): FarTalk {
    const use = this.use!;
    // Groq allows few requests a day, and Cloudflare counts only the length of the sound.
    return new FarTalk((samples, before) => this.hear(use, samples, before), use === 'groq' ? 20 : 5);
  }
  private async hear(use: OnlineVoiceId, samples: Float32Array, before: string): Promise<string> {
    const sound = wav(samples, VOICE_RATE);
    const language = this.deps.repo.setting<string>(LANGUAGE, '');
    const hint = before.slice(-200);
    const signal = AbortSignal.timeout(30_000);
    const name = ONLINE_VOICES[use].name;
    let answer: Response;
    let taken = 0;
    if (use === 'cloudflare') {
      const units = (samples.length / VOICE_RATE / 60) * HEARD_UNITS;
      const access = await this.deps.cloudflare.access();
      if (!access) throw Error('Connect Cloudflare first.');
      if (!this.deps.cloudflare.take(units)) throw Error(USED_UP(name));
      taken = units;
      const body = JSON.stringify({ audio: sound.toString('base64'), task: 'transcribe', vad_filter: true, ...(language ? { language } : {}), ...(hint ? { initial_prompt: hint } : {}) });
      answer = await this.deps.fetch(`https://api.cloudflare.com/client/v4/accounts/${access.account}/ai/run/${HEARING}`, { method: 'POST', headers: { authorization: `Bearer ${access.key}`, 'content-type': 'application/json' }, body, signal }).catch((e) => {
        this.deps.cloudflare.giveBack(units);
        throw e;
      });
    } else {
      const key = await this.deps.secrets.get('voice', 'groq');
      if (!key) throw Error('Connect Groq first.');
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(sound)], { type: 'audio/wav' }), 'speech.wav');
      for (const [k, v] of Object.entries({ model: 'whisper-large-v3-turbo', response_format: 'json', temperature: '0', language, prompt: hint })) if (v) form.append(k, v);
      // The boundary between the parts is part of the content type, so both come from the same place.
      const packed = new Response(form);
      answer = await this.deps.fetch(`${GROQ}/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': packed.headers.get('content-type')! }, body: Buffer.from(await packed.arrayBuffer()), signal });
    }
    if (!answer.ok) {
      const said = (await answer.text().catch(() => '')).slice(0, 2000);
      const over = /\b3036\b/.test(said);
      if (use === 'cloudflare') over ? this.deps.cloudflare.empty() : this.deps.cloudflare.giveBack(taken);
      if (answer.status === 429 || over) throw Error(USED_UP(name));
      if (answer.status === 401 || answer.status === 403) throw Error(`${name} does not accept the key. Connect it again in Settings.`);
      throw Error(`${name} could not write this down (${answer.status}).`);
    }
    const body = (await answer.json()) as { text?: unknown; result?: { text?: unknown } };
    return String(body.result?.text ?? body.text ?? '').trim();
  }
}
const USED_UP = (name: string) => `The free voice typing of ${name} is used up for now.`;

const seconds = (n: number) => Math.round(n * VOICE_RATE);
const FRAME = seconds(0.05);
const PAUSE = seconds(0.5);
/** The model hears 30 seconds at once. */
const LONGEST = seconds(28);
/** Below this there is no voice, only the hum of the microphone. For that the model would make words up. */
const SILENT = 0.004;

/** Speech that is written down somewhere else, in parts that end at a pause. Each part is sent once. */
export class FarTalk {
  private samples: number[] = [];
  private parts: string[] = [];
  private cut = 0;
  private work: Promise<void> = Promise.resolve();
  private busy = 0;
  problem: string | null = null;
  constructor(private hear: (samples: Float32Array, before: string) => Promise<string>, private least: number) {}

  get result(): VoiceText {
    return { text: this.parts.filter(Boolean).join(' '), cut: this.cut };
  }
  add(pcm: Int16Array, cut: number) {
    if (cut > this.cut) {
      // The user has these words already. What is still on its way comes after them.
      this.cut = cut;
      this.parts = [];
    }
    for (const s of pcm) this.samples.push(s / 32768);
    // One part at a time, so that the words stay in order.
    while (!this.problem && !this.busy) {
      const end = this.end();
      if (!end) break;
      this.send(end);
    }
  }
  private frames(from: number, to: number) {
    const out: { at: number; loud: number }[] = [];
    for (let at = from; at + FRAME <= to; at += FRAME) {
      let sum = 0;
      for (let i = at; i < at + FRAME; i++) sum += this.samples[i] ** 2;
      out.push({ at, loud: Math.sqrt(sum / FRAME) });
    }
    return out;
  }
  /** Where the current part can end now, or nothing. */
  private end() {
    const length = this.samples.length;
    if (length < seconds(this.least)) return 0;
    const most = Math.min(length, LONGEST);
    const all = this.frames(0, most);
    const speech = all.map((f) => f.loud).sort((a, b) => a - b)[Math.floor(all.length * 0.9)];
    if (length <= LONGEST && this.frames(length - PAUSE, length).every((f) => f.loud < Math.max(SILENT, speech * 0.15))) return length;
    if (length < LONGEST) return 0;
    return all.filter((f) => f.at >= most / 2).reduce((a, b) => (b.loud < a.loud ? b : a)).at + FRAME / 2;
  }
  private send(end: number) {
    const loud = this.frames(0, end).some((f) => f.loud > SILENT);
    const part = Float32Array.from(this.samples.splice(0, end));
    if (!loud) return;
    this.busy++;
    this.work = this.work
      .then(() => this.hear(part, this.parts.join(' ')))
      .then((text) => void this.parts.push(text))
      .catch((e: Error) => {
        this.problem ??= e.name === 'TimeoutError' ? 'The online service did not answer in time.' : /fetch|net::|network/i.test(e.message) ? 'Milo could not reach the online service. Check your internet connection.' : e.message;
      })
      .finally(() => void this.busy--);
  }
  /** Sends what is left and waits for the last words. */
  async finish(): Promise<VoiceText> {
    await this.work;
    while (!this.problem && this.samples.length > FRAME) {
      this.send(this.samples.length > LONGEST ? this.end() : this.samples.length);
      await this.work;
    }
    return { ...this.result, ...(this.problem ? { problem: this.problem } : {}) };
  }
}
