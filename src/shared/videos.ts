import { z } from 'zod';
import type { RoutineModels } from './routines';
import { VOICES, type VoiceId } from './media';

/** Short videos that explain or show something: moving text, pictures and charts, a voice, captions, music and small sounds. */
export const VIDEO_LIMITS = { all: 60, scenes: 14, pictures: 20, pictureBytes: 20_000_000 } as const;
export const VIDEO_SHAPES = { tall: 'Upright, for Shorts and Reels', wide: 'Wide, for YouTube' } as const;
export type VideoShape = keyof typeof VIDEO_SHAPES;
export const VIDEO_LENGTHS = [20, 30, 45, 60, 90] as const;
export const VIDEO_TUNES = { bright: 'Bright', steady: 'Steady', calm: 'Calm', warm: 'Warm', none: 'No music' } as const;
export type VideoTune = keyof typeof VIDEO_TUNES;
export const VIDEO_CUES = ['tap', 'pop', 'whoosh', 'tick', 'chime', 'wrong'] as const;
export type VideoCue = { cue: (typeof VIDEO_CUES)[number]; at: number };

export type VideoScene = {
  id: string;
  title: string;
  /** What the voice says, word for word. */
  say: string;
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
  /** The wish. How long it really is comes from the voice. */
  length: number;
  models: RoutineModels;
  voice: VoiceId | 'none';
  music: VideoTune;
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
export type VideosView = { videos: VideoShown[]; /** FFmpeg joins picture and sound. */ editor: boolean; /** The speaking voice is on this computer. */ speech: boolean; /** A model listens to the voice, so that captions stand at the exact word. */ listens: boolean };

const line = (max: number) => z.string().trim().min(1).max(max);
export const videoVoiceSchema = z.enum(['none', ...VOICES.map((v) => v.id)] as [string, ...string[]]) as unknown as z.ZodType<VoiceId | 'none'>;
export const videoTuneSchema = z.enum(Object.keys(VIDEO_TUNES) as [VideoTune, ...VideoTune[]]);
export const sceneWordsSchema = z.object({ title: line(80), say: z.string().trim().max(700), show: line(2500) });

export type VideoOperations = {
  'videos.view': { input: undefined; output: VideosView };
  'videos.create': { input: { idea: string; shape: VideoShape; length: number; models: RoutineModels }; output: VideosView };
  /** The next step: the script, then the scenes, then the film. It also goes on after something went wrong. */
  'videos.go': { input: { id: string }; output: VideosView };
  /** A change in the user's own words, for one scene or for all. */
  'videos.say': { input: { id: string; text: string; scene?: string }; output: VideosView };
  'videos.set': { input: { id: string; name?: string; voice?: VoiceId | 'none'; music?: VideoTune; captions?: boolean; sounds?: boolean; models?: RoutineModels }; output: VideosView };
  'videos.scene': { input: { id: string; scene: string; say?: string; show?: string; move?: -1 | 1; remove?: boolean }; output: VideosView };
  /** Opens a dialog for pictures, or takes one out again. */
  'videos.pictures': { input: { id: string; remove?: string }; output: VideosView };
  'videos.stop': { input: { id: string }; output: VideosView };
  'videos.open': { input: { id: string }; output: true };
  'videos.remove': { input: { id: string }; output: VideosView };
};
