import { randomUUID, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, open as openFile, readFile, rename, rm, stat, statfs, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { drawings, fitting, svgOf } from './drawings';
import { TURN_OF } from './effects';
import { setTimeout as sleep } from 'node:timers/promises';
import type { ZodType } from 'zod';
import type { AutoOptions } from '../../shared/auto';
import { projectFolderName } from '../../shared/conversationProject';
import type { VoiceId } from '../../shared/media';
import { SKILL_LIMITS, skillId, type SkillText } from '../../shared/skills';
import { VIDEO_LIMITS, isActor, type Video, type VideoScene, type VideoShape, type VideoKind, type VideosView, type VideoTune, type VideoTurn, type VideoVoice, type VideoWork } from '../../shared/videos';
import type { RoutineModels } from '../../shared/routines';
import { Wait, type AutoService } from '../autoService';
import type { ConversationProjects } from '../conversationProjects';
import { takeSkill } from '../autoSkills';
import type { Repository } from '../database';
import { tellsTooMuch } from '../../shared/miloPlugins';
import type { SkillService } from '../skillService';
import { lookUp, type Fact } from './facts';
import { layoutSchema, lookOf, OWN, pageOf, kindOf, paletteOf, thingsOf, type Layout } from './layouts';
import { filmScene, join } from './film';
import { FPS, SIZE } from './shape';
import { baseCss, changeRequest, changeSchema, drawnBlocks, drawnSchema, drawRequest, factsRequest, factsSchema, layoutRequest, PACE, scriptRequest, scriptSchema, seenSchema, seeRequest, skillsRequest, skillsSchema, VIDEO_FONTS, type Seen, wordsIn, wrongScript } from './maker';
import { measure } from './measure';
import { Stage } from './stage';
import { sounds as mixed, tune, wav, type Cue } from './tune';
import { captions, srt, timed, understood, type Heard, type Line, type Said } from './words';

export type Spoken = { samples: Float32Array; rate: number };
type Deps = {
  auto: Pick<AutoService, 'think' | 'skillsFor'>;
  skills?: Pick<SkillService, 'keep' | 'drop' | 'text'>;
  projects: Pick<ConversationProjects, 'get' | 'set'>;
  /** Where each video gets its folder. */
  place: () => string;
  /** Milo's own fonts, which scenes may use. */
  fonts: () => string;
  /** Flat drawings of things, for scenes. */
  drawings: () => string;
  editor: () => string | null;
  /** For looking facts up. */
  fetch?: Parameters<typeof lookUp>[1];
  /** The voice of this computer, or null when it is not here. */
  speak: { ready: () => boolean; say: (text: string, voice: VoiceId, signal: AbortSignal) => Promise<Spoken>; /** The voice that takes directions. */ acts: () => boolean; act: (text: string, who: 'woman' | 'man', how: string, signal: AbortSignal, seed: number) => Promise<Spoken> };
  /** Which word is spoken when, from a model that listens. Null when it is not here. */
  hear: { ready: () => boolean; words: (sound: Spoken) => Promise<Heard[]> };
  /** The size of a picture, or null when it is none. */
  picture: (file: string) => { width: number; height: number } | null;
  tell: (title: string, text: string) => void;
  changed: () => void;
  forget?: (chatId: string) => void;
  now?: () => Date;
};
const ALL = 'videos.all';
const ONE = (id: string) => `video/${id}`;
/** Silence before the first word of a scene and after its last one. */
const LEAD = 0.12, REST = 0.35, END = 1.4;
const ROOM = 700_000_000;
const TRIES = 2;
/** A scene with so many points is good. Below that it is drawn anew, at most so often, and the better one stays. */
const GOOD = 8, WEAK = 5, REDRAWS = 2;
/** What a guide may take up in a question. */
const GUIDE_ROOM = 7000;
/** Free limits come back by themselves. So long one question waits for that; a look at a scene is not worth as much. */
const PATIENCE = 6 * 3_600_000, PATIENCE_LOOK = 150_000;
/** Tries of a voice that acts, and how much of the words has to be understood. */
const SEEDS = [11, 23, 42];
const CLEAR = 0.85;
/** Scenes that are drawn at once. */
const LANES = 3;
/** What a phone gets at once. */
const PART = 1_000_000;
const round = (s: number) => Math.round(s * FPS) / FPS;
const first = (e: unknown) => ((e as Error).message || 'It ended without a reason. Go on to try again.').split('\n')[0].slice(0, 300);
const hash = (...x: unknown[]) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 20);
/** What Milo keeps about a scene besides what the page shows. */
type Kept = { voice?: string; long?: number; words?: Said[]; film?: string; /** How a free model filled in an arrangement. */ plan?: Layout };
type Drawn = { plan?: Layout; html: string; faults: string[]; sounds: VideoScene['sounds'] };
/** What came of the looks at the scenes: which were drawn anew, and whether nobody could look. */
type Looks = { again: Set<string>; blind: boolean };
type Own = Video & { kept: Record<string, Kept>; lookRev: number; lanes?: string[] };

/**
 * Makes short videos: a script, the user's yes, a voice, a drawn page for each scene, the user's yes again, and the
 * film. The models write; speaking, measuring, filming and joining is Milo's own work on this computer.
 */
export class VideoService {
  private all = new Map<string, Own>();
  private stops = new Map<string, AbortController>();
  /** One after another: they share the models, the voice and the processor. */
  private line: Promise<unknown> = Promise.resolve();
  private closed = false;

  constructor(private repo: Repository, private deps: Deps) {
    for (const id of repo.setting<string[]>(ALL, [])) {
      const v = repo.setting<Own | null>(ONE(id), null);
      if (!v) continue;
      if (v.work) Object.assign(v, { work: null, problem: 'Milo was closed while it worked on this. Go on when you like: what is done stays.' });
      this.all.set(id, v);
    }
  }
  close() {
    this.closed = true;
    for (const s of this.stops.values()) s.abort();
  }
  view(): VideosView {
    return {
      videos: [...this.all.values()].map(({ chatId: _chat, kept: _kept, lookRev: _look, lanes: _lanes, ...v }) => ({ ...v, folder: this.folder(this.all.get(v.id)!), old: Boolean(v.film) && v.state !== 'done' })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      editor: Boolean(this.deps.editor()), speech: this.deps.speak.ready(), acts: this.deps.speak.acts(), listens: this.deps.hear.ready(),
    };
  }
  /** A file that the page shows: only pictures of scenes and the finished film. */
  served(id: string, what: string): string | null {
    const v = this.all.get(id);
    const root = v && this.folder(v);
    if (!v || !root) return null;
    if (what === 'film') return v.film ? path.join(root, v.film.file) : null;
    const s = v.scenes.find((x) => x.id === what);
    return s?.still ? path.join(root, 'parts', `${s.id}.jpg`) : null;
  }

  /** The same files in parts, for the phone. */
  async part(id: string, what: string, at: number) {
    const file = this.served(id, what);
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

  // ---------- state ----------

  private need(id: string) {
    const v = this.all.get(id);
    if (!v) throw Error('This video is not there any more.');
    return v;
  }
  private idle(id: string) {
    const v = this.need(id);
    if (v.work) throw Error('Milo is still at work on this video. Wait, or stop it first.');
    return v;
  }
  private save(v: Own) {
    if (this.closed || !this.all.has(v.id)) return;
    this.repo.saveSetting(ONE(v.id), v);
    this.deps.changed();
  }
  private folder(v: Own) {
    const p = this.deps.projects.get(v.chatId);
    return p.kind === 'folder' && p.available ? p.path : null;
  }
  private root(v: Own) {
    const f = this.folder(v);
    if (!f) throw Error('The folder of this video is not there any more.');
    return f;
  }
  private work(v: Own, start: VideoWork, job: (signal: AbortSignal) => Promise<void>) {
    const stop = new AbortController();
    this.stops.set(v.id, stop);
    Object.assign(v, { work: start, problem: '' });
    this.save(v);
    this.line = this.line.catch(() => {}).then(async () => {
      try {
        stop.signal.throwIfAborted();
        await job(stop.signal);
      } catch (e) {
        if (!stop.signal.aborted) v.problem = first(e);
      } finally {
        if (this.stops.get(v.id) === stop) this.stops.delete(v.id);
        v.work = null;
        this.save(v);
      }
    });
    return this.view();
  }
  private step(v: Own, w: VideoWork) {
    v.work = w;
    this.save(v);
  }
  private options = (v: Own): AutoOptions => ({ installs: false, free: v.models.team === 'free', openCode: v.models.team !== 'paid', share: v.models.share, ...(v.models.budget ? { budget: v.models.budget } : {}), agents: 1 });

  // ---------- what the user does ----------

  async create(idea: string, shape: VideoShape, length: number, models: RoutineModels, kind?: VideoKind): Promise<VideosView> {
    if (this.all.size >= VIDEO_LIMITS.all) throw Error(`Milo keeps up to ${VIDEO_LIMITS.all} videos. Remove one first.`);
    const last = [...this.all.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const { id: chatId } = this.repo.createChat('Video');
    // It is shown on the page of videos, not among the conversations.
    this.hide(chatId);
    const v: Own = {
      id: randomUUID(), chatId, name: idea.split('\n')[0].slice(0, 48), idea, shape, length, models, kind,
      voice: last?.voice || 'michael', music: 'steady', captions: last?.captions ?? true, sounds: last?.sounds ?? true,
      look: '', description: '', scenes: [], pictures: [], talk: [], state: 'new', work: null, problem: '', createdAt: (this.deps.now?.() ?? new Date()).toISOString(), kept: {}, lookRev: 0,
    };
    await this.makeFolder(v);
    this.all.set(v.id, v);
    this.repo.saveSetting(ALL, [...this.all.keys()]);
    return this.go(v.id);
  }
  /** The next step. What is done already is not done again. */
  go(id: string): VideosView {
    const v = this.idle(id);
    if (!v.scenes.length) return this.work(v, { kind: 'script', text: 'Writes the script', done: 0, all: 1 }, (signal) => this.write(v, signal));
    if (v.state === 'stills' || v.state === 'filming') {
      if (!this.undrawn(v).length) return this.film(v);
    }
    // The yes to the words is the yes to the skills that are on.
    for (const s of v.skills || []) if (s.on && s.origin === 'online') {
      this.deps.skills!.keep(v.chatId, s.id, s.hash);
      s.origin = 'approved';
    }
    v.state = 'drawing';
    return this.work(v, { kind: 'voice', text: 'Speaks the words', done: 0, all: v.scenes.length }, (signal) => this.draw(v, signal));
  }
  say(id: string, text: string, scene?: string): VideosView {
    const v = this.idle(id);
    const one = scene ? v.scenes.find((s) => s.id === scene) : undefined;
    if (scene && !one) throw Error('This scene is not there any more.');
    if (!v.scenes.length) {
      v.idea = `${v.idea}\n\n${text}`;
      return this.go(id);
    }
    v.talk.push({ by: 'user', text: one ? `${one.title}: ${text}` : text });
    return this.work(v, { kind: 'script', text: 'Works in what you said', done: 0, all: 1 }, (signal) => this.change(v, text, one, signal));
  }
  skillText(id: string, skill: string): SkillText {
    const v = this.need(id);
    if (!this.deps.skills || !v.skills?.some((s) => s.id === skill)) throw Error('This skill is not part of the video any more.');
    return this.deps.skills.text(skill, this.folder(v), v.chatId);
  }
  set(id: string, { name, skill, ...change }: { skill?: { id: string; on: boolean }; name?: string; voice?: VideoVoice; music?: VideoTune; turn?: VideoTurn; captions?: boolean; sounds?: boolean; models?: RoutineModels }): VideosView {
    const v = this.idle(id);
    Object.assign(v, change);
    if (name) v.name = name;
    const guide = skill && v.skills?.find((s) => s.id === skill.id);
    if (guide) guide.on = skill.on;
    // The drawings stay: only the film is made again, with another voice, music or captions.
    if (v.state === 'done' && Object.keys(change).some((k) => k !== 'models')) v.state = 'stills';
    this.save(v);
    return this.view();
  }
  scene(id: string, scene: string, { say, show, move, remove }: { say?: string; show?: string; move?: -1 | 1; remove?: boolean }): VideosView {
    const v = this.idle(id);
    const i = v.scenes.findIndex((s) => s.id === scene);
    const s = v.scenes[i];
    if (!s) throw Error('This scene is not there any more.');
    if (remove) {
      if (v.scenes.length < 2) throw Error('A video needs at least one scene.');
      v.scenes.splice(i, 1);
      delete v.kept[s.id];
    } else if (move) {
      const to = i + move;
      if (to < 0 || to >= v.scenes.length) return this.view();
      v.scenes.splice(i, 1);
      v.scenes.splice(to, 0, s);
    } else {
      if (say !== undefined && say !== s.say) {
        // A few other words fit the same drawing. More than that, and things would come at the wrong moment.
        if (s.still && Math.abs(wordsIn(say) - wordsIn(s.say)) > 2) s.wish = 'The words are different now, so things have to come at other moments.';
        s.say = say;
      }
      // The person's own words for the picture are drawn anew.
      if (show !== undefined && show !== s.show) Object.assign(s, { show, wish: s.still ? 'It shows something else now, as described above.' : null });
    }
    if (['done', 'stills'].includes(v.state)) v.state = this.undrawn(v).length ? 'script' : 'stills';
    this.save(v);
    return this.view();
  }
  async pictures(id: string, files: string[], remove?: string): Promise<VideosView> {
    const v = this.idle(id);
    const folder = path.join(this.root(v), 'parts', 'pictures');
    if (remove) {
      if (v.pictures.some((p) => p.file === remove)) await rm(path.join(folder, remove), { force: true });
      v.pictures = v.pictures.filter((p) => p.file !== remove);
    }
    for (const f of files) {
      if (v.pictures.length >= VIDEO_LIMITS.pictures) throw Error(`A video takes up to ${VIDEO_LIMITS.pictures} pictures.`);
      const size = this.deps.picture(f);
      if (!size || !/\.(png|jpe?g|webp)$/i.test(f)) throw Error(`“${path.basename(f)}” is no picture that Milo can show. Use PNG, JPG or WebP.`);
      if ((await stat(f)).size > VIDEO_LIMITS.pictureBytes) throw Error(`“${path.basename(f)}” is larger than 20 MB.`);
      const { name, ext } = path.parse(f);
      const base = name.normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'picture';
      let file = `${base}${ext.toLowerCase()}`;
      for (let n = 2; v.pictures.some((p) => p.file === file); n++) file = `${base}-${n}${ext.toLowerCase()}`;
      await copyFile(f, path.join(folder, file));
      v.pictures.push({ file, ...size });
    }
    this.save(v);
    return this.view();
  }
  stop(id: string): VideosView {
    const v = this.need(id);
    this.stops.get(id)?.abort();
    if (v.work) v.problem = 'You stopped this. What is done stays.';
    this.save(v);
    return this.view();
  }
  open(id: string): { folder: string; film: string | null } {
    const v = this.need(id);
    const folder = this.root(v);
    const film = v.film && path.join(folder, v.film.file);
    return { folder, film: film && existsSync(film) ? film : null };
  }
  /** Out of Milo's list. The folder with the film stays: it is the user's. */
  remove(id: string): VideosView {
    const v = this.need(id);
    this.stops.get(id)?.abort();
    this.all.delete(id);
    this.repo.saveSetting(ALL, [...this.all.keys()]);
    this.repo.saveSetting(ONE(id), null);
    this.deps.skills?.drop(v.chatId);
    for (const c of [v.chatId, ...(v.lanes || [])]) this.deps.forget?.(c);
    this.deps.changed();
    return this.view();
  }

  // ---------- the script ----------

  private async makeFolder(v: Own) {
    const place = this.deps.place();
    await mkdir(place, { recursive: true });
    const base = projectFolderName(v.name) || 'Video';
    let folder = path.join(place, base);
    for (let n = 2; existsSync(folder); n++) folder = path.join(place, `${base} ${n}`);
    const parts = path.join(folder, 'parts');
    for (const f of ['fonts', 'pictures']) await mkdir(path.join(parts, f), { recursive: true });
    for (const [, id] of VIDEO_FONTS) await copyFile(path.join(this.deps.fonts(), id, `${id}-latin-wght-normal.woff2`), path.join(parts, 'fonts', `${id}.woff2`)).catch(() => {});
    await writeFile(path.join(parts, 'base.css'), baseCss(v.shape));
    this.deps.projects.set(v.chatId, { kind: 'path', path: folder });
  }
  private async write(v: Own, signal: AbortSignal) {
    const facts = await this.facts(v, signal);
    const p = await this.ask(v, v.chatId, 'Writes the script of a video', scriptRequest(v, facts), scriptSchema, (a) => wrongScript(a.scenes, v.length), signal);
    Object.assign(v, { name: p.name, look: p.look, music: p.music, description: p.description, turn: p.turn || TURN_OF[v.kind || p.kind || 'explain'], state: 'script', facts: facts.map(({ title, url }) => ({ title, url })) });
    v.scenes = p.scenes.map((s) => ({ ...s, id: randomUUID(), sounds: [], still: 0 }));
    v.kind ??= p.kind;
    if (p.message) v.talk.push({ by: 'milo', text: p.message });
    if (p.findSkills.length && this.deps.skills) {
      this.step(v, { kind: 'script', text: 'Looks for skills that make the pictures better', done: 0, all: 1 });
      await this.guides(v, p.findSkills, signal);
    }
    this.deps.tell('The script is ready', `“${v.name}” waits for your look at its words.`);
  }
  /** A script with a wrong number helps nobody, but one that could not be checked is still a script. */
  private async facts(v: Own, signal: AbortSignal): Promise<Fact[]> {
    if (!this.deps.fetch) return [];
    try {
      this.step(v, { kind: 'script', text: 'Looks up the facts', done: 0, all: 1 });
      const { look } = await this.ask(v, v.chatId, 'Decides which facts to look up for a video', factsRequest(v), factsSchema, () => '', signal, [], PATIENCE_LOOK);
      return await lookUp(look.filter((t) => !tellsTooMuch(t.article) && !tellsTooMuch(t.about)), this.deps.fetch, signal);
    } catch (e) {
      signal.throwIfAborted();
      console.warn('Milo: no facts for a video:', first(e));
      return [];
    } finally {
      if (!signal.aborted) this.step(v, { kind: 'script', text: 'Writes the script', done: 0, all: 1 });
    }
  }
  /** One question. When every model that may answer has reached its limit, it is asked again as soon as one is back. */
  private async ask<T>(v: Own, chatId: string, title: string, text: string, schema: ZodType<T>, wrong: (answer: T) => string, signal: AbortSignal, pictures: string[] = [], patience = PATIENCE, taken?: (text: string) => object | null): Promise<T> {
    const end = Date.now() + patience;
    for (;;) {
      try {
        return await this.deps.auto.think(chatId, this.options(v), title, text, schema, wrong, signal, pictures, taken);
      } catch (e) {
        signal.throwIfAborted();
        // Another scene is being drawn in this folder: this one takes its turn afterwards.
        if (!(e instanceof Wait) || /working in this folder|still working/i.test(e.message)) throw e;
        const until = Math.max(Date.now() + 20_000, Date.parse(e.until) + 3000);
        if (until > end) throw e;
        if (v.work) this.step(v, { ...v.work, text: `Waits until ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, when a model has room again` });
        await sleep(until - Date.now(), undefined, { signal }).catch(() => {});
        signal.throwIfAborted();
        if (v.work) this.step(v, { ...v.work, text: title });
      }
    }
  }
  /** Without a good one the video is made all the same. */
  private async guides(v: Own, words: string[], signal: AbortSignal) {
    try {
      const { offers } = await this.deps.auto.skillsFor(v.chatId, this.options(v), words, signal);
      signal.throwIfAborted();
      if (!offers.length) return;
      const { skills } = await this.ask(v, v.chatId, 'Chooses skills for a video', skillsRequest(v, offers), skillsSchema, () => '', signal);
      const wanted = new Map(skills.map((s) => [skillId(s.id), s.why]));
      v.skills = offers.filter((o) => wanted.has(o.id)).slice(0, SKILL_LIMITS.perStep).map((o) => ({ ...takeSkill(o, wanted.get(o.id)!), scripts: false }));
    } catch (e) {
      signal.throwIfAborted();
      console.warn('Milo: no skills for a video:', first(e));
    }
  }
  /** What the skills say that are on. A free model gets the main parts of a long one. */
  private taught(v: Own) {
    return (v.skills || []).filter((s) => s.on).flatMap((s) => {
      try {
        const t = this.deps.skills!.text(s.id, this.folder(v), v.chatId);
        const parts = t.short && t.text.length > GUIDE_ROOM ? t.short.parts.filter((p) => p.stays).map((p) => p.text).join('\n') : '';
        return [{ name: s.name, text: (parts || t.text).slice(0, GUIDE_ROOM) }];
      } catch {
        return [];
      }
    });
  }
  private async change(v: Own, wish: string, one: VideoScene | undefined, signal: AbortSignal) {
    const p = await this.ask(v, v.chatId, 'Changes the script of a video', changeRequest(v, wish, one), changeSchema, () => '', signal);
    const drawn = v.state !== 'script' || v.scenes.some((s) => s.still);
    const old = new Map(v.scenes.map((s) => [s.id, s]));
    const next = p.scenes.map((n) => {
      const was = n.id ? old.get(n.id) : undefined;
      if (was) old.delete(was.id);
      // “Only this scene” holds, whatever the answer says about the others.
      if (was && one && was !== one) return was;
      if (!was) return one ? null : { title: n.title, say: n.say, act: n.act, show: n.show, id: randomUUID(), sounds: [], still: 0 };
      const other = n.show !== was.show || was === one;
      return { ...was, title: n.title, say: n.say, act: n.act || was.act, show: n.show, ...(other && was.still ? { wish } : {}) };
    }).filter((s): s is VideoScene => s !== null);
    if (one && !next.some((s) => s.id === one.id)) throw Error('The answer left this scene out, so nothing was changed. Say it in other words.');
    // A scene that was only forgotten in the answer stays where the user asked about another one.
    v.scenes = one ? v.scenes.map((s) => next.find((n) => n.id === s.id) || s) : next;
    for (const id of old.keys()) if (!one) delete v.kept[id];
    if (p.look && !one && p.look !== v.look) {
      v.look = p.look;
      v.lookRev++;
      await rm(path.join(this.root(v), 'parts', 'look.css'), { force: true });
      for (const s of v.scenes) if (s.still) s.wish = wish;
    }
    if (p.music && !one) v.music = p.music;
    if (p.description && !one) v.description = p.description;
    v.talk.push({ by: 'milo', text: p.message || 'Done.' });
    v.talk = v.talk.slice(-40);
    if (!drawn) return;
    v.state = 'drawing';
    await this.draw(v, signal);
  }

  // ---------- voice and scenes ----------

  private undrawn = (v: Own) => v.scenes.filter((s) => !s.still || s.wish);
  /** The voice that is wished for, or the nearest one that is on this computer. */
  private voice(v: Own): VideoVoice {
    const { ready, acts } = this.deps.speak;
    if (isActor(v.voice)) return acts() ? v.voice : ready() ? (v.voice === 'man' ? 'michael' : 'heart') : 'none';
    return v.voice !== 'none' && ready() ? v.voice : 'none';
  }
  /** One scene in words. A voice that acts gets more than one try, and the one that is understood best stays. */
  private async spoken(s: VideoScene, voice: Exclude<VideoVoice, 'none'>, signal: AbortSignal): Promise<{ sound: Spoken; heard: Heard[] }> {
    const hears = this.deps.hear.ready();
    let best: { sound: Spoken; heard: Heard[]; clear: number } | null = null;
    for (const seed of isActor(voice) && hears ? SEEDS : SEEDS.slice(0, 1)) {
      signal.throwIfAborted();
      const sound = isActor(voice) ? await this.deps.speak.act(s.say, voice, s.act || '', signal, seed) : await this.deps.speak.say(s.say, voice, signal);
      const heard = hears && sound.samples.length ? await this.deps.hear.words(sound).catch(() => []) : [];
      const clear = understood(s.say, heard);
      if (!best || clear > best.clear) best = { sound, heard, clear };
      if (clear >= CLEAR) break;
    }
    return best!;
  }
  /** Speaks what is new, and says how long each scene is. */
  private async speak(v: Own, signal: AbortSignal) {
    const parts = path.join(this.root(v), 'parts');
    const voice = this.voice(v);
    const mute = voice === 'none';
    for (const [i, s] of v.scenes.entries()) {
      signal.throwIfAborted();
      this.step(v, { kind: 'voice', text: mute ? 'Measures the words' : 'Speaks the words', done: i, all: v.scenes.length });
      const kept = (v.kept[s.id] ??= {});
      const wanted = hash(s.say, voice, this.deps.hear.ready(), ...(isActor(voice) ? [s.act || ''] : []));
      const file = path.join(parts, `${s.id}.wav`);
      if (kept.voice !== wanted || (!mute && s.say && !existsSync(file))) {
        await rm(file, { force: true });
        let long = Math.max(2.6, wordsIn(s.say) / PACE);
        let words: Said[] = timed(s.say, [], long);
        if (!mute && s.say) {
          const { sound, heard } = await this.spoken(s, voice, signal);
          if (!sound.samples.length) throw Error(`The voice found nothing to say in “${s.title}”.`);
          await writeFile(file, wav(sound.samples, sound.rate, 1));
          long = sound.samples.length / sound.rate;
          words = timed(s.say, heard, long);
        }
        Object.assign(kept, { voice: wanted, long, words: words.map((w) => ({ text: w.text, from: w.from + LEAD })) });
      }
      s.seconds = round(LEAD + kept.long! + (i === v.scenes.length - 1 ? END : REST));
    }
  }
  private lines = (v: Own, s: VideoScene): Line[] => (v.captions && s.say ? captions(v.kept[s.id]?.words || [], LEAD + (v.kept[s.id]?.long || 0) + 0.2) : []);
  private async draw(v: Own, signal: AbortSignal) {
    await this.speak(v, signal);
    const parts = path.join(this.root(v), 'parts');
    const lookFile = path.join(parts, 'look.css');
    // A video from before has none of the ready-made movements yet.
    await writeFile(path.join(parts, 'base.css'), baseCss(v.shape));
    // One that was drawn just before a stop has not been looked at yet.
    const all = v.scenes.filter((s) => !s.still || s.wish || s.points === null);
    const lanes = await this.lanes(v);
    // The first scene decides the look, so the others wait for it. Then several are drawn at once.
    const wait = [...all];
    const at = new Set<string>();
    const show = (text: string) => this.step(v, { kind: 'scenes', text, done: all.length - wait.length - at.size, all: all.length });
    const failed = new Map<VideoScene, Error>();
    const looks: Looks = { again: new Set(), blind: false };
    const lane = async (chatId: string) => {
      for (let s = wait.shift(); s; s = wait.shift()) {
        at.add(s.title);
        try {
          await this.scenery(v, s, chatId, parts, lookFile, signal, looks, (doing) => show(at.size > 1 ? `Draws ${at.size} scenes` : `${doing} “${s!.title}”`));
        } catch (e) {
          signal.throwIfAborted();
          failed.set(s, e as Error);
        } finally {
          at.delete(s.title);
        }
      }
    };
    if (!existsSync(lookFile) && wait.length) {
      const one = wait.shift()!;
      at.add(one.title);
      await this.scenery(v, one, v.chatId, parts, lookFile, signal, looks, (doing) => show(`${doing} “${one.title}”`));
      at.clear();
    }
    // An arrangement is a short answer, and each has to know the others.
    const free = v.models.team === 'free' && paletteOf(await readFile(lookFile, 'utf8').catch(() => null));
    await Promise.all([v.chatId, ...lanes].slice(0, free ? 1 : wait.length).map(lane));
    // Not every service answers several questions at once. What failed beside others gets a second try, alone.
    if (failed.size) {
      wait.push(...failed.keys());
      failed.clear();
      await lane(v.chatId);
      const [wrong] = failed;
      if (wrong) throw Error(`“${wrong[0].title}” could not be drawn. ${wrong[1].message || 'The model stopped without a reason.'}`);
    }
    const again = v.scenes.filter((x) => looks.again.has(x.id)).map((x) => `“${x.title}”`);
    const said = [
      again.length ? `I looked at the scenes and drew ${again.length === 1 ? again[0] : `${again.slice(0, -1).join(', ')} and ${again.at(-1)}`} again, because the first drawing was weak.` : '',
      looks.blind ? `No model that sees pictures was free for ${all.length > 1 ? 'every scene' : 'this scene'}, so look at them closely yourself.` : '',
    ].filter(Boolean).join(' ');
    if (said) v.talk.push({ by: 'milo', text: said });
    v.state = 'stills';
    this.deps.tell('The pictures are ready', `Look at the scenes of “${v.name}”. After your yes, Milo films them.`);
  }
  /** Conversations for models that draw at the same time. They work in the same folder and are never shown. */
  private async lanes(v: Own) {
    v.lanes ??= [];
    while (v.lanes.length < LANES - 1) {
      const { id } = this.repo.createChat('Video');
      this.hide(id);
      v.lanes.push(id);
    }
    const root = this.root(v);
    for (const id of v.lanes) if (this.deps.projects.get(id).kind !== 'folder') this.deps.projects.set(id, { kind: 'path', path: root });
    return v.lanes;
  }
  private hide(chatId: string) {
    this.repo.db.prepare('DELETE FROM activity WHERE itemId=?').run(chatId);
    this.repo.saveSetting('auto.all', [...this.repo.setting<string[]>('auto.all', []), chatId]);
    this.repo.saveSetting(`chat.autoTitle/${chatId}`, false);
  }
  /** Draws one scene, measures it and has it repaired. Then a model looks at it, and a weak one is drawn anew. */
  private async scenery(v: Own, s: VideoScene, chatId: string, parts: string, lookFile: string, signal: AbortSignal, looks: Looks, doing: (what: string) => void) {
    signal.throwIfAborted();
    const page = path.join(parts, `${s.id}.html`);
    const read = (f: string) => readFile(f, 'utf8').catch(() => null);
    const now = s.still ? await read(page) : null;
    const other = v.scenes.find((x) => x !== s && x.still && !x.wish);
    const sample = other && !now ? await read(path.join(parts, `${other.id}.html`)) : null;
    const keep = async (d: Drawn, points: number | null) => {
      await writeFile(page, d.html);
      v.kept[s.id].plan = d.plan;
      await this.still(v, s, page, parts);
      Object.assign(s, { faults: d.faults, sounds: d.sounds, still: s.still + 1, wish: null, points });
      this.save(v);
    };
    const there = now && !s.wish && s.points === null;
    let best: Drawn = there ? { plan: v.kept[s.id]?.plan, html: now, faults: s.faults || [], sounds: s.sounds } : await this.drawing(v, s, chatId, parts, lookFile, signal, { now, sample }, doing);
    // It is there from now on, whatever becomes of the look at it.
    if (!there) await keep(best, null);
    let points = -1;
    let trial: Drawn = best;
    try {
      for (let n = 0; ; n++) {
        doing('Looks at');
        // Where nobody could look a moment ago, nobody is asked again: each vain question makes the next drawing wait too.
        const seen = looks.blind ? null : await this.seen(v, s, trial, chatId, parts, signal);
        if (!seen) {
          // The new one was not seen, so nobody knows that it is better.
          if (!n) {
            looks.blind = true;
            s.points = undefined;
          }
          return;
        }
        const better = seen.points > points;
        if (better) {
          points = seen.points;
          best = trial;
          if (n) {
            await keep(best, points);
            looks.again.add(s.id);
          } else {
            s.points = points;
            this.save(v);
          }
        }
        if (points >= GOOD || !seen.faults.length || !better || n >= (points <= WEAK ? REDRAWS : 1)) return;
        doing('Improves');
        trial = await this.drawing(v, s, chatId, parts, lookFile, signal, { now: best.html, sample: null, seen: seen.faults }, doing);
        // What Milo measures counts more than taste.
        if (trial.faults.length > best.faults.length) return;
      }
    } catch (e) {
      // There is a drawing already. Making it better is no reason to stop.
      signal.throwIfAborted();
      console.warn('Milo: a scene was not made better:', first(e));
    }
  }
  /** Null: no model that sees pictures is there. */
  private async seen(v: Own, s: VideoScene, d: Drawn, chatId: string, parts: string, signal: AbortSignal): Promise<Seen | null> {
    const trial = path.join(parts, `.${s.id}.html`);
    const file = path.join(parts, `look-${s.id}.jpg`);
    const moments = [0.12, 0.5, 0.92].map((p) => p * s.seconds!);
    try {
      await writeFile(trial, d.html);
      await this.on(v, s, trial, parts, async (stage) => writeFile(file, await stage.sheet(moments, v.shape === 'tall' ? 480 : 760)));
      return await this.ask(v, chatId, `Looks at “${s.title}”`, seeRequest(v, s, moments), seenSchema, () => '', signal, [file], PATIENCE_LOOK);
    } catch (e) {
      signal.throwIfAborted();
      console.warn('Milo: nobody looked at a scene:', first(e));
      return null;
    } finally {
      await rm(trial, { force: true }).catch(() => {});
      await rm(file, { force: true }).catch(() => {});
    }
  }
  /** Lays the drawings that may fit this scene into the folder that its page can reach. */
  private async things(s: VideoScene, parts: string) {
    const all = await drawings(this.deps.drawings());
    const names = fitting(Object.keys(all), `${s.title} ${s.show} ${s.say} ${s.wish || ''}`);
    if (names.length) await mkdir(path.join(parts, 'art'), { recursive: true });
    for (const n of names) await writeFile(path.join(parts, 'art', `${n}.svg`), svgOf(all[n]));
    return names;
  }
  private async drawing(v: Own, s: VideoScene, chatId: string, parts: string, lookFile: string, signal: AbortSignal, from: { now: string | null; sample: string | null; seen?: string[] }, doing: (what: string) => void): Promise<Drawn> {
    let { now } = from;
    let look = await readFile(lookFile, 'utf8').catch(() => null);
    // Free models arrange a scene well and draw it badly. A video whose look they drew by hand stays as it is.
    if (v.models.team === 'free' && (look === null || paletteOf(look))) return this.arranged(v, s, chatId, parts, lookFile, look, signal, from.seen, doing);
    const guides = this.taught(v);
    const things = await this.things(s, parts);
    let problems: string[] = [];
    let best: (Drawn & { look: string | null }) | null = null;
    for (let tries = 0; tries <= TRIES; tries++) {
      doing(tries ? 'Repairs' : from.seen ? 'Improves' : 'Draws');
      let got;
      try {
        got = await this.ask(v, chatId, `Draws “${s.title}”`, drawRequest(v, s, v.kept[s.id].words || [], look, from.sample, now, problems, { guides, things, seen: tries ? [] : from.seen }), drawnSchema, (a) => (!/<\/html>/i.test(a.html) ? 'The page is not whole: </html> is missing.' : look === null && !a.look ? 'look.css is missing.' : ''), signal, [], PATIENCE, drawnBlocks);
      } catch (e) {
        // A drawing with small faults is better than none.
        if (best && !signal.aborted) break;
        throw e;
      }
      const given = look ?? got.look ?? '';
      const trial = path.join(parts, `.${s.id}.html`);
      await writeFile(trial, got.html);
      if (look === null) await writeFile(lookFile, given);
      doing('Checks');
      let faults: string[];
      try {
        faults = await this.check(v, s, trial, parts);
      } catch (e) {
        faults = [first(e)];
      }
      signal.throwIfAborted();
      const drawn = { html: got.html, look: look === null ? given : null, faults, sounds: got.sounds.filter((x) => x.at < s.seconds! - 0.1) };
      if (!best || faults.length <= best.faults.length) best = drawn;
      await rm(trial, { force: true });
      if (!faults.length) break;
      problems = faults;
      now = got.html;
      look = given;
    }
    const { faults } = best!;
    if (faults.some((f) => /stopped answering|did not load|empty at the end/.test(f))) throw Error(`“${s.title}” could not be drawn: ${faults[0]} Say what it should show in other words, or go on with another model.`);
    return best!;
  }
  /** A model chooses one of Milo's arrangements and fills it in, and Milo draws it. */
  private async arranged(v: Own, s: VideoScene, chatId: string, parts: string, lookFile: string, look: string | null, signal: AbortSignal, seen: string[] | undefined, doing: (what: string) => void): Promise<Drawn> {
    const all: Record<string, string> = { ...(await drawings(this.deps.drawings())), ...OWN };
    const names = Object.keys(all);
    const things = [...v.pictures.map((p) => `pictures/${p.file}`), ...fitting(names, `${s.title} ${s.show} ${s.say} ${s.wish || ''}`, 24)];
    const known = (thing: string) => {
      if (things.includes(thing)) return thing;
      const name = thing.toLowerCase().replace(/^art\/|\.svg$/g, '').trim().replace(/[^a-z0-9]+/g, '-');
      return all[name] ? name : fitting(names, name.replace(/-/g, ' '), 1)[0] || null;
    };
    await mkdir(path.join(parts, 'art'), { recursive: true });
    const used = v.scenes.flatMap((x) => (x !== s && v.kept[x.id]?.plan ? [v.kept[x.id].plan!] : []));
    // One picture for a whole video is dull. A person who asks for it again may have it.
    const dull = (l: Layout) => !s.wish && used.filter((u) => kindOf(u) === kindOf(l)).length >= (v.scenes.length > 5 ? 2 : 1);
    let told = false;
    const missing = (l: Layout) => {
      const none = thingsOf(l).filter((t) => !known(t));
      if (!none.length && !told && dull(l)) {
        told = true;
        return `other scenes already look like this (“${kindOf(l)}”). Show this one with another arrangement or in another place.`;
      }
      return none.length ? `there is no drawing of ${none.map((t) => `“${t}”`).join(', ')}. Take another thing from the list, or leave it out.` : '';
    };
    let now = v.kept[s.id].plan || null;
    let best: Drawn | null = null;
    let problems: string[] = [];
    for (let tries = 0; tries <= TRIES; tries++) {
      doing(tries ? 'Repairs' : seen ? 'Improves' : 'Draws');
      let got;
      try {
        got = await this.ask(v, chatId, `Draws “${s.title}”`, layoutRequest(v, s, v.kept[s.id].words || [], { look: look !== null, things, used: used.map((u) => `${kindOf(u)}${thingsOf(u).length ? ` with ${thingsOf(u).join(' and ')}` : ''}`), now, seen: tries ? [] : seen, problems, guides: this.taught(v) }), layoutSchema, (a) => missing(a.scene), signal);
      } catch (e) {
        if (best && !signal.aborted) break;
        throw e;
      }
      if (look === null) await writeFile(lookFile, (look = lookOf(got.palette || 'mint', got.font || 'Nunito')));
      for (const t of thingsOf(got.scene)) {
        const name = known(t)!;
        if (all[name]) await writeFile(path.join(parts, 'art', `${name}.svg`), svgOf(all[name]));
      }
      const page = pageOf(got.scene, v.shape, s.seconds!, v.kept[s.id].words || [], paletteOf(look)!.palette, (t) => {
        const name = known(t);
        return name && (all[name] ? `art/${name}.svg` : name);
      }, v.scenes.slice(0, v.scenes.indexOf(s)).filter((x) => v.kept[x.id]?.plan && kindOf(v.kept[x.id].plan!) === kindOf(got.scene)).length);
      const trial = path.join(parts, `.${s.id}.html`);
      await writeFile(trial, page.html);
      doing('Checks');
      const faults = await this.check(v, s, trial, parts).catch((e) => [first(e)]);
      await rm(trial, { force: true });
      signal.throwIfAborted();
      if (!best || faults.length < best.faults.length) best = { plan: got.scene, html: page.html, faults, sounds: page.sounds.filter((x) => x.at < s.seconds! - 0.1) };
      if (!faults.length) break;
      problems = faults;
      now = got.scene;
    }
    return best!;
  }
  /** One hidden window at a time: each takes much memory. */
  private stage: Promise<unknown> = Promise.resolve();
  private on<T>(v: Own, s: VideoScene, page: string, parts: string, work: (stage: Stage) => Promise<T>): Promise<T> {
    const next = this.stage.catch(() => {}).then(() => this.staged(v, s, page, parts, work));
    this.stage = next;
    return next;
  }
  private async staged<T>(v: Own, s: VideoScene, page: string, parts: string, work: (stage: Stage) => Promise<T>) {
    const { width, height } = SIZE[v.shape];
    const stage = await Stage.open(page, parts, width, height);
    try {
      await stage.captions(this.lines(v, s), v.shape);
      return await work(stage);
    } finally {
      stage.close();
    }
  }
  private check = (v: Own, s: VideoScene, page: string, parts: string) => this.on(v, s, page, parts, (stage) => measure(stage, v.shape, s.seconds!, Boolean(this.lines(v, s).length)));
  private still = (v: Own, s: VideoScene, page: string, parts: string) => this.on(v, s, page, parts, async (stage) => writeFile(path.join(parts, `${s.id}.jpg`), await stage.picture(s.seconds! * 0.8, SIZE[v.shape].width / 2)));

  // ---------- the film ----------

  private film(v: Own): VideosView {
    const program = this.deps.editor();
    if (!program) throw Error('FFmpeg is not on this computer, and Milo needs it to make the file. See Settings > AI & Agents.');
    v.state = 'filming';
    return this.work(v, { kind: 'film', text: 'Films the scenes', done: 0, all: v.scenes.length }, async (signal) => {
      const root = this.root(v);
      const parts = path.join(root, 'parts');
      const disk = await statfs(root).catch(() => null);
      if (disk && disk.bavail * disk.bsize < ROOM) throw Error('There is too little room on this drive to make a video. Free about 1 GB first.');
      await this.speak(v, signal);
      const look = await readFile(path.join(parts, 'look.css'), 'utf8');
      const voices: { file: string; at: number }[] = [];
      const cues: { cue: Cue; at: number }[] = [];
      const all: Line[] = [];
      const mute = this.voice(v) === 'none';
      let at = 0;
      for (const [i, s] of v.scenes.entries()) {
        const page = path.join(parts, `${s.id}.html`);
        const lines = this.lines(v, s);
        const kept = v.kept[s.id];
        const earlier = i && v.turn && v.turn !== 'cut' ? v.scenes[i - 1] : null;
        const before = earlier && { page: path.join(parts, `${earlier.id}.html`), seconds: earlier.seconds!, turn: v.turn! };
        const wanted = hash(await readFile(page, 'utf8'), look, s.seconds, lines, v.shape, ...(before ? [await readFile(before.page, 'utf8'), before.seconds, before.turn] : []));
        const out = path.join(parts, `${s.id}.mp4`);
        if (kept.film !== wanted || !existsSync(out)) {
          let shown = 0;
          await filmScene(program, { page, folder: parts, shape: v.shape, seconds: s.seconds!, lines, out, ...(before ? { before } : {}) }, signal, (done, frames) => {
            if (Date.now() - shown < 700) return;
            shown = Date.now();
            v.work = { kind: 'film', text: `Films “${s.title}”`, done: i + done / frames, all: v.scenes.length };
            this.deps.changed();
          });
          kept.film = wanted;
          this.save(v);
        }
        if (!mute && s.say) voices.push({ file: path.join(parts, `${s.id}.wav`), at: at + LEAD });
        for (const c of v.sounds ? s.sounds : []) cues.push({ cue: c.cue, at: at + c.at });
        all.push(...lines.map((l) => ({ from: l.from + at, to: l.to + at, words: l.words })));
        at += s.seconds!;
      }
      this.step(v, { kind: 'film', text: 'Joins picture, voice and music', done: v.scenes.length, all: v.scenes.length });
      const music = v.music === 'none' ? null : path.join(parts, 'music.wav');
      const sounds = cues.length ? path.join(parts, 'sounds.wav') : null;
      if (music) await writeFile(music, wav(tune(v.music as Exclude<VideoTune, 'none'>, at)));
      if (sounds) await writeFile(sounds, wav(mixed(cues, at)));
      const base = projectFolderName(v.name) || 'Video';
      const part = path.join(parts, 'whole.mp4');
      await join(program, { scenes: v.scenes.map((s) => path.join(parts, `${s.id}.mp4`)), voices, music, sounds, seconds: at, out: part }, parts, signal);
      if (v.film) await rm(path.join(root, v.film.file), { force: true });
      const file = `${base}.mp4`;
      await rename(part, path.join(root, file));
      await rm(path.join(root, `${base}.srt`), { force: true });
      if (all.length) await writeFile(path.join(root, `${base}.srt`), `\ufeff${srt(all)}`);
      if (v.description) await writeFile(path.join(root, 'description.txt'), v.description);
      const { width, height } = SIZE[v.shape];
      const one = v.scenes[0];
      const cover = await Stage.open(path.join(parts, `${one.id}.html`), parts, width, height);
      try {
        await writeFile(path.join(root, 'cover.jpg'), await cover.picture(one.seconds! * 0.8));
      } finally {
        cover.close();
      }
      v.film = { file, seconds: at, bytes: (await stat(path.join(root, file))).size, at: (this.deps.now?.() ?? new Date()).toISOString(), rev: (v.film?.rev || 0) + 1 };
      v.state = 'done';
      this.deps.tell('Your video is ready', `“${v.name}”, ${Math.round(at)} seconds.`);
    });
  }
}
