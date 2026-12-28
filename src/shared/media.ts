/**
 * Milo media: pictures, speech and sounds that agents make for a project. It is one plugin of Milo's own, so the same
 * rules hold as for every other plugin. What is here is shared by the tools, the settings and the plan.
 */
export const MEDIA = 'media';
export const MEDIA_CHECKED = '2026-12-28';

/** Cloudflare gives each account this many units a day for nothing. A new day starts at 00:00 UTC. */
export const CLOUDFLARE_FREE = 10_000;
/** What one picture of up to 1024 x 1024 costs there. Smaller ones cost the same. */
export const PICTURE_UNITS = 104.2;
/** Each picture that is shown to the model costs this much for a million pixels. */
export const SHOWN_UNITS = 21.48;
/** Milo stops a little before the end: on a paid account, what comes after costs money. */
export const CLOUDFLARE_MOST = CLOUDFLARE_FREE - 200;
export const picturesIn = (units: number) => Math.max(0, Math.floor(units / PICTURE_UNITS));

export type PictureService = 'cloudflare' | 'nvidia';
export const PICTURE_SERVICES: { id: PictureService; name: string; about: string; url: string; private: boolean }[] = [
  { id: 'cloudflare', name: 'Cloudflare', about: 'About 90 pictures a day for nothing. Cloudflare says that it neither keeps nor trains on what you send.', url: 'https://dash.cloudflare.com/?to=/:account/ai/workers-ai', private: true },
  { id: 'nvidia', name: 'NVIDIA', about: 'Takes over when Cloudflare’s free pictures are used up. For trying things out, and NVIDIA may use what you send, so private projects never use it.', url: 'https://build.nvidia.com/settings/api-keys', private: false },
];

/** Voices of the speech model, by the number it knows them under. */
export const VOICES = [
  { id: 'heart', name: 'Heart, a warm woman (US)', number: 3 },
  { id: 'bella', name: 'Bella, a lively woman (US)', number: 2 },
  { id: 'nicole', name: 'Nicole, a quiet woman (US)', number: 6 },
  { id: 'michael', name: 'Michael, a calm man (US)', number: 16 },
  { id: 'fenrir', name: 'Fenrir, a strong man (US)', number: 14 },
  { id: 'emma', name: 'Emma, a clear woman (British)', number: 21 },
  { id: 'george', name: 'George, a calm man (British)', number: 26 },
] as const;
export type VoiceId = (typeof VOICES)[number]['id'];
/** Characters of one text. The model needs about as long as the speech is. */
export const MOST_SPOKEN = 800;

export type MediaView = {
  services: { id: PictureService; connected: boolean }[];
  /** Pictures that are left today at Cloudflare, as far as Milo counted. */
  left: number;
  /** When the free pictures start again. */
  again: string;
  speech: { state: 'missing' | 'downloading' | 'checking' | 'ready'; done: number; total: number; error: string | null };
  /** FFmpeg on this computer, for cutting, mixing and other file types. */
  editor: { found: boolean; version: string };
};
export interface MediaOperations {
  'media.view': { input: undefined; output: MediaView };
  /** Checks the key with the service before it is kept, encrypted for this Windows user. */
  'media.connect': { input: { service: PictureService; key: string; account?: string }; output: MediaView };
  'media.forget': { input: { service: PictureService }; output: MediaView };
  'media.page': { input: { page: PictureService | 'ffmpeg' }; output: void };
  /** The speech model, only after the user's click. */
  'media.download': { input: { action: 'start' | 'cancel' }; output: MediaView };
  'media.remove': { input: undefined; output: MediaView };
  /** A sentence to hear, as a WAV file. */
  'media.listen': { input: { voice: VoiceId }; output: Uint8Array };
}
