/** Voice typing: speech becomes text on this computer. */
export type VoiceView = {
  /** Whether the speech model is on this computer. */
  state: 'missing' | 'downloading' | 'checking' | 'ready';
  /** Bytes that are here, and all of them. */
  done: number;
  total: number;
  /** Why the last download ended early. */
  error: string | null;
};
/** What has been heard since the last cut. `cut` says which cut that was, so an answer from before it can be told apart. */
export type VoiceText = { text: string; cut: number; /** The speech model is loaded, so words follow the voice. */ ready?: boolean };

/** The model hears 16,000 samples a second, one channel. */
export const VOICE_RATE = 16_000;

export interface VoiceOperations {
  'voice.view': { input: undefined; output: VoiceView };
  'voice.download': { input: { action: 'start' | 'cancel' }; output: VoiceView };
  'voice.remove': { input: undefined; output: VoiceView };
  /** Loads the speech model ahead, for somebody who is about to speak. */
  'voice.warm': { input: undefined; output: void };
  'voice.start': { input: undefined; output: string };
  /** 16-bit samples. A higher `cut` than before forgets everything the user was already shown. */
  'voice.audio': { input: { id: string; pcm: Uint8Array; cut: number }; output: VoiceText };
  'voice.stop': { input: { id: string }; output: VoiceText };
}
