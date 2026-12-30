/**
 * Posts that a routine prepares for the user's own LinkedIn profile or X account. An agent only writes a text into the folder of
 * its run. Milo publishes it, by the user's rule and through the official way of each service, and no model sees a key.
 */
export const POST_PLACES = {
  linkedin: { name: 'LinkedIn', file: 'post-linkedin.txt', most: 3000, home: 'https://www.linkedin.com/feed/' },
  x: { name: 'X', file: 'post-x.txt', most: 280, home: 'https://x.com/intent/tweet' },
} as const;
export type PostPlace = keyof typeof POST_PLACES;
export const PLACES = Object.keys(POST_PLACES) as PostPlace[];
/** A picture that goes with the post, when a step made one. */
export const POST_PICTURE = /^picture\.(png|jpe?g|webp)$/i;

/** `unsure`: it was sent, but no answer came, so it may be there. Milo never sends such a one again by itself. */
export type PostState = 'draft' | 'posting' | 'posted' | 'unsure' | 'dropped';
export type RoutinePost = {
  id: string;
  routineId: string;
  runId: string;
  place: PostPlace;
  text: string;
  /** What the agents wrote, before the user changed it. */
  first: string;
  /** Its file in the folder of the run. */
  picture?: string;
  state: PostState;
  /** What went wrong, in plain words. */
  note: string;
  at: string;
  /** Milo posts it by itself then. */
  from?: string;
  postedAt?: string;
  url?: string;
  /** The user posted it without Milo. */
  byHand?: true;
  reminded?: true;
};
/** Whether Milo can post there. Never a key or a part of one. */
export type PostAccount = { place: PostPlace; /** The user's own app at the service is known here. */ app: boolean; name: string; connected: boolean; connecting: boolean; /** The sign-in ends then. */ until: string | null; note: string };
export type PostMoney = { /** The most that X may cost in a month, in dollars. 0: Milo does not post there. */ most: number; spent: number };

/** X, since 2026: a post, and one with a link in it. The console there shows what was really taken. */
export const X_COST = { post: 0.015, link: 0.2, look: 0.005 } as const;
/** Where the services send the user back after signing in. The same every time, because it has to be entered there. */
export const POST_PORT = 47831;
export const POST_BACK: Record<PostPlace, string> = { linkedin: `http://localhost:${POST_PORT}/callback`, x: `http://127.0.0.1:${POST_PORT}/callback` };

/** Where the user makes their own app. */
export const POST_CONSOLE: Record<PostPlace, string> = { linkedin: 'https://www.linkedin.com/developers/apps', x: 'https://console.x.com' };

/** A web address as X finds it, also one without https. */
const LINKS = /https?:\/\/[^\s]+|(?<![\w@.-])(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|ai|app|co|in|de|uk|eu|me|info|edu|gov|tv|ly|gg|xyz)\b(?:\/[^\s]*)?/giu;
export const hasLink = (text: string) => text.search(LINKS) >= 0;
export const xCost = (text: string) => (hasLink(text) ? X_COST.link : X_COST.post);
const light = (code: number) => code <= 4351 || (code >= 8192 && code <= 8205) || (code >= 8208 && code <= 8223) || (code >= 8242 && code <= 8247);
/** How long the service says that a text is. On X a link counts 23, and an emoji or a Chinese letter 2. */
export function postLength(text: string, place: PostPlace): number {
  const plain = text.normalize('NFC').trim();
  if (place !== 'x') return plain.length;
  let n = 0;
  const rest = plain.replace(LINKS, () => ((n += 23), ''));
  for (const { segment } of new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(rest))
    n += /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment) ? 2 : [...segment].reduce((sum, c) => sum + (light(c.codePointAt(0)!) ? 1 : 2), 0);
  return n;
}
/** Why it cannot go out as it is; empty when it can. */
export function wrongPost(text: string, place: PostPlace): string {
  const { name, most } = POST_PLACES[place];
  const long = postLength(text, place);
  return !text.trim() ? 'There is no text.' : long > most ? `It is ${long - most} characters too long for ${name}.` : '';
}
/** The user's words for a place in a plan: "LinkedIn and X". */
export const placesText = (places: PostPlace[]) => places.map((p) => POST_PLACES[p].name).join(' and ');
/** X's own page with the text filled in, where the user presses Post. */
export const xPage = (text: string) => `${POST_PLACES.x.home}?text=${encodeURIComponent(text)}`;
