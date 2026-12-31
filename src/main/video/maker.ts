import { z } from 'zod';
import { VIDEO_CUES, VIDEO_LIMITS, VIDEO_TUNES, sceneWordsSchema, type Video, type VideoScene } from '../../shared/videos';
import { SIZE } from './shape';
import type { Said } from './words';

/** What the models are asked while a video is made. Milo speaks, films and joins it himself. */
const line = (max: number) => z.string().trim().min(1).max(max);
const text = (max: number) => z.string().trim().max(max).nullish().catch(null).transform((t) => t || '');
const tune = z.enum(Object.keys(VIDEO_TUNES) as [keyof typeof VIDEO_TUNES, ...(keyof typeof VIDEO_TUNES)[]]);

export const scriptSchema = z.object({
  message: text(1500),
  name: line(60),
  look: line(1500),
  music: tune.catch('steady'),
  description: text(1500),
  scenes: z.array(sceneWordsSchema).min(1).max(VIDEO_LIMITS.scenes),
});
export const changeSchema = z.object({
  message: text(1500),
  look: text(1500),
  music: tune.nullish().catch(null),
  description: text(1500),
  scenes: z.array(sceneWordsSchema.extend({ id: z.string().max(60).nullish().catch(null) })).min(1).max(VIDEO_LIMITS.scenes),
});
export const drawnSchema = z.object({
  look: z.string().max(20_000).nullish().catch(null),
  html: z.string().min(80, 'The page is missing.').max(120_000),
  sounds: z.array(z.object({ cue: z.enum(VIDEO_CUES), at: z.number().min(0) }).nullable().catch(null)).nullish().catch(null).transform((s) => (s || []).filter((x) => x !== null).slice(0, 24)),
});

/** Words that a calm voice says in one second. */
export const PACE = 2.35;
export const wordsIn = (t: string) => t.split(/\s+/).filter(Boolean).length;
export const wrongScript = (scenes: { say: string }[], length: number) => {
  const words = scenes.reduce((n, s) => n + wordsIn(s.say), 0);
  const most = Math.round(length * PACE * 1.25);
  if (words > most) return `the words to speak are too long: ${words} words, but ${length} seconds hold about ${Math.round(length * PACE)}. Shorten them.`;
  if (words < length * PACE * 0.5) return `the words to speak are too few: ${words} words, but ${length} seconds hold about ${Math.round(length * PACE)}.`;
  return '';
};

const about = (v: Video) => `The video: ${v.shape === 'tall' ? 'upright (1080 x 1920), watched on a phone' : 'wide (1920 x 1080)'}, about ${v.length} seconds.
The person’s idea, in their own words:
"""
${v.idea}
"""${v.pictures.length ? `\nTheir own pictures, which scenes can show: ${v.pictures.map((p) => `pictures/${p.file} (${p.width} x ${p.height})`).join(', ')}.` : ''}`;
const HONEST = 'Use only facts that the person gave or that you are sure of. Never make up numbers, quotes, customers, reviews or results. When an example is needed, let it be seen that it is an example.';
const VOICE = 'The words are spoken by a computer voice and stand as captions: short plain sentences, as somebody talks to a friend. Write numbers as figures with their sign or unit (€199,000, 6%, 22), because that reads faster and the voice says them rightly. No emojis, no “In this video”, no “Did you know”, no sales talk. The first sentence has to make somebody stop scrolling, by saying something true and concrete.';

export const scriptRequest = (v: Video) => `You write the script of a short video that Milo then draws, speaks and films. Everything in it is drawn: moving letters, shapes, simple drawings, charts, and pictures that the person gave. There are no actors and no filmed clips.

${about(v)}

Write ${v.length <= 30 ? '3 to 5' : v.length <= 60 ? '5 to 7' : '7 to 10'} scenes. Together their words are about ${Math.round(v.length * PACE)} words, and never more than ${Math.round(v.length * PACE * 1.2)}. One thought for each scene, and each scene shows something else than the one before.

${VOICE}
${HONEST}

Answer with one JSON object and nothing else:
{
  "message": "one or two plain sentences to the person: what the video does, and anything you had to assume",
  "name": "a short name for the video",
  "look": "the look of all scenes, decided for this subject: background colour, two or three more colours as hex, letters (one or two of Inter, Nunito, Fredoka, Quicksand, Source Serif 4, Lora, Caveat, JetBrains Mono), kind of shapes, and how things move. Plain colours, one clear idea.",
  "music": "bright, steady, calm, warm or none",
  "description": "a title and two or three sentences for the place where it is uploaded",
  "scenes": [{ "title": "two to four words", "say": "what the voice says, word for word", "act": "how a voice actor speaks it, in English: pitch, speed, breath, pauses, loudness, such as “Warm and low, unhurried, a small smile, a pause before the last word”", "show": "what is seen and how it moves while this is said, concrete enough that somebody can draw it without knowing the rest. Few words on the screen: the captions already show what is said." }]
}`;

export const changeRequest = (v: Video, wish: string, scene?: VideoScene) => `You change the script of a short video as the person asks.

${about(v)}
Its look: ${v.look}
Music: ${v.music}. Description: ${v.description}
The scenes now:
${JSON.stringify(v.scenes.map(({ id, title, say, act, show }) => ({ id, title, say, act, show })), null, 1)}

The person says${scene ? ` about the scene “${scene.title}” (${scene.id})` : ''}:
"""
${wish}
"""
${scene ? 'Change only this scene. Leave every other one exactly as it is.' : 'Change only what this needs, and leave the rest exactly as it is, word for word.'} When only the drawing should be different, change “show” so that it says what is seen from now on. Give a new “look” only when the colours, letters or mood of the whole video should be different.
${VOICE}
${HONEST}

Answer with one JSON object and nothing else. List every scene that should be in the video, in its order; keep the id of each scene that stays, and leave the id out for a new one:
{ "message": "one plain sentence: what is different now", "look": "" , "music": null, "description": "", "scenes": [{ "id": "…", "title": "…", "say": "…", "act": "how a voice actor speaks it", "show": "…" }] }`;

const FONTS = 'Inter, Nunito, Fredoka, Quicksand, Source Serif 4, Lora, Caveat and JetBrains Mono';
export const drawRequest = (v: Video, scene: VideoScene, said: Said[], look: string | null, sample: string | null, now: string | null, problems: string[]) => {
  const { width, height } = SIZE[v.shape];
  const seconds = scene.seconds!;
  const tall = v.shape === 'tall';
  const i = v.scenes.indexOf(scene);
  return `You draw one scene of a short video as an HTML page of ${width} x ${height} pixels. Milo sets the page’s time for each picture and films it. Do not run anything and do not write any file: the page is your answer.

The video is about: ${v.idea.slice(0, 1500)}
Its look: ${v.look}
This is scene ${i + 1} of ${v.scenes.length}, “${scene.title}”. It is ${seconds.toFixed(2)} seconds long.
What is seen: ${scene.show}
${said.length ? `What the voice says, with the second at which each word begins:\n${said.map((w) => `${w.from.toFixed(2)} ${w.text}`).join(' | ')}\nLet each thing appear when it is spoken of, or a moment before.` : 'Nobody speaks in this scene.'}
${scene.wish ? `The person asked for this change: ${scene.wish}\n` : ''}
How the page works:
- It loads base.css (letters, page size) and look.css (the colours and parts that all scenes share). ${look === null ? 'You write look.css too, because this is the first scene: CSS variables for the colours on :root, --caption-key for the colour of the spoken word in the captions, the background and the font-family of body, and a few classes that the later scenes will use as well.' : 'Use what is in look.css, so that all scenes belong together.'}
- Movement comes from CSS animations (always with “both” as fill mode), or from window.draw = (seconds) => { … }, which Milo calls for every picture and which must give the same picture for the same second. No setTimeout, no setInterval, no transitions, no video, no sound.
- Nothing from the internet. Fonts that are there: ${FONTS}.${v.pictures.length ? ` The person’s pictures: ${v.pictures.map((p) => `pictures/${p.file} (${p.width} x ${p.height})`).join(', ')}.` : ''} Draw everything else with HTML, CSS, SVG or canvas.

How it has to look:
- Milo writes the captions over your picture by itself. Never draw what the voice says as running captions, not on a canvas either, even when the words of the scene speak of captions.
- ${tall ? 'What matters stands between 140 and 1080 pixels from the top and 90 pixels from both sides. The captions stand from 1130 to 1260: no words and nothing important there. Below 1260 no words, because the apps put their buttons there. But do not leave it bare: the scene goes on down to the edge, with the ground, a table, a landscape, or the large lower part of the drawing.' : 'What matters stands between 80 and 890 pixels from the top and 110 pixels from both sides. The captions stand from 910 to 1030: no words and nothing important there.'}
- It is seen small and for a short time. Few words, and large: headlines from ${tall ? 100 : 90} pixels, everything else from ${tall ? 40 : 34}. Strong contrast between letters and what is behind them.
- Think of a place, not of a slide: things stand on something and belong together, and the drawing uses the whole width.
- Fill the picture with one clear drawing, chart or arrangement, not with rows of small cards. No emojis, no gradients, no glow, no made-up logos.
- The first picture already shows something. Things arrive one after the other with a soft end (cubic-bezier(.2,.9,.3,1)), about half a second each. Something always moves a little, and the last second rests so that it can be read. Nothing moves out before the end.
- A number that is shown is one from the script. Nothing is made up.
- Sounds, when they help: at most one for each thing that arrives, from ${VIDEO_CUES.join(', ')}, with its second.
${look === null ? '' : `\nlook.css:\n\`\`\`css\n${look.slice(0, 9000)}\n\`\`\`\n`}${sample ? `\nAn earlier scene of this video, for its manner only:\n\`\`\`html\n${sample.slice(0, 7000)}\n\`\`\`\n` : ''}${now ? `\nThis scene as it is now. Keep what is good in it:\n\`\`\`html\n${now.slice(0, 40_000)}\n\`\`\`\n` : ''}${problems.length ? `\nMilo measured this in the filmed page. Repair all of it:\n${problems.map((p) => `- ${p}`).join('\n')}\n` : ''}
Answer with one JSON object and nothing else:
{ ${look === null ? '"look": "the whole of look.css", ' : ''}"html": "<!doctype html><html lang=\\"en\\"><head><meta charset=\\"utf-8\\"><link rel=\\"stylesheet\\" href=\\"base.css\\"><link rel=\\"stylesheet\\" href=\\"look.css\\"><style>…</style></head><body>…</body></html>", "sounds": [{ "cue": "pop", "at": 0.8 }] }`;
};

export const VIDEO_FONTS: [string, string][] = [['Inter', 'inter'], ['Nunito', 'nunito'], ['Fredoka', 'fredoka'], ['Quicksand', 'quicksand'], ['Source Serif 4', 'source-serif-4'], ['Lora', 'lora'], ['Caveat', 'caveat'], ['JetBrains Mono', 'jetbrains-mono']];
export const baseCss = (shape: Video['shape']) => `${VIDEO_FONTS.map(([name, id]) => `@font-face{font-family:'${name}';src:url('fonts/${id}.woff2') format('woff2');font-weight:100 900}`).join('\n')}
*{box-sizing:border-box}
html,body{margin:0;width:${SIZE[shape].width}px;height:${SIZE[shape].height}px;overflow:hidden}
body{position:relative;font-family:Inter,sans-serif;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
`;
