import { words } from '../memoryMatch';

/**
 * What a fact is about, and which requests it helps. “Make me a landing page” shares no word with “Dislikes gradients”,
 * and still that is the fact the agent needs. By words alone, nine of nine ordinary requests got no fact at all.
 */
export type Area = 'look' | 'code' | 'text' | 'answer' | 'way';
const set = (s: string) => words(s);
/** The words of a fact that say what it is about. */
const ABOUT: Record<Area, Set<string>> = {
  look: set('design designs designing gradient gradients colour colours color colors layout layouts font fonts dark light theme themes icon icons button buttons corner corners page pages screen screens animation animations animate motion spacing contrast figma css tailwind palette rounded shadow shadows border borders picture pictures website websites panel popup popups menu menus dense pixel'),
  code: set('code coding codes test tests tested testing commit commits branch branches function functions library libraries dependency dependencies package packages npm pnpm yarn typescript javascript python react rust java golang docker git api comment comments refactor refactoring bug bugs script scripts class classes naming module modules log logs error errors schema database sql linter types component components framework frameworks'),
  text: set('draft drafts letter essay paragraph paragraphs tone wording title titles headline'),
  answer: set('answer answers explain explained explains explanation explanations example examples summary summaries brief bullet lists list table tables sentence sentences diagram diagrams quiz quizzes exercise exercises language english response responses'),
  way: set('step steps small plan plans change changes question questions ask asks review reviews check checks approve approval version versions preview warning option options choice choices'),
};
/** The words of a request that say what is wanted. */
const WANTED: Record<'look' | 'code' | 'text', Set<string>> = {
  look: set('page pages website websites site landing homepage app ui ux interface screen screens design designs redesign theme themes layout button buttons logo poster banner slide slides presentation dashboard css style styles styling icon icons animation animate colour colours color colors portfolio frontend widget menu'),
  code: set('code bug bugs fix script scripts function app website site page api endpoint server database install build deploy error crash refactor test tests program react python typescript javascript node java rust sql css html component form login backend frontend library package repo commit feature implement cli plugin bot game'),
  text: set('write letter mail email essay post article caption report story bio speech message reply resume headline newsletter blog'),
};
/** How much an area counts beside a word in common, which counts at least 0.7. */
const WEIGHT: Record<Area, number> = { look: 1, code: 1, text: 1, way: 0.5, answer: 0.4 };
const has = (a: Set<string>, b: Set<string>) => [...a].some((w) => b.has(w));

/** What a request is about. Empty when it is a question or cannot be told. */
export const wantedIn = (asked: string) => {
  const w = words(asked);
  return (Object.keys(WANTED) as (keyof typeof WANTED)[]).filter((a) => has(w, WANTED[a]));
};
/** What a fact has to do with what is wanted, and how much that counts. How answers should read helps with everything, so it counts least. */
export function areaFit(fact: string, wanted: ReturnType<typeof wantedIn>): { area: Area; weight: number } | null {
  const w = words(fact);
  const about = (Object.keys(ABOUT) as Area[]).filter((a) => has(w, ABOUT[a]));
  const area = about.find((a) => a === 'answer' || (a === 'way' ? wanted.length > 0 : wanted.includes(a)));
  return area ? { area, weight: WEIGHT[area] } : null;
}
