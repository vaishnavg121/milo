import { z } from 'zod';
import type { RoutineModels } from './routines';
import type { PlanSkill, SkillText } from './skills';
import { VOICES, type VoiceId } from './media';

/** Short videos that explain or show something: moving text, pictures and charts, a voice, captions, music and small sounds. */
export const VIDEO_LIMITS = { all: 60, scenes: 14, pictures: 20, pictureBytes: 20_000_000 } as const;
export const VIDEO_SHAPES = { tall: 'Upright, for Shorts and Reels', wide: 'Wide, for YouTube' } as const;
export type VideoShape = keyof typeof VIDEO_SHAPES;
/** Each kind has rules of its own for the words and the pictures. */
export const VIDEO_KINDS = { explain: 'Explains something', product: 'Shows a product or an app', numbers: 'Numbers and comparisons', story: 'Tells a story' } as const;
export type VideoKind = keyof typeof VIDEO_KINDS;
export const VIDEO_LENGTHS = [20, 30, 45, 60, 90] as const;
export const VIDEO_TUNES = { bright: 'Bright', steady: 'Steady', calm: 'Calm', warm: 'Warm', none: 'No music' } as const;
export type VideoTune = keyof typeof VIDEO_TUNES;
/** How one scene becomes the next. */
export const VIDEO_TURNS = { cut: 'Straight cut', slide: 'Slides away', wipe: 'Wipes across', open: 'Opens in a circle', fade: 'Fades' } as const;
export type VideoTurn = keyof typeof VIDEO_TURNS;
export const VIDEO_CUES = ['tap', 'pop', 'whoosh', 'tick', 'chime', 'wrong'] as const;
export type VideoCue = { cue: (typeof VIDEO_CUES)[number]; at: number };

/** Two of the voices take directions: how each scene is spoken. They are a download of their own. */
export const VIDEO_ACTORS = { woman: 'A woman who acts the words', man: 'A man who acts the words' } as const;
export type VideoVoice = VoiceId | keyof typeof VIDEO_ACTORS | 'none';
export const isActor = (v: VideoVoice): v is keyof typeof VIDEO_ACTORS => v in VIDEO_ACTORS;

export type VideoScene = {
  id: string;
  title: string;
  /** What the voice says, word for word. */
  say: string;
  /** How it is spoken, for a voice that takes directions. */
  act?: string;
  /** What is seen, in words. */
  show: string;
  /** How long it is, once it is spoken. */
  seconds?: number;
  sounds: VideoCue[];
  /** A picture of it: this number changes with every new one. 0: not drawn yet. */
  still: number;
  /** It has to be drawn again, and why. */
  wish?: string | null;
  /** What Milo measured and could not get repaired. */
  faults?: string[];
  /** What a model that sees pictures thought of it, from 0 to 10. Null: it is still to be looked at. */
  points?: number | null;
};
/** What Milo does with it now. */
export type VideoWork = { kind: 'script' | 'voice' | 'scenes' | 'film'; text: string; done: number; all: number };
/** `script`: the words wait for the user. `stills`: the pictures do. `done`: the file is there. */
export type VideoState = 'new' | 'script' | 'drawing' | 'stills' | 'filming' | 'done';
export type Video = {
  id: string;
  chatId: string;
  name: string;
  idea: string;
  shape: VideoShape;
  /** Without one, the model that writes the script decides. */
  kind?: VideoKind;
  /** Guides that show the models how such a video is made well. */
  skills?: PlanSkill[];
  /** What Milo read before the script was written. */
  facts?: { title: string; url: string }[];
  /** The wish. How long it really is comes from the voice. */
  length: number;
  models: RoutineModels;
  voice: VideoVoice;
  music: VideoTune;
  /** Not there in videos from before it existed: a straight cut. */
  turn?: VideoTurn;
  captions: boolean;
  sounds: boolean;
  /** Colours, letters and mood in words, the same for every scene. */
  look: string;
  description: string;
  scenes: VideoScene[];
  pictures: { file: string; width: number; height: number }[];
  talk: { by: 'user' | 'milo'; text: string }[];
  state: VideoState;
  work: VideoWork | null;
  problem: string;
  /** The finished file, and which one it is: it changes when something in it does. */
  film?: { file: string; seconds: number; bytes: number; at: string; rev: number };
  createdAt: string;
};
export type VideoShown = Omit<Video, 'chatId'> & { folder: string | null; /** Something was changed after the film was made. */ old: boolean };
export type VideosView = { videos: VideoShown[]; /** FFmpeg joins picture and sound. */ editor: boolean; /** The speaking voice is on this computer. */ speech: boolean; /** So is the one that acts. */ acts: boolean; /** A model listens to the voice, so that captions stand at the exact word. */ listens: boolean };

const line = (max: number) => z.string().trim().min(1).max(max);
export const videoVoiceSchema = z.enum(['none', ...Object.keys(VIDEO_ACTORS), ...VOICES.map((v) => v.id)] as [string, ...string[]]) as unknown as z.ZodType<VideoVoice>;
export const videoTurnSchema = z.enum(Object.keys(VIDEO_TURNS) as [VideoTurn, ...VideoTurn[]]);
export const videoTuneSchema = z.enum(Object.keys(VIDEO_TUNES) as [VideoTune, ...VideoTune[]]);
export const sceneWordsSchema = z.object({ title: line(80), say: z.string().trim().max(700), act: z.string().trim().max(400).nullish().catch(null).transform((a) => a || undefined), show: line(2500) });

export type VideoOperations = {
  'videos.view': { input: undefined; output: VideosView };
  'videos.create': { input: { idea: string; shape: VideoShape; length: number; models: RoutineModels; kind?: VideoKind }; output: VideosView };
  /** The next step: the script, then the scenes, then the film. It also goes on after something went wrong. */
  'videos.go': { input: { id: string }; output: VideosView };
  /** A change in the user's own words, for one scene or for all. */
  'videos.say': { input: { id: string; text: string; scene?: string }; output: VideosView };
  'videos.set': { input: { id: string; name?: string; voice?: VideoVoice; music?: VideoTune; turn?: VideoTurn; captions?: boolean; sounds?: boolean; models?: RoutineModels; skill?: { id: string; on: boolean } }; output: VideosView };
  /** What a skill of this video says, before the user's yes to it. */
  'videos.skill': { input: { id: string; skill: string }; output: SkillText };
  'videos.scene': { input: { id: string; scene: string; say?: string; show?: string; move?: -1 | 1; remove?: boolean }; output: VideosView };
  /** Opens a dialog for pictures, or takes one out again. */
  'videos.pictures': { input: { id: string; remove?: string }; output: VideosView };
  /** A picture that comes as bytes, from a phone. */
  'videos.addPicture': { input: { id: string; name: string; base64: string }; output: VideosView };
  /** The finished film, or the picture of a scene, in parts. */
  'videos.file': { input: { id: string; scene?: string; at: number }; output: { base64: string; next: number | null; bytes: number } };
  'videos.stop': { input: { id: string }; output: VideosView };
  'videos.open': { input: { id: string }; output: true };
  'videos.remove': { input: { id: string }; output: VideosView };
};
