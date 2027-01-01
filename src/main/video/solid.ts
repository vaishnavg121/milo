/**
 * What `resources/solid.js` (src/scene3d/kit.js) draws in real 3D. Everything stands in the pixels of the picture, as in flat:
 * the page's words and the captions fit both.
 */
export type SolidThing = {
  /** The name of a drawing. A few are built as real bodies: a fish swims, ice is glass. */ thing: string;
  /** The flat drawing that gets a thickness, or the person's own picture as data. */ svg?: string; photo?: string;
  x: number; y: number; size: number; at: number; z?: number;
  /** Where it comes from, how far it drifts, how much it bobs, in pixels, and how far it rocks, in degrees. */ from?: number; way?: number; bob?: number; turn?: number;
  /** It stands on a side of the scales that goes up (plus) or down by so much. */ ride?: number;
};
export type SolidScene = {
  W: number; H: number; seconds: number; again: number;
  place: 'studio' | 'water' | 'ice' | 'land' | 'room'; /** The ground, the water or the table. */ line: number; /** Below the headline. */ top: number; /** No sun or moon in the background. */ bare?: boolean;
  c: Record<string, string>;
  things: SolidThing[];
  balance?: { pivot: number; foot: number; beam: number; tip: number; drop: number; plate: number; at: number; way: number };
  boxes?: { x: number; y: number; size: number; at: number; second: boolean; dots: [x: number, y: number, r: number][] }[];
  tank?: { x: number; foot: number; w: number; h: number; was: number; now: number; at: number };
  bars?: { x: number; foot: number; w: number; h: number; at: number; best: boolean }[];
  arrows?: { x1: number; y1: number; x2: number; y2: number; at: number }[];
  steps?: { x: number; y: number; w: number }[];
  number?: { sign: string; unit: string; digits: string; value: number; counts: boolean; at: number; size: number; y: number; font: string };
  /** People in the style of anime. `size` is from the feet to the top of the head, `turn` where they look: -1 to the left of the picture, 1 to the right. */
  people?: { who: string; x: number; foot: number; size: number; face: string; turn: number; /** When the mouth moves. */ talks: [from: number, to: number][]; does: { act: string; /** 1: the arm on the right of the picture. */ side: 1 | -1; at: number; until: number }[] }[];
  tweak?: { light?: number; camera?: number };
};
