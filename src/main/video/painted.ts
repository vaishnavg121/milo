import { z } from 'zod';
import type { Video, VideoCue, VideoPainted, VideoScene } from '../../shared/videos';
import { CAMERAS, HITS, WEATHERS, type Painted } from './paint';
import type { Said } from './words';

/**
 * Films like an anime: a model that makes pictures paints each shot, and Milo moves them (paint.ts). Another model is the
 * director. It first decides the manner and the people of the whole film, and the same words then describe a person in every shot.
 */
export const MANNERS = {
  feature: { about: 'wide skies, light, longing, journeys, nature, everyday wonder', palette: 'sunset', begin: 'A frame of a luminous modern anime feature film.', end: 'Thin precise lineart, clean two-tone cel shadows, lavishly detailed painted background, bloom and light haze.' },
  tender: { about: 'quiet feelings, music, school, home, memories', palette: 'clay', begin: 'A frame of a tender anime drama series.', end: 'Delicate lineart, soft warm light from one side, gentle cel shadows, painted background with fine detail, shallow depth, specks of dust in the light.' },
  thriller: { about: 'minds against each other, secrets, crime, technology, guilt', palette: 'night', begin: 'A frame of a dark psychological thriller anime.', end: 'Sharp angular inked lineart, hard-edged black shadows, one strip of hard light, muted slate, bone and black with one red accent.' },
  battle: { about: 'fights, legends, sport, a great effort', palette: 'ice', begin: 'Key frame of a fight in a big-budget anime film.', end: 'Bold ink outlines of changing thickness, crisp two-tone cel shading, painted background, dramatic contrast, strong foreshortening.' },
} as const;
type Manner = keyof typeof MANNERS;

const word = (max: number) => z.string().trim().max(max).nullish().catch(null).transform((t) => t || '');
const pick = <T extends string>(list: readonly [T, ...T[]], other: T) => z.enum(list).catch(other);
export const MOST_SHOTS = 6;
export const paintedLayout = z.object({
  layout: z.literal('painted'), title: word(36),
  shots: z.array(z.object({
    picture: z.string().trim().min(20).max(900), camera: pick(CAMERAS, 'in'), weather: pick(WEATHERS, 'none'), hit: pick(HITS, 'none'),
    way: z.number().min(-360).max(360).nullish().catch(null).transform((w) => w ?? 20), on: word(40),
  })).min(1).transform((s) => s.slice(0, MOST_SHOTS)),
});
export type PaintedLayout = z.infer<typeof paintedLayout>;
type Shot = PaintedLayout['shots'][number];

export const castSchema = z.object({
  manner: z.enum(Object.keys(MANNERS) as [Manner, ...Manner[]]),
  place: z.string().trim().min(10).max(300),
  people: z.array(z.object({ name: z.string().trim().regex(/^\p{L}[\p{L}'-]{1,19}$/u), looks: z.string().trim().min(20).max(360) })).max(4).nullish().catch(null).transform((p) => p || []),
});
const story = (v: Video) => `The film is about: ${v.idea.slice(0, 1500)}\nIts scenes:\n${v.scenes.map((s, i) => `${i + 1}. ${s.title}: ${s.show.slice(0, 400)}`).join('\n')}`;
export const castRequest = (v: Video) => `You are the director of a short film that looks like a Japanese animated film. A model paints each shot by itself and remembers nothing, so you decide now how everything looks, in words that are then used in every picture.

${story(v)}

Answer with one JSON object and nothing else:
{
  "manner": "${Object.entries(MANNERS).map(([k, m]) => `${k} (${m.about})`).join(', ')}",
  "place": "where and when it happens, in one line of English: landscape or room, season, time of day, light",
  "people": [{ "name": "one short invented first name", "looks": "20 to 40 words in English that a painter needs to draw the same person each time: age, girl, boy, woman or man, or what kind of creature; length, colour and cut of the hair; colour of the eyes; each piece of clothing with its plain colour and no pattern; one thing that is always recognized, such as a white scarf; what they always carry" }]
}
At most four people or creatures, only those who are seen, the most important one first. An empty list when nobody is. All of them are invented: no real person, no figure from a film, a series or a game, and no name of an artist, a studio or a work anywhere. Everybody is fully dressed.`;

/** The words for the painter. A name stands for the same description in each picture. */
export function promptOf(c: VideoPainted, shot: Pick<Shot, 'picture'>): string {
  const m = MANNERS[c.manner as Manner] ?? MANNERS.feature;
  let said = shot.picture;
  for (const p of c.people) {
    let first = true;
    said = said.replace(new RegExp(`(?<![\\p{L}\\p{N}])${p.name}(?:['’]s)?(?![\\p{L}\\p{N}])`, 'giu'), (hit) => {
      const own = /['’]s$/.test(hit);
      if (!first) return own ? 'their' : 'the same one';
      first = false;
      return own ? `(${p.looks})'s` : `(${p.looks})`;
    });
  }
  return `${m.begin} ${said.replace(/\s+/g, ' ')} ${c.place}. ${m.end} No text, no letters, no logo.`;
}

const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const LEAST = { none: 1.2, dash: 0.45, slash: 0.5, impact: 0.75 } as const;
/** When each shot begins: at its word, and the others share the time between. What does not fit any more is left out. */
export function times(shots: Shot[], seconds: number, said: Said[]): number[] {
  let most = shots.length;
  const least = (n: number) => shots.slice(0, n).reduce((a, s) => a + LEAST[s.hit], 0);
  while (most > 1 && least(most) > seconds) most--;
  const some = shots.slice(0, most);
  let after = -1;
  const fixed = some.map((s, i) => {
    if (!i) return 0;
    const w = plain(s.on.split(/\s+/)[0] || '');
    const hit = w ? said.find((x) => plain(x.text) === w && x.from > after) : undefined;
    if (hit) after = hit.from;
    return hit ? Math.max(0, hit.from - 0.12) : null;
  });
  const at = fixed.map((f) => f ?? 0);
  const long = (s: Shot) => (s.hit === 'none' ? 2 : LEAST[s.hit] + 0.1);
  for (let i = 1; i < at.length; i++) {
    if (fixed[i] !== null) continue;
    let end = i;
    while (end < at.length && fixed[end] === null) end++;
    const from = at[i - 1], until = end < at.length ? fixed[end]! : seconds, all = some.slice(i - 1, end).reduce((a, s) => a + long(s), 0);
    for (let k = i, t = from; k < end; k++) at[k] = t += ((until - from) * long(some[k - 1])) / all;
    i = end;
  }
  // No shot is shorter than it takes to see it.
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + LEAST[some[i - 1].hit]);
  for (let i = at.length - 1, end = seconds; i > 0; i--) at[i] = Math.min(at[i], (end -= LEAST[some[i].hit]));
  return at.map((t) => Math.round(t * 100) / 100);
}
export const soundsOf = (shots: Pick<Painted, 'from' | 'hit'>[]): VideoCue[] =>
  shots.flatMap((s): VideoCue[] => (s.hit === 'dash' ? [{ cue: 'whoosh', at: s.from }] : s.hit === 'slash' ? [{ cue: 'whoosh', at: s.from }, { cue: 'clink', at: s.from + 0.06 }] : s.hit === 'impact' ? [{ cue: 'thud', at: s.from }, { cue: 'clink', at: s.from + 0.04 }] : [])).slice(0, 12);

export const PAINTED_LAYOUT = (people: string[]) => `The arrangement:
{ "layout": "painted", "title": "", "shots": [{ "picture": "…", "camera": "in", "weather": "none", "hit": "none", "way": 0, "on": "…" }] }
- "shots": one to ${MOST_SHOTS} painted pictures after one another with straight cuts. A quiet scene has one or two that stay for three to five seconds. A fight has four to six: the eyes or the stance, somebody rushes, the blow, the moment it lands, and how it is quiet afterwards.
- "picture": 30 to 80 words in English for the painter, who sees nothing but this. Begin with the size of the shot (extreme close-up, close-up, half figure, whole figure, wide shot) and the angle (from below, from behind, from the side), then who does what and with which face, what is in front and what is behind, and the light. One moment, one action, nobody twice. ${people.length ? `Call people only by their names (${people.join(', ')}): Milo puts in how they look, so never describe their hair or clothes.` : 'Nobody is in this film.'} Hands and feet are hard to paint: show them only where they matter. No writing, no screens with words, no film titles, no names of artists, studios or works.
- "camera": in or out (slowly nearer or back), left, right, up or down (travels), push (fast, then holds; for a sudden moment), still.
- "weather": ${WEATHERS.join(', ')}: it falls in front of the picture, so it must suit the place and stay the same while the place does.
- "hit": none; dash (somebody rushes, with lines of speed); slash (a blade or a beam goes through); impact (something is hit, the picture turns black and white for a blink and shakes). Only for real action. "way": where it goes in degrees: 0 to the right, 90 down, 180 to the left.
- "on": one word that the voice says in this scene, exactly as it is said: there the shot begins. The first begins at once. Leave it empty when nobody speaks.
- "title": at most three words, large over the picture. Only for the name of the film, in the first or the last scene; elsewhere empty.`;

export const paintedRequest = (v: Video, scene: VideoScene, c: VideoPainted, said: Said[], { used, before, now, problems = [] }: { used: string[]; before?: PaintedLayout; now: PaintedLayout | null; problems?: string[] }) => `You are the director of a short ${v.shape === 'tall' ? 'upright' : 'wide'} film that looks like a Japanese animated film. A model paints each shot, and Milo moves the camera, hair, cloth, clouds, water and weather in it. You decide which shots this scene has. Do not run anything and do not write any file.

${story(v)}
Everything happens here: ${c.place}
${c.people.length ? `Who is seen: ${c.people.map((p) => `${p.name}: ${p.looks}`).join(' | ')}` : ''}

This is scene ${v.scenes.indexOf(scene) + 1} of ${v.scenes.length}, “${scene.title}”, ${scene.seconds!.toFixed(1)} seconds long.
What should be seen: ${scene.show}
${said.length ? `The voice says: “${scene.say}”` : 'Nobody speaks in this scene.'}
${scene.wish ? `The person asked for this change: ${scene.wish}\n` : ''}${used.length ? `Shots of the other scenes: ${used.map((u) => `“${u.slice(0, 110)}”`).join('; ')}. Take other sizes and angles.\n` : ''}${before ? `The scene before ends with: “${before.shots.at(-1)!.picture.slice(0, 300)}”. Cut to something of another size.\n` : ''}
${PAINTED_LAYOUT(c.people.map((p) => p.name))}
${now ? `\nThis scene as it is now:\n${JSON.stringify(now)}\n` : ''}${problems.length ? `\nThis has to be better:\n${problems.map((p) => `- ${p}`).join('\n')}\n` : ''}
Answer with one JSON object and nothing else:
{ "scene": { "layout": "painted", … } }`;
export const paintedAnswer = z.object({ scene: paintedLayout });

/** What a model that sees says about one painted picture. All places are parts of the picture, from 0 to 1. */
const part = z.number().min(0).max(1);
const place = z.tuple([part, part, part, part]);
export const lookedSchema = z.object({
  right: z.boolean(), wrong: word(300),
  to: z.tuple([part, part]).nullish().catch(null),
  sway: z.array(z.object({ box: place, fast: z.enum(['top', 'bottom', 'left', 'right']) }).nullable().catch(null)).nullish().catch(null).transform((s) => (s || []).filter((x) => x !== null).slice(0, 5)),
  sky: part.nullish().catch(null),
  water: z.tuple([part, part]).nullish().catch(null),
  lights: z.boolean().nullish().catch(null).transform(Boolean),
});
export type Looked = z.infer<typeof lookedSchema>;
export const lookedRequest = (shot: Pick<Shot, 'picture'>, c: VideoPainted) => `The picture is one shot of an animated film. Look at it before you answer. It should show: ${shot.picture.slice(0, 900)}
${c.people.filter((p) => shot.picture.toLowerCase().includes(p.name.toLowerCase())).map((p) => `${p.name} is: ${p.looks}`).join('\n')}

First: may it be used? It may not when a face, a hand or a body is clearly broken or there twice, when somebody has other hair or clothes than described, when something else is shown, or when large letters are in it. Small things do not matter.
Then say where something can move, so that Milo can let the wind go through it. Every place is a part of the picture from 0 to 1, counted from the left and from the top.

Answer with one JSON object and nothing else:
{
  "right": true, "wrong": "when it may not be used: why, in one sentence",
  "to": [0.5, 0.4],
  "sway": [{ "box": [0.1, 0.2, 0.3, 0.25], "fast": "top" }],
  "sky": null, "water": null, "lights": false
}
"to": the point where a viewer looks: an eye, a face, or the main thing.
"sway": up to five boxes as [left, top, width, height] around what hangs or streams freely: loose hair, a scarf, a sleeve, a skirt, a curtain, grass. "fast" is the side of the box where it is held: hair is held at the top, a flag on a pole at the left or right. Never a face, a hand, a weapon, a wall, or anything stiff. [] when there is nothing.
"sky": how far down the open sky with clouds goes, or null without one. "water": where a sea, lake or river begins and ends as [top, bottom], or null. "lights": true when small lamps or lit windows are there.`;

/** What the movement is made of. What nobody looked at still gets its camera and its weather. */
export const movedBy = (shot: Shot, from: number, photo: { image: string; near: string | null; width: number; height: number }, looked: Looked | null): Painted => ({
  ...photo, from, camera: shot.camera, weather: shot.weather, hit: shot.hit, way: shot.way,
  ...(looked ? {
    ...(looked.to ? { to: looked.to } : {}), lights: looked.lights,
    // Long boxes reach over things that are stiff, and tiny ones show nothing.
    sway: looked.sway.map(({ box: [x, y, w, h], fast }) => ({ box: [x, y, Math.min(w, 1 - x), Math.min(h, 1 - y)] as [number, number, number, number], fast, much: 0.8 })).filter(({ box: [, , w, h] }) => w > 0.05 && h > 0.04 && w * h < 0.45),
    ...(looked.sky && looked.sky > 0.15 ? { sky: looked.sky } : {}), ...(looked.water && looked.water[1] > looked.water[0] + 0.05 ? { water: looked.water } : {}),
  } : {}),
});
export const kindOfPainted = (l: PaintedLayout) => `painted ${l.shots.map((s) => s.picture.split(/[.,]/)[0].slice(0, 60)).join(' | ')}`;
