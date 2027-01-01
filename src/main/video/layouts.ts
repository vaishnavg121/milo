import { z } from 'zod';
import type { VideoCue, VideoTweak } from '../../shared/videos';
import { SIZE, type Shape } from './shape';
import { photoBody, WAYS, type Photo } from './photo';
import type { SolidScene, SolidThing } from './solid';
import { SHOTS_LAYOUT, kindOfShots, plan, shotsLayout, type InkScene } from './ink';
import type { Said } from './words';

/**
 * Arrangements that Milo draws by itself. A free model chooses one and fills it in: which things, which words, which
 * number, and at which spoken word each arrives. It cannot put anything in a wrong place, and its answer is short.
 */
export const PALETTES = {
  ice: { about: 'cold, water, clear air', sky: '#d6edf9', back: '#b0d8ee', ground: '#eaf6fc', water: '#4ba5dc', deep: '#2379b5', main: '#1c6ca6', accent: '#ff8a3d', ink: '#0f3049', paper: '#ffffff' },
  meadow: { about: 'nature, health, growing', sky: '#cdeaf0', back: '#9ad1a0', ground: '#5cab6a', water: '#4aa8c9', deep: '#2a7898', main: '#2a7547', accent: '#ffb52e', ink: '#143525', paper: '#fdfff7' },
  sunset: { about: 'warm feelings, stories, evening', sky: '#ffdcbd', back: '#f3a682', ground: '#b9566d', water: '#6483bd', deep: '#3d5a91', main: '#a8445d', accent: '#ffcf40', ink: '#451f39', paper: '#fff8ef' },
  night: { about: 'space, sleep, technology, serious', sky: '#1b2547', back: '#2b3a6c', ground: '#3d4f8a', water: '#2f6fb0', deep: '#1c4678', main: '#7fb2ff', accent: '#ffd166', ink: '#f4f6ff', paper: '#0e1531' },
  clay: { about: 'food, home, history, money', sky: '#f5e4cd', back: '#e8c79f', ground: '#c98d5d', water: '#6ba3a8', deep: '#3a767d', main: '#a94c29', accent: '#2a7a82', ink: '#3b2415', paper: '#fffaf2' },
  mint: { about: 'fresh, friendly, products, learning', sky: '#d3f1e2', back: '#a2dcc3', ground: '#50b28e', water: '#58b7cf', deep: '#2f86a0', main: '#12694c', accent: '#ff7a59', ink: '#0d382c', paper: '#ffffff' },
} as const;
export type Palette = keyof typeof PALETTES;
const COLOURS = ['sky', 'back', 'ground', 'water', 'deep', 'main', 'accent', 'ink', 'paper'] as const;
/** The same places for colours, filled from a look that was learned. */
export type Colours = Record<(typeof COLOURS)[number], string>;
const FONTS = ['Fredoka', 'Nunito', 'Quicksand', 'Inter', 'Source Serif 4', 'Lora'] as const;

const word = (max: number) => z.string().trim().max(max).nullish().catch(null).transform((t) => t || '');
/** A word that the voice says: then it arrives. */
const on = word(40);
const pick = <T extends string>(list: readonly [T, ...T[]], other: T) => z.enum(list).nullish().catch(null).transform((x) => x ?? other);
const num = z.preprocess((x) => (typeof x === 'string' ? Number(x.replace(/[^\d.-]/g, '') || NaN) : x), z.number().finite());
const thing = z.object({ thing: word(60), label: word(28), on });

const item = z.object({
  thing: z.string().trim().min(1).max(60), label: word(28), on,
  where: pick(['sky', 'top', 'below', 'ground'], 'top'),
  size: pick(['small', 'medium', 'large'], 'medium'),
  move: pick(['still', 'bob', 'rise', 'sink', 'fall', 'cross'], 'still'),
  count: num.nullish().catch(null).transform((n) => Math.max(1, Math.min(4, Math.round(n || 1)))),
});
const title = word(48);
/** The people of Milo's videos in the style of anime (resources/people). */
export const PEOPLE = { shino: 'a young woman with long black hair, vest and bow: for most videos, science, study, daily life', fumiriya: 'a young man with brown hair, vest and tie: for most videos, technology, business, sport', vivi: 'a cook with brown hair and an apron: food, home, nature', victoria: 'a lady with long blond and pink hair, a pale dress: stories, art, history', vita: 'a fighter from a far future, short white hair, a tight blue suit: only for made-up stories of the future and games, never for lessons' } as const;
export type Who = keyof typeof PEOPLE;
const WHO = Object.keys(PEOPLE) as [Who, ...Who[]];
const ACTS = ['tell', 'wave', 'point', 'cheer', 'think', 'open', 'heart', 'one', 'rest'] as const;
const MOODS = ['happy', 'calm', 'plain', 'surprised', 'sad', 'angry'] as const;
/** One of two things side by side, and up to two short words about it. */
const side = thing.extend({ facts: z.array(z.object({ text: word(24), on })).nullish().catch(null).transform((f) => (f || []).filter((x) => x.text).slice(0, 2)) });
const layout = z.discriminatedUnion('layout', [
  z.object({ layout: z.literal('place'), title, place: pick(['water', 'ice', 'land', 'room'], 'land'), items: z.array(item).min(1).transform((i) => i.slice(0, 5)) }),
  z.object({ layout: z.literal('balance'), title, left: thing, right: thing, heavier: pick(['left', 'right', 'same'], 'same') }),
  z.object({ layout: z.literal('dots'), title, left: thing.extend({ count: num }), right: thing.extend({ count: num }) }),
  z.object({ layout: z.literal('change'), title, thing: word(60), before: word(28), after: word(28), percent: num.refine((n) => n !== 0 && n >= -95 && n <= 300), on }),
  z.object({ layout: z.literal('number'), title, sign: word(4), number: num, unit: word(10), words: word(60), thing: word(60), on }),
  z.object({ layout: z.literal('bars'), title, unit: word(10), bars: z.array(z.object({ label: z.string().trim().min(1).max(22), value: num.refine((n) => n >= 0), on })).min(2).transform((b) => b.slice(0, 5)) }),
  z.object({ layout: z.literal('steps'), title, steps: z.array(thing).min(2).transform((s) => s.slice(0, 4)) }),
  z.object({ layout: z.literal('versus'), title, left: side, right: side }),
  z.object({ layout: z.literal('cycle'), title, steps: z.array(thing).min(3).transform((s) => s.slice(0, 4)) }),
  z.object({
    layout: z.literal('people'), title, place: pick(['land', 'studio'], 'studio'), thing: word(60), label: word(28), on,
    people: z.array(z.object({ who: pick(WHO, 'shino'), act: pick(ACTS, 'tell'), face: pick(MOODS, 'happy'), on })).min(1).transform((p) => p.slice(0, 2)),
  }),
  shotsLayout,
  z.object({ layout: z.literal('photo'), title, picture: z.string().trim().min(1).max(200), move: pick(WAYS, 'in') }),
  z.object({ layout: z.literal('clip'), title, prompt: z.string().trim().min(12).max(900) }),
  z.object({ layout: z.literal('words'), words: z.string().trim().min(2).max(60), mark: word(30), thing: word(60), on }),
]);
export const layoutSchema = z.object({
  palette: z.enum(Object.keys(PALETTES) as [Palette, ...Palette[]]).nullish().catch(null),
  font: z.enum(FONTS).nullish().catch(null),
  scene: layout,
});
export type Layout = z.infer<typeof layout>;

export const LAYOUTS = `- place: a real place with things in it, for what happens or where something is. "place" is water (sky, a lake, its bottom), ice (the same with a lid of ice on the lake), land (hills and a meadow or ground) or room (a wall, a window, a table).
  { "layout": "place", "title": "", "place": "ice", "items": [{ "thing": "fish", "label": "", "where": "below", "size": "large", "move": "cross", "count": 3, "on": "swim" }] }
  "where": sky (in the air), top (floats on the water, stands on the ice, the ground or the table), below (under water; only in water and ice). "move": still, bob, rise (comes up from below), sink (goes down from the surface), fall (drops from above), cross (moves slowly sideways). "count": 1 to 4 of the same. At most three kinds of things.
- balance: scales that weigh two things, for lighter and heavier, better and worse, more and less important.
  { "layout": "balance", "title": "", "left": { "thing": "ice", "label": "Ice", "on": "…" }, "right": { "thing": "droplet", "label": "Water", "on": "…" }, "heavier": "right" }
- dots: two boxes of the same size with many or few dots in them, for how tightly something is packed, or how many of how many.
  { "layout": "dots", "title": "", "left": { "thing": "", "label": "Water", "count": 30, "on": "…" }, "right": { "thing": "", "label": "Ice", "count": 22, "on": "…" } }
- change: one amount grows or shrinks by a percentage, drawn to scale against its old size.
  { "layout": "change", "title": "", "thing": "ice", "before": "Water", "after": "Ice", "percent": 9, "on": "…" }
- number: one large number that counts up.
  { "layout": "number", "title": "", "sign": "€", "number": 64, "unit": "%", "words": "of all phones", "thing": "mobile-phone", "on": "…" }
- bars: two to five amounts next to each other, drawn to scale.
  { "layout": "bars", "title": "", "unit": "%", "bars": [{ "label": "2020", "value": 12, "on": "…" }] }
- steps: two to four things after one another, with arrows. An arrow says: this becomes or leads to that.
  { "layout": "steps", "title": "", "steps": [{ "thing": "seedling", "label": "Plant it", "on": "…" }] }
- versus: two things side by side, without an arrow, for two kinds, two ways, before and after, with up to two short facts each. Take this, never steps, when neither follows from the other.
  { "layout": "versus", "title": "", "left": { "thing": "bone", "label": "Through bone", "on": "…", "facts": [{ "text": "Deep", "on": "…" }] }, "right": { "thing": "microphone", "label": "Through air", "on": "…", "facts": [{ "text": "Higher", "on": "…" }] } }
- cycle: three or four things in a ring, each leading to the next and the last back to the first. Only for what really starts over: water, seasons, a loop, a habit.
  { "layout": "cycle", "title": "", "steps": [{ "thing": "cloud", "label": "Cloud", "on": "…" }] }
- words: one short sentence, very large, with one thing. Only for a first or last scene.
  { "layout": "words", "words": "Ice floats", "mark": "floats", "thing": "ice", "on": "…" }`;

/** Only for videos in the style of anime. */
export const PEOPLE_LAYOUT = `- people: one or two people in the style of anime. The first one speaks the words of the voice, with a moving mouth; a second one listens and reacts.
  { "layout": "people", "title": "", "place": "studio", "people": [{ "who": "shino", "act": "point", "face": "happy", "on": "…" }], "thing": "rocket", "label": "", "on": "…" }
  "who": ${Object.entries(PEOPLE).map(([k, p]) => `${k} (${p})`).join('; ')}. "place": studio or land (hills and a meadow). "act" begins at the word in "on" of that person: tell (explains with open hands), wave, point (at the thing beside them), cheer, think, open (both hands, for something large), heart (a hand on the heart), one (a raised finger: now listen), rest. Take another "act" in each scene. "face": ${MOODS.join(', ')}. "thing" is what they speak of: it stands large beside one person. Leave it empty with two people.`;

/** Only for videos drawn like an anime series, and there nearly alone. */
export const INK_LAYOUT = SHOTS_LAYOUT(Object.entries(PEOPLE).map(([k, p]) => `${k} (${p.split(':')[0]})`).join('; '));

/** A sun or a moon that is told about takes the place of the one in the background. */
const LIT = /^(sun|sunrise|sunset)$|moon$/;
const PERSON = new RegExp('\\b(wom[ae]n|m[ae]n|girls?|boys?|lady|guide|person|people|presenter|character|somebody|someone|she|he|' + WHO.join('|') + ')\\b', 'i');
/** In anime somebody has to be there at the start, at the end, where the person asks for it (always), and never longer than one drawn scene away (unless a photo or a clip fills the screen). */
export const needsPeople = ({ at, of, before, wish }: { at: number; of: number; /** The scene before, when it is drawn. */ before?: Layout; wish?: string }): '' | 'always' | 'drawn' =>
  wish ? (PERSON.test(wish) ? 'always' : '') : at === 0 || at === of - 1 ? 'always' : before && !['people', 'photo', 'clip'].includes(before.layout) ? 'drawn' : '';
/** What is wrong with the people of this scene, or nothing. */
export const wrongPeople = (l: Layout, needed: '' | 'always' | 'drawn', /** Who speaks in the other scenes. */ speaks: Who | undefined, wish?: string) => {
  if (needed && l.layout !== 'people' && (needed === 'always' || (l.layout !== 'photo' && l.layout !== 'clip'))) return 'this scene needs the arrangement “people”: somebody stands there and speaks. What they speak of, also one of the pictures, goes into "thing".';
  if (l.layout === 'people' && !wish && speaks && l.people[0].who !== speaks) return `${speaks} speaks in this video. Put ${speaks} first here too.`;
  return '';
};
/** Only where the person gave pictures. */
export const PHOTO_LAYOUT = `- photo: one of the person's own photos fills the whole screen, and the camera moves through it as if it were a real place. For photos of places, people and things; a screenshot, a logo or a drawing belongs into another arrangement as a "thing".
  { "layout": "photo", "title": "", "picture": "pictures/…", "move": "in" }
  "move": in (comes nearer), out (goes back), left or right (travels sideways; good for a wide photo on an upright screen).`;
/** Only where an AI model may film. */
export const clipLayout = (left: number) => `- clip: a few seconds of moving picture that an AI model films, over the whole screen. Only for what the drawings cannot show and what has to be seen: a real place, weather, an animal, a machine at work. It takes long, so this video may have ${left === 1 ? 'one' : left} more, and most scenes do better without.
  { "layout": "clip", "title": "", "prompt": "…" }
  "prompt": one to three sentences in English: what is seen, what moves, the light, how the camera moves. One calm shot without a cut. No names of people or brands, no writing in the picture, nobody who is real.`;

/** Milo's own drawings of what is missing among the flat ones, on the same field of 32 by 32. */
/** The Earth from far away, and how much of it the Sun lights. */
const EARTH = '<path fill="#3f8fd8" d="M16 2a14 14 0 1 1 0 28 14 14 0 0 1 0-28z"/><path fill="#58b368" d="M15 4.500q5-1 8 2 3 2 3.500 5-2 2-4 1-1 3-3.500 3-3 0-3-3-2-1-2-3.500 0-3 1-4.500zM20 18q3-1 5 1 1.500 2-.5 4.500-2 3-4 3.500-2-2-2-5 0-3 1.500-4zM7 8.500q2-2 4-1 1 2 0 4-1 3 1 5 2 3 0 6-1 3-3 2-4-3-4.500-8 0-5 2.500-8z"/><path fill="#fff" d="M11 13.200q5-1.800 10 0 1 .9 0 1.700-5-1.400-10 .2-1-.9 0-1.900zM14 24.500q4-1 7 .4.600.9-.3 1.400-3-.9-6.500-.2-.8-.8-.2-1.600z"/>';
const night = (to: string) => `<path fill="#14254a" d="M16 2a14 14 0 0 0 0 28${to}z"/>`;
export const OWN: Record<string, string> = {
  'full-earth': EARTH, 'gibbous-earth': EARTH + night('A8 14 0 0 1 16 2'), 'half-earth': EARTH + night(''), 'crescent-earth': EARTH + night('A8 14 0 0 0 16 2'),
  fish: '<path fill="#e8742c" d="m21 16 9-8q-2 8 0 16z"/><path fill="#ff9a4d" d="M2 16q5-9 13-9 7 0 11 9-4 9-11 9-8 0-13-9z"/><path fill="#ffb87d" d="M2 16q5-9 13-9 7 0 11 9z"/><path fill="#e8742c" d="M12 7q3-5 9-4-2 3-1 6zM14 25q1 4 6 4-1-3 0-5z"/><path fill="#fff" d="M12 8.500q4 7.500 0 15l3 .5q4-8 0-16zM19.500 9.500q3 6.500 0 13l1.800-1.200q2.400-5.300 0-10.600z"/><circle cx="7.500" cy="14" r="1.700" fill="#1d2733"/><circle cx="7" cy="13.500" r=".55" fill="#fff"/>',
  iceberg: '<path fill="#e9f7ff" d="M3 14 9 5l4 3 5-6 6 8 5 4z"/><path fill="#bfe3f7" d="m18 2 6 8 5 4H17z"/><path fill="#8cc9ec" d="m3 14 4 9 7 7 9-3 6-13z"/><path fill="#6db5e0" d="m17 14-3 16 9-3 6-13z"/>',
  'water-glass': '<path fill="#e9f7ff" d="M6 3h20l-3 25a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z"/><path fill="#5cb3e6" d="M7.300 12h17.400l-1.900 15a1 1 0 0 1-1 1H10.200a1 1 0 0 1-1-1z"/><path fill="#8fd0f3" d="M7.300 12h17.400l-.3 2.500H7.600z"/><path fill="#fff" d="m9 5 1.800 0 1.500 19h-1.300z"/>',
};

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r = (n: number) => Math.round(n * 10) / 10;

export const lookOf = (palette: Palette | Colours, font: string) => {
  const p = typeof palette === 'string' ? PALETTES[palette] : palette;
  return `/* Milo's palette: ${typeof palette === 'string' ? palette : 'own'}, ${font} */
:root{${COLOURS.map((k) => `--${k}:${p[k]}`).join(';')};--caption-key:${palette === 'clay' ? '#ffc58a' : p.accent}}
body{background:var(--sky);color:var(--ink);font-family:'${font}',sans-serif;font-weight:700}
.at{position:absolute}
.at img{display:block;width:100%;height:100%;object-fit:contain}
.tag{position:absolute;translate:-50% 0}
.tag span{display:inline-block;white-space:nowrap;background:var(--paper);color:var(--ink);border:5px solid var(--ink);border-radius:999px;font-weight:700;line-height:1.1}
.title{position:absolute;margin:0;text-align:center;line-height:1.08;font-weight:700;letter-spacing:-.01em}
.comes{animation:comes 1.5s cubic-bezier(.3,.7,.2,1) calc(var(--at)*1s) both}
@keyframes comes{from{translate:0 var(--from,0)}}
.level{animation:level 1.6s cubic-bezier(.4,0,.2,1) calc(var(--at)*1s) both}
@keyframes level{from{translate:0 var(--from,0)}}
.tilt{animation:tilt 1.4s cubic-bezier(.3,1.5,.5,1) calc(var(--at)*1s) both}
@keyframes tilt{from{rotate:0deg}}
.hang{animation:hang 1.4s cubic-bezier(.3,1.5,.5,1) calc(var(--at)*1s) both}
@keyframes hang{from{translate:0 0}}
`;
};
/** The palette of a look.css that Milo wrote, or null when a model drew the first scene by hand. */
export const paletteOf = (look: string | null): { palette: Palette | Colours; font: string } | null => {
  const m = look?.match(/^\/\* Milo's palette: (\w+), ([\w ]+) \*\//);
  if (m?.[1] === 'own') {
    const own = Object.fromEntries(COLOURS.map((k) => [k, look!.match(new RegExp(`--${k}:(#[0-9a-f]{6})\\b`, 'i'))?.[1]]));
    return COLOURS.every((k) => own[k]) ? { palette: own as Colours, font: m[2] } : null;
  }
  return m && m[1] in PALETTES ? { palette: m[1] as Palette, font: m[2] } : null;
};

/** The names of drawings that a scene uses, as the model wrote them. */
export const thingsOf = (l: Layout): string[] => {
  switch (l.layout) {
    case 'place': return l.items.map((i) => i.thing);
    case 'balance': case 'dots': case 'versus': return [l.left.thing, l.right.thing].filter(Boolean);
    case 'steps': case 'cycle': return l.steps.map((s) => s.thing).filter(Boolean);
    case 'photo': return [l.picture];
    case 'shots': return l.shots.flatMap((s) => (s.shot === 'thing' && s.thing ? [s.thing] : []));
    case 'bars': case 'clip': return [];
    default: return [l.thing].filter(Boolean);
  }
};

/** What kind of picture it is, for telling scenes apart. */
type Does = NonNullable<SolidScene['people']>[number]['does'];
/** What the hands of a speaker do from a second on: something else with each sentence or longer part of it, and sometimes nothing. */
const speaking = (said: Said[], from: number, seconds: number, side: 1 | -1, seed: number, /** Something stands on that side, and the other one is near the edge of the picture. */ beside: boolean): Does => {
  const other = -side as 1 | -1;
  const turns: [act: string, side: 1 | -1][] = beside ? [['tell', side], ['heart', other], ['one', side], ['rest', side], ['tell', side], ['heart', other], ['rest', side]] : [['tell', side], ['open', 1], ['tell', other], ['one', other], ['rest', side], ['tell', side], ['heart', other]];
  const starts = [from];
  for (const [i, w] of said.entries()) if (i && /[.,;:!?…]$/.test(said[i - 1].text) && w.from > starts.at(-1)! + 1.5 && w.from < seconds - 1.2) starts.push(w.from);
  if (!said.length || from > seconds - 1.2) return [];
  return starts.flatMap((at, i) => {
    const [turn, hand] = turns[(seed + i) % turns.length];
    // Nobody stands still from the start.
    const act = turn === 'rest' && !i ? 'tell' : turn;
    return act === 'rest' ? [] : [{ act, side: hand, at: r(Math.max(0, at - 0.25)), until: r((starts[i + 1] ?? seconds + 1) + 0.15) }];
  });
};
export const kindOf = (l: Layout) => (l.layout === 'place' ? `place ${l.place}` : l.layout === 'people' ? `people ${l.people.map((p) => p.who).join(' and ')} ${l.people[0].act}` : l.layout === 'photo' ? `photo ${l.picture}` : l.layout === 'shots' ? kindOfShots(l) : l.layout);

/** When a mouth moves: with each word, for about as long as it takes to say it. */
const mouth = (said: Said[]): [number, number][] => said.map((w, i) => [r2(w.from), r2(Math.min(said[i + 1]?.from ?? Infinity, w.from + 0.14 + w.text.length * 0.065))]);
const r2 = (n: number) => Math.round(n * 100) / 100;

/** The page of one scene. `art` gives the file of a thing, or null when there is no drawing of it. */
export function pageOf(l: Layout, shape: Shape, seconds: number, said: Said[], palette: Palette | Colours, art: (name: string) => string | null, /** How many scenes before it show the same place: then it is seen from the other side, and nearer. */ again = 0, /** In 3D: gives what a thing is made of. The arrangement and its times are the same as in flat. */ solid?: { of: (file: string) => Pick<SolidThing, 'thing' | 'svg' | 'photo'>; font: string }, tweak: VideoTweak = {}, /** The pictures of a clip, in a folder beside the page. */ film?: { folder: string; frames: number }, photo?: Photo): { html: string; sounds: VideoCue[]; scene?: SolidScene; ink?: InkScene } {
  const { width: W, height: H } = SIZE[shape];
  const tall = shape === 'tall';
  const c = typeof palette === 'string' ? PALETTES[palette] : palette;
  const TOP = tall ? 190 : 84, END = tall ? 1290 : 880, SIDE = tall ? 90 : 120;
  const sounds: VideoCue[] = [];
  const deep: SolidScene = { W, H, seconds, again, place: 'studio', line: tall ? 1215 : 800, top: TOP, c, things: [] };
  const last = Math.max(0.6, seconds - 1.8);
  const plainWord = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  let before = -1;
  /** When a thing arrives: at its word, or in its turn. The first is there from the start. */
  const time = (spoken: string, i: number, of: number) => {
    const w = plainWord(spoken.split(/\s+/)[0] || '');
    const hit = w ? said.find((s) => plainWord(s.text) === w && s.from >= before - 0.01) || said.find((s) => plainWord(s.text) === w) : undefined;
    const t = i === 0 && !hit ? 0.15 : hit ? Math.max(0.1, hit.from - 0.25) : 0.15 + (last - 0.15) * (i / Math.max(1, of));
    const at = r(Math.min(last, i === 0 ? Math.min(t, Math.max(0.3, seconds * 0.3)) : Math.max(t, before + 0.25)));
    before = at;
    return at;
  };
  const cue = (at: number, name: VideoCue['cue'] = 'pop') => void (sounds.length < 5 && sounds.push({ cue: name, at }));
  const img = (name: string, x: number, y: number, size: number, at: number, inner = '', style = '') => {
    const file = art(name);
    if (solid && file) return deep.things.push({ ...solid.of(file), x: r(x), y: r(y), size: r(size), at, bob: Number(/--y:(\d+)/.exec(style)?.[1] ?? 0) }), '';
    return file ? `<div class="at" style="left:${r(x - size / 2)}px;top:${r(y - size / 2)}px;width:${r(size)}px;height:${r(size)}px"><div class="fx-pop" style="--at:${at};--for:.55"><div class="${inner}" style="${style}"><img src="${file}" alt=""></div></div></div>` : '';
  };
  const letters = tall ? 54 : 44;
  const wide = (t: string, size: number) => t.length * size * 0.56;
  const tag = (text: string, x: number, y: number, at: number, room = W - 2 * SIDE, size = letters) => {
    if (!text) return '';
    const s = Math.max(tall ? 40 : 34, Math.min(size, size * room / (wide(text, size) + size)));
    const half = (wide(text, s) + s) / 2;
    return `<div class="at" style="left:${r(Math.max(SIDE / 2 + half, Math.min(W - SIDE / 2 - half, x)))}px;top:${r(y)}px"><div class="tag"><span class="fx-in" style="font-size:${r(s)}px;padding:${r(s * 0.18)}px ${r(s * 0.46)}px;--at:${at};--y:16px;--for:.4">${esc(text)}</span></div></div>`;
  };
  /** Breaks a sentence into lines of about the same length. */
  const lines = (text: string, most: number) => {
    const all = text.split(/\s+/);
    let best = [text], width = Infinity;
    const go = (rest: string[], done: string[]) => {
      if (!rest.length) {
        const w = Math.max(...done.map((d) => d.length)) + done.length * 0.6;
        if (w < width) [best, width] = [done, w];
        return;
      }
      if (done.length < most) for (let n = 1; n <= rest.length; n++) go(rest.slice(n), [...done, rest.slice(0, n).join(' ')]);
    };
    go(all.slice(0, 12), []);
    return best;
  };
  const headline = (text: string, y: number, most: number, biggest: number, at: number, mark = '') => {
    if (!text) return { html: '', end: y };
    let rows = [text], size = 0;
    // As few lines as the letters stay large with.
    for (let n = 1; n <= most && size < biggest * 0.85; n++) {
      const more = lines(text, n);
      const large = Math.min(biggest, (W - 2 * SIDE) / (Math.max(...more.map((x) => x.length)) * 0.56));
      if (large > size * 1.1) [rows, size] = [more, large];
    }
    const marked = new Set(mark.split(/\s+/).map(plainWord).filter(Boolean));
    let i = 0;
    const html = `<h1 class="title fx-words" style="--at:${at};left:${SIDE / 2}px;width:${W - SIDE}px;top:${r(y)}px;font-size:${r(size)}px">${rows.map((row) => row.split(' ').map((w) => `<span style="--i:${i++}">${marked.has(plainWord(w)) ? `<b class="fx-mark" style="--mark:var(--accent);--at:${at + 0.7};--for:.5">${esc(w)}</b>` : esc(w)}</span>`).join(' ')).join('<br>')}</h1>`;
    return { html, end: y + rows.length * size * 1.08 };
  };
  /** A headline over a moving picture. */
  const above = (text: string) => (text ? `<div style="color:#fff;text-shadow:0 2px 6px #000a,0 0 40px #0009">${headline(text, TOP, 2, tall ? 104 : 92, 0.1).html}</div>` : '');
  const filled = (body: string) => ({ sounds: [], html: `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="base.css"><link rel="stylesheet" href="look.css"></head><body style="background:#000">${body}</body></html>` });
  if (l.layout === 'shots') {
    const { shots, sounds } = plan(l, seconds, time, again);
    const ink: InkScene = { W, H, seconds: r(seconds), talks: mouth(said), shots, pictures: Object.fromEntries(thingsOf(l).flatMap((t) => { const file = art(t); return file ? [[t, file]] : []; })), ...(tweak.light ? { tweak: { light: tweak.light } } : {}) };
    const size = l.title ? Math.min(tall ? 210 : 180, (W - 2 * SIDE) / (l.title.length * 0.47)) : 0;
    const name = l.title ? `<h1 class="title" style="z-index:5;left:0;width:${W}px;top:${r((tall ? 1310 : 890) - size * 1.15)}px;font:400 ${r(size)}px/1.1 Titles,Inter,sans-serif;letter-spacing:.02em;text-transform:uppercase;color:#fff;-webkit-text-stroke:${r(size * 0.14)}px #07060d;paint-order:stroke fill"><span style="display:inline-block;animation:fx-in .3s ease-in ${r(Math.min(3, seconds - 0.4))}s reverse forwards"><span class="fx-in" style="display:inline-block;--at:${r(Math.min(0.5, seconds * 0.1))};--y:50px">${esc(l.title)}</span></span></h1>` : '';
    const cast = [...new Set(shots.flatMap((s) => [s.who, s.other]).filter(Boolean))];
    return { sounds, ink, html: `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="base.css"><link rel="stylesheet" href="look.css"><style>@font-face{font-family:Titles;src:url(titles.ttf)}</style></head><body style="background:#07060d">${name}${cast.map((w) => `<script src="people-${w}.js"></script>`).join('')}<script>window.ink=${JSON.stringify(ink).replace(/</g, '\\u003c')}</script><script src="ink.js"></script></body></html>` };
  }
  if (l.layout === 'photo') return filled(photoBody(photo!, shape, seconds, l.move, again) + above(l.title));
  if (l.layout === 'clip') {
    const { folder, frames } = film!;
    // The whole clip lasts as long as the scene. The picture before the next one is there already.
    return filled(`<img id="clip" alt="" src="${folder}/f00000.jpg" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px">${above(l.title)}<script>{const i=document.getElementById('clip');window.draw=async(t)=>{const n=${JSON.stringify(folder)}+'/f'+String(Math.min(${frames - 1},Math.max(0,Math.round(t/${r(seconds)}*${frames - 1})))).padStart(5,'0')+'.jpg';if(!i.src.endsWith(n)){i.src=n;await i.decode()}}}</script>`);
  }
  const shapes = (inner: string, behind = false) => solid ? '' : `<svg class="at" style="left:0;top:0${behind && again % 2 ? ';transform:scaleX(-1)' : ''}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${inner}</svg>`;
  const hill = (y: number, high: number, colour: string, shift = 0) => `<path fill="${colour}" d="M0 ${y}Q${W * (0.18 + shift)} ${y - high} ${W * (0.42 + shift)} ${y - high * 0.35}T${W * 0.8} ${y - high * 0.6}T${W} ${y - high * 0.3}V${H}H0Z"/>`;
  const wave = (y: number, colour: string, shift: number, extra = '') => {
    const step = W / 6;
    let d = `M${-step * 2} ${y}`;
    for (let i = 0; i < 10; i++) d += `q${step / 2} ${i % 2 ? 22 : -22} ${step} 0`;
    return `<path class="fx-drift" style="--x:${shift}px;--for:${Math.max(8, r(seconds))}" fill="${colour}" ${extra} d="${d}V${H}H${-step * 2}Z"/>`;
  };
  const cloud = (x: number, y: number, s: number, shift: number) => `<g class="fx-drift" style="--x:${shift}px"><path fill="${c.paper}" opacity=".75" transform="translate(${x} ${y}) scale(${s})" d="M0 60a34 34 0 0 1 20-62 52 52 0 0 1 96-10 40 40 0 0 1 54 38 18 18 0 0 1-6 34z"/></g>`;
  /** Below the captions the ground goes on, with something on it. */
  const pebbles = [[0.14, 1440, 60], [0.23, 1462, 34], [0.8, 1380, 44], [0.7, 1720, 70], [0.6, 1744, 38], [0.26, 1790, 50]].map(([x, y, s]) => `<ellipse cx="${r(W * x)}" cy="${y}" rx="${s}" ry="${r(s * 0.45)}" fill="${c.main}" opacity=".3"/>`).join('');
  /** What every arrangement without a place stands on, so that it is a stage and not a slide. */
  const floor = tall ? 1215 : 800;
  const stage = () => shapes(`<circle cx="${W / 2}" cy="${tall ? 750 : 480}" r="${tall ? 620 : 640}" fill="${c.back}" opacity=".55"/>${cloud(W * 0.05, TOP + 60, tall ? 1 : 1.1, 60)}${cloud(W * 0.76, TOP + 190, tall ? 0.9 : 1.2, -50)}<path fill="${c.back}" d="M0 ${floor}Q${W * 0.3} ${floor - 60} ${W * 0.55} ${floor}T${W} ${floor - 30}V${H}H0Z"/><path fill="${c.ground}" d="M0 ${floor + 50}Q${W * 0.5} ${floor + 10} ${W} ${floor + 50}V${H}H0Z"/>${tall ? `<path fill="${c.back}" opacity=".5" d="M0 1680Q${W * 0.35} 1600 ${W * 0.7} 1680T${W} 1660V${H}H0Z"/>${pebbles}` : ''}`);
  let body = '';
  const half = (W - 2 * SIDE) / 2;
  const xs = [SIDE + half / 2, W - SIDE - half / 2];

  /** From one thing to the next. It is there when the next one is. */
  const arrow = (from: { x: number; y: number }, to: { x: number; y: number }, t: number) => {
    (deep.arrows ??= []).push({ x1: r(from.x), y1: r(from.y), x2: r(to.x), y2: r(to.y), at: t });
    body += shapes(`<path class="fx-draw" pathLength="1" style="--at:${r(Math.max(0.1, t - 0.3))};--for:.4" fill="none" stroke="${c.ink}" stroke-width="14" stroke-linecap="round" d="M${r(from.x)} ${r(from.y)}L${r(to.x)} ${r(to.y)}"/><g transform="translate(${r(to.x)} ${r(to.y)}) rotate(${r(Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI)})"><path class="fx-pop" style="--at:${t};--for:.3" fill="none" stroke="${c.ink}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" d="M-30-28 4 0-30 28"/></g>`);
  };

  if (l.layout === 'place') {
    const wet = l.place === 'water' || l.place === 'ice';
    const swims = l.items.some((i) => i.where === 'below');
    // With nothing above the water, the second look at it is taken from below.
    const dive = again > 0 && swims && !l.title && l.items.every((i) => i.where === 'below');
    const line = wet ? (tall ? (dive ? 290 : swims ? 720 : 900) : dive ? 130 : swims ? 450 : 540) : l.place === 'room' ? (tall ? 1160 : 770) : (tall ? 1160 : 770);
    const head = headline(l.title, TOP, 2, tall ? 104 : 92, 0.1);
    const sun = c.sky === PALETTES.night.sky ? '#f4f0d8' : '#ffd25e';
    const lit = l.items.some((i) => LIT.test(i.thing));
    Object.assign(deep, { bare: lit, place: l.place, line: l.place === 'land' ? line - 20 : line, top: head.end });
    if (l.place === 'room') body += shapes(`<rect width="${W}" height="${H}" fill="${c.sky}"/><rect x="${W * 0.58}" y="${tall ? 420 : 170}" width="${tall ? 330 : 460}" height="${tall ? 400 : 420}" rx="24" fill="${c.paper}"/><rect x="${W * 0.58 + 24}" y="${(tall ? 420 : 170) + 24}" width="${(tall ? 330 : 460) - 48}" height="${(tall ? 400 : 420) - 48}" rx="10" fill="${c.water}" opacity=".45"/><path stroke="${c.paper}" stroke-width="18" d="M${W * 0.58 + (tall ? 165 : 230)} ${tall ? 420 : 170}v${tall ? 400 : 420}"/><rect y="${line - 6}" width="${W}" height="${H}" fill="${c.ground}"/><rect y="${line - 6}" width="${W}" height="26" fill="${c.main}"/><rect x="${W * 0.08}" y="${line + 20}" width="${W * 0.84}" height="${tall ? 200 : 90}" fill="${c.back}" opacity=".35"/>${tall ? [0.08, 0.52].map((x) => `<rect x="${W * x}" y="1330" width="${W * 0.4}" height="430" rx="20" fill="${c.back}" opacity=".55"/><circle cx="${W * (x + 0.2)}" cy="1430" r="24" fill="${c.main}"/>`).join('') : ''}`);
    else body += shapes(`<rect width="${W}" height="${H}" fill="${c.sky}"/>${lit ? '' : `<circle cx="${W * 0.84}" cy="${Math.max(head.end + 70, tall ? 300 : 200)}" r="${tall ? 78 : 84}" fill="${sun}"/>`}${cloud(W * 0.06, Math.max(head.end + 40, tall ? 260 : 130), tall ? 1.1 : 1.3, 70)}${cloud(W * 0.5, Math.max(head.end + 90, tall ? 400 : 240), 0.8, -60)}${hill(line + 10, tall ? 210 : 190, c.back)}${wet ? hill(line + 10, tall ? 90 : 80, l.place === 'ice' ? c.ground : PALETTES.meadow.back, 0.2) : ''}`, true);
    let depth = '';
    if (wet) {
      const deep = tall ? 1620 : 960;
      const plant = (x: number, y: number, h: number) => `<g class="fx-bob" style="--y:0px;--turn:7deg;--for:2.4;transform-origin:50% 100%"><path fill="none" stroke="#2f8f6b" stroke-width="16" stroke-linecap="round" d="M${x} ${y}q-26 ${-h * 0.3} 0 ${-h * 0.55}t0 ${-h * 0.45}M${x + 34} ${y}q22 ${-h * 0.2} 0 ${-h * 0.4}t4 ${-h * 0.3}"/></g>`;
      body += shapes(wave(line, c.water, -90), true);
      depth = shapes(`${l.place === 'water' ? wave(line + 6, c.water, 80, 'opacity=".5"') : ''}<path fill="${c.deep}" opacity=".45" d="M0 ${line + (tall ? 260 : 210)}Q${W * 0.3} ${line + (tall ? 210 : 170)} ${W * 0.6} ${line + (tall ? 265 : 215)}T${W} ${line + (tall ? 240 : 190)}V${H}H0Z"/>${plant(W * 0.1, deep + 60, tall ? 330 : 190)}${plant(W * 0.86, deep + 50, tall ? 400 : 220)}<path fill="#e3c48f" d="M0 ${deep + 40}Q${W * 0.3} ${deep - 50} ${W * 0.62} ${deep + 30}T${W} ${deep}V${H}H0Z"/><path fill="#cda76d" d="M0 ${deep + (tall ? 180 : 80)}Q${W * 0.4} ${deep + (tall ? 90 : 40)} ${W} ${deep + (tall ? 200 : 86)}V${H}H0Z"/><ellipse cx="${W * 0.3}" cy="${deep + 30}" rx="74" ry="38" fill="#8d9aa6"/><ellipse cx="${W * 0.37}" cy="${deep + 44}" rx="44" ry="24" fill="#a9b5bf"/>`, true);
    } else if (l.place === 'land') body += shapes(`<path fill="${c.ground}" d="M0 ${line - 20}Q${W * 0.5} ${line - 70} ${W} ${line - 20}V${H}H0Z"/><path fill="${c.main}" opacity=".18" d="M0 ${line + 150}Q${W * 0.4} ${line + 80} ${W} ${line + 170}V${H}H0Z"/>${tall ? `<path fill="${c.main}" opacity=".18" d="M0 1640Q${W * 0.6} 1550 ${W} 1660V${H}H0Z"/>${pebbles}` : ''}`);
    const items = l.items.map((i) => ({ ...i, where: i.where === 'ground' || (i.where === 'below' && !wet) ? ('top' as const) : i.where })).filter((i) => art(i.thing));
    const lid = tall ? 74 : 60;
    let n = 0;
    let front = '', words = '';
    for (const where of ['sky', 'top', 'below'] as const) {
      // The water lies over what floats in it, and what swims is in front.
      if (where === 'below') front += depth;
      const row = items.filter((i) => i.where === where).slice(0, 3);
      const cells = row.flatMap((i) => Array.from({ length: Math.min(i.count, row.length > 1 ? 2 : 4) }, (_, k) => ({ ...i, k })));
      if (!cells.length) continue;
      const [from, to] = where === 'sky' ? [head.end + 30, line - (tall ? 300 : 220)] : where === 'below' ? [line + (l.place === 'ice' ? lid : 30) + 20, END] : [head.end + 20, line];
      const slot = (W - 2 * SIDE) / cells.length;
      const base = dive ? { small: tall ? 300 : 230, medium: tall ? 440 : 360, large: tall ? 660 : 480 } : { small: tall ? 240 : 170, medium: tall ? 420 : 290, large: tall ? 640 : 420 };
      const labelled = row.some((i) => i.label);
      let at = 0;
      for (const [j, i] of cells.entries()) {
        const most = Math.max(90, to - from - (labelled ? letters * 1.9 : 0));
        const floats = where === 'top' && l.place === 'water';
        // Ice shows about a tenth of itself, other things that float more than half.
        const under = !floats ? 0 : /^ice(berg)?$/.test(i.thing) ? 0.8 : 0.36;
        const size = Math.min(base[i.size] * (i.k ? 0.72 : 1) * (under > 0.5 ? 1.15 : 1), slot * (cells.length > 1 ? 0.94 : 1), where === 'sky' ? Math.max(120, most) : floats ? Math.min(most / (1 - under), (END + 20 - line) / under) : most);
        const x = SIDE + slot * (j + 0.5);
        const swing = dive ? Math.max(46, (to - from - size) * 0.32) : 46;
        if (!i.k) {
          at = time(i.on, n++, items.length);
          cue(at, i.move === 'rise' || i.move === 'cross' ? 'whoosh' : 'pop');
        }
        const when = r(at + i.k * 0.18);
        const y = where === 'top' ? (floats ? line - size * (0.5 - under) : line - size * 0.47 - (l.place === 'land' ? 34 : 0)) : where === 'sky' ? from + (labelled ? letters * 1.9 : 0) + size / 2 : (from + to + (labelled ? letters * 1.9 : 0)) / 2 + (j % 2 ? swing : dive ? -swing : -16) * (cells.length > 1 ? 1 : 0);
        const go = i.move === 'rise' ? `--from:${r(Math.max(200, END - y))}px` : i.move === 'sink' ? `--from:${r(-Math.max(180, y - line))}px` : i.move === 'fall' ? `--from:${r(-(y - from) * 0.7 - 80)}px` : '';
        const drift = i.move === 'cross' ? `fx-drift` : i.move === 'bob' || where !== 'top' || floats ? 'fx-bob' : '';
        // Most of the flat drawings look to the left.
        const way = r(-Math.min(130, slot * 0.35));
        const file = art(i.thing)!;
        const from3 = i.move === 'rise' ? Math.max(200, END - y) : i.move === 'sink' ? -Math.max(180, y - line) : i.move === 'fall' ? -(y - from) * 0.7 - 80 : 0;
        if (solid) deep.things.push({ ...solid.of(file), x: r(x), y: r(y), size: r(size), at: when, from: r(from3), way: drift === 'fx-drift' ? way : 0, bob: drift === 'fx-bob' ? (floats ? 18 : 12) : 0, turn: floats ? 4 : drift ? 2 : 0, z: r((where === 'top' ? 0.4 : 0.8) + (j % 2) * 0.9) });
        else front += `<div class="at" style="left:${r(x - size / 2)}px;top:${r(y - size / 2)}px;width:${r(size)}px;height:${r(size)}px"><div class="fx-pop" style="--at:${when};--for:.5"><div class="${go ? 'comes' : ''}" style="--at:${when};${go}"><div class="${drift}" style="${drift === 'fx-drift' ? `--x:${way}px;--for:${r(seconds)}` : `--y:${floats ? 18 : 12}px;--turn:${floats ? 4 : 2}deg`}"><img src="${file}" alt=""></div></div></div></div>`;
        if (i.label && !i.k) words += tag(i.label, x, Math.max(from - 10, y - size / 2 - letters * 1.6), r(when + 0.25), slot * (row.length > 1 ? 0.92 : 1.1));
      }
    }
    if (wet && l.place === 'ice') front += shapes(`<rect x="-10" y="${line - 14}" width="${W + 20}" height="${lid}" rx="18" fill="#eaf7fe"/><rect x="-10" y="${line + lid * 0.42}" width="${W + 20}" height="${lid * 0.4}" rx="14" fill="#b5dff5"/><path fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" d="M${W * 0.12} ${line + 8}h120M${W * 0.55} ${line + 6}h190M${W * 0.42} ${line + 14}h40"/>`);
    body += front + words + head.html;
  } else if (l.layout === 'people') {
    const two = l.people.length > 1, thing = !two && l.thing && art(l.thing) ? l.thing : '';
    const head = headline(l.title, TOP, 2, tall ? 104 : 84, 0.1);
    const top = tall ? Math.max(head.end + 60, l.title ? 400 : 330) : Math.max(head.end + 24, 130);
    // Somebody who stands alone is seen from near, so that the face is large enough on a phone; every second time from nearer still.
    // In the studio the ground goes down with the feet. On the meadow it stays, and the grass covers them.
    const meadow = l.place === 'land';
    // Alone, a person stands a little nearer or farther in each scene, and every second time on the other side.
    const near = two || meadow || !thing ? 0 : [0, tall ? 260 : 170, tall ? 120 : 80][again % 3];
    const ground = tall ? 1590 : 985, stands = ground + (two ? 0 : meadow ? (again % 2 && !thing ? 300 : 170) : again % 2 && !thing ? (tall ? 760 : 560) : tall ? 460 : 330);
    const foot = stands + near;
    const place = (i: number) => (two ? (i ? 0.73 : 0.27) : thing ? 0.5 + (again % 2 ? 1 : -1) * (tall ? (l.people[0].act === 'wave' ? 0.16 : 0.21) : 0.16) : 0.5);
    const way = again % 2 ? -1 : 1;
    Object.assign(deep, { place: l.place, line: meadow ? ground : foot, top: head.end, bare: LIT.test(thing) });
    deep.people = l.people.map((p, i) => {
      const at = time(p.on, i, l.people.length);
      const end = p.act === 'rest' ? 0 : Math.min(seconds + 1, at + (p.act === 'point' || p.act === 'think' ? 3.2 : 2.4));
      const towards = (two ? (i ? -1 : 1) : way) as 1 | -1;
      const does: NonNullable<SolidScene['people']>[number]['does'] = p.act === 'rest' ? [] : [{ act: p.act, side: p.act === 'wave' ? (-towards as 1 | -1) : towards, at: r(Math.max(0, at - 0.2)), until: r(end) }];
      // Whoever speaks goes on with the hands, and with every sentence in another way.
      if (i === 0) does.push(...speaking(said, does.length ? end : 0, seconds, towards, again * 2 + WHO.indexOf(p.who), two || Boolean(thing)));
      return { who: p.who, x: r(W * place(i)), foot, size: r((foot - top) * (two ? (tall ? 0.84 : 0.95) : 1)), face: p.face, turn: two || thing ? towards * 0.45 : 0, talks: i ? [] : mouth(said), does };
    });
    if (thing) {
      before = -1;
      const at = time(l.on, 0, 2);
      cue(at);
      const size = tall ? 380 : 430;
      const x = W * (0.5 + way * (tall ? 0.24 : 0.17)), y = top + size / 2 + (l.label ? letters * 1.9 : 20);
      img(thing, x, y, size, at, 'fx-bob', '--y:14px');
      // Behind the hand that points at it.
      deep.things.at(-1)!.z = -0.9;
      body += tag(l.label, x, y - size / 2 - letters * 1.8, r(at + 0.25), W * 0.46);
    }
    body += head.html;
  } else if (l.layout === 'words') {
    const at = 0.1;
    const head = headline(l.words, tall ? 180 : 110, tall ? 4 : 2, l.words.length > 22 ? (tall ? 128 : 120) : tall ? 168 : 170, at, l.mark);
    const size = Math.min(END - head.end - 50, tall ? 700 : 440);
    const t = r(Math.min(last, Math.max(0.35, time(l.on, 0, 1))));
    cue(t);
    body += stage() + shapes(`<ellipse cx="${W / 2}" cy="${floor + 34}" rx="${size * 0.42}" ry="22" fill="${c.main}" opacity=".25"/>`) + (l.thing ? img(l.thing, W / 2, Math.min(END - size / 2, floor + 30 - size / 2), size, t, 'fx-bob', '--y:16px') : '') + head.html;
  } else {
    const head = headline(l.title, TOP, 2, tall ? 100 : 88, 0.1);
    body += stage() + head.html;
    const y0 = head.end + 40;
    if (l.layout === 'balance') {
      const sides = [l.left, l.right];
      const cx = W / 2, beam = half / 2, drop = tall ? 90 : 80;
      const tip = l.heavier === 'same' ? 0 : tall ? 120 : 100;
      const pivot = Math.max(y0 + letters * 1.9 + tip * 0.4, tall ? 430 : 300);
      const foot = floor + 30;
      const [t1, t2] = sides.map((s, i) => time(s.on, i, 3));
      const swing = r(Math.min(last, t2 + 0.55));
      const turn = r(Math.asin(tip / 2 / beam / 1.001 > 1 ? 1 : tip / 2 / beam) * 180 / Math.PI) * (l.heavier === 'left' ? -1 : 1);
      const size = Math.min(tall ? 330 : 270, foot - pivot - drop - tip / 2 - 60, half * 0.8);
      const plate = pivot + drop + size;
      deep.balance = { pivot, foot, beam, tip, drop: drop + size, plate: Math.min(beam * 0.92, size * 0.75), at: swing, way: l.heavier === 'same' ? 0 : l.heavier === 'left' ? -1 : 1 };
      body += shapes(`<path fill="${c.ink}" d="M${cx - 13} ${pivot}h26v${foot - pivot}h-26z"/><path fill="${c.ink}" d="M${cx - 130} ${foot + 14}q0-54 60-54h140q60 0 60 54z"/><g class="tilt" style="--at:${swing};transform-box:view-box;transform-origin:${cx}px ${pivot}px;rotate:${turn}deg"><rect x="${cx - beam - 14}" y="${pivot - 14}" width="${beam * 2 + 28}" height="28" rx="14" fill="${c.main}"/></g><circle cx="${cx}" cy="${pivot}" r="30" fill="${c.accent}"/>`);
      for (const [i, s] of sides.entries()) {
        const x = i ? cx + beam : cx - beam;
        const down = l.heavier === 'same' ? 0 : (l.heavier === 'left') === (i === 0) ? tip / 2 : -tip / 2;
        const at = i ? t2 : t1;
        const w = Math.min(beam * 0.92, size * 0.75);
        cue(at);
        body += `<div class="at hang" style="--at:${swing};left:0;top:0;width:${W}px;height:${H}px;translate:0 ${down}px">${shapes(`<path fill="none" stroke="${c.ink}" stroke-width="7" d="M${x} ${pivot}L${x - w} ${plate}M${x} ${pivot}L${x + w} ${plate}"/><path fill="${c.accent}" d="M${x - w - 20} ${plate}h${w * 2 + 40}q-10 46-70 46h${-(w * 2 - 100)}q-60 0-70-46z"/>`)}${s.thing && art(s.thing) ? img(s.thing, x, plate - size * (solid ? 0.48 : 0.44), size * 0.92, at) : ''}${tag(s.label, x, plate + 62, r(at + 0.2), half * 0.94)}</div>`;
        const own = deep.things.at(-1);
        // It rides on its side of the scales.
        if (solid && s.thing && art(s.thing) && own) Object.assign(own, { ride: r(-down) });
      }
      cue(swing, 'tick');
    } else if (l.layout === 'dots') {
      const box = Math.min(half - 40, END - y0 - letters * 2.1, tall ? 440 : 520);
      const top = y0 + letters * 2 + Math.max(0, (END - y0 - letters * 2 - box) / 2);
      const counts = [l.left, l.right].map((s) => Math.max(1, Math.min(64, Math.round(s.count))));
      const cols = Math.ceil(Math.sqrt(Math.max(...counts)));
      for (const [i, s] of [l.left, l.right].entries()) {
        const at = time(s.on, i, 2);
        cue(at);
        const n = counts[i], own = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / own), size = (box - 50) / cols * 0.66;
        const x0 = xs[i] - box / 2;
        const spots: [number, number, number][] = [];
        const dots = Array.from({ length: n }, (_, k) => {
          const row = Math.floor(k / own), inRow = row === rows - 1 ? n - own * (rows - 1) : own;
          const x = x0 + 25 + (box - 50) * ((k % own) + 0.5) / inRow, y = top + 25 + (box - 50) * (row + 0.5) / rows;
          spots.push([r(x), r(y), r(size / 2)]);
          return `<g class="fx-pop" style="--at:${r(at + 0.15 + k * 0.6 / n)};--for:.35"><circle class="fx-bob" style="--y:${6 + (k % 3) * 3}px;--for:${1.1 + (k % 4) * 0.2}" cx="${r(x)}" cy="${r(y)}" r="${r(size / 2)}" fill="${i ? c.accent : c.main}"/></g>`;
        }).join('');
        (deep.boxes ??= []).push({ x: xs[i], y: top + box / 2, size: box, at, second: i > 0, dots: spots });
        body += shapes(`<rect x="${x0}" y="${top}" width="${box}" height="${box}" rx="34" fill="${c.paper}"/><rect x="${x0}" y="${top}" width="${box}" height="${box}" rx="34" fill="none" stroke="${c.ink}" stroke-width="9"/>${dots}`) + tag(s.label, xs[i], top - letters * 1.75, at, half);
      }
    } else if (l.layout === 'change') {
      const p = l.percent / 100, most = Math.max(1, 1 + p);
      const has = l.thing && art(l.thing);
      const high = Math.min(END - y0 - 60, tall ? 880 : 560);
      const w = tall ? 430 : 470, x = has ? SIDE + (tall ? 40 : 260) : W / 2 - w / 2;
      const foot = floor + 20, unit = (high - 40) / most * 0.94;
      const was = foot - unit, now = foot - unit * (1 + p);
      const at = r(Math.max(0.7, Math.min(last, time(l.on, 0, 1))));
      const right = x + w + 26;
      const room = W - SIDE / 2 - right;
      cue(at, 'whoosh');
      deep.tank = { x: x + w / 2, foot, w, h: high, was: unit, now: unit * (1 + p), at };
      deep.line = foot + 22;
      body += shapes(`<defs><clipPath id="in"><rect x="${x}" y="${foot - high}" width="${w}" height="${high}" rx="30"/></clipPath></defs><rect x="${x}" y="${foot - high}" width="${w}" height="${high}" rx="30" fill="${c.paper}" opacity=".8"/><g clip-path="url(#in)"><g class="level" style="--at:${at};--from:${r(was < now ? was - now : now < was ? was - now : 0)}px">${`<rect x="${x}" y="${now}" width="${w}" height="${high + 400}" fill="${c.water}"/><rect x="${x}" y="${now}" width="${w}" height="20" fill="${c.deep}" opacity=".5"/>`}</g><rect x="${x + 34}" y="${foot - high}" width="26" height="${high}" fill="#fff" opacity=".28"/></g><rect x="${x}" y="${foot - high}" width="${w}" height="${high}" rx="30" fill="none" stroke="${c.ink}" stroke-width="10"/><path d="M${x - 26} ${was}H${x + w + 26}" stroke="${c.ink}" stroke-width="8" stroke-dasharray="26 18" stroke-linecap="round"/>`);
      if (has) body += img(l.thing, x + w / 2, foot - Math.min(unit * (1 + Math.min(0, p)), w) * 0.5, Math.min(w * 0.72, unit * (1 + Math.min(0, p)) * 0.8), 0.15, 'fx-bob', '--y:16px');
      const big = Math.min(tall ? 190 : 220, room / (`${Math.abs(l.percent)}`.length + 2) / 0.72);
      // The old amount stands at its line; what became of it stands below.
      const mid = Math.min(was + letters * 1.7, END - big - letters * 2);
      if (room > 200) body += `<div class="at" style="left:${r(right)}px;width:${r(room)}px;top:${r(mid)}px;text-align:center;font-size:${r(big)}px;line-height:1;color:${c.main}"><span class="fx-pop" style="display:inline-block;--at:${at}">${p > 0 ? '+' : '−'}<span class="fx-count" style="--from:0;--to:${Math.round(Math.abs(l.percent))};--at:${at};--for:1.3"></span>%</span></div>`;
      else body += tag(`${p > 0 ? '+' : '−'}${Math.round(Math.abs(l.percent))}%`, x + w / 2, foot - high - letters * 1.8, at);
      if (room > 200) body += tag(l.before, right + room / 2 + 14, was - letters * 0.8, 0.3, room - 40) + tag(l.after, right + room / 2, mid + big * 1.1, r(at + 0.5), room);
      else body += tag(l.after || l.before, x + w / 2, foot - high * 0.3, at, w);
    } else if (l.layout === 'number') {
      const at = Math.min(time(l.on, 0, 1), 0.6);
      cue(at, 'tick');
      const digits = Number.isInteger(l.number) ? Math.round(l.number).toLocaleString('en-US') : String(l.number);
      const text = `${l.sign}${digits}${l.unit}`;
      const size = Math.min(tall ? 380 : 360, (W - 2 * SIDE) / (text.length * 0.6));
      const has = l.thing && art(l.thing);
      const space = END - y0, pic = has ? Math.min(tall ? 560 : 330, space - size - letters * 2.6) : 0;
      const y = y0 + Math.max(0, (space - size - letters * 2.6 - Math.max(0, pic)) / 2);
      // Only whole numbers without a mark for thousands can count.
      const counts = Number.isInteger(l.number) && Math.abs(l.number) < 1000 && l.number >= 0;
      deep.line = Math.min(END + 20, r(y + Math.max(0, pic) + size * 1.02));
      if (solid) deep.number = { sign: l.sign, unit: l.unit, digits, value: l.number, counts, at, size: r(size), y: r(y + Math.max(0, pic) + size * 0.52), font: solid.font };
      body += (pic > 120 ? img(l.thing, W / 2, y + pic / 2, pic, 0.15, 'fx-bob', '--y:16px') : '') + `<div class="at" style="left:0;width:${W}px;top:${r(y + Math.max(0, pic))}px;text-align:center;font-size:${r(size)}px;line-height:1.05;color:${c.main}${solid ? ';opacity:0' : ''}"><span class="fx-pop" style="display:inline-block;--at:${at}">${esc(l.sign)}${counts ? `<span class="fx-count" style="--from:0;--to:${l.number};--at:${at};--for:1.4"></span>` : esc(digits)}<small style="font-size:.6em">${esc(l.unit)}</small></span></div>` + tag(l.words, W / 2, y + Math.max(0, pic) + size * 1.1, r(at + 0.8));
    } else if (l.layout === 'bars') {
      const most = Math.max(...l.bars.map((b) => b.value)) || 1;
      const slot = (W - 2 * SIDE) / l.bars.length, w = Math.min(slot * 0.66, 240);
      const foot = END - letters * 1.9, high = foot - y0 - letters * 1.7;
      const best = l.bars.findIndex((b) => b.value === most);
      for (const [i, b] of l.bars.entries()) {
        const at = time(b.on, i, l.bars.length), x = SIDE + slot * (i + 0.5), h = Math.max(6, high * b.value / most);
        const size = Math.min(tall ? 66 : 60, slot / ((`${b.value}${l.unit}`.length + 0.5) * 0.58));
        cue(at, 'tap');
        (deep.bars ??= []).push({ x: r(x), foot, w: r(w), h: r(h), at, best: i === best });
        deep.line = foot;
        body += shapes(`<rect class="fx-up" style="--at:${at};--for:.8" x="${r(x - w / 2)}" y="${r(foot - h)}" width="${r(w)}" height="${r(h)}" fill="${i === best ? c.accent : c.main}"/>`) + `<div class="at" style="left:${r(x - slot / 2)}px;width:${r(slot)}px;top:${r(foot - h - size * 1.3)}px;text-align:center;font-size:${r(size)}px;line-height:1.1"><span class="fx-in" style="display:inline-block;--at:${r(at + 0.5)};--y:20px">${esc(`${b.value.toLocaleString('en-US')}${l.unit}`)}</span></div>` + tag(b.label, x, foot + 20, at, slot * 0.98, tall ? 46 : 42);
      }
    } else if (l.layout === 'versus') {
      const sides = [l.left, l.right], most = Math.max(...sides.map((s) => s.facts.length)), row = letters * (tall ? 2.35 : 1.75);
      const size = Math.min(half * 0.8, END - y0 - letters * 2.2 - most * row, 400);
      const y = y0 + (END - y0 - size - letters * 2.2 - most * row) / 2 + size / 2;
      const has = sides.flatMap((s) => [s.on, ...s.facts.map((f) => f.on)]);
      body += shapes(`<path class="fx-draw" pathLength="1" style="--at:.1;--for:.7" fill="none" stroke="${c.ink}" stroke-opacity=".3" stroke-width="8" stroke-linecap="round" d="M${W / 2} ${r(y - size / 2)}V${r(y + size / 2 + letters * 2 + most * row)}"/>`);
      // All of them as large as the longest allows, upright in two lines.
      const px = Math.min(letters * (tall ? 0.9 : 1), (tall ? 1.7 : 1) * half * 0.94 / (Math.max(1, ...sides.flatMap((s) => s.facts.map((f) => f.text.length))) * 0.58));
      let k = 0;
      for (const [i, s] of sides.entries()) {
        const t = time(s.on, k++, has.length);
        cue(t);
        if (!solid) body += shapes(`<circle class="fx-pop" style="--at:${t};--for:.5" cx="${xs[i]}" cy="${r(y)}" r="${r(size * 0.5)}" fill="${c.paper}"/>`);
        if (s.thing) body += img(s.thing, xs[i], y, size * (solid ? 0.86 : 0.72), t, 'fx-bob', '--y:12px');
        (deep.steps ??= []).push({ x: r(xs[i]), y: r(y + size / 2), w: r(size * 0.8) });
        body += tag(s.label, xs[i], y + size / 2 + letters * 0.6, r(t + 0.2), half * 0.96);
        for (const [j, f] of s.facts.entries()) {
          const at = time(f.on, k++, has.length);
          cue(at, 'tick');
          body += `<div class="at" style="left:${r(xs[i] - half / 2)}px;width:${r(half)}px;top:${r(y + size / 2 + letters * 2.5 + j * row)}px;text-align:center;font-size:${r(px)}px;line-height:1.12;text-wrap:balance"><span class="fx-in" style="display:inline-block;--at:${at};--y:20px">${esc(f.text)}</span></div>`;
        }
      }
    } else if (l.layout === 'cycle') {
      const n = l.steps.length, room = END - y0;
      const size = Math.min(room * 0.3, tall ? 235 : 260), under = letters * 1.9;
      const cy = y0 + (room - under) / 2, ry = (room - under - size) / 2, rx = Math.min((W - 2 * SIDE - size) / 2, ry * 1.9);
      const spots = l.steps.map((_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return { x: W / 2 + rx * Math.cos(a) * (n === 3 ? 1.1 : 1), y: cy + ry * (n === 3 && i ? 1 : Math.sin(a)) }; });
      const join = (i: number, j: number, t: number) => {
        const a = spots[i], b = spots[j], dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy);
        // A label stands below its thing: the arrow keeps away from it.
        const gap = (p: { x: number }, down: boolean) => Math.min(far * 0.42, size * (down && Math.abs(dx) < Math.abs(dy) * 2.5 ? 0.88 : 0.62));
        const g1 = gap(a, dy > 10), g2 = gap(b, dy < -10);
        arrow({ x: a.x + dx * g1 / far, y: a.y + dy * g1 / far }, { x: b.x - dx * g2 / far, y: b.y - dy * g2 / far }, t);
      };
      for (const [i, s] of l.steps.entries()) {
        const t = time(s.on, i, n + 1), p = spots[i];
        cue(t);
        if (i) join(i - 1, i, t);
        if (s.thing) body += img(s.thing, p.x, p.y, size, t, 'fx-bob', '--y:10px');
        body += tag(s.label, p.x, p.y + size / 2 + 12, r(t + 0.2), tall ? 300 : 380, letters * 0.9);
      }
      // And it starts over.
      const over = r(Math.min(last, before + 0.9));
      cue(over, 'whoosh');
      join(n - 1, 0, over);
    } else {
      const n = l.steps.length;
      // Upright, more than two stand in a zigzag, so that each stays large.
      const zig = tall && n > 2;
      const slot = zig ? (END - y0) / n : (W - 2 * SIDE) / n;
      const size = zig ? Math.min(slot * 0.98, 380) : Math.min(slot * 0.74, END - y0 - letters * 2.4, 440);
      const at = (i: number) => (zig ? { x: i % 2 ? W * 0.66 : W * 0.3, y: y0 + slot * (i + 0.5) } : { x: SIDE + slot * (i + 0.5), y: Math.min(floor - size / 2, y0 + (END - y0 - letters * 2) / 2) });
      for (const [i, s] of l.steps.entries()) {
        const t = time(s.on, i, n), p = at(i);
        cue(t);
        if (i) {
          const a = at(i - 1), dx = p.x - a.x, dy = p.y - a.y, far = Math.hypot(dx, dy), cut = size * (zig ? 0.42 : 0.56);
          arrow({ x: a.x + dx * cut / far, y: a.y + dy * cut / far }, { x: p.x - dx * cut / far, y: p.y - dy * cut / far }, t);
        }
        if (s.thing) body += img(s.thing, p.x, p.y, size, t, 'fx-bob', '--y:12px');
        if (!zig) (deep.steps ??= []).push({ x: r(p.x), y: r(p.y + size / 2 + 14), w: r(size * 0.8) });
        body += zig ? tag(s.label, i % 2 ? W * 0.27 : W * 0.7, p.y - letters * (i % 2 ? 0.1 : 0.9), r(t + 0.2), W * 0.42) : tag(s.label, p.x, p.y + size / 2 + 26, r(t + 0.2), slot * 0.98);
      }
    }
  }
  // Calmer or livelier: how far things bob, drift and rock. When they arrive stays with the words.
  const move = tweak.move ?? 1;
  if (move !== 1) {
    body = body.replace(/--(x|y|turn):(-?[\d.]+)(px|deg)/g, (_all, k: string, n: string, unit: string) => `--${k}:${r(Number(n) * move)}${unit}`);
    for (const t of deep.things) for (const k of ['bob', 'way', 'turn'] as const) if (t[k]) t[k] = r(t[k]! * move);
  }
  if (solid) deep.tweak = { light: tweak.light ?? 1, camera: tweak.camera ?? 1 };
  return { sounds, ...(solid ? { scene: deep } : {}), html: `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="base.css"><link rel="stylesheet" href="look.css"></head><body>${body}${solid ? `${[...new Set(deep.people?.map((p) => p.who))].map((w) => `<script src="people-${w}.js"></script>`).join('')}<script>window.solid=${JSON.stringify(deep).replace(/</g, '\\u003c')}</script><script src="solid.js"></script>` : ''}</body></html>` };
}
