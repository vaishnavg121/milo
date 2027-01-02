/**
 * Milo media: pictures, videos, music, speech and sounds that agents make for a project. It is one plugin of Milo's own, so the same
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
  { id: 'cloudflare', name: 'Cloudflare', about: 'About 90 pictures a day for nothing. It also speaks texts when the speech model is not on this computer. Cloudflare says that it neither keeps nor trains on what you send.', url: 'https://dash.cloudflare.com/?to=/:account/ai/workers-ai', private: true },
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
/** What the second speech model speaks, each with a sentence to hear. */
export const LANGUAGES = [
  { id: 'hi', name: 'Hindi', hello: 'नमस्ते। आपके प्रोजेक्ट में मेरी आवाज़ ऐसी होगी।' },
  { id: 'ar', name: 'Arabic', hello: 'مرحبًا. هكذا يبدو صوتي في مشاريعك.' },
  { id: 'bg', name: 'Bulgarian', hello: 'Здравейте. Така звучи гласът ми във вашите проекти.' },
  { id: 'hr', name: 'Croatian', hello: 'Pozdrav. Ovako zvučim u vašim projektima.' },
  { id: 'cs', name: 'Czech', hello: 'Dobrý den. Takto zním ve vašich projektech.' },
  { id: 'da', name: 'Danish', hello: 'Hej. Sådan lyder jeg i dine projekter.' },
  { id: 'nl', name: 'Dutch', hello: 'Hallo. Zo klink ik in je projecten.' },
  { id: 'en', name: 'English', hello: 'Hello. This is how I sound in your projects.' },
  { id: 'et', name: 'Estonian', hello: 'Tere. Nii kõlan ma sinu projektides.' },
  { id: 'fi', name: 'Finnish', hello: 'Hei. Tältä kuulostan projekteissasi.' },
  { id: 'fr', name: 'French', hello: 'Bonjour. Voici ma voix dans vos projets.' },
  { id: 'de', name: 'German', hello: 'Hallo. So klinge ich in deinen Projekten.' },
  { id: 'el', name: 'Greek', hello: 'Γεια σας. Έτσι ακούγομαι στα έργα σας.' },
  { id: 'hu', name: 'Hungarian', hello: 'Üdvözlöm. Így szólok a projektjeiben.' },
  { id: 'id', name: 'Indonesian', hello: 'Halo. Beginilah suara saya di proyek Anda.' },
  { id: 'it', name: 'Italian', hello: 'Ciao. Ecco come suono nei tuoi progetti.' },
  { id: 'ja', name: 'Japanese', hello: 'こんにちは。あなたのプロジェクトでは、このような声で話します。' },
  { id: 'ko', name: 'Korean', hello: '안녕하세요. 프로젝트에서 제 목소리는 이렇게 들립니다.' },
  { id: 'lv', name: 'Latvian', hello: 'Sveiki. Šādi es skanu jūsu projektos.' },
  { id: 'lt', name: 'Lithuanian', hello: 'Sveiki. Taip aš skambu jūsų projektuose.' },
  { id: 'pl', name: 'Polish', hello: 'Dzień dobry. Tak brzmię w twoich projektach.' },
  { id: 'pt', name: 'Portuguese', hello: 'Olá. É assim que eu soo nos seus projetos.' },
  { id: 'ro', name: 'Romanian', hello: 'Bună ziua. Așa sun în proiectele tale.' },
  { id: 'ru', name: 'Russian', hello: 'Здравствуйте. Так я звучу в ваших проектах.' },
  { id: 'sk', name: 'Slovak', hello: 'Dobrý deň. Takto zniem vo vašich projektoch.' },
  { id: 'sl', name: 'Slovenian', hello: 'Pozdravljeni. Tako zvenim v vaših projektih.' },
  { id: 'es', name: 'Spanish', hello: 'Hola. Así sueno en tus proyectos.' },
  { id: 'sv', name: 'Swedish', hello: 'Hej. Så här låter jag i dina projekt.' },
  { id: 'tr', name: 'Turkish', hello: 'Merhaba. Projelerinizde sesim böyle duyulur.' },
  { id: 'uk', name: 'Ukrainian', hello: 'Вітаю. Так я звучу у ваших проєктах.' },
  { id: 'vi', name: 'Vietnamese', hello: 'Xin chào. Giọng của tôi trong dự án của bạn nghe như thế này.' },
] as const;
export type LanguageId = (typeof LANGUAGES)[number]['id'];
/** Moods to hear in the settings. Agents write directions of their own: what helps is how it is acted, not the name of a mood. */
export const MOODS = [
  { id: 'friendly', name: 'Friendly', act: 'Warm and relaxed, smiling, like telling a good friend about your day. Medium pitch, easy speed.', text: 'Hey, good to see you. I made us some tea, so sit down and tell me everything.' },
  { id: 'happy', name: 'Overjoyed', act: 'Overjoyed and laughing. Bright high pitch, fast, bursting with excitement, like someone who just won.', text: "Oh my god, we did it! We actually did it! I can't believe it, come here!" },
  { id: 'sad', name: 'Sad', act: 'Heartbroken and close to tears. Very slow, low and weak voice, long pauses, voice breaking at the end.', text: "He's gone... He's really gone. I never even got to say goodbye." },
  { id: 'angry', name: 'Angry', act: 'Furious, shouting at the top of the voice. Harsh, loud, every word hit hard.', text: 'No! Get out! Get out of my house, right now!' },
  { id: 'whisper', name: 'Whisper', act: 'Whispering very softly right at the ear, only breath, no voice, secretive.', text: "Shh... don't move. If we stay very quiet, he won't find us here." },
] as const;
export type MoodId = (typeof MOODS)[number]['id'];
/** Characters of one text. The model needs about as long as the speech is. */
export const MOST_SPOKEN = 800;

/** What runs on this computer after a download, each part on its own. */
export const MEDIA_PARTS = ['speech', 'moods', 'voices', 'music', 'effects', 'drawing', 'anime', 'video', 'depth', 'reels'] as const;
export type MediaPart = (typeof MEDIA_PARTS)[number];
export type PartView = { state: 'missing' | 'downloading' | 'checking' | 'ready'; done: number; total: number; error: string | null; /** Why this computer cannot do it, or nothing. */ blocked: string };
export const VIDEO_SHAPES = ['wide', 'tall', 'square'] as const;
export type VideoShape = (typeof VIDEO_SHAPES)[number];
export const MOST_VIDEO_SECONDS = 5;
export const MOST_MUSIC_SECONDS = 120;
export const MOST_EFFECT_SECONDS = 30;
/** The model behind each tool that can work on this computer. */
export const MODEL_OF: Record<string, MediaPart> = { speak: 'speech', speak_language: 'voices', make_music: 'music', make_effect: 'effects', make_picture: 'drawing', make_video: 'video', read_reel: 'reels' };
/** What a project gets with it, in the user's words. */
export const MEDIA_WORDS: Record<MediaPart, { thing: string; model: string }> = {
  speech: { thing: 'a voice', model: 'Kokoro 82M' },
  moods: { thing: 'a voice with moods', model: 'Qwen3-TTS 1.7B' },
  voices: { thing: 'a voice in another language', model: 'Supertonic 3' },
  music: { thing: 'music', model: 'Stable Audio 3 Small' },
  effects: { thing: 'sound effects', model: 'Stable Audio 3 Small SFX' },
  drawing: { thing: 'pictures', model: 'Z-Image-Turbo' },
  anime: { thing: 'pictures like an anime film', model: 'Anima Turbo' },
  depth: { thing: 'photos with depth', model: 'Depth Anything V2 Small' },
  video: { thing: 'a video', model: 'FastWan 2.2' },
  reels: { thing: 'public reels', model: 'yt-dlp' },
};
/** What an agent wants to do with it. */
export const wantsTo = (part: MediaPart) => (part === 'reels' ? 'read public reels' : `make ${MEDIA_WORDS[part].thing}`);
/** What the user accepts with a download, in one line. The whole text stands in the settings. */
export const LICENCE_NOTE: Partial<Record<MediaPart, string>> = {
  music: ' Powered by Stability AI. Downloading it accepts its licence, see Settings.',
  effects: ' Powered by Stability AI. Downloading it accepts its licence, see Settings.',
  voices: ' Downloading it accepts its licence, see Settings.',
  anime: ' Downloading it accepts its licence, see Settings.',
};
/** 155 MB, 6.7 GB. */
export const inBytes = (bytes: number) => (bytes >= 5e8 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`);
/** Tools whose work can take minutes, and the one that waits for it. */
export const SLOW_TOOLS = ['make_picture', 'make_video', 'make_music', 'make_effect', 'look_at_material', 'make_film', 'read_reel', 'read_post'];
export const WAIT_TOOL = 'wait_for_media';
/** For the user's own films, recordings and pictures. */
export const LOOK_TOOL = 'look_at_material', FILM_TOOL = 'make_film';
/** What an agent gets by itself in a folder with the user's material. All of it stays on this computer. */
export const MATERIAL_TOOLS = [LOOK_TOOL, FILM_TOOL, 'edit_media', 'make_sound', WAIT_TOOL];
/** They change nothing, so nobody is asked. */
export const QUIET_TOOLS = [WAIT_TOOL, LOOK_TOOL];
/** Waiting changes nothing, so nobody is asked about it in Work. */
export const onlyWaits = (server: string, tool: string) => server === `milo-${MEDIA}` && QUIET_TOOLS.includes(tool);

/** ElevenLabs: voices that are paid with the credits of the user's own account. Milo never chooses one by itself. */
export type ElevenVoice = { id: string; name: string };
export type ElevenView = { voices: ElevenVoice[]; /** The free plan there: no business use, and ElevenLabs has to be named. */ free: boolean; left: number; all: number; again: string | null };

export type MediaView = {
  services: { id: PictureService; connected: boolean }[];
  /** Agnes may make videos for projects that are not private. */
  films: boolean;
  /** Null: not connected. */
  eleven: ElevenView | null;
  /** Pictures that are left today at Cloudflare, as far as Milo counted. */
  left: number;
  /** When the free pictures start again. */
  again: string;
  parts: Record<MediaPart, PartView>;
  /** The graphics card, in words. Empty when there is none with memory of its own. */
  card: string;
  /** Free bytes where the downloads go, or null when Windows does not say. */
  free: number | null;
  /** What agents in Work wait for: may Milo download this? */
  asks: MediaPart[];
  /** FFmpeg on this computer, for cutting, mixing and other file types. */
  editor: { found: boolean; version: string };
};
export interface MediaOperations {
  'media.view': { input: undefined; output: MediaView };
  /** Checks the key with the service before it is kept, encrypted for this Windows user. */
  'media.connect': { input: { service: PictureService; key: string; account?: string }; output: MediaView };
  /** Agnes' key for videos, checked and kept encrypted. Null forgets it. */
  'media.video': { input: { key: string | null }; output: MediaView };
  /** The key of ElevenLabs, checked and kept encrypted. Null forgets it. */
  'media.eleven': { input: { key: string | null }; output: MediaView };
  'media.forget': { input: { service: PictureService }; output: MediaView };
  'media.page': { input: { page: PictureService | 'agnes' | 'elevenlabs' | 'ffmpeg' | 'music-licence' | 'voices-licence' | 'anime-licence' }; output: void };
  /** A model, only after the user's click. */
  'media.download': { input: { part: MediaPart; action: 'start' | 'cancel' }; output: MediaView };
  /** The user's word on what an agent in Work asked for. */
  'media.answer': { input: { part: MediaPart; yes: boolean }; output: MediaView };
  'media.remove': { input: { part: MediaPart }; output: MediaView };
  /** A sentence to hear, as a WAV file. With a language it comes from the model for other languages. */
  'media.listen': { input: { voice: VoiceId; language?: LanguageId }; output: Uint8Array };
  /** The voice with moods, in one of them. */
  'media.act': { input: { who: 'man' | 'woman'; mood: MoodId }; output: Uint8Array };
}
