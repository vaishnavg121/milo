import { mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { InMemoryTransport, type JSONRPCMessage } from '@modelcontextprotocol/client';
import type { Repository } from '../database';
import type { PluginSecrets } from '../pluginSecrets';
import { CLOUDFLARE_MOST, MEDIA, MOST_SPOKEN, PICTURE_SERVICES, VOICES, picturesIn, type MediaView, type PictureService, type VoiceId } from '../../shared/media';
import { AUDIO, EDITS, PICTURE, VIDEO, edit, ffmpegVersion, type Edit } from './edit';
import { NoPicture, askCloudflare, askNvidia, checkKey, roomFor, shape, sizeFor, small, unitsFor, type Fetch, type PictureType, type Wish } from './pictures';
import { SOUND_KINDS, SOUND_RATE, makeSound, wav, type SoundKind } from './sounds';
import type { Speech } from './speech';

type Deps = {
  repo: Pick<Repository, 'setting' | 'saveSetting'>;
  secrets: Pick<PluginSecrets, 'set' | 'get' | 'remove'>;
  fetch: Fetch;
  speech: Speech;
  /** FFmpeg's place on this computer, or null. */
  editor: () => string | null;
  now?: () => number;
};
type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };
/** Whose work it is: the project folder, and whether only services that keep nothing may see it. */
export type MediaPlace = { root: string; secret: boolean };

const USED = 'media.used';
const CONNECTED = 'media.connected';
const text = (about: string, more: object = {}) => ({ type: 'string', description: about, ...more });
const count = (about: string, minimum: number, maximum: number, type = 'integer') => ({ type, description: about, minimum, maximum });
const object = (properties: object, required: string[]) => ({ type: 'object' as const, properties, required, additionalProperties: false });
/** These never change with what is connected: a changed tool would ask the user again. */
export const MEDIA_TOOLS = [
  {
    name: 'make_picture', title: 'Make a picture', annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    description: 'Makes a picture from a description and saves it in the project. The free pictures of a day are limited: plan which ones you need, and make each one once. For icons, logos and simple shapes write SVG yourself instead. When no picture can be made, the answer says what to do.',
    inputSchema: object({
      prompt: text('What the picture shows, its style and its light, in English. No private details.', { minLength: 3, maxLength: 2000 }),
      file: text('Where to save it, inside the project, such as assets/hero.jpg. Ends in .png, .jpg or .webp.', { maxLength: 200 }),
      width: count('Pixels. 1024 if left out.', 16, 1920), height: count('Pixels. 1024 if left out.', 16, 1920),
      look_at: { type: 'array', maxItems: 4, items: text('A picture in the project.', { maxLength: 200 }), description: 'Up to four pictures of the project to change or to follow in style. The description calls them image 0, image 1 and so on.' },
    }, ['prompt', 'file']),
  },
  {
    name: 'speak', title: 'Speak a text', annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    description: 'Speaks an English text on this computer and saves it in the project. Free and without a limit. A longer text needs several files.',
    inputSchema: object({
      text: text('What is said.', { minLength: 1, maxLength: MOST_SPOKEN }),
      file: text('Where to save it, inside the project, such as assets/welcome.wav. Ends in .wav, or .mp3 and .ogg where FFmpeg is there.', { maxLength: 200 }),
      voice: { type: 'string', enum: VOICES.map((v) => v.id), description: VOICES.map((v) => `${v.id}: ${v.name.split(', ')[1]}`).join('; ') },
      speed: count('1 is normal.', 0.6, 1.6, 'number'),
    }, ['text', 'file']),
  },
  {
    name: 'make_sound', title: 'Make a sound', annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    description: 'Makes a short sound for a button, a message or a game and saves it in the project. Free and without a limit.',
    inputSchema: object({
      kind: { type: 'string', enum: SOUND_KINDS, description: 'Which sound.' },
      file: text('Where to save it, inside the project, such as assets/click.wav. Ends in .wav, or .mp3 and .ogg where FFmpeg is there.', { maxLength: 200 }),
      pitch: count('Half tones higher or lower.', -24, 24, 'number'), seconds: count('How long it is. Its usual length if left out.', 0.01, 20, 'number'), volume: count('0 to 1. 0.7 if left out.', 0, 1, 'number'),
    }, ['kind', 'file']),
  },
  {
    name: 'edit_media', title: 'Cut, join, mix or change files', annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    description: 'Changes sound, video and picture files of the project with FFmpeg. info: how long and what kind. convert: to another file type, for video also another width. cut: a part from start on. join: sounds one after another. mix: the first sound with the others under it. level: an even loudness. add-sound: a picture or video first, then a sound, gives a video.',
    inputSchema: object({
      action: { type: 'string', enum: [...EDITS] },
      inputs: { type: 'array', minItems: 1, maxItems: 12, items: text('A file in the project.', { maxLength: 200 }) },
      file: text('Where to save the result, inside the project. Not for info.', { maxLength: 200 }),
      start: count('cut: seconds from the beginning.', 0, 36_000, 'number'), seconds: count('cut: how long.', 0.01, 1800, 'number'),
      quieter: count('mix: how much quieter the others are, in decibels. 12 if left out.', 0, 40, 'number'), width: count('convert: width of a video in pixels.', 16, 1920),
    }, ['action', 'inputs']),
  },
];

/** What an agent can do something about. Everything else is a fault of Milo's. */
class Told extends Error {}
const OFF_LIMITS = /^(\.git|\.milo|node_modules)$/i;
const inside = (root: string, file: string) => {
  const way = path.relative(root, file);
  return Boolean(way) && !way.startsWith('..') && !path.isAbsolute(way);
};
const MOST_BYTES = 200 * 1024 * 1024;

/** Milo's own plugin for pictures, speech and sounds. It writes media files into the project folder, and nothing else. */
export class MediaService {
  constructor(private deps: Deps) {}

  private now() {
    return this.deps.now?.() ?? Date.now();
  }
  private day() {
    return new Date(this.now()).toISOString().slice(0, 10);
  }
  private get used() {
    const used = this.deps.repo.setting<{ day: string; units: number }>(USED, { day: '', units: 0 });
    return used.day === this.day() ? used.units : 0;
  }
  private use(units: number) {
    this.deps.repo.saveSetting(USED, { day: this.day(), units: this.used + units });
  }
  private again() {
    return new Date(Date.parse(`${this.day()}T00:00:00Z`) + 86_400_000);
  }
  /** Reading an encrypted key takes a moment, so what is there is remembered. */
  private get connected() {
    return this.deps.repo.setting<PictureService[]>(CONNECTED, []);
  }
  private async key(service: PictureService) {
    if (!this.connected.includes(service)) return null;
    const raw = await this.deps.secrets.get(MEDIA, service);
    return raw ? (JSON.parse(raw) as { key: string; account: string }) : null;
  }

  async view(): Promise<MediaView> {
    const editor = this.deps.editor();
    return {
      services: PICTURE_SERVICES.map(({ id }) => ({ id, connected: this.connected.includes(id) })),
      left: picturesIn(CLOUDFLARE_MOST - this.used),
      again: this.again().toISOString(),
      speech: this.deps.speech.model.view(),
      editor: { found: Boolean(editor), version: editor ? await ffmpegVersion(editor) : '' },
    };
  }
  async connect(service: PictureService, key: string, account = '') {
    if (service === 'cloudflare' && !/^[0-9a-f]{32}$/i.test(account)) throw Error('The account ID has 32 letters and digits. Cloudflare shows it on the Workers AI page.');
    await checkKey(this.deps.fetch, service, key, account);
    await this.deps.secrets.set(MEDIA, service, JSON.stringify({ key, account }));
    this.deps.repo.saveSetting(CONNECTED, [...this.connected.filter((s) => s !== service), service]);
    return this.view();
  }
  async forget(service: PictureService) {
    this.deps.repo.saveSetting(CONNECTED, this.connected.filter((s) => s !== service));
    await this.deps.secrets.remove(MEDIA, service);
    return this.view();
  }
  speech(action: 'start' | 'cancel') {
    if (action === 'start') this.deps.speech.model.start();
    else this.deps.speech.model.cancel();
    return this.view();
  }
  async removeSpeech() {
    await this.deps.speech.remove();
    return this.view();
  }
  async listen(voice: VoiceId) {
    const { samples, rate } = await this.deps.speech.say('Hello. This is how I sound in your projects.', voice, 1, AbortSignal.timeout(60_000));
    return new Uint8Array(wav(samples, rate));
  }
  /** What does not work now, and what the user can do about it. */
  missing(): Record<string, string> {
    return {
      ...(this.connected.length ? {} : { make_picture: 'Connect a service for pictures first, in Settings > AI & Agents.' }),
      ...(this.deps.speech.model.ready ? {} : { speak: 'Download the speech model first, in Settings > AI & Agents.' }),
      ...(this.deps.editor() ? {} : { edit_media: 'This needs FFmpeg on your computer. See Settings > AI & Agents.' }),
    };
  }

  // ------------------------------------------------------------- files

  /** A place in the project where a media file may be written or read, also when a folder on the way leads elsewhere. */
  private async file(root: string, name: unknown, types: RegExp, write: boolean) {
    const given = String(name ?? '').trim();
    if (!given) throw new Told('Say where in the project the file is, such as assets/name.png.');
    const file = path.resolve(root, given);
    const parts = path.relative(root, file).split(path.sep);
    // A name with a colon would write beside the file, into a hidden part of it.
    if (!inside(root, file) || parts.some((p) => OFF_LIMITS.test(p) || /[:*?"<>|\0]/.test(p) || /[. ]$/.test(p))) throw new Told(`“${given}” is not a place inside the project.`);
    if (!types.test(file)) throw new Told(`“${given}” does not end in a type that fits here.`);
    let near = write ? path.dirname(file) : file;
    while (write && !(await stat(near).catch(() => null))) near = path.dirname(near);
    const [realRoot, real] = await Promise.all([realpath(root), realpath(near).catch(() => '')]);
    if (!real) throw new Told(`“${given}” is not there.`);
    if (real !== realRoot && !inside(realRoot, real)) throw new Told(`“${given}” leads out of the project.`);
    const there = await stat(file).catch(() => null);
    if (there && !there.isFile()) throw new Told(`“${given}” is not a file.`);
    if (write && there && (await realpath(file)) !== path.join(await realpath(path.dirname(file)), path.basename(file))) throw new Told(`“${given}” leads somewhere else.`);
    if (!write && there!.size > MOST_BYTES) throw new Told(`“${given}” is too large.`);
    if (write) await mkdir(path.dirname(file), { recursive: true });
    return file;
  }
  /** The whole file or nothing. */
  private async save(file: string, data: Buffer) {
    const part = `${file}.${randomUUID().slice(0, 8)}.part`;
    try {
      await writeFile(part, data);
      await rename(part, file);
    } finally {
      await rm(part, { force: true }).catch(() => {});
    }
  }
  private editor() {
    const program = this.deps.editor();
    if (!program) throw new Told('FFmpeg is not on this computer, so only .wav files can be made, and nothing can be cut or mixed. Go on without it, and say so in your report.');
    return program;
  }
  /** Sound is made as WAV, and becomes the type that was asked for. */
  private async sound(root: string, file: string, samples: Float32Array, rate: number, signal: AbortSignal) {
    const data = wav(samples, rate);
    if (/\.wav$/i.test(file)) return this.save(file, data);
    const program = this.editor();
    const raw = path.join(path.dirname(file), `.${randomUUID().slice(0, 8)}.wav`);
    try {
      await writeFile(raw, data);
      await edit(program, { action: 'convert', inputs: [raw], output: file }, root, signal);
    } finally {
      await rm(raw, { force: true }).catch(() => {});
    }
  }

  // ------------------------------------------------------------- tools

  private async picture(place: MediaPlace, args: Record<string, any>, signal: AbortSignal): Promise<Content[]> {
    const file = await this.file(place.root, args.file, PICTURE, true);
    const prompt = String(args.prompt || '').trim();
    if (prompt.length < 3 || prompt.length > 2000) throw new Told('Describe the picture in 3 to 2,000 characters.');
    const size = (n: unknown) => Math.min(1920, Math.max(16, Math.round(Number(n) || 1024)));
    const [width, height] = [size(args.width), size(args.height)];
    if (Math.max(width, height) / Math.min(width, height) > 4) throw new Told('A picture is at most four times as wide as high, or the other way round.');
    const names: unknown[] = Array.isArray(args.look_at) ? args.look_at.slice(0, 4) : [];
    const shown = await Promise.all(names.map(async (n) => small(await readFile(await this.file(place.root, n, PICTURE, false)), 511)));
    const why: string[] = [];
    let made: { data: Buffer; by: string } | null = null;
    for (const service of PICTURE_SERVICES) {
      const access = await this.key(service.id);
      if (!access) continue;
      if (place.secret && !service.private) {
        why.push(`${service.name} is left out, because this project is private.`);
        continue;
      }
      const [w, h] = sizeFor(service.id, width, height);
      const wish: Wish = { prompt, width: w, height: h, shown };
      const units = service.id === 'cloudflare' ? unitsFor(w, h, shown.length) : 0;
      if (units && !roomFor(this.used, units)) {
        why.push(`${service.name}’s free pictures for today are used up. They start again at ${this.again().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
        continue;
      }
      // Counted before it is made: two at the same time must not go over the end together.
      if (units) this.use(units);
      try {
        made = { data: await this.ask(service.id, access, wish, signal), by: service.name };
        break;
      } catch (e) {
        if (signal.aborted) throw e;
        if (!(e instanceof NoPicture)) {
          why.push(`${service.name} could not be reached.`);
          continue;
        }
        // Cloudflare knows better: other things on the same account use the same allowance.
        if (units && e.why === 'limit') this.use(CLOUDFLARE_MOST);
        else if (units) this.use(-units);
        why.push(e.message);
      }
    }
    if (!made) {
      if (!why.length) why.push('No service for pictures is connected.');
      throw new Told(`No picture was made. ${why.join(' ')} Do not try again now. Draw something fitting yourself as SVG or with CSS, use that in the project instead, and name it in your report, so that the user can have the picture made later.`);
    }
    const type: PictureType = /\.png$/i.test(file) ? 'png' : /\.webp$/i.test(file) ? 'webp' : 'jpeg';
    await this.save(file, await shape(made.data, width, height, type));
    const left = picturesIn(CLOUDFLARE_MOST - this.used);
    return [
      { type: 'text', text: `Saved ${String(args.file)} (${width} x ${height}), made by ${made.by}.${made.by === 'Cloudflare' ? ` About ${left} free pictures are left today.` : ''} Look at it below before you use it.` },
      { type: 'image', data: (await small(made.data, 512, 'jpeg')).toString('base64'), mimeType: 'image/jpeg' },
    ];
  }
  private async ask(service: PictureService, access: { key: string; account: string }, wish: Wish, signal: AbortSignal) {
    const once = () => (service === 'cloudflare' ? askCloudflare(this.deps.fetch, access.key, access.account, wish, AbortSignal.any([signal, AbortSignal.timeout(45_000)])) : askNvidia(this.deps.fetch, access.key, wish, AbortSignal.any([signal, AbortSignal.timeout(45_000)])));
    return once().catch(async (e) => {
      if (!(e instanceof NoPicture) || e.why !== 'busy') throw e;
      await new Promise((r) => setTimeout(r, 2000));
      signal.throwIfAborted();
      return once();
    });
  }
  private async speak(place: MediaPlace, args: Record<string, any>, signal: AbortSignal): Promise<Content[]> {
    const file = await this.file(place.root, args.file, AUDIO, true);
    const words = String(args.text || '').trim();
    if (!words || words.length > MOST_SPOKEN) throw new Told(`Give a text of up to ${MOST_SPOKEN} characters. Split a longer one into several files.`);
    if (!this.deps.speech.model.ready) throw new Told('Nothing was spoken: the speech model is not on this computer, and only the user can download it. Do not try again now. Go on without the voice, for example with the text on the screen, and say so in your report.');
    if (!/\.wav$/i.test(file)) this.editor();
    const voice = VOICES.find((v) => v.id === args.voice)?.id || VOICES[0].id;
    const { samples, rate, guessed } = await this.deps.speech.say(words, voice, Math.min(1.6, Math.max(0.6, Number(args.speed) || 1)), signal);
    if (!samples.length) throw new Told('The voice found nothing to say in this text. Write it in English words.');
    await this.sound(place.root, file, samples, rate, signal);
    return [{ type: 'text', text: `Saved ${String(args.file)} (${(samples.length / rate).toFixed(1)} seconds, voice “${voice}”).${guessed?.length ? ` The voice does not know these words and guessed how they sound: ${guessed.slice(0, 20).join(', ')}. To change one, write it as it sounds, such as “Vaysh-nav”, and speak the text again.` : ''}` }];
  }
  private async effect(place: MediaPlace, args: Record<string, any>, signal: AbortSignal): Promise<Content[]> {
    const file = await this.file(place.root, args.file, AUDIO, true);
    const kind = args.kind as SoundKind;
    if (!SOUND_KINDS.includes(kind)) throw new Told(`Choose one of these: ${SOUND_KINDS.join(', ')}.`);
    const number = (n: unknown, least: number, most: number) => (n === undefined || !Number.isFinite(Number(n)) ? undefined : Math.min(most, Math.max(least, Number(n))));
    const samples = makeSound(kind, { pitch: number(args.pitch, -24, 24), seconds: number(args.seconds, 0.01, 20), volume: number(args.volume, 0, 1) });
    await this.sound(place.root, file, samples, SOUND_RATE, signal);
    return [{ type: 'text', text: `Saved ${String(args.file)} (${(samples.length / SOUND_RATE).toFixed(2)} seconds).` }];
  }
  private async edited(place: MediaPlace, args: Record<string, any>, signal: AbortSignal): Promise<Content[]> {
    const program = this.editor();
    const any = new RegExp([AUDIO, VIDEO, PICTURE].map((r) => r.source).join('|'), 'i');
    const inputs = await Promise.all((Array.isArray(args.inputs) ? args.inputs.slice(0, 12) : []).map((n: unknown) => this.file(place.root, n, any, false)));
    if (!EDITS.includes(args.action)) throw new Told(`Choose one of these: ${EDITS.join(', ')}.`);
    const output = args.action === 'info' ? '' : await this.file(place.root, args.file, any, true);
    if (output && inputs.some((f) => f.toLowerCase() === output.toLowerCase())) throw new Told('Save the result under another name than the file it is made from.');
    if (args.action === 'cut' && !(Number(args.seconds) > 0)) throw new Told('Say how many seconds the part is long.');
    try {
      const said = await edit(program, { action: args.action, inputs, output, start: Number(args.start) || 0, seconds: Number(args.seconds), quieter: args.quieter === undefined ? undefined : Number(args.quieter), width: Number(args.width) || undefined } as Edit, place.root, signal);
      return [{ type: 'text', text: said || `Saved ${String(args.file)}.` }];
    } catch (e) {
      throw new Told((e as Error).message);
    }
  }
  async call(place: MediaPlace, name: string, args: Record<string, any>, signal: AbortSignal): Promise<{ content: Content[]; isError?: boolean }> {
    if (!place.root) return { content: [{ type: 'text', text: 'Open a project first. These tools save into its folder.' }], isError: true };
    const tool = { make_picture: this.picture, speak: this.speak, make_sound: this.effect, edit_media: this.edited }[name];
    if (!tool) return { content: [{ type: 'text', text: 'There is no such tool.' }], isError: true };
    try {
      return { content: await tool.call(this, place, args, signal) };
    } catch (e) {
      if (!(e instanceof Told)) console.warn('Milo media:', (e as Error).message);
      return { content: [{ type: 'text', text: e instanceof Told ? e.message : `It did not work: ${String((e as Error).message).replaceAll(place.root, '').slice(0, 300)}` }], isError: true };
    }
  }

  /** The other end of a plugin connection, inside Milo itself: no program is started, and no address is opened. */
  async connection(place: MediaPlace) {
    const [client, server] = InMemoryTransport.createLinkedPair();
    const calls = new Map<unknown, AbortController>();
    const send = (id: unknown, body: object) => server.send({ jsonrpc: '2.0', id, ...body } as JSONRPCMessage).catch(() => {});
    server.onclose = () => calls.forEach((c) => c.abort());
    server.onmessage = (message) => {
      const m = message as { id?: unknown; method?: string; params?: Record<string, any> };
      if (m.method === 'notifications/cancelled') return calls.get(m.params?.requestId)?.abort();
      if (m.id === undefined || !m.method) return;
      if (m.method === 'initialize') return void send(m.id, { result: { protocolVersion: m.params?.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'Milo media', version: '1' } } });
      if (m.method === 'ping') return void send(m.id, { result: {} });
      if (m.method === 'tools/list') return void send(m.id, { result: { tools: MEDIA_TOOLS } });
      if (m.method !== 'tools/call') return void send(m.id, { error: { code: -32601, message: 'Method not found' } });
      const abort = new AbortController();
      calls.set(m.id, abort);
      void this.call(place, String(m.params?.name), m.params?.arguments || {}, abort.signal).then((result) => (calls.delete(m.id), send(m.id, { result })));
    };
    await server.start();
    return client;
  }
  close() {
    this.deps.speech.model.cancel();
    this.deps.speech.close();
  }
}
