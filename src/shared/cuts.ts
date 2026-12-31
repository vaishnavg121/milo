import { z } from 'zod';
import type { RoutineModels } from './routines';
import { VIDEO_TUNES, type VideoTune, type VideoWork } from './videos';

/** Editing the user's own recordings: Milo listens to them, a model says what stays, and Milo cuts on this computer. */
export const CUT_LIMITS = { all: 60, files: 8, seconds: 3600, phoneBytes: 400_000_000 } as const;
export const CUT_SHAPES = { same: 'As it is', tall: 'Upright, for Shorts and Reels', wide: 'Wide, for YouTube', square: 'Square' } as const;
export type CutShape = keyof typeof CUT_SHAPES;
export const CUT_PAUSES = { keep: 'Keep them', short: 'Make them short', tight: 'Cut them out' } as const;
export type CutPauses = keyof typeof CUT_PAUSES;
/** What the user asks for most, as sentences that need no model. */
export const CUT_IDEAS = ['Cut the pauses and add captions', 'Take out mistakes and what is said twice', 'Make it upright, with captions and calm music', 'Only make the sound clear'] as const;

export type CutFile = { id: string; /** Its name, without the folder. */ name: string; seconds: number; /** Null for a sound. */ video: { width: number; height: number; rate: number; hdr: boolean } | null; sound: boolean };
/** A piece of a recording: a sentence, or a stretch without words. */
export type CutPart = { n: number; file: string; from: number; to: number; text: string; /** The same is said again in this later part. */ again?: number };
/** What happens to the recordings. Parts that are not in `order` are left out. */
export type CutPlan = {
  order: number[];
  /** Why a part is left out. */ why: Record<number, string>;
  pauses: CutPauses; shape: CutShape; /** Fills the shape and loses the edges, or shows the whole picture with a soft ground. */ whole: boolean; /** What stays in the middle, from 0 (left) to 1 (right). */ focus: number;
  captions: boolean; titles: { part: number; text: string }[]; /** Parts that are shown nearer. */ close: number[];
  music: VideoTune; /** A sound of the user in place of Milo's music. */ song: string | null; /** Decibels, on top of what is usual. */ loud: number;
  clean: boolean; speed: number;
};
export type CutState = 'new' | 'plan' | 'done';
export type CutShown = {
  id: string; name: string; wish: string; models: RoutineModels; files: CutFile[]; parts: CutPart[]; plan: CutPlan | null;
  state: CutState; /** No model has decided yet what stays. The parts are there. */ undecided?: boolean; work: VideoWork | null; problem: string; talk: { by: 'user' | 'milo'; text: string }[];
  /** How long it was and will be. */ before: number; after: number; /** The recordings were understood, so there are words. */ heard: boolean;
  film: { file: string; seconds: number; bytes: number; rev: number; sound: boolean } | null; /** The last change that can be taken back. */ back: string | null; createdAt: string;
};
export type CutsView = { cuts: CutShown[]; /** FFmpeg is there. */ editor: boolean; /** So is the model for voice typing. */ listens: boolean };

const tune = z.enum(Object.keys(VIDEO_TUNES) as [VideoTune, ...VideoTune[]]);
export const cutChangeSchema = z.strictObject({
  pauses: z.enum(['keep', 'short', 'tight']).optional(), shape: z.enum(['same', 'tall', 'wide', 'square']).optional(), whole: z.boolean().optional(), focus: z.number().min(0).max(1).optional(),
  captions: z.boolean().optional(), music: tune.optional(), song: z.string().max(80).nullable().optional(), loud: z.number().min(-24).max(12).optional(), clean: z.boolean().optional(), speed: z.number().min(0.5).max(2).optional(),
});
export type CutChange = z.infer<typeof cutChangeSchema>;

export type CutOperations = {
  'cuts.view': { input: undefined; output: CutsView };
  /** Opens a dialog for recordings on the computer, or takes those that the phone sent under this key. */
  'cuts.create': { input: { wish: string; models: RoutineModels; key?: string }; output: CutsView };
  /** A part of a recording from the phone. Answers how much is there. */
  'cuts.bring': { input: { key: string; name: string; at: number; base64: string }; output: number };
  /** Goes on: listens and plans, or makes the film. */
  'cuts.go': { input: { id: string }; output: CutsView };
  /** A change in the user's own words. */
  'cuts.say': { input: { id: string; text: string }; output: CutsView };
  'cuts.set': { input: { id: string; change?: CutChange; models?: RoutineModels; /** One part in or out. */ part?: { n: number; on: boolean } }; output: CutsView };
  'cuts.back': { input: { id: string }; output: CutsView };
  /** The result in parts, for the phone. */
  'cuts.file': { input: { id: string; at: number }; output: { base64: string; next: number | null; bytes: number } };
  'cuts.stop': { input: { id: string }; output: CutsView };
  'cuts.open': { input: { id: string }; output: true };
  'cuts.remove': { input: { id: string }; output: CutsView };
};
