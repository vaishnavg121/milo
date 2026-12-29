/** Voice typing: speech becomes text on this computer, or at a free online service that the user turned on. */
export type OnlineVoiceId = 'cloudflare' | 'groq';
export const ONLINE_VOICES: Record<OnlineVoiceId, { name: string; about: string }> = {
  cloudflare: { name: 'Cloudflare', about: 'About 200 minutes a day for nothing, shared with its pictures. Cloudflare says that it neither keeps nor trains on what you say.' },
  groq: { name: 'Groq', about: 'Up to about 100 pieces of half a minute a day for nothing. Groq does not train on what you say, but may keep it for up to 30 days to look into faults and misuse.' },
};
/** What Whisper understands well, by its own short names. It knows more, and finds the language by itself when none is chosen. */
export const VOICE_LANGUAGES = [
  { id: 'en', name: 'English' }, { id: 'hi', name: 'Hindi' }, { id: 'te', name: 'Telugu' }, { id: 'ta', name: 'Tamil' }, { id: 'kn', name: 'Kannada' }, { id: 'ml', name: 'Malayalam' }, { id: 'mr', name: 'Marathi' }, { id: 'bn', name: 'Bengali' }, { id: 'gu', name: 'Gujarati' }, { id: 'pa', name: 'Punjabi' }, { id: 'ur', name: 'Urdu' },
  { id: 'ar', name: 'Arabic' }, { id: 'zh', name: 'Chinese' }, { id: 'nl', name: 'Dutch' }, { id: 'fr', name: 'French' }, { id: 'de', name: 'German' }, { id: 'id', name: 'Indonesian' }, { id: 'it', name: 'Italian' }, { id: 'ja', name: 'Japanese' }, { id: 'ko', name: 'Korean' }, { id: 'pl', name: 'Polish' }, { id: 'pt', name: 'Portuguese' }, { id: 'ru', name: 'Russian' }, { id: 'es', name: 'Spanish' }, { id: 'tr', name: 'Turkish' }, { id: 'uk', name: 'Ukrainian' }, { id: 'vi', name: 'Vietnamese' },
] as const;
export type OnlineVoiceView = { /** The service that writes the words down. Null: this computer does. */ use: OnlineVoiceId | null; ready: Record<OnlineVoiceId, boolean>; /** Empty: the service finds it out. */ language: string };

export type VoiceView = {
  /** Whether the speech model is on this computer. */
  state: 'missing' | 'downloading' | 'checking' | 'ready';
  /** Bytes that are here, and all of them. */
  done: number;
  total: number;
  /** Why the last download ended early. */
  error: string | null;
};
export type VoiceSetup = VoiceView & { online: OnlineVoiceView };
/** What has been heard since the last cut. `cut` says which cut that was, so an answer from before it can be told apart. */
export type VoiceText = { text: string; cut: number; /** The speech model is loaded, so words follow the voice. */ ready?: boolean; /** Why the last words are missing. */ problem?: string };

/** The model hears 16,000 samples a second, one channel. */
export const VOICE_RATE = 16_000;

export interface VoiceOperations {
  'voice.view': { input: undefined; output: VoiceSetup };
  /** Which service writes the words down, only after the user's choice. */
  'voice.online': { input: { use: OnlineVoiceId | null; language?: string }; output: VoiceSetup };
  /** Checks Groq's key and keeps it, encrypted for this Windows user. Without a key: forgets it. */
  'voice.groq': { input: { key: string | null }; output: VoiceSetup };
  'voice.download': { input: { action: 'start' | 'cancel' }; output: VoiceSetup };
  'voice.remove': { input: undefined; output: VoiceSetup };
  /** Loads the speech model ahead, for somebody who is about to speak. */
  'voice.warm': { input: undefined; output: void };
  'voice.start': { input: undefined; output: string };
  /** 16-bit samples. A higher `cut` than before forgets everything the user was already shown. */
  'voice.audio': { input: { id: string; pcm: Uint8Array; cut: number }; output: VoiceText };
  'voice.stop': { input: { id: string }; output: VoiceText };
}
