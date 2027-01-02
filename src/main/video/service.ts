import type { ElevenView } from '../../shared/media';
import { creditsFor } from '../media/eleven';
import { randomUUID, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, open as openFile, readdir, readFile, rename, rm, stat, statfs, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { band } from './band';
import { drawings, fitting, svgOf } from './drawings';
import { cardOf, lookRequest, lookSchema, measureStyle, sheetOf } from './learn';
import { TURN_OF } from './effects';
import { setTimeout as sleep } from 'node:timers/promises';
import type { ZodType } from 'zod';
import type { AutoOptions } from '../../shared/auto';
import { projectFolderName } from '../../shared/conversationProject';
import type { VoiceId } from '../../shared/media';
import { SKILL_LIMITS, skillId, type SkillText } from '../../shared/skills';
import { VIDEO_CLIPS, VIDEO_LIMITS, isActor, isDeep, isPaid, type Video, type VideoScene, type VideoShape, type VideoKind, type VideosView, type VideoTune, type VideoTurn, type VideoVoice, type PaidVoice, type VideoLook, type VideoMix, type VideoStyle, type VideoClips, type VideoWork } from '../../shared/videos';
import type { RoutineModels } from '../../shared/routines';
import { Wait, type AutoService } from '../autoService';
import type { ConversationProjects } from '../conversationProjects';
import { takeSkill } from '../autoSkills';
import type { Repository } from '../database';
import { tellsTooMuch } from '../../shared/miloPlugins';
import type { SkillService } from '../skillService';
import { lookUp, type Fact } from './facts';
import { layoutSchema, lookOf, OWN, pageOf, kindOf, needsPeople, paletteOf, thingsOf, wrongPeople, type Colours, type Layout, type Palette } from './layouts';
import type { Blender } from './blender';
import type { Photo } from './photo';
import { clip, clipName, MOST_CLIPS, type Clips } from './clips';
import { filmScene, join } from './film';
import { FPS, SIZE } from './shape';
import { baseCss, changeRequest, changeSchema, drawnBlocks, drawnSchema, drawRequest, factsRequest, factsSchema, layoutRequest, PACE, scriptRequest, scriptSchema, seenSchema, seeRequest, skillsRequest, skillsSchema, VIDEO_FONTS, type Seen, wordsIn, wrongScript } from './maker';
import { measure } from './measure';
import type { Painted } from './paint';
import { castRequest, castSchema, lookedRequest, lookedSchema, MANNERS, movedBy, paintedAnswer, paintedRequest, promptOf, times, wrongShots, type Looked, type PaintedLayout } from './painted';
import { Stage, type Change as PageChange } from './stage';
import { applied, asChanges, meantHere, plainly, tweakOf, tweakRequest, tweakSchema, wrongTweak, type Change } from './tweak';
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
  /** The recorded notes that Milo plays his music with. */
  band: () => string;
  /** Draws arrangements in 3D, inside a scene's page. */
  solid: () => string;
  /** The folder with the people of the anime style. */
  people: () => string;
  /** Blender with Milo's script for it, or null when it is not here. */
  blender?: () => Blender | null;
  /** A photo of the person for a page, with its depth where the model for it is on this computer. */
  photo?: (file: string, signal: AbortSignal) => Promise<Photo | null>;
  /** AI models that film a few seconds. */
  clips?: Clips;
  /** Models that paint the shots of a painted film. `share`: also those that may learn from the words. */
  paint?: { by: () => string[]; make: (prompt: string, width: number, height: number, out: string, share: boolean, signal: AbortSignal) => Promise<void>; /** It is a card with an empty edge instead of a full picture. */ bordered: (file: string) => boolean };
  /** A picture as data, no larger than so many pixels: a page may not hand a file to the graphics card. */
  data: (file: string, most: number) => string | null;
  editor: () => string | null;
  /** Pictures of a public website, from its top and from further down, as one file. */
  web: (address: string, file: string, signal: AbortSignal) => Promise<void>;
  /** The film or the picture of a public post as a file, for as long as it is needed. */
  post?: { is: (link: string) => boolean; take: <T>(link: string, take: (file: string) => Promise<T>, signal: AbortSignal) => Promise<T> };
  /** For looking facts up. */
  fetch?: Parameters<typeof lookUp>[1];
  /** The voice of this computer, or null when it is not here. */
  speak: { /** Voices that cost the user's credits. */ paid?: () => ElevenView | null; pay?: (text: string, voice: string, around: { before?: string; after?: string }, signal: AbortSignal) => Promise<Spoken & { heard: Heard[] }>; ready: () => boolean; say: (text: string, voice: VoiceId, signal: AbortSignal) => Promise<Spoken>; /** The voice that takes directions. */ acts: () => boolean; act: (text: string, who: 'woman' | 'man', how: string, signal: AbortSignal, seed: number) => Promise<Spoken> };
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
const LOOKS = 'videos.looks';
/** So many learned looks are kept. */
const MOST_LOOKS = 40;
const ONE = (id: string) => `video/${id}`;
/** Silence before the first word of a scene and after its last one. */
const LEAD = 0.12, REST = 0.35, END = 1.4;
const ROOM = 700_000_000;
const TRIES = 2;
/** A painted picture with something broken in it is painted so often again. */
const RETAKES = 2;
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
/** So many changes can be taken back. */
const BACK = 10;
/** What a phone gets at once. */
const PART = 1_000_000;
const round = (s: number) => Math.round(s * FPS) / FPS;
const first = (e: unknown) => ((e as Error).message || 'It ended without a reason. Go on to try again.').split('\n')[0].slice(0, 300);
const hash = (...x: unknown[]) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 20);
/** What Milo keeps about a scene besides what the page shows. */
type Kept = { voice?: string; long?: number; words?: Said[]; film?: string; /** How a free model filled in an arrangement. */ plan?: Layout; /** Which try of the same painted pictures. */ take?: number; /** How fast the voice was, and how it was lit, when it was drawn. */ pace?: number; warmth?: number; light?: number };
type Drawn = { plan?: Layout; html: string; faults: string[]; sounds: VideoScene['sounds'] };
/** What came of the looks at the scenes: which were drawn anew, and whether nobody could look. */
type Looks = { again: Set<string>; blind: boolean };
type Own = Video & { kept: Record<string, Kept>; lookRev: number; lanes?: string[]; /** Older versions, the newest last. Their pages lie in “parts/before”. */ past?: { n: number; text: string }[] };
/** What an older version is made of, besides its pages. */
const PARTS = ['scenes', 'kept', 'style', 'learned', 'mix', 'tweak', 'voice', 'music', 'turn', 'captions', 'sounds', 'look', 'lookRev', 'description', 'state'] as const;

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
      videos: [...this.all.values()].map(({ chatId: _chat, kept: _kept, lookRev: _look, lanes: _lanes, past, ...v }) => ({ ...v, unspoken: this.unspoken(this.all.get(v.id)!), back: past?.at(-1)?.text ?? null, folder: this.folder(this.all.get(v.id)!), old: Boolean(v.film) && v.state !== 'done' })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      looks: this.looks(), learning: this.learning,
      editor: Boolean(this.deps.editor()), blender: Boolean(this.deps.blender?.()), clips: this.deps.editor() ? this.deps.clips?.by() ?? [] : [], painters: this.deps.paint?.by() ?? [], speech: this.deps.speak.ready(), acts: this.deps.speak.acts(), eleven: this.deps.speak.paid?.() ?? null, listens: this.deps.hear.ready(),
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

  async create(idea: string, shape: VideoShape, length: number, models: RoutineModels, kind?: VideoKind, style?: VideoStyle, look?: string, blender?: boolean): Promise<VideosView> {
    const learned = look ? this.lookOf(look) : undefined;
    if (this.all.size >= VIDEO_LIMITS.all) throw Error(`Milo keeps up to ${VIDEO_LIMITS.all} videos. Remove one first.`);
    if (!learned && style === 'painted') this.mayPaint();
    const last = [...this.all.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const { id: chatId } = this.repo.createChat('Video');
    // It is shown on the page of videos, not among the conversations.
    this.hide(chatId);
    const v: Own = {
      id: randomUUID(), chatId, name: idea.split('\n')[0].slice(0, 48), idea, shape, length, models, kind, style: learned ? learned.style : style, ...(blender ? { blender } : {}), ...(learned ? { learned, turn: learned.turn, tweak: { move: learned.move } } : {}),
      // A voice that costs money is chosen for each video anew.
      voice: last && !isPaid(last.voice) ? last.voice : 'michael', music: learned?.music || 'steady', captions: last?.captions ?? true, sounds: last?.sounds ?? true,
      look: learned?.look || '', description: '', scenes: [], pictures: [], talk: [], state: 'new', work: null, problem: '', createdAt: (this.deps.now?.() ?? new Date()).toISOString(), kept: {}, lookRev: 0,
    };
    await this.makeFolder(v);
    this.all.set(v.id, v);
    this.repo.saveSetting(ALL, [...this.all.keys()]);
    return this.go(v.id);
  }
  // ---------- learned looks ----------

  private learning: string | null = null;
  private looks = () => this.repo.setting<VideoLook[]>(LOOKS, []);
  private lookOf(id: string) {
    const l = this.looks().find((x) => x.id === id);
    if (!l) throw Error('This look is not there any more.');
    return l;
  }
  /** Learns a look from a file, a website or words. The original is only read; no part of it is kept. */
  async learn({ file, web, words = '', models }: { file?: string; web?: string; words?: string; models: RoutineModels }): Promise<VideosView> {
    if (this.learning) throw Error('Milo is still learning another look.');
    const program = this.deps.editor();
    if ((file || web) && !program) throw Error('FFmpeg is not on this computer, and Milo needs it to look at a video or a picture. See Settings > AI & Agents.');
    if (this.looks().length >= MOST_LOOKS) throw Error(`Milo keeps up to ${MOST_LOOKS} looks. Remove one first.`);
    const place = path.join(this.deps.place(), `.look-${randomUUID().slice(0, 8)}`);
    const { id: chatId } = this.repo.createChat('Video');
    this.hide(chatId);
    const stop = new AbortController();
    const say = (text: string | null) => { this.learning = text; this.deps.changed(); };
    this.stops.set(chatId, stop);
    try {
      const post = Boolean(web && this.deps.post?.is(web));
      say(post ? 'Looks at the post' : web ? 'Opens the website' : 'Measures colours and movement');
      await mkdir(place, { recursive: true });
      this.deps.projects.set(chatId, { kind: 'path', path: place });
      const seen = post ? path.join(place, 'post.film') : web ? path.join(place, 'site.png') : file;
      if (post) await this.deps.post!.take(web!, (f) => copyFile(f, seen!), stop.signal);
      else if (web) await this.deps.web(web, seen!, stop.signal);
      say(seen ? 'Measures colours and movement' : 'Works out a look');
      const m = seen ? await measureStyle(program!, seen, stop.signal) : null;
      const sheet = path.join(place, 'look.jpg');
      if (m) await sheetOf(program!, seen!, m.frames, sheet, stop.signal);
      say(m ? 'Looks at it' : 'Works out a look');
      const said = await this.deps.auto.think(chatId, { installs: false, free: models.team === 'free', openCode: models.team !== 'paid', share: models.share, ...(models.budget ? { budget: models.budget } : {}), agents: 1 },
        'Learns a look', lookRequest(m, words), lookSchema, (a) => (!m && a.colours.length < 3 ? 'at least three colours are needed.' : ''), stop.signal, m ? [sheet] : []).catch((e) => {
        stop.signal.throwIfAborted();
        // What was measured is worth something without a model. Words alone are not.
        if (!m) throw e;
        console.warn('Milo: nobody looked at an example:', first(e));
        return null;
      });
      const from = post ? 'a post' : web ? new URL(web).hostname : file ? (m!.movement ? 'a video' : 'a picture') : 'your words';
      const card = { ...cardOf(m, said, from), id: randomUUID(), createdAt: (this.deps.now?.() ?? new Date()).toISOString() };
      this.repo.saveSetting(LOOKS, [card, ...this.looks()]);
    } finally {
      this.stops.delete(chatId);
      this.deps.forget?.(chatId);
      await rm(place, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
      say(null);
    }
    return this.view();
  }
  forget(id: string): VideosView {
    this.repo.saveSetting(LOOKS, this.looks().filter((l) => l.id !== id));
    this.deps.changed();
    return this.view();
  }
  /** Gives a video that is there already a learned look. */
  private async dressed(v: Own, l: VideoLook) {
    Object.assign(v, { learned: l, look: l.look, style: l.style, music: l.music, turn: l.turn, tweak: { ...v.tweak, move: l.move } });
    const parts = path.join(this.root(v), 'parts');
    v.lookRev++;
    await writeFile(path.join(parts, 'look.css'), lookOf(l.colours, l.font));
    // What a model drew by hand has the old look in it.
    for (const s of v.scenes) if (s.still && !v.kept[s.id]?.plan) s.wish = 'It gets another look, as look.css says now.';
  }

  private mayPaint() {
    if (!this.deps.paint?.by().length) throw Error('Painted films need a model for pictures. Get one in Settings > AI & Agents > Pictures, voice and video.');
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
    if (/^\s*(?:please )?(?:undo(?: (?:that|this|it))?|go back|take (?:that|it|this) back)[.! ]*$/i.test(text) && v.past?.length) return this.back(id);
    v.talk.push({ by: 'user', text: one ? `${one.title}: ${text}` : text });
    return this.work(v, { kind: 'script', text: 'Works in what you said', done: 0, all: 1 }, async (signal) => {
      const ready = v.state === 'done';
      await this.remember(v, text);
      // Before the scenes are drawn, only the words are there to be changed.
      if (!v.scenes.some((s) => s.still)) return this.change(v, text, one, signal);
      const changes = await this.meant(v, text, one, signal);
      const { said, reach, palette, font } = applied(v, changes);
      if (palette || font) await this.recolour(v, palette, font);
      if (said.length) v.talk.push({ by: 'milo', text: `${said.join('. ')}.` });
      v.talk = v.talk.slice(-40);
      if (reach.pages || reach.film || reach.sound) v.state = 'stills';
      this.save(v);
      if (reach.pages) await this.remake(v, signal);
      const content = changes.filter((c) => c.what === 'content');
      for (const c of content) {
        const of = one || (c.scene ? v.scenes[c.scene - 1] : undefined);
        await this.change(v, content.length === 1 && changes.length === 1 ? text : c.to, of, signal);
      }
      if (this.undrawn(v).length) return content.length ? undefined : this.draw(v, signal);
      // Nothing new is to be seen, so nobody has to look first.
      if (ready && !content.length && !reach.pages && this.deps.editor()) await this.filmed(v, signal);
    });
  }
  skillText(id: string, skill: string): SkillText {
    const v = this.need(id);
    if (!this.deps.skills || !v.skills?.some((s) => s.id === skill)) throw Error('This skill is not part of the video any more.');
    return this.deps.skills.text(skill, this.folder(v), v.chatId);
  }
  set(id: string, { name, skill, ...change }: { skill?: { id: string; on: boolean }; name?: string; voice?: VideoVoice; music?: VideoTune; turn?: VideoTurn; captions?: boolean; sounds?: boolean; models?: RoutineModels; style?: VideoStyle; mix?: VideoMix; look?: string; blender?: boolean; clips?: Video['clips'] | 'none' }): VideosView {
    const v = this.idle(id);
    // What is filmed already stays. This is for scenes that are drawn from now on.
    if (change.clips === 'none') change.clips = undefined, delete v.clips;
    if (change.clips === undefined) delete change.clips;
    const learned = change.look ? this.lookOf(change.look) : null;
    delete change.look;
    const drawn = v.scenes.some((s) => s.still);
    const { style, mix, ...rest } = change;
    const speed = mix?.speed !== undefined && mix.speed !== (v.mix?.speed ?? 1);
    const other = style !== undefined && style !== (v.style || 'flat');
    if (other && style === 'painted') this.mayPaint();
    if (drawn && (speed || other || learned)) {
      const ready = v.state === 'done';
      return this.work(v, { kind: 'scenes', text: 'Draws the scenes again', done: 0, all: v.scenes.length }, async (signal) => {
        await this.remember(v, learned ? `The look “${learned.name}”` : other ? (style === 'solid' ? 'In 3D' : style === 'anime' ? 'In the style of anime' : style === 'painted' ? 'Painted like an anime film' : 'Flat pictures') : 'Another speed');
        Object.assign(v, rest, { style: style ?? v.style, mix: { ...v.mix, ...mix } });
        if (ready) v.state = 'stills';
        if (learned) await this.dressed(v, learned);
        await this.remake(v, signal);
        if (this.undrawn(v).length) await this.draw(v, signal);
      });
    }
    Object.assign(v, rest);
    if (learned) Object.assign(v, { learned, look: learned.look, style: learned.style, music: learned.music, turn: learned.turn, tweak: { ...v.tweak, move: learned.move } });
    if (style) v.style = style;
    if (mix) v.mix = { ...v.mix, ...mix };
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
  /** The video as it was before the last change. */
  back(id: string): VideosView {
    const v = this.idle(id);
    const was = v.past?.at(-1);
    if (!was) throw Error('There is nothing to take back.');
    return this.work(v, { kind: 'scenes', text: 'Goes back', done: 0, all: 1 }, async () => {
      const parts = path.join(this.root(v), 'parts');
      const from = path.join(parts, 'before', String(was.n));
      const old = JSON.parse(await readFile(path.join(from, 'video.json'), 'utf8')) as Pick<Own, (typeof PARTS)[number]>;
      const now = v.kept;
      const stills = Math.max(0, ...v.scenes.map((s) => s.still)) + 1;
      await rm(path.join(parts, 'look.css'), { force: true });
      for (const f of await readdir(from)) if (f !== 'video.json') await copyFile(path.join(from, f), path.join(parts, f));
      for (const k of PARTS) (v as Record<string, unknown>)[k] = old[k];
      for (const s of v.scenes) {
        if (s.still) s.still = stills;
        // The files of voice and film are the newer ones. What differs is made again.
        const k = (v.kept[s.id] ??= {});
        if (k.voice !== now[s.id]?.voice) delete k.voice;
        k.film = now[s.id]?.film;
      }
      if (v.state === 'done') v.state = 'stills';
      v.past = v.past!.slice(0, -1);
      await rm(from, { recursive: true, force: true });
      v.talk.push({ by: 'milo', text: `It is as it was before “${was.text}”.` });
    });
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
    const p = await this.ask(v, v.chatId, 'Writes the script of a video', scriptRequest(v, facts), scriptSchema, (a) => wrongScript(a.scenes, v.length, v.style === 'painted'), signal);
    Object.assign(v, { name: p.name, look: v.learned?.look || p.look, music: v.learned?.music || p.music, description: p.description, turn: v.learned?.turn || p.turn || TURN_OF[v.kind || p.kind || 'explain'], state: 'script', facts: facts.map(({ title, url }) => ({ title, url })) });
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

  // ---------- one part is different, and the rest stays ----------

  /** Keeps the pages and the settings as they are, so that the next change can be taken back. */
  private async remember(v: Own, text: string) {
    const parts = path.join(this.root(v), 'parts');
    const n = (v.past?.at(-1)?.n ?? 0) + 1;
    const to = path.join(parts, 'before', String(n));
    await rm(to, { recursive: true, force: true });
    await mkdir(to, { recursive: true });
    for (const f of ['look.css', ...v.scenes.flatMap((s) => [`${s.id}.html`, `${s.id}.jpg`])]) if (existsSync(path.join(parts, f))) await copyFile(path.join(parts, f), path.join(to, f));
    await writeFile(path.join(to, 'video.json'), JSON.stringify(Object.fromEntries(PARTS.map((k) => [k, v[k]]))));
    const past = [...(v.past || []), { n, text: text.slice(0, 120) }];
    for (const p of past.slice(0, -BACK)) await rm(path.join(parts, 'before', String(p.n)), { recursive: true, force: true });
    v.past = past.slice(-BACK);
  }
  private async meant(v: Own, text: string, one: VideoScene | undefined, signal: AbortSignal): Promise<Change[]> {
    const here = one ? v.scenes.indexOf(one) + 1 : undefined;
    const sure = plainly(text, v.scenes.length, here);
    if (sure) return this.possible(v, sure, text);
    try {
      const { changes } = await this.ask(v, v.chatId, 'Works out what should be different', tweakRequest(v, text, one), tweakSchema, (a) => wrongTweak(a.changes, v.scenes.length), signal, [], PATIENCE_LOOK);
      const read = asChanges(changes).map((c) => (here && ['light', 'warmth', 'camera', 'movement', 'content'].includes(c.what) ? { ...c, scene: here } : c));
      return this.possible(v, here ? meantHere(read, text, here) : read, text);
    } catch (e) {
      signal.throwIfAborted();
      console.warn('Milo: a wish was taken as one for the script:', first(e));
      return [{ what: 'content', to: text, ...(here ? { scene: here } : {}) }];
    }
  }
  /** Scenes that a model drew by hand cannot get other colours, letters or another camera by a setting: they are drawn anew. */
  private async possible(v: Own, changes: Change[], text: string): Promise<Change[]> {
    const look = await readFile(path.join(this.root(v), 'parts', 'look.css'), 'utf8').catch(() => null);
    const own = Boolean(paletteOf(look));
    const next = changes.filter((c) => {
      // A painted picture has its colours and its camera in it.
      if (v.style === 'painted') return !['colours', 'movement', 'camera'].includes(c.what);
      if (['colours', 'letters', 'movement'].includes(c.what)) return own;
      return c.what !== 'camera' || isDeep(v.style);
    });
    return next.length === changes.length ? changes : [...next.filter((c) => c.what !== 'content'), { what: 'content', to: text }];
  }
  private async recolour(v: Own, palette?: Palette | Colours, font?: string) {
    const file = path.join(this.root(v), 'parts', 'look.css');
    const now = paletteOf(await readFile(file, 'utf8').catch(() => null));
    if (now) await writeFile(file, lookOf(palette || now.palette, font || now.font));
  }
  /** Draws every arrangement again with the settings as they are now. No model is asked. Others are marked, where they have to be. */
  private async remake(v: Own, signal: AbortSignal): Promise<void> {
    await this.speak(v, signal);
    const parts = path.join(this.root(v), 'parts');
    const file = path.join(parts, 'look.css');
    let look = await readFile(file, 'utf8').catch(() => null);
    if (isDeep(v.style) && look !== null && !paletteOf(look)) {
      await rm(file, { force: true });
      look = null;
      v.lookRev++;
    }
    await writeFile(path.join(parts, 'base.css'), baseCss(v.shape));
    for (const [i, s] of v.scenes.entries()) {
      signal.throwIfAborted();
      this.step(v, { kind: 'scenes', text: `Draws “${s.title}” again`, done: i, all: v.scenes.length });
      const plan = v.kept[s.id]?.plan;
      // People are there only in the style of anime, and painted pictures only in a painted film.
      const fits = !plan || (v.style === 'painted' ? plan.layout === 'painted' : plan.layout !== 'painted' && (plan.layout !== 'people' || v.style === 'anime'));
      if (!plan || !look || !fits) {
        if (s.still && (isDeep(v.style) || !fits)) s.wish = `It is drawn ${v.style === 'painted' ? 'painted' : v.style === 'anime' ? 'in the style of anime' : v.style === 'solid' ? 'in 3D' : 'flat'} now.`;
        continue;
      }
      const page = path.join(parts, `${s.id}.html`);
      const drawn = await this.built(v, s, plan, parts, look, signal).catch((e) => (signal.throwIfAborted(), first(e)));
      if (typeof drawn === 'string') {
        s.wish = `Its clip is missing: ${drawn}`;
        continue;
      }
      if (drawn.html === (await readFile(page, 'utf8').catch(() => '')) && tweakOf(v, s).warmth === (v.kept[s.id].warmth ?? 0) && tweakOf(v, s).light === (v.kept[s.id].light ?? 1)) continue;
      await writeFile(page, drawn.html);
      const faults = await this.check(v, s, page, parts).catch((e) => [first(e)]);
      signal.throwIfAborted();
      if (this.flatInstead(v, faults)) return this.remake(v, signal);
      Object.assign(v.kept[s.id], { pace: v.mix?.speed ?? 1, warmth: tweakOf(v, s).warmth, light: tweakOf(v, s).light });
      await this.still(v, s, page, parts);
      Object.assign(s, { faults, sounds: drawn.sounds, still: s.still + 1 });
      this.save(v);
    }
  }
  /** A computer whose graphics cannot do 3D still gets its video. */
  private flatInstead(v: Own, faults: string[]) {
    if (!isDeep(v.style) || !faults.some((f) => /WebGL/i.test(f))) return false;
    if (v.style === 'painted') throw Error('The graphics of this computer cannot move painted pictures. Choose “Flat drawings” for this video.');
    v.style = 'flat';
    v.talk.push({ by: 'milo', text: 'The graphics of this computer cannot draw in 3D, so the pictures are flat.' });
    return true;
  }
  /** The page of an arrangement, flat or in 3D. */
  private async built(v: Own, s: VideoScene, plan: Layout, parts: string, look: string, signal: AbortSignal): Promise<{ html: string; sounds: VideoScene['sounds'] }> {
    const all: Record<string, string> = { ...(await drawings(this.deps.drawings())), ...OWN };
    const known = this.knows(v, Object.keys(all));
    await mkdir(path.join(parts, 'art'), { recursive: true });
    for (const t of thingsOf(plan)) {
      const name = known(t);
      if (name && all[name]) await writeFile(path.join(parts, 'art', `${name}.svg`), svgOf(all[name]));
    }
    const { palette, font } = paletteOf(look)!;
    const solid = isDeep(v.style) && plan.layout !== 'clip' && plan.layout !== 'photo' && plan.layout !== 'painted';
    const photo = plan.layout === 'photo' ? await this.deps.photo?.(path.join(parts, known(plan.picture) || ''), signal) : undefined;
    if (plan.layout === 'photo' && !photo) throw Error('the photo cannot be read.');
    const painted = plan.layout === 'painted' ? await this.pictured(v, s, plan, parts, signal) : undefined;
    let film: Awaited<ReturnType<typeof clip>> | undefined;
    if (plan.layout === 'clip') {
      const by = (Object.keys(VIDEO_CLIPS) as VideoClips[]).find((b) => existsSync(path.join(parts, clipName(b, v.shape, plan.prompt)))) || v.clips;
      const program = this.deps.editor();
      if (!by || !this.deps.clips || !program) throw Error('no model may film here now.');
      film = await clip(this.deps.clips, program, { by, prompt: plan.prompt, shape: v.shape, seconds: s.seconds!, parts }, signal);
    }
    if (solid) await copyFile(this.deps.solid(), path.join(parts, 'solid.js'));
    // A page on the disk may load scripts from its folder, and no other files.
    if (plan.layout === 'people')
      for (const { who } of plan.people) await writeFile(path.join(parts, `people-${who}.js`), `(window.people??={}).${who}="${(await readFile(path.join(this.deps.people(), `${who}.vrm`))).toString('base64')}"`);
    const again = v.scenes.slice(0, v.scenes.indexOf(s)).filter((x) => v.kept[x.id]?.plan && (plan.layout === 'people' ? v.kept[x.id].plan!.layout === 'people' : kindOf(v.kept[x.id].plan!) === kindOf(plan))).length;
    const page = pageOf(plan, v.shape, s.seconds!, this.words(v, s), palette, (t) => {
      const name = known(t);
      return name && (all[name] ? `art/${name}.svg` : name);
    }, again, solid ? { font, of: (file) => {
      const name = path.basename(file, '.svg');
      if (all[name] && file.startsWith('art/')) return { thing: name, svg: svgOf(all[name]) };
      return { thing: 'photo', photo: this.deps.data(path.join(parts, file), 1100) || '' };
    } } : undefined, tweakOf(v, s), film, photo ?? undefined, painted);
    return { html: page.html, sounds: page.sounds.filter((x) => x.at < s.seconds! - 0.1) };
  }
  /** The drawing or picture that a model meant, or null. */
  private knows = (v: Own, names: string[]) => {
    const has = new Set(names);
    const own = new Set(v.pictures.map((p) => `pictures/${p.file}`));
    return (thing: string) => {
      if (own.has(thing)) return thing;
      const name = thing.toLowerCase().replace(/^art\/|\.svg$/g, '').trim().replace(/[^a-z0-9]+/g, '-');
      return has.has(name) ? name : fitting(names, name.replace(/-/g, ' '), 1)[0] || null;
    };
  };

  // ---------- voice and scenes ----------

  private undrawn = (v: Own) => v.scenes.filter((s) => !s.still || s.wish);
  /** The voice that is wished for, or the nearest one that is on this computer. */
  private voice(v: Own): VideoVoice {
    const { ready, acts } = this.deps.speak;
    if (isPaid(v.voice)) return this.deps.speak.paid?.() ? v.voice : ready() ? 'michael' : 'none';
    if (isActor(v.voice)) return acts() ? v.voice : ready() ? (v.voice === 'man' ? 'michael' : 'heart') : 'none';
    return v.voice !== 'none' && ready() ? v.voice : 'none';
  }
  /** What a scene's voice was made from. A paid one is never spoken again because something else changed on this computer. */
  private spokenAs = (s: VideoScene, voice: VideoVoice) => hash(s.say, voice, !isPaid(voice) && this.deps.hear.ready(), ...(isActor(voice) ? [s.act || ''] : []));
  private unspoken = (v: Own) => (isPaid(v.voice) ? v.scenes.reduce((sum, s) => sum + (v.kept[s.id]?.voice === this.spokenAs(s, v.voice) ? 0 : creditsFor(s.say)), 0) : 0);
  /** One scene in words. A voice that acts gets more than one try, and the one that is understood best stays. */
  private async spoken(s: VideoScene, voice: Exclude<VideoVoice, 'none' | PaidVoice>, signal: AbortSignal): Promise<{ sound: Spoken; heard: Heard[] }> {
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
    if (isPaid(voice)) {
      const needs = this.unspoken(v), left = this.deps.speak.paid?.()?.left ?? 0;
      if (needs > left) throw Error(`These words cost about ${needs.toLocaleString('en')} credits at ElevenLabs, and ${left.toLocaleString('en')} are left. Choose another voice, or shorten the words.`);
    }
    for (const [i, s] of v.scenes.entries()) {
      signal.throwIfAborted();
      this.step(v, { kind: 'voice', text: mute ? 'Measures the words' : 'Speaks the words', done: i, all: v.scenes.length });
      const kept = (v.kept[s.id] ??= {});
      const wanted = this.spokenAs(s, voice);
      const file = path.join(parts, `${s.id}.wav`);
      if (kept.voice !== wanted || (!mute && s.say && !existsSync(file))) {
        await rm(file, { force: true });
        let long = Math.max(s.say ? 2.6 : v.style === 'painted' ? 4.6 : 2.6, wordsIn(s.say) / PACE);
        let words: Said[] = timed(s.say, [], long);
        if (!mute && s.say) {
          const { sound, heard } = isPaid(voice)
            ? await this.deps.speak.pay!(s.say, voice.slice(7), { before: v.scenes[i - 1]?.say, after: v.scenes[i + 1]?.say }, signal).then((x) => ({ sound: x, heard: x.heard }))
            : await this.spoken(s, voice, signal);
          if (!sound.samples.length) throw Error(`The voice found nothing to say in “${s.title}”.`);
          await writeFile(file, wav(sound.samples, sound.rate, 1));
          long = sound.samples.length / sound.rate;
          words = timed(s.say, heard, long);
        }
        Object.assign(kept, { voice: wanted, long, words: words.map((w) => ({ text: w.text, from: w.from + LEAD })) });
      }
      s.seconds = round(LEAD + kept.long! / (v.mix?.speed ?? 1) + (i === v.scenes.length - 1 ? END : REST));
    }
  }
  /** The words as they are heard: a faster voice says each of them sooner. */
  private words(v: Own, s: VideoScene): Said[] {
    const speed = v.mix?.speed ?? 1;
    return (v.kept[s.id]?.words || []).map((w) => ({ text: w.text, from: speed === 1 ? w.from : LEAD + (w.from - LEAD) / speed }));
  }
  private lines = (v: Own, s: VideoScene): Line[] => (v.captions && s.say ? captions(this.words(v, s), LEAD + (v.kept[s.id]?.long || 0) / (v.mix?.speed ?? 1) + 0.2) : []);
  /** What lies over the drawn page. A page that a model drew keeps its moments, so its clock follows the voice. */
  private over(v: Own, s: VideoScene): PageChange {
    const { light, warmth } = tweakOf(v, s);
    return { pace: (v.mix?.speed ?? 1) / (v.kept[s.id]?.pace ?? 1), light: isDeep(v.style) && !['clip', 'photo', 'painted'].includes(v.kept[s.id]?.plan?.layout || '') ? 1 : light, warmth };
  }
  private async draw(v: Own, signal: AbortSignal) {
    this.unseen.delete(v.id);
    await this.speak(v, signal);
    const parts = path.join(this.root(v), 'parts');
    const lookFile = path.join(parts, 'look.css');
    if (v.learned && !existsSync(lookFile)) await writeFile(lookFile, lookOf(v.learned.colours, v.learned.font));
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
    const free = (v.models.team === 'free' || isDeep(v.style)) && paletteOf(await readFile(lookFile, 'utf8').catch(() => null));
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
    const keep = async (d: Drawn, points: number | null | undefined) => {
      await writeFile(page, d.html);
      Object.assign(v.kept[s.id], { plan: d.plan, pace: v.mix?.speed ?? 1, warmth: tweakOf(v, s).warmth, light: tweakOf(v, s).light });
      await this.still(v, s, page, parts);
      Object.assign(s, { faults: d.faults, sounds: d.sounds, still: s.still + 1, wish: null, points });
      this.save(v);
    };
    const there = now && !s.wish && s.points === null;
    let best: Drawn = there ? { plan: v.kept[s.id]?.plan, html: now, faults: s.faults || [], sounds: s.sounds } : await this.drawing(v, s, chatId, parts, lookFile, signal, { now, sample }, doing);
    // It is there from now on, whatever becomes of the look at it.
    // Each painted picture was looked at by itself when it was made.
    if (!there) await keep(best, best.plan?.layout === 'painted' ? undefined : null);
    if (best.plan?.layout === 'painted') return;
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
  /** Null: no model that sees pictures is there. A scene that Milo arranged is right without a look, so nobody is waited for. */
  private async seen(v: Own, s: VideoScene, d: Drawn, chatId: string, parts: string, signal: AbortSignal): Promise<Seen | null> {
    const trial = path.join(parts, `.${s.id}.html`);
    const file = path.join(parts, `look-${s.id}.jpg`);
    const moments = [0.12, 0.5, 0.92].map((p) => p * s.seconds!);
    try {
      await writeFile(trial, d.html);
      await this.on(v, s, trial, parts, async (stage) => writeFile(file, await stage.sheet(moments, v.shape === 'tall' ? 480 : 760)));
      return await this.ask(v, chatId, `Looks at “${s.title}”`, seeRequest(v, s, moments), seenSchema, () => '', signal, [file], d.plan ? 0 : PATIENCE_LOOK);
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
    if (isDeep(v.style) && look !== null && !paletteOf(look)) look = null;
    if (v.style === 'painted') return this.directed(v, s, chatId, parts, lookFile, look, signal, doing);
    if (isDeep(v.style) || (v.models.team === 'free' && (look === null || paletteOf(look)))) return this.arranged(v, s, chatId, parts, lookFile, look, signal, from.seen, doing);
    const guides = this.taught(v);
    const things = await this.things(s, parts);
    let problems: string[] = [];
    let best: (Drawn & { look: string | null }) | null = null;
    for (let tries = 0; tries <= TRIES; tries++) {
      doing(tries ? 'Repairs' : from.seen ? 'Improves' : 'Draws');
      let got;
      try {
        got = await this.ask(v, chatId, `Draws “${s.title}”`, drawRequest(v, s, this.words(v, s), look, from.sample, now, problems, { guides, things, seen: tries ? [] : from.seen }), drawnSchema, (a) => (!/<\/html>/i.test(a.html) ? 'The page is not whole: </html> is missing.' : look === null && !a.look ? 'look.css is missing.' : ''), signal, [], PATIENCE, drawnBlocks);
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
  /** Videos for which nobody who sees pictures had time. Each further picture is shown around, but nobody is waited for. */
  private unseen = new Set<string>();
  /** A scene of a painted film: a model is the director, another one paints, and Milo moves the pictures. */
  private async directed(v: Own, s: VideoScene, chatId: string, parts: string, lookFile: string, look: string | null, signal: AbortSignal, doing: (what: string) => void): Promise<Drawn> {
    this.mayPaint();
    if (!v.painted) {
      doing('Chooses how everybody looks for');
      v.painted = await this.ask(v, chatId, 'Chooses the people of a film', castRequest(v), castSchema, () => '', signal);
      this.save(v);
    }
    if (look === null) await writeFile(lookFile, (look = lookOf(MANNERS[v.painted.manner as keyof typeof MANNERS].palette, 'Inter')));
    const plans = v.scenes.map((x) => { const p = v.kept[x.id]?.plan; return p?.layout === 'painted' ? p : undefined; });
    const i = v.scenes.indexOf(s), now = plans[i] ?? null;
    const used = plans.flatMap((p, n) => (p && n !== i ? p.shots.map((x) => x.picture) : [])).slice(-10);
    doing('Plans the shots of');
    const { scene } = await this.ask(v, chatId, `Plans “${s.title}”`, paintedRequest(v, s, v.painted, this.words(v, s), { used, before: plans[i - 1], now }), paintedAnswer, (a) => wrongShots(a.scene.shots, s.seconds!), signal);
    // Who asks for a scene again wants other pictures, also when the words for them stay the same.
    if (now && s.wish && JSON.stringify(now.shots.map((x) => x.picture)) === JSON.stringify(scene.shots.map((x) => x.picture))) v.kept[s.id].take = (v.kept[s.id].take ?? 0) + 1;
    doing('Paints');
    const page = await this.built(v, s, scene, parts, look, signal);
    const trial = path.join(parts, `.${s.id}.html`);
    await writeFile(trial, page.html);
    doing('Checks');
    const faults = await this.check(v, s, trial, parts).catch((e) => [first(e)]);
    await rm(trial, { force: true });
    signal.throwIfAborted();
    this.flatInstead(v, faults);
    return { plan: scene, html: page.html, faults, sounds: page.sounds };
  }
  /** The painted pictures of a scene with everything that moves in them. What is painted already is not painted again. */
  private async pictured(v: Own, s: VideoScene, plan: PaintedLayout, parts: string, signal: AbortSignal): Promise<Painted[]> {
    const { paint, photo } = this.deps;
    if (!v.painted || !paint || !photo) throw Error('nobody can paint here now.');
    const folder = path.join(parts, 'painted'), [width, height] = v.shape === 'tall' ? [768, 1344] : [1344, 768];
    await mkdir(folder, { recursive: true });
    const made: Painted[] = [];
    for (const [i, from] of times(plan.shots, s.seconds!, this.words(v, s)).entries()) {
      const shot = plan.shots[i], prompt = promptOf(v.painted, shot);
      const name = hash(prompt, v.shape, v.kept[s.id]?.take ?? 0), file = path.join(folder, `${name}.png`), notes = path.join(folder, `${name}.json`);
      const noted = async () => JSON.parse(await readFile(notes, 'utf8').catch(() => 'null')) as { looked: Looked | null } | null;
      for (let tries = 0; !(await noted()); tries++) {
        signal.throwIfAborted();
        if (!existsSync(file)) await paint.make(prompt, width, height, file, v.models.share !== false, signal);
        if (tries < RETAKES && paint.bordered(file)) {
          console.warn('Milo: a picture with a border is painted again.');
          await rm(file, { force: true });
          continue;
        }
        const looked = await this.ask(v, v.chatId, `Looks at a picture of “${s.title}”`, lookedRequest(shot, v.painted), lookedSchema, () => '', signal, [file], this.unseen.has(v.id) ? 0 : PATIENCE_LOOK).catch((e) => {
          signal.throwIfAborted();
          console.warn('Milo: nobody looked at a painted picture:', first(e));
          this.unseen.add(v.id);
          return null;
        });
        if (looked && !looked.right && tries < RETAKES) {
          console.warn('Milo: a picture is painted again:', looked.wrong);
          await rm(file, { force: true });
          continue;
        }
        await writeFile(notes, JSON.stringify({ looked }));
      }
      const shown = await photo(file, signal);
      if (!shown) throw Error('a painted picture cannot be read.');
      made.push(movedBy(shot, from, shown, (await noted())!.looked));
    }
    return made;
  }
  /** A model chooses one of Milo's arrangements and fills it in, and Milo draws it. */
  private async arranged(v: Own, s: VideoScene, chatId: string, parts: string, lookFile: string, look: string | null, signal: AbortSignal, seen: string[] | undefined, doing: (what: string) => void): Promise<Drawn> {
    const all: Record<string, string> = { ...(await drawings(this.deps.drawings())), ...OWN };
    const names = Object.keys(all);
    const things = [...v.pictures.map((p) => `pictures/${p.file}`), ...fitting(names, `${s.title} ${s.show} ${s.say} ${s.wish || ''}`, 24)];
    const known = this.knows(v, names);
    const used = v.scenes.flatMap((x) => (x !== s && v.kept[x.id]?.plan ? [v.kept[x.id].plan!] : []));
    // One picture for a whole video is dull. A person who asks for it again may have it.
    const dull = (l: Layout) => !s.wish && used.filter((u) => kindOf(u) === kindOf(l)).length >= (v.scenes.length > 5 ? 2 : 1);
    // In anime somebody carries the video. A model that will not have it is told twice, and then has its way.
    const here = v.scenes.indexOf(s), plans = v.scenes.map((x) => v.kept[x.id]?.plan), speaker = used.find((u) => u.layout === 'people');
    const needed = v.style === 'anime' ? needsPeople({ at: here, of: v.scenes.length, before: plans[here - 1] || undefined, wish: s.wish || '' }) : '';
    let insisted = 0;
    let told = false;
    // At most two scenes are clips, and none goes on when the model that films fails.
    let clips = v.clips && this.deps.editor() && this.deps.clips?.by().includes(v.clips) ? MOST_CLIPS - used.filter((u) => u.layout === 'clip').length : 0;
    const missing = (l: Layout) => {
      if (l.layout === 'photo' && !v.pictures.some((p) => `pictures/${p.file}` === l.picture)) return `“${l.picture}” is not one of the person's pictures (${v.pictures.map((p) => `pictures/${p.file}`).join(', ') || 'there are none'}).`;
      if (l.layout === 'clip' && clips < 1) return 'this video may have no more clips by AI. Take another arrangement.';
      if (l.layout === 'people' && v.style !== 'anime') return 'the arrangement “people” is only for videos in the style of anime. Take another one.';
      const cast = v.style === 'anime' && insisted < 2 ? wrongPeople(l, needed, speaker?.layout === 'people' ? speaker.people[0].who : undefined, s.wish || '') : '';
      if (cast) return insisted++, cast;
      const none = thingsOf(l).filter((t) => !known(t));
      if (!none.length && !told && l.layout !== 'people' && dull(l)) {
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
        got = await this.ask(v, chatId, `Draws “${s.title}”`, layoutRequest(v, s, this.words(v, s), { look: look !== null, things, used: used.map((u) => `${kindOf(u)}${thingsOf(u).length ? ` with ${thingsOf(u).join(' and ')}` : ''}`), now, seen: tries ? [] : seen, problems, guides: this.taught(v), clips, people: Boolean(needed) }), layoutSchema, (a) => missing(a.scene), signal);
      } catch (e) {
        if (best && !signal.aborted) break;
        throw e;
      }
      if (look === null) await writeFile(lookFile, (look = lookOf(got.palette || 'mint', got.font || 'Nunito')));
      if (got.scene.layout === 'clip') doing('Films a clip for');
      let page;
      try {
        page = await this.built(v, s, got.scene, parts, look, signal);
      } catch (e) {
        signal.throwIfAborted();
        if (got.scene.layout !== 'clip') throw e;
        // The video goes on without it, and says why.
        v.talk.push({ by: 'milo', text: `The clip for “${s.title}” was not made: ${first(e)} I draw this scene instead.` });
        clips = 0;
        now = null;
        problems = ['The clip could not be filmed. Take another arrangement.'];
        continue;
      }
      const trial = path.join(parts, `.${s.id}.html`);
      await writeFile(trial, page.html);
      doing('Checks');
      let faults = await this.check(v, s, trial, parts).catch((e) => [first(e)]);
      if (this.flatInstead(v, faults)) {
        page = await this.built(v, s, got.scene, parts, look, signal);
        await writeFile(trial, page.html);
        faults = await this.check(v, s, trial, parts).catch((e) => [first(e)]);
      }
      await rm(trial, { force: true });
      signal.throwIfAborted();
      if (!best || faults.length < best.faults.length) best = { plan: got.scene, html: page.html, faults, sounds: page.sounds };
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
      await stage.change(this.over(v, s));
      await stage.captions(this.lines(v, s), v.shape, v.mix?.words);
      return await work(stage);
    } finally {
      stage.close();
    }
  }
  private check = (v: Own, s: VideoScene, page: string, parts: string) => this.on(v, s, page, parts, async (stage) => {
    if (v.style !== 'painted') return measure(stage, v.shape, s.seconds!, Boolean(this.lines(v, s).length));
    // A painted picture may be a calm sky or a dark room. Here only the page itself can be wrong.
    for (const part of [0, 0.5, 0.95]) await stage.at(part * s.seconds!);
    return stage.faults.slice(0, 4);
  });
  private still = (v: Own, s: VideoScene, page: string, parts: string) => this.on(v, s, page, parts, async (stage) => writeFile(path.join(parts, `${s.id}.jpg`), await stage.picture(s.seconds! * 0.8, SIZE[v.shape].width / 2)));

  // ---------- the film ----------

  private film(v: Own): VideosView {
    const program = this.deps.editor();
    if (!program) throw Error('FFmpeg is not on this computer, and Milo needs it to make the file. See Settings > AI & Agents.');
    return this.work(v, { kind: 'film', text: 'Films the scenes', done: 0, all: v.scenes.length }, (signal) => this.filmed(v, signal));
  }
  private async filmed(v: Own, signal: AbortSignal) {
    const program = this.deps.editor()!;
    v.state = 'filming';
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
    let blender = v.blender && v.style === 'solid' ? this.deps.blender?.() ?? undefined : undefined;
    // A video from before does not know yet how to hand its 3D over.
    if (blender) await copyFile(this.deps.solid(), path.join(parts, 'solid.js'));
    for (const [i, s] of v.scenes.entries()) {
      const page = path.join(parts, `${s.id}.html`);
      const lines = this.lines(v, s);
      const kept = v.kept[s.id];
      const earlier = i && v.turn && v.turn !== 'cut' ? v.scenes[i - 1] : null;
      const before = earlier && { page: path.join(parts, `${earlier.id}.html`), seconds: earlier.seconds!, turn: v.turn!, change: this.over(v, earlier), ...(blender ? { last: path.join(parts, `${earlier.id}.last.jpg`) } : {}) };
      const change = this.over(v, s);
      const big = v.mix?.words ?? 1;
      const plain = change.pace === 1 && change.light === 1 && !change.warmth && big === 1;
      const wanted = hash(await readFile(page, 'utf8'), look, s.seconds, lines, v.shape, ...(before ? [await readFile(before.page, 'utf8'), before.seconds, before.turn, ...(before.change.pace === 1 && before.change.light === 1 && !before.change.warmth ? [] : [before.change])] : []), ...(plain ? [] : [change, big]), ...(blender ? ['blender'] : []));
      const out = path.join(parts, `${s.id}.mp4`);
      if (kept.film !== wanted || !existsSync(out)) {
        let shown = 0;
        const film = (by?: Blender) => filmScene(program, { page, folder: parts, shape: v.shape, seconds: s.seconds!, lines, big, change, out, ...(before ? { before } : {}), ...(by ? { blender: by, last: path.join(parts, `${s.id}.last.jpg`) } : {}) }, signal, (done, frames) => {
          if (Date.now() - shown < 700) return;
          shown = Date.now();
          v.work = { kind: 'film', text: by ? `Blender draws “${s.title}”` : `Films “${s.title}”`, done: i + done / frames, all: v.scenes.length };
          this.deps.changed();
        });
        await film(blender).catch(async (e: Error) => {
          if (signal.aborted || !blender) throw e;
          // The film does not wait for a Blender that fails: the page draws the same scene itself, and all after it.
          v.talk.push({ by: 'milo', text: `${e.message} So I drew the rest with this computer’s own graphics.` });
          blender = undefined;
          v.blender = false;
          await film();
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
    if (music) await writeFile(music, wav(tune(v.music as Exclude<VideoTune, 'none'>, at, await band(program, this.deps.band()))));
    if (sounds) await writeFile(sounds, wav(mixed(cues, at)));
    const base = projectFolderName(v.name) || 'Video';
    const part = path.join(parts, 'whole.mp4');
    await join(program, { scenes: v.scenes.map((s) => path.join(parts, `${s.id}.mp4`)), voices, music, sounds, seconds: at, mix: v.mix, out: part }, parts, signal);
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
  }
}
