import { z } from 'zod';
import type { VideoCue } from '../../shared/videos';

/**
 * Videos drawn like an anime series (`resources/ink.js`, src/scene2d/ink.js): a model chooses one to four shots for a scene, who is
 * in them, where and at which spoken word each begins. Milo draws them, cuts once more where one would stand too long, and adds the sounds.
 */
export const SHOTS = ['eyes', 'stand', 'back', 'portrait', 'think', 'run', 'strike', 'versus', 'thing'] as const;
export const INK_PLACES = ['night', 'dusk', 'day', 'rain', 'snow', 'city', 'room'] as const;
export const POWERS = ['water', 'fire', 'lightning', 'petals', 'ink'] as const;
export const INK_FACES = ['calm', 'happy', 'angry', 'sad', 'surprised', 'cold'] as const;
const CAST = ['shino', 'fumiriya', 'vivi', 'victoria', 'vita'] as const;

const pick = <T extends string>(list: readonly [T, ...T[]]) => z.enum(list).nullish().catch(null).transform((x) => x ?? undefined);
const word = (max: number) => z.string().trim().max(max).nullish().catch(null).transform((t) => t || '');
export const shotsLayout = z.object({
  layout: z.literal('shots'), title: word(36),
  shots: z.array(z.object({
    shot: z.enum(SHOTS), who: pick(CAST), other: pick(CAST), face: pick(INK_FACES), place: pick(INK_PLACES), power: pick(POWERS),
    sword: z.boolean().nullish().catch(null).transform(Boolean), thing: word(60), on: word(40),
  })).min(1).transform((s) => s.slice(0, 4)),
});
export type ShotsLayout = z.infer<typeof shotsLayout>;

export const SHOTS_LAYOUT = (cast: string) => `- shots: one to four shots that follow each other with straight cuts, as in an anime series. A new one about every two seconds keeps it alive.
  { "layout": "shots", "title": "", "shots": [{ "shot": "eyes", "who": "shino", "face": "angry", "on": "…" }, { "shot": "strike", "who": "shino", "power": "water", "on": "…" }] }
  "shot": eyes (a band of light falls on two eyes that open: a start, a decision), stand (the whole figure before the sky, seen from below), back (from behind, before something wide: a goal, an end, being alone), portrait (head and shoulders, says the words with a moving mouth), think (the same with a hand at the chin, only for somebody who really wonders), run (towards us through lines of speed: hurry, effort), strike (a cut with a sword, followed by its "power"; only in stories about a fight or for a great effort), versus (two pairs of eyes, "who" against "other"), thing (one "thing", very large: what is being spoken of).
  "who" and "other": ${cast}. "face": ${INK_FACES.join(', ')}. "place": ${INK_PLACES.join(', ')} (city and room are at night). "power": water, fire, lightning, petals, ink (black brush strokes on paper). "sword": true only when somebody carries one in this story. "on": one word that the voice says in this scene, exactly as it is said: there the shot begins; the first begins at once.
  "title" is at most three words, stands large below, and is for the name of the film or of a part. Only the first scene has one; elsewhere it is empty.`;

export type InkShot = { shot: 'eyes' | 'stand' | 'back' | 'portrait' | 'run' | 'strike' | 'versus' | 'thing'; at: number; who?: string; other?: string; face: string; place: string; power: string; sword?: boolean; think?: boolean; thing?: string; /** The same once more, seen from elsewhere. */ v: number };
export type InkScene = { W: number; H: number; seconds: number; talks: [from: number, to: number][]; shots: InkShot[]; pictures: Record<string, string>; tweak?: { light?: number } };

/** Nobody stands still for longer than this. */
const LONG = 3.4;
/** No shot is shorter, and a blow or eyes that open need their time. */
const SHORT = 0.9;
const LEAST: Partial<Record<(typeof SHOTS)[number], number>> = { strike: 2, eyes: 1.5, versus: 1.5, run: 1.2 };
export const kindOfShots = (l: ShotsLayout) => `shots ${l.shots.map((s) => [s.shot, s.who, s.shot === 'thing' ? s.thing : s.shot === 'strike' ? s.power : s.place].filter(Boolean).join(' ')).join(', ')}`;

/** What a model is told about the other scenes of the same film. */
export const filmSoFar = (used: ShotsLayout[], before?: ShotsLayout) => {
  const seen = new Set(used.flatMap((l) => l.shots.map((s) => s.shot))), fresh = SHOTS.filter((s) => !seen.has(s)), place = before?.shots.findLast((s) => s.place)?.place, last = before?.shots.at(-1)?.shot;
  return [
    used.length ? `The other scenes show: ${used.map(kindOfShots).join('; ')}.` : 'This is the first scene to be drawn: begin with something that makes people stay.',
    place ? `The scene before this one is in the place “${place}”. Stay there, unless the story itself goes somewhere else or a new day comes.` : '',
    last ? `It ends with the shot “${last}”, so begin with another one.` : '',
    fresh.length && used.length ? `Not seen in this film yet: ${fresh.join(', ')}. Take one of them where it fits the words.` : '',
  ].filter(Boolean).join(' ');
};
/** A person as a flat drawing looks wrong beside the cast. */
export const noThing = (name: string) => /silhouette|^(?:man|woman|person|people|boy|girl|child|baby|old|prince|princess|ninja|older)(?:-|$)/.test(name);

/** When each shot begins, with everything that the model left out. */
export function plan(l: ShotsLayout, seconds: number, time: (on: string, i: number, of: number) => number, again: number): { shots: InkShot[]; sounds: VideoCue[] } {
  const shots: InkShot[] = [];
  let who: string = l.shots.find((s) => s.who)?.who || 'shino', place: string = l.shots.find((s) => s.place)?.place || 'dusk';
  for (const [i, s] of l.shots.entries()) {
    const last = shots.at(-1), early = i ? time(s.on, i, l.shots.length) : 0, at = last ? Math.max(early, Math.round((last.at + (LEAST[last.shot] || SHORT)) * 100) / 100) : 0;
    if (at > seconds - (LEAST[s.shot] || SHORT) && i) continue;
    who = s.who || who;
    place = s.place || place;
    const shot = s.shot === 'think' ? 'portrait' : s.shot;
    shots.push({ shot, at, face: s.face || (shot === 'strike' || shot === 'run' || shot === 'versus' ? 'angry' : 'calm'), place, power: s.power || 'water', v: again, ...(shot === 'thing' ? { thing: s.thing } : { who }), ...(shot === 'versus' ? { other: s.other || (who === 'shino' ? 'fumiriya' : 'shino') } : {}), ...(s.sword || shot === 'strike' ? { sword: true } : {}), ...(s.shot === 'think' ? { think: true } : {}) });
  }
  // A shot that would stand too long is cut once more: nearer, from the other side, or how somebody stands after the blow.
  const all = shots.flatMap((s, i) => {
    const until = shots[i + 1]?.at ?? seconds, long = until - s.at;
    if (long <= LONG || s.shot === 'thing') return [s];
    const parts = Math.ceil(long / LONG);
    return Array.from({ length: parts }, (_, k): InkShot => k === 0 ? s : {
      ...s, at: Math.round((s.at + (long * k) / parts) * 100) / 100, v: s.v + k,
      ...(s.shot === 'strike' || s.shot === 'run' || s.shot === 'versus' ? { shot: k % 2 ? 'portrait' : 'stand', sword: s.sword, other: undefined } : s.shot === 'eyes' ? { shot: 'portrait' } : s.shot === 'back' ? { shot: 'portrait' } : s.shot === 'stand' ? { shot: k % 2 ? 'portrait' : 'stand' } : {}),
    });
  });
  const sounds = all.flatMap((s): VideoCue[] => s.shot === 'strike' ? [{ cue: 'whoosh', at: s.at + 0.2 }, { cue: 'thud', at: s.at + 0.42 }, { cue: s.power === 'water' ? 'splash' : 'clink', at: s.at + 0.46 }] : s.shot === 'eyes' && !s.v ? [{ cue: 'chime', at: s.at + 0.8 }] : s.shot === 'versus' ? [{ cue: 'clink', at: s.at + 0.5 }] : s.shot === 'thing' ? [{ cue: 'pop', at: s.at + 0.1 }] : s.shot === 'run' ? [{ cue: 'whoosh', at: s.at }] : []).slice(0, 7).map((c) => ({ ...c, at: Math.round(c.at * 100) / 100 }));
  return { shots: all, sounds };
}
/** Who is seen: their files have to lie beside the page. */
export const castOf = (l: ShotsLayout): string[] => [...new Set(plan(l, 60, (_on, i) => i * 2, 0).shots.flatMap((s) => [s.who, s.other]).filter((w): w is string => Boolean(w)))];
