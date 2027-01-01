import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { appendFile, copyFile, mkdir, open as openFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { AutoOptions } from '../../shared/auto';
import { CUT_LIMITS, type CutChange, type CutFile, type CutPart, type CutPlan, type CutShown, type CutsView } from '../../shared/cuts';
import type { RoutineModels } from '../../shared/routines';
import type { VideoTune, VideoWork } from '../../shared/videos';
import { projectFolderName } from '../../shared/conversationProject';
import { Wait, type AutoService } from '../autoService';
import type { ConversationProjects } from '../conversationProjects';
import type { Repository } from '../database';
import { band } from '../video/band';
import { ffmpeg, whole } from '../video/run';
import { gain, measureArgs, mixArgs } from '../video/joinArgs';
import { RATE, tune, wav } from '../video/tune';
import { captions, srt } from '../video/words';
import { EAR, levels, loud, parts as partsOf, pieces as heardIn, type Word } from './listen';
import { finishArgs, frameOf, framesOf, pieceArgs } from './make';
import { applied, begin, certain, lies, moved, pieces, plainly, planRequest, planSchema, spoken, wrongPlan, type Planned } from './plan';
import { hear, moments, probe, shots } from './probe';
import { overlay } from './titles';

type Deps = {
  auto: Pick<AutoService, 'think'>;
  projects: Pick<ConversationProjects, 'get' | 'set'>;
  place: () => string;
  band: () => string;
  /** The letters of the captions, as FFmpeg reads them. */
  letters: () => string;
  editor: () => string | null;
  hear: { ready: () => boolean; words: (sound: { samples: Float32Array; rate: number }) => Promise<Word[]> };
  tell: (title: string, text: string) => void;
  changed: () => void;
  forget?: (chatId: string) => void;
  now?: () => Date;
};
type Own = Omit<CutShown, 'back' | 'before' | 'after' | 'files' | 'heard'> & { chatId: string; files: (CutFile & { path: string; stamp: string })[]; words: Record<string, Word[]>; past: { text: string; plan: CutPlan }[] };
const ALL = 'cuts.all';
const ONE = (id: string) => `cut/${id}`;
const PATIENCE = 6 * 3_600_000;
const BACK = 20, PART = 1_000_000;
const first = (e: unknown) => ((e as Error).message || 'It ended without a reason. Go on to try again.').split('\n')[0].slice(0, 300);

/**
 * Cuts the user's own recordings: Milo listens and finds sentences, pauses and second tries, a model decides what stays,
 * the user looks at that, and Milo cuts, writes the captions and mixes the sound here. The recordings are never changed.
 */
export class CutService {
  private all = new Map<string, Own>();
  private stops = new Map<string, AbortController>();
  private line: Promise<unknown> = Promise.resolve();
  private busy = 0;
  private closed = false;

  constructor(private repo: Repository, private deps: Deps) {
    for (const id of repo.setting<string[]>(ALL, [])) {
      const c = repo.setting<Own | null>(ONE(id), null);
      if (!c) continue;
      if (c.work) Object.assign(c, { work: null, problem: 'Milo was closed while it worked on this. Go on when you like: what is done stays.' });
      this.all.set(id, c);
    }
  }
  close() {
    this.closed = true;
    for (const s of this.stops.values()) s.abort();
  }
  view(): CutsView {
    return {
      cuts: [...this.all.values()].map(({ chatId: _chat, words, past, files, ...c }) => ({
        ...c, files: files.map(({ path: _path, stamp: _stamp, ...f }) => f), back: past.at(-1)?.text ?? null, heard: Object.values(words).some((w) => w.length),
        before: this.used({ ...c, files } as Own).reduce((s, f) => s + f.seconds, 0), after: c.plan ? pieces(c.plan, c.parts, files).reduce((s, p) => s + (p.to - p.from), 0) / c.plan.speed : 0,
      })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      editor: Boolean(this.deps.editor()), listens: this.deps.hear.ready(),
    };
  }
  served(id: string): string | null {
    const c = this.all.get(id);
    const root = c && this.folder(c);
    return root && c.film ? path.join(root, c.film.file) : null;
  }
  async part(id: string, at: number) {
    const file = this.served(id);
    if (!file) throw Error('This is not there any more.');
    const open = await openFile(file, 'r');
    try {
      const { size } = await open.stat();
      const some = Buffer.alloc(Math.max(0, Math.min(PART, size - at)));
      if (some.length) await open.read(some, 0, some.length, at);
      return { base64: some.toString('base64'), next: at + some.length < size ? at + some.length : null, bytes: size };
    } finally {
      await open.close();
    }
  }
  open(id: string) {
    const c = this.need(id);
    return { folder: this.root(c), film: this.served(id) };
  }

  private need(id: string) {
    const c = this.all.get(id);
    if (!c) throw Error('This recording is not there any more.');
    return c;
  }
  private idle(id: string) {
    const c = this.need(id);
    if (c.work) throw Error('Milo is still at work on this. Wait, or stop it first.');
    return c;
  }
  private save(c: Own) {
    if (this.closed || !this.all.has(c.id)) return;
    this.repo.saveSetting(ONE(c.id), c);
    this.deps.changed();
  }
  private step(c: Own, w: VideoWork) {
    c.work = w;
    this.save(c);
  }
  private folder(c: Own) {
    const p = this.deps.projects.get(c.chatId);
    return p.kind === 'folder' && p.available ? p.path : null;
  }
  private root(c: Own) {
    const f = this.folder(c);
    if (!f) throw Error('The folder of this recording is not there any more.');
    return f;
  }
  private work(c: Own, start: VideoWork, job: (signal: AbortSignal) => Promise<void>) {
    const stop = new AbortController();
    this.stops.set(c.id, stop);
    Object.assign(c, { work: start, problem: '' });
    this.save(c);
    void (async () => {
      try {
        await job(stop.signal);
      } catch (e) {
        if (!stop.signal.aborted) c.problem = first(e);
      } finally {
        if (this.stops.get(c.id) === stop) this.stops.delete(c.id);
        c.work = null;
        this.save(c);
      }
    })();
    return this.view();
  }
  /** Listening and cutting take the whole computer, so one recording at a time. Waiting for a model holds nobody up. */
  private alone(c: Own, signal: AbortSignal, job: () => Promise<void>): Promise<void> {
    const mine = this.line.catch(() => {}).then(async () => {
      signal.throwIfAborted();
      await job();
    });
    this.line = mine;
    const w = c.work!;
    if (this.busy++) this.step(c, { ...w, text: 'Waits for another recording' });
    const done = mine.finally(() => void this.busy--);
    done.catch(() => {});
    return done;
  }

  /** A recording that comes from the phone in parts. It lies in a folder of its own until the user sends the wish. */
  async bring(key: string, name: string, at: number, bytes: Buffer): Promise<number> {
    const folder = path.join(this.deps.place(), `.from-phone-${key}`);
    const file = path.join(folder, path.basename(name).replace(/[^\p{L}\p{N} ._-]/gu, '-').slice(-80));
    if (!at) await mkdir(folder, { recursive: true });
    const there = await stat(file).then((s) => s.size, () => 0);
    if (there !== at) throw Error('A part of this recording is missing. Choose it again.');
    if (at + bytes.length > CUT_LIMITS.phoneBytes) throw Error(`From the phone, a recording may have up to ${CUT_LIMITS.phoneBytes / 1_000_000} MB.`);
    await appendFile(file, bytes);
    return at + bytes.length;
  }
  async brought(key: string): Promise<string[]> {
    const folder = path.join(this.deps.place(), `.from-phone-${key}`);
    return (await readdir(folder).catch(() => [])).map((f) => path.join(folder, f));
  }

  async create(files: string[], wish: string, models: RoutineModels): Promise<CutsView> {
    if (!files.length) return this.view();
    if (!this.deps.editor()) throw Error('FFmpeg is not on this computer, and Milo needs it to cut. See Settings > AI & Agents.');
    if (this.all.size >= CUT_LIMITS.all) throw Error(`Milo keeps up to ${CUT_LIMITS.all} of these. Remove one first.`);
    if (files.length > CUT_LIMITS.files) throw Error(`Choose up to ${CUT_LIMITS.files} files at once.`);
    const { id: chatId } = this.repo.createChat('Recording');
    this.repo.db.prepare('DELETE FROM activity WHERE itemId=?').run(chatId);
    this.repo.saveSetting('auto.all', [...this.repo.setting<string[]>('auto.all', []), chatId]);
    this.repo.saveSetting(`chat.autoTitle/${chatId}`, false);
    const name = path.parse(files[0]).name.slice(0, 48);
    const place = this.deps.place();
    await mkdir(place, { recursive: true });
    const base = projectFolderName(`${name} cut`) || 'Recording';
    let folder = path.join(place, base);
    for (let n = 2; existsSync(folder); n++) folder = path.join(place, `${base} ${n}`);
    await mkdir(path.join(folder, 'parts', 'letters'), { recursive: true });
    this.deps.projects.set(chatId, { kind: 'path', path: folder });
    // What came from the phone has no other place.
    if (path.basename(path.dirname(files[0])).startsWith('.from-phone-')) {
      const own = path.dirname(files[0]);
      files = await Promise.all(files.map(async (f) => { const to = path.join(folder, path.basename(f)); await rename(f, to); return to; }));
      await rm(own, { recursive: true, force: true }).catch(() => {});
    }
    const c: Own = {
      id: randomUUID(), chatId, name, wish, models, files: files.map((f, i) => ({ id: String.fromCharCode(97 + i), name: path.basename(f), path: f, stamp: '', seconds: 0, video: null, sound: false })),
      parts: [], words: {}, plan: null, past: [], state: 'new', work: null, problem: '', talk: [{ by: 'user', text: wish }], film: null, createdAt: (this.deps.now?.() ?? new Date()).toISOString(),
    };
    this.all.set(c.id, c);
    this.repo.saveSetting(ALL, [...this.all.keys()]);
    return this.go(c.id);
  }
  go(id: string): CutsView {
    const c = this.idle(id);
    if (!c.plan || c.undecided) return this.work(c, { kind: 'voice', text: 'Listens to it', done: 0, all: 1 }, async (signal) => {
      if (!c.parts.length) await this.alone(c, signal, () => this.listen(c, signal));
      // Without a free model the parts are there all the same, to be taken out by hand.
      c.plan ??= begin(c.parts, c.files);
      c.undecided = true;
      c.state = 'plan';
      await this.decide(c, c.plan, c.wish, false, signal);
      c.undecided = false;
      this.deps.tell('Your recording waits for your yes', `“${c.name}”: look at what stays.`);
    });
    return this.work(c, { kind: 'film', text: 'Cuts', done: 0, all: 1 }, (signal) => this.alone(c, signal, () => this.make(c, signal)));
  }
  say(id: string, text: string): CutsView {
    const c = this.idle(id);
    if (!c.plan || c.undecided) {
      c.wish = `${c.wish}\n${text}`;
      c.talk.push({ by: 'user', text });
      return this.go(id);
    }
    if (/^\s*(?:please )?(?:undo(?: (?:that|this|it))?|go back|take (?:that|it|this) back)[.! ]*$/i.test(text) && c.past.length) return this.back(id);
    c.talk.push({ by: 'user', text });
    return this.work(c, { kind: 'script', text: 'Works in what you said', done: 0, all: 1 }, async (signal) => {
      const old = c.plan!;
      await this.decide(c, old, text, true, signal);
      this.keep(c, old, text);
      c.state = 'plan';
    });
  }
  set(id: string, { change, models, part }: { change?: CutChange; models?: RoutineModels; part?: { n: number; on: boolean } }): CutsView {
    const c = this.idle(id);
    if (models) c.models = models;
    if (c.plan && (change || part)) {
      const old = c.plan;
      if (change?.song && !c.files.some((f) => f.id === change.song && !f.video)) throw Error('This sound is not there.');
      const plan: CutPlan = { ...old, ...change, ...(change?.music && change.music !== 'none' ? { song: null } : {}), ...(change?.song ? { music: 'none' as const } : {}) };
      if (part) {
        if (!c.parts.some((p) => p.n === part.n)) throw Error('This part is not there.');
        const order = old.order.filter((n) => n !== part.n);
        if (part.on) {
          // It comes back beside its old neighbours, also when the order was changed.
          const at = order.findLastIndex((n) => n < part.n);
          order.splice(at + 1, 0, part.n);
        } else plan.why = { ...old.why, [part.n]: 'You took it out' };
        if (!order.length) throw Error('Something has to stay.');
        plan.order = order;
      }
      Object.assign(c, { plan, undecided: false, problem: '' });
      if (part || Object.keys(change!).length) this.keep(c, old, part ? (part.on ? 'one part back in' : 'one part out') : 'the last setting');
      c.state = 'plan';
    }
    this.save(c);
    return this.view();
  }
  private keep(c: Own, old: CutPlan, text: string) {
    c.past = [...c.past, { text, plan: old }].slice(-BACK);
  }
  back(id: string): CutsView {
    const c = this.idle(id);
    const last = c.past.pop();
    if (!last) throw Error('There is nothing to take back.');
    Object.assign(c, { plan: last.plan, state: 'plan', problem: '' });
    c.talk.push({ by: 'milo', text: `“${last.text}” is taken back.` });
    this.save(c);
    return this.view();
  }
  stop(id: string): CutsView {
    this.need(id);
    this.stops.get(id)?.abort();
    return this.view();
  }
  remove(id: string): CutsView {
    const c = this.need(id);
    this.stops.get(id)?.abort();
    this.all.delete(id);
    this.repo.saveSetting(ALL, [...this.all.keys()]);
    this.repo.saveSetting(ONE(id), null);
    this.deps.forget?.(c.chatId);
    this.deps.changed();
    return this.view();
  }
  /** The files whose length counts: not music that lies beside a film. */
  private used = (c: Own) => { const music = new Set(lies(c.files, c.parts).map((f) => f.id)); return c.files.filter((f) => !music.has(f.id)); };

  // ---------- listening ----------

  private async listen(c: Own, signal: AbortSignal) {
    this.step(c, { kind: 'voice', text: 'Listens to it', done: 0, all: c.files.length });
    const program = this.deps.editor()!;
    const knows = this.deps.hear.ready();
    for (const f of c.files) {
      const s = await stat(f.path).catch(() => { throw Error(`“${f.name}” is not there any more.`); });
      Object.assign(f, await probe(program, f.path, signal), { stamp: `${s.size} ${Math.round(s.mtimeMs)}` });
      if (!f.video && !f.sound) throw Error(`“${f.name}” is no film and no sound that Milo can read.`);
      if (!(f.seconds > 0.3)) throw Error(`“${f.name}” is too short, or it does not say how long it is.`);
    }
    if (c.files.reduce((n, f) => n + f.seconds, 0) > CUT_LIMITS.seconds) throw Error('All of it together is longer than an hour. Choose less at once.');
    const all: CutPart[] = [];
    for (const [i, f] of c.files.entries()) {
      const samples = f.sound ? await hear(program, f.path, f.seconds, signal) : new Float32Array();
      const spans = loud(levels(samples));
      const words: Word[] = [];
      const some = heardIn(spans, samples.length / EAR);
      if (knows) for (const [k, p] of some.entries()) {
        signal.throwIfAborted();
        this.step(c, { kind: 'voice', text: c.files.length > 1 ? `Listens to ${f.name}` : 'Listens to it', done: i + k / some.length, all: c.files.length });
        const at = Math.round(p.from * EAR);
        words.push(...(await this.deps.hear.words({ samples: samples.slice(at, Math.round(p.to * EAR)), rate: EAR })).filter((w) => w.text.trim()).map((w) => ({ text: w.text.trim(), at: Math.round((w.at + p.from) * 1000) / 1000 })));
      }
      c.words[f.id] = words;
      this.step(c, { kind: 'voice', text: 'Finds where it begins, pauses and changes', done: i + 0.9, all: c.files.length });
      // Without the model that writes words down, the pauses are still there to be cut.
      if (!words.length && !knows && spans.length > 1) all.push(...spans.reduce<{ from: number; to: number }[]>((out, s) => { const l = out.at(-1); if (l && s.from - l.to < 0.7 && s.to - l.from < 9) l.to = s.to; else out.push({ ...s }); return out; }, []).map((s, k) => ({ file: f.id, ...s, text: '…', n: all.length + 1 + k })));
      else all.push(...partsOf(f.id, f.seconds, spans, words, f.video && !words.length ? await shots(program, f.path, signal) : [], all.length + 1));
    }
    // Music that lies beside a film has nothing in it to choose from.
    const music = new Set(lies(c.files, all).map((f) => f.id));
    c.parts = all.filter((p) => !music.has(p.file)).map((p) => ({ ...p, from: Math.round(p.from * 1000) / 1000, to: Math.round(p.to * 1000) / 1000 }));
    this.save(c);
  }

  // ---------- deciding ----------

  private async decide(c: Own, old: CutPlan, wish: string, now: boolean, signal: AbortSignal) {
    const clear = plainly(wish, old);
    if (clear) {
      const { said, ...change } = clear;
      c.plan = { ...old, ...change };
      c.talk.push({ by: 'milo', text: `${said.join(', ').replace(/^./, (x) => x.toUpperCase())}.` });
      return;
    }
    this.step(c, { kind: 'script', text: 'Decides what stays', done: 0, all: 1 });
    const mute = c.parts.filter((p) => !p.text && c.files.find((f) => f.id === p.file)?.video);
    const parts = path.join(this.root(c), 'parts');
    const sheet = path.join(parts, 'moments.jpg');
    // Parts without words can only be told apart by looking.
    const seen = mute.length ? await moments(this.deps.editor()!, mute.map((p) => ({ file: c.files.find((f) => f.id === p.file)!.path, second: (p.from + p.to) / 2 })), (n) => path.join(parts, `moment-${n}.jpg`), sheet, signal).catch(() => 0) : 0;
    signal.throwIfAborted();
    const which = seen ? `\nThe picture shows the middle of these parts, from left to right and from top to bottom: ${mute.slice(0, seen).map((p) => p.n).join(', ')}.\n` : '';
    const lasts = (a: Planned) => { const plan = { ...applied(old, a, c.parts, c.files), ...certain(wish, old) }; return pieces(plan, c.parts, c.files).reduce((s, p) => s + p.to - p.from, 0) / plan.speed; };
    const ask = (pictures: string[]) => this.ask(c, planRequest(c.files, c.parts, old, wish, now, pictures.length ? which : ''), signal, pictures, (a) => wrongPlan(a, c.parts, wish, lasts));
    const a = seen ? await ask([sheet]).catch((e) => { signal.throwIfAborted(); console.warn('Milo: nobody looked at a recording:', first(e)); return ask([]); }) : await ask([]);
    c.plan = { ...applied(old, a, c.parts, c.files), ...certain(wish, old) };
    if (a.name && !now) c.name = a.name;
    if (a.message) c.talk.push({ by: 'milo', text: a.message });
    c.talk = c.talk.slice(-40);
  }
  private async ask(c: Own, text: string, signal: AbortSignal, pictures: string[], wrong: (a: Planned) => string): Promise<Planned> {
    const options: AutoOptions = { installs: false, free: c.models.team === 'free', openCode: c.models.team !== 'paid', share: c.models.share, ...(c.models.budget ? { budget: c.models.budget } : {}), agents: 1 };
    const end = Date.now() + (pictures.length ? 60_000 : PATIENCE);
    for (;;) {
      try {
        return await this.deps.auto.think(c.chatId, options, 'Decides how a recording is cut', text, planSchema, wrong, signal, pictures);
      } catch (e) {
        signal.throwIfAborted();
        if (!(e instanceof Wait) || /working in this folder|still working/i.test(e.message)) throw e;
        const until = Math.max(Date.now() + 20_000, Date.parse(e.until) + 3000);
        if (until > end) throw e;
        this.step(c, { kind: 'script', text: `Waits until ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, when a model has room again`, done: 0, all: 1 });
        await sleep(until - Date.now(), undefined, { signal }).catch(() => {});
        signal.throwIfAborted();
        this.step(c, { kind: 'script', text: 'Decides what stays', done: 0, all: 1 });
      }
    }
  }

  // ---------- making ----------

  private async make(c: Own, signal: AbortSignal) {
    const program = this.deps.editor();
    if (!program) throw Error('FFmpeg is not on this computer, and Milo needs it to cut. See Settings > AI & Agents.');
    this.step(c, { kind: 'film', text: 'Cuts', done: 0, all: 1 });
    const plan = c.plan!;
    const root = this.root(c), parts = path.join(root, 'parts');
    const of = new Map(c.files.map((f) => [f.id, f]));
    for (const f of c.files) {
      const s = await stat(f.path).catch(() => null);
      if (!s) throw Error(`“${f.name}” is not where it was. Put it back, or begin again with the new place.`);
      if (`${s.size} ${Math.round(s.mtimeMs)}` !== f.stamp) throw Error(`“${f.name}” was changed since Milo listened to it. Begin again with the new one.`);
    }
    const list = pieces(plan, c.parts, c.files);
    if (!list.length) throw Error('Nothing would be left. Put a part back in.');
    // A song beside a film does not decide the picture, and without a film it stays a sound.
    const frame = frameOf(this.used(c), plan.shape);
    const all = list.length + 2;
    let at = 0;
    const placed = list.map((p) => {
      const seconds = frame ? framesOf(p, plan.speed, frame.rate) / frame.rate : (p.to - p.from) / plan.speed;
      const one = { ...p, at, seconds };
      at += seconds;
      return one;
    });
    const names: string[] = [];
    for (const [i, p] of placed.entries()) {
      this.step(c, { kind: 'film', text: frame ? 'Cuts the film' : 'Cuts the sound', done: i, all });
      const f = of.get(p.file)!;
      const args = (out: string) => pieceArgs(p, f, f.path, plan, frame, out);
      const name = `piece-${createHash('sha256').update(JSON.stringify([args(''), f.stamp])).digest('hex').slice(0, 16)}.${frame ? 'mkv' : 'wav'}`;
      names.push(name);
      if (!existsSync(path.join(parts, name))) await whole(path.join(parts, name), (part) => ffmpeg(program, args(part), parts, signal).done);
    }
    this.step(c, { kind: 'film', text: 'Mixes the sound', done: list.length, all });
    const files = names.map((n) => `file '${n}'`).join('\n');
    await writeFile(path.join(parts, 'pieces.txt'), files);
    const spokenIn = path.join(parts, 'spoken.wav'), mix = path.join(parts, 'mix.wav');
    await ffmpeg(program, ['-f', 'concat', '-safe', '0', '-i', 'pieces.txt', '-map', '0:a:0', '-c:a', 'pcm_s16le', spokenIn], parts, signal).done;
    const song = plan.song ? await this.song(program, of.get(plan.song)!.path, at, parts, signal) : plan.music !== 'none' ? path.join(parts, 'music.wav') : null;
    if (song && !plan.song) await writeFile(song, wav(tune(plan.music as Exclude<VideoTune, 'none'>, at, await band(program, this.deps.band()))));
    await ffmpeg(program, mixArgs({ voices: [{ file: spokenIn, at: 0 }], music: song, sounds: null, seconds: at, mix: { music: plan.loud }, own: plan.clean ? 'clean' : song ? 'even' : 'same' }, mix)!, parts, signal).done;
    // A sound that nobody wants changed keeps its loudness.
    const louder = plan.clean || song ? gain(await ffmpeg(program, measureArgs(mix), parts, signal, false, 'info').done) : 0;
    const said = plan.captions ? spoken(placed, plan.speed, c.words) : [];
    const lines = captions(said, at).map((l) => ({ ...l, to: Math.min(l.to, l.words.at(-1)!.from + 1.6) }));
    const titles = plan.titles.flatMap((t) => {
      const p = c.parts.find((x) => x.n === t.part)!;
      const from = moved(placed, plan.speed, p.file, p.from + 0.01);
      return from === null ? [] : [{ from, to: from + Math.max(2.2, t.text.split(/\s+/).length / 2.5 + 1), text: t.text }];
    });
    const drawn = frame && (lines.length || titles.length);
    if (drawn) {
      await copyFile(this.deps.letters(), path.join(parts, 'letters', 'captions.ttf'));
      await writeFile(path.join(parts, 'words.ass'), overlay({ ...frame, lines, titles, seconds: at }));
    }
    this.step(c, { kind: 'film', text: 'Puts it together', done: list.length + 1, all });
    const base = projectFolderName(c.name) || 'Recording';
    const file = `${base}${c.film ? ` ${c.film.rev + 1}` : ''}.${frame ? 'mp4' : 'mp3'}`;
    await whole(path.join(root, file), (part) => ffmpeg(program, finishArgs({ list: 'pieces.txt', mix, louder, seconds: at, picture: Boolean(frame), overlay: drawn ? 'words.ass' : null, out: part }), parts, signal).done);
    if (lines.length) await writeFile(path.join(root, file.replace(/\.\w+$/, '.srt')), `\ufeff${srt(lines)}`);
    const real = await probe(program, path.join(root, file), signal);
    if (Math.abs(real.seconds - at) > 0.5) throw Error(`The result is ${real.seconds.toFixed(1)} seconds long and should be ${at.toFixed(1)}. Try again.`);
    c.film = { file, seconds: at, bytes: (await stat(path.join(root, file))).size, rev: (c.film?.rev || 0) + 1, sound: !frame };
    c.state = 'done';
    // Pieces of older versions are only in the way.
    const used = new Set(names);
    for (const f of await readdir(parts)) if ((/^piece-/.test(f) && !used.has(f)) || /^(moment-\d+\.jpg|spoken\.wav|mix\.wav|music\.wav|song\.wav)$/.test(f)) await rm(path.join(parts, f), { force: true }).catch(() => {});
    this.deps.tell('Your recording is cut', `“${c.name}”, ${Math.round(at)} seconds.`);
  }
  /** The user's own music, as long as the film: it begins again when it is too short, and it ends softly. */
  private async song(program: string, file: string, seconds: number, parts: string, signal: AbortSignal) {
    const out = path.join(parts, 'song.wav');
    await ffmpeg(program, ['-stream_loop', '-1', '-i', file, '-map', '0:a:0', '-t', seconds.toFixed(3), '-af', `afade=t=out:st=${Math.max(0, seconds - 2).toFixed(3)}:d=2`, '-ar', String(RATE), '-ac', '2', '-c:a', 'pcm_s16le', out], parts, signal).done;
    return out;
  }
}
