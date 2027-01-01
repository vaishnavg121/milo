import { z } from 'zod';
import { VOICES } from '../../shared/media';
import { VIDEO_ACTORS, VIDEO_TUNES, VIDEO_TURNS, type Video, type VideoMix, type VideoScene, type VideoTweak } from '../../shared/videos';
import { PALETTES, type Palette } from './layouts';

/**
 * One thing in a finished video is different from now on, and all the rest stays: “the music quieter”, “scene 3 darker”,
 * “a bit faster”, “in 3D”. Clear words Milo understands by himself. For others he asks a model, which only names what is meant:
 * by how much, and what is allowed, is decided here.
 */
export const LETTERS = ['Fredoka', 'Nunito', 'Quicksand', 'Inter', 'Source Serif 4', 'Lora'] as const;
const WAYS = ['much less', 'less', 'more', 'much more', 'normal'] as const;
type Way = (typeof WAYS)[number];
const ONOFF = ['on', 'off'] as const;
const VOLUMES = [...WAYS, ...ONOFF];
export const CHANGES = {
  'music volume': VOLUMES, 'voice volume': [...WAYS], 'effects volume': VOLUMES,
  music: Object.keys(VIDEO_TUNES), voice: [...VOICES.map((v) => v.id), ...Object.keys(VIDEO_ACTORS), 'none'],
  speed: [...WAYS], captions: [...ONOFF], 'caption size': [...WAYS], cut: Object.keys(VIDEO_TURNS),
  style: ['flat', '3d', 'anime', 'drawn anime'], colours: Object.keys(PALETTES), letters: [...LETTERS],
  light: [...WAYS], warmth: [...WAYS], camera: [...WAYS], movement: [...WAYS],
} as const satisfies Record<string, readonly string[]>;
export type What = keyof typeof CHANGES;
/** Without a scene it is meant for the whole video. */
export type Change = { what: What | 'content'; to: string; scene?: number };
/** These may be meant for one scene alone. The others are always the whole video's. */
const OF_SCENE: (What | 'content')[] = ['light', 'warmth', 'camera', 'movement', 'content'];

export const tweakSchema = z.object({
  changes: z.array(z.object({
    what: z.string().trim().toLowerCase().max(40), to: z.union([z.string(), z.number(), z.boolean()]).transform((t) => String(t).trim()),
    scene: z.coerce.number().int().nullish().catch(null).transform((n) => n || undefined),
  })).min(1).max(12),
});
/** What is wrong with an answer, or nothing. */
export const wrongTweak = (changes: { what: string; to: string; scene?: number }[], scenes: number): string => {
  for (const c of changes) {
    if (c.scene !== undefined && (c.scene < 1 || c.scene > scenes)) return `there is no scene ${c.scene}. The scenes are 1 to ${scenes}.`;
    if (c.what === 'content') continue;
    const known = (CHANGES as Record<string, readonly string[]>)[c.what];
    if (!known) return `“${c.what}” is no “what”. Use one of the list, or “content”.`;
    if (!known.some((k) => k.toLowerCase() === c.to.toLowerCase())) return `“${c.what}” cannot become “${c.to}”. It takes: ${known.join(', ')}.`;
  }
  return '';
};
export const asChanges = (changes: { what: string; to: string; scene?: number }[]): Change[] => changes.map((c) => ({
  what: c.what as Change['what'],
  to: c.what === 'content' ? c.to : (CHANGES as Record<string, readonly string[]>)[c.what].find((k) => k.toLowerCase() === c.to.toLowerCase())!,
  ...(c.scene && OF_SCENE.includes(c.what as What) ? { scene: c.scene } : {}),
}));
const NAMED: Partial<Record<What | 'content', RegExp>> = {
  music: /\b(music|song|tune|soundtrack)\b/i, voice: /\b(voices?|speakers?|narrat\w+|accent|speaks?|spoken|read by)\b/i, captions: /\b(captions?|subtitles?)\b/i, 'caption size': /\b(captions?|subtitles?)\b/i,
  speed: /\b(speed|pace|faster|slower|quick\w*|slow\w*)\b/i, cut: /\b(cuts?|transitions?|turns?|slides?|wipes?|fades?)\b/i, style: /\b(styles?|flat|[23]d|anime|drawn)\b/i, letters: /\b(letters?|fonts?|typeface|writing)\b/i,
  'music volume': /\b(music|song|tune|soundtrack|sound|loud\w*|quiet\w*)\b/i, 'voice volume': /\b(voices?|speaker|sound|loud\w*|quiet\w*)\b/i, 'effects volume': /\b(effects?|sounds?|noises?|loud\w*|quiet\w*)\b/i,
};
/** With one scene chosen, a setting of the whole video counts only when the person named it. What else was read into the wish is a wish for that scene. */
export const meantHere = (changes: Change[], wish: string, scene: number): Change[] => {
  const kept = changes.filter((c) => !NAMED[c.what] || NAMED[c.what]!.test(wish));
  return kept.length === changes.length || kept.some((c) => c.what === 'content') ? kept : [...kept, { what: 'content', to: wish, scene }];
};
export const tweakRequest = (v: Video, wish: string, scene?: VideoScene) => `A short video is finished, and the person wants something in it to be different. Say which parts they mean. You change nothing yourself. Do not run anything and do not write any file.

The video: ${v.name}. Its scenes:
${v.scenes.map((s, i) => `${i + 1}. ${s.title}: ${s.show.slice(0, 160)}`).join('\n')}
Now: music ${v.music}, voice ${v.voice}, ${v.style === 'solid' ? '3D' : v.style === 'anime' ? 'anime' : v.style === 'drawn' ? 'drawn anime' : 'flat'} pictures, ${v.captions ? 'with' : 'without'} captions.

The person says${scene ? ` about scene ${v.scenes.indexOf(scene) + 1}` : ''}:
"""
${wish}
"""

What can be different, and what it can become:
${Object.entries(CHANGES).map(([k, t]) => `- "${k}": ${t.join(', ')}`).join('\n')}
- "content": anything else, such as other words, other things in the picture, a new scene or one less. Then "to" repeats the person's wish for it in full.

"scene" is a number from 1 to ${v.scenes.length} for light, warmth, camera, movement and content when they mean one scene, and null otherwise. "warmth" more is warmer colours, less is cooler ones. "speed" is how fast it is spoken and shown. "movement" is how much the things move. Name only what the person asked for.

Answer with one JSON object and nothing else:
{ "changes": [{ "what": "music volume", "to": "less", "scene": null }] }`;

// ---------- words that need no model ----------

const NUMBERS: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const SUBJECTS: [RegExp, What][] = [
  [/^(?:background )?(?:music|song|tune|soundtrack)$/, 'music volume'], [/^(?:voice|speaker|narrator|narration)$/, 'voice volume'], [/^(?:sound )?effects$|^small sounds$|^sounds$/, 'effects volume'],
  [/^captions?$|^subtitles?$/, 'captions'], [/^camera$/, 'camera'], [/^movements?$|^motion$|^animations?$/, 'movement'], [/^light(?:ing)?$|^brightness$/, 'light'], [/^speed$|^pace$/, 'speed'],
];
const less: [RegExp, What | null, Way][] = [
  [/^(?:quieter|softer|lower|down|less loud)$/, null, 'less'], [/^(?:louder|higher|up)$/, null, 'more'],
  [/^(?:faster|quicker)$/, 'speed', 'more'], [/^slower$/, 'speed', 'less'], [/^(?:brighter|lighter)$/, 'light', 'more'], [/^darker$/, 'light', 'less'],
  [/^warmer$/, 'warmth', 'more'], [/^(?:cooler|colder)$/, 'warmth', 'less'], [/^(?:bigger|larger)$/, null, 'more'], [/^smaller$/, null, 'less'], [/^more$/, null, 'more'], [/^less$/, null, 'less'], [/^calmer$/, 'movement', 'less'], [/^livelier$/, 'movement', 'more'],
];
const FILL = /\b(?:please|can you|could you|just|make|turn|set|put|change|the|its?|this|that|be|is|should|whole|entire|video|film|a (?:little |tiny )?bit|a little|slightly|bit|now|with|of|for|to|in|i want|i would like|get|play|have|also)\b/g;
/** The wish as changes, or null when any word of it is not certain. */
export function plainly(wish: string, scenes: number, here?: number): Change[] | null {
  const parts = wish.toLowerCase().replace(/[’']/g, '').replace(/[.!?]+\s*$/, '').split(/\s*(?:,|;|\.|\band then\b|\band\b|\bbut\b)\s*/).filter(Boolean);
  const found: Change[] = [];
  let subject: What | null = null;
  for (const part of parts) {
    let t = ` ${part} `;
    let scene = here;
    const named = /\b(?:scene (\d+|one|two|three|four|five|six|seven|eight|first|last)|(first|second|third|fourth|fifth|sixth|seventh|eighth|last) scene)\b/.exec(t);
    if (named) {
      const w = named[1] || named[2];
      scene = w === 'last' ? scenes : Number(w) || NUMBERS[w];
      if (!scene || scene > scenes) return null;
      t = t.replace(named[0], ' ');
    }
    const much = /\b(?:much|a lot|far|way)\b/.test(t);
    t = t.replace(/\b(?:much|a lot|far|way)\b/g, ' ').replace(FILL, ' ').replace(/\s+/g, ' ').trim();
    // A mere “please”.
    if (!t && !named) continue;
    const own = /^(3d|flat|2d|anime|drawn anime|2d anime|anime in 2d)$/.exec(t);
    if (own) {
      if (scene) return null;
      found.push({ what: 'style', to: own[1] === '2d' ? 'flat' : /2d|drawn/.test(own[1]) ? 'drawn anime' : own[1] });
      continue;
    }
    const gone = /^(?:no|without|remove|(.+) (?:off|away)|off|mute) ?(.*)$/.exec(t);
    const about = gone && SUBJECTS.find(([r]) => r.test((gone[1] || gone[2]).trim()))?.[1];
    if (about) {
      if (!['music volume', 'effects volume', 'captions'].includes(about)) return null;
      found.push({ what: about, to: 'off' });
      continue;
    }
    const tune = /^(calm|bright|steady|warm) (?:music|tune)$|^(?:music|tune) (calm|bright|steady|warm)$/.exec(t);
    if (tune) {
      found.push({ what: 'music', to: tune[1] || tune[2] });
      continue;
    }
    const words = t.split(' ');
    const dir = less.find(([r]) => r.test(words.at(-1) || '')) ? { row: less.find(([r]) => r.test(words.at(-1)!))!, rest: words.slice(0, -1).join(' ') } : less.find(([r]) => r.test(words[0] || '')) ? { row: less.find(([r]) => r.test(words[0]))!, rest: words.slice(1).join(' ') } : null;
    if (!dir) return null;
    const said = dir.rest ? SUBJECTS.find(([r]) => r.test(dir.rest))?.[1] : null;
    if (dir.rest && !said) return null;
    // “The music quieter and slower”: nobody can say what the second word is about.
    const [, own2, way] = dir.row;
    let what = own2 === 'speed' && said === 'voice volume' ? own2 : said || own2 || subject;
    if (!what || (own2 && said && what !== own2 && !(own2 === 'movement' && said === 'camera'))) return null;
    if ((!own2 && !said && !subject) || (own2 && !said && subject && subject !== own2)) return null;
    const size = /^(?:bigger|larger|smaller)$/.test(words.at(-1)!) || /^(?:bigger|larger|smaller)$/.test(words[0]);
    if (what === 'captions') what = size ? 'caption size' : what;
    if (size !== (what === 'caption size')) return null;
    if (what === 'captions') return null;
    if (/^(?:quieter|softer|louder|less loud)$/.test(words.at(-1)!) && !/volume/.test(what)) return null;
    if (scene && !OF_SCENE.includes(what)) return null;
    subject = said || null;
    found.push({ what, to: much ? `much ${way}` : way, ...(scene ? { scene } : {}) });
  }
  return found.length ? found : null;
}

// ---------- what comes of it ----------

const between = (x: number, a: number, b: number) => Math.round(Math.min(b, Math.max(a, x)) * 1000) / 1000;
const times = (was: number, way: string, step: number, a: number, b: number) => way === 'normal' ? 1 : between(was * { 'much less': 1 / step ** 2.2, less: 1 / step, more: step, 'much more': step ** 2.2 }[way]!, a, b);
const loud = (was: number, way: string) => way === 'normal' || way === 'on' ? 0 : between(was + { 'much less': -11, less: -5, more: 4, 'much more': 8 }[way]!, -24, 10);
const share = (was: number, way: string) => way === 'normal' ? 0 : between(was + { 'much less': -0.75, less: -0.35, more: 0.35, 'much more': 0.75 }[way]!, -1, 1);
export const MIX: Required<VideoMix> = { voice: 0, music: 0, effects: 0, speed: 1, words: 1 };
export const PLAIN: Required<VideoTweak> = { light: 1, warmth: 0, camera: 1, move: 1 };
/** A scene's own changes on top of the whole video's. */
export const tweakOf = (v: Pick<Video, 'tweak'>, s: Pick<VideoScene, 'tweak'>): Required<VideoTweak> => {
  const a = { ...PLAIN, ...v.tweak }, b = { ...PLAIN, ...s.tweak };
  return { light: between(a.light * b.light, 0.55, 1.6), warmth: between(a.warmth + b.warmth, -1, 1), camera: between(a.camera * b.camera, 0, 2.4), move: between(a.move * b.move, 0, 2.2) };
};
const SAID: Record<string, [string, string]> = {
  'music volume': ['The music is quieter', 'The music is louder'], 'voice volume': ['The voice is quieter', 'The voice is louder'], 'effects volume': ['The small sounds are quieter', 'The small sounds are louder'],
  speed: ['It is slower', 'It is faster'], 'caption size': ['The captions are smaller', 'The captions are larger'], light: ['is darker', 'is brighter'], warmth: ['has cooler colours', 'has warmer colours'], camera: ['has a calmer camera', 'has a livelier camera'], movement: ['moves less', 'moves more'],
};
/** What has to be made anew: `sound` only the mix, `film` also the pictures, `pages` also the drawn scenes. */
export type Reach = { sound: boolean; film: boolean; pages: boolean };
/** Puts everything but the content into the video, and says in plain words what is different. Colours and letters come back, for look.css. */
export function applied(v: Pick<Video, 'mix' | 'tweak' | 'scenes' | 'music' | 'voice' | 'sounds' | 'captions' | 'turn' | 'style'>, changes: Change[]): { said: string[]; reach: Reach; palette?: Palette; font?: string } {
  const said: string[] = [];
  const reach: Reach = { sound: false, film: false, pages: false };
  let palette: Palette | undefined, font: string | undefined;
  for (const { what, to, scene } of changes) {
    if (what === 'content') continue;
    const mix = (v.mix ??= {});
    const down = /less/.test(to);
    const same = (a: number | undefined, b: number, text: string) => said.push(a === b ? `${text.split(/ (?:is|are|has|have) /)[0]} cannot change any further in that direction` : text);
    if (what === 'music volume') {
      reach.sound = true;
      if (to === 'off') v.music = 'none', said.push('There is no music');
      else {
        if (v.music === 'none') v.music = 'steady';
        const was = mix.music ?? 0;
        same(was, (mix.music = loud(was, to)), to === 'normal' || to === 'on' ? 'The music is as loud as usual' : SAID[what][down ? 0 : 1]);
      }
    } else if (what === 'voice volume') {
      reach.sound = true;
      const was = mix.voice ?? 0;
      same(was, (mix.voice = loud(was, to)), to === 'normal' ? 'The voice is as loud as usual' : SAID[what][down ? 0 : 1]);
    } else if (what === 'effects volume') {
      reach.sound = true;
      if (to === 'off') v.sounds = false, said.push('There are no small sounds');
      else {
        v.sounds = true;
        const was = mix.effects ?? 0;
        same(was, (mix.effects = loud(was, to)), to === 'normal' || to === 'on' ? 'The small sounds are there' : SAID[what][down ? 0 : 1]);
      }
    } else if (what === 'music') v.music = to as Video['music'], reach.sound = true, said.push(to === 'none' ? 'There is no music' : `The music is ${VIDEO_TUNES[to as keyof typeof VIDEO_TUNES].toLowerCase()}`);
    else if (what === 'voice') v.voice = to as Video['voice'], reach.pages = reach.film = reach.sound = true, said.push(to === 'none' ? 'Nobody speaks' : 'Another voice speaks');
    else if (what === 'speed') {
      reach.pages = reach.film = reach.sound = true;
      const was = mix.speed ?? 1;
      same(was, (mix.speed = times(was, to, 1.12, 0.7, 1.4)), to === 'normal' ? 'It has its usual speed' : SAID[what][down ? 0 : 1]);
    } else if (what === 'captions') v.captions = to === 'on', reach.film = true, said.push(v.captions ? 'There are captions' : 'There are no captions');
    else if (what === 'caption size') {
      reach.film = true;
      v.captions = true;
      const was = mix.words ?? 1;
      same(was, (mix.words = times(was, to, 1.15, 0.75, 1.35)), to === 'normal' ? 'The captions have their usual size' : SAID[what][down ? 0 : 1]);
    } else if (what === 'cut') v.turn = to as Video['turn'], reach.film = true, said.push(`Between scenes: ${VIDEO_TURNS[to as keyof typeof VIDEO_TURNS].toLowerCase()}`);
    else if (what === 'style') v.style = to === '3d' ? 'solid' : to === 'anime' ? 'anime' : to === 'drawn anime' ? 'drawn' : 'flat', reach.pages = reach.film = true, said.push(to === '3d' ? 'It is in 3D' : to === 'anime' ? 'It is in the style of anime' : to === 'drawn anime' ? 'It is drawn like an anime series' : 'The pictures are flat');
    else if (what === 'colours') palette = to as Palette, reach.pages = reach.film = true, said.push('The colours are different');
    else if (what === 'letters') font = to, reach.pages = reach.film = true, said.push(`The letters are ${to}`);
    else {
      const one = scene ? v.scenes[scene - 1] : v;
      const t = (one.tweak ??= {});
      const who = scene ? `Scene ${scene}` : 'The video';
      const key = what === 'movement' ? 'move' : what;
      const was = t[key] ?? PLAIN[key];
      const now = key === 'warmth' ? share(was, to) : key === 'light' ? times(was, to, 1.18, 0.55, 1.6) : times(was, to, 1.5, 0.1, 2.4);
      t[key] = now;
      reach.pages = reach.film = true;
      said.push(was === now ? `${who} cannot change any further in that direction` : `${who} ${to === 'normal' ? `has its usual ${what}` : SAID[what][down ? 0 : 1]}`);
    }
  }
  return { said, reach, palette, font };
}
