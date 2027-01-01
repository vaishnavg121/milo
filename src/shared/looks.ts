import { hueOf, tone } from './tones';

/**
 * Milo's calm palettes. Each one brings its own ground, text, accents and the colours of the moving dots, unlike the
 * presets in appearance.ts, whose grounds are nearly grey. A look is [name, hue of the ground, its colourfulness, ...colours],
 * and a colour is [hue in degrees, colourfulness in OKLab, lighter or darker than the others].
 */
type Hue = [hue: number, chroma: number, lighter?: number];
type Look = [name: string, hue: number, chroma: number, ...colours: Hue[]];
const LIST: [name: string, about: string, looks: Look[]][] = [
  ['One tone', 'One quiet colour everywhere.', [
    ['Peach', 50, .010, [50, .042]], ['Apricot', 65, .009, [68, .043]], ['Buttercream', 88, .008, [90, .036]], ['Sand', 78, .008, [80, .025]], ['Clay', 38, .010, [40, .042]], ['Warm Mocha', 50, .010, [55, .032]], ['Pistachio', 122, .009, [122, .038]], ['Sage', 145, .009, [143, .026]], ['Eucalyptus', 172, .010, [170, .028]], ['Seafoam', 180, .010, [180, .034]], ['Glacier', 222, .011, [222, .030]], ['Baby Blue', 245, .012, [243, .038]], ['Periwinkle', 275, .014, [275, .044]], ['Wisteria', 302, .012, [302, .041]], ['Mauve', 332, .010, [332, .034]], ['Sakura', 0, .010, [2, .036]]]],
  ['One colour, different shades', 'The same colour from deep to pale.', [
    ['Nordic Blue', 250, .016, [248, .045], [248, .05, -22], [248, .025, 10]], ['Teal Mint', 188, .013, [184, .038], [186, .045, -22], [180, .022, 10]], ['Forest & Olive', 140, .013, [132, .038], [138, .042, -22], [120, .024, 10]], ['Burgundy Rose', 8, .014, [8, .046], [10, .062, -24], [6, .024, 10]], ['Royal Violet', 298, .015, [298, .046], [296, .055, -22], [300, .022, 10]], ['Blush Pink', 355, .011, [355, .042], [353, .046, -20], [358, .020, 10]], ['Cocoa', 50, .012, [52, .038], [46, .045, -24], [64, .022, 11]], ['Ink Blue', 265, .018, [262, .038], [264, .055, -26], [258, .018, 10]], ['Moss Shades', 125, .012, [122, .036], [128, .04, -24], [112, .024, 10]], ['Plum Shades', 330, .014, [330, .038], [328, .05, -24], [335, .018, 10]], ['Honey', 80, .010, [80, .046], [72, .05, -22], [90, .026, 9]], ['Slate Shades', 255, .010, [252, .018], [254, .022, -24], [250, .010, 10]]]],
  ['Two tones', 'Two calm colours that belong together.', [
    ['Smoky Lavender', 300, .010, [300, .030], [250, .020]], ['Midnight Slate', 262, .016, [252, .034], [285, .026]], ['Sage & Clay', 130, .008, [143, .028], [42, .040]], ['Dusk Blue & Sand', 250, .012, [245, .036], [75, .034]], ['Mauve & Moss', 335, .009, [335, .034], [128, .028]], ['Lemon Mint', 150, .009, [165, .034], [98, .036]], ['Rose & Slate', 250, .009, [8, .038], [250, .024]], ['Teal & Terracotta', 195, .012, [192, .034], [38, .046]], ['Lilac & Olive', 295, .010, [298, .036], [112, .032]], ['Cocoa & Sky', 48, .010, [52, .036], [235, .032]], ['Plum & Honey', 330, .012, [332, .038], [78, .042]], ['Fern & Cream', 140, .011, [140, .038], [88, .026]], ['Ink & Blush', 268, .017, [268, .034], [358, .034]], ['Stone & Rose', 60, .005, [60, .012], [5, .036]]]],
  ['Three tones', 'Three colours, side by side in the dots.', [
    ['Halftone', 285, .013, [275, .046], [312, .042], [352, .036]], ['Cotton Candy', 312, .011, [352, .038], [238, .034], [305, .036]], ['Sherbet', 32, .010, [32, .040], [80, .038], [352, .036]], ['Mermaid', 212, .012, [188, .034], [285, .036], [158, .032]], ['Northern Sky', 255, .014, [165, .036], [262, .040], [312, .036]], ['Dawn', 300, .011, [30, .036], [68, .034], [312, .036]], ['Dusk Trio', 280, .014, [286, .040], [42, .038], [255, .036]], ['Hydrangea', 268, .013, [260, .040], [322, .036], [228, .032]], ['Rose Quartz', 335, .010, [10, .032], [262, .030], [335, .028]], ['Apricot Sky', 250, .011, [62, .038], [238, .032], [28, .034]], ['Fig', 338, .012, [345, .036], [300, .032], [38, .032]], ['Lagoon Mist', 202, .011, [196, .032], [236, .034], [95, .028]], ['Crimson Rose', 15, .012, [18, .044], [2, .038], [48, .036]], ['Desert Evening', 35, .010, [40, .042], [75, .034], [320, .030]], ['Pond', 165, .010, [170, .030], [125, .032], [215, .030]], ['Old Paper', 75, .008, [75, .032], [30, .032], [145, .022]]]],
  ['Several colours', 'Four or five soft colours, like a faded painting.', [
    ['Wildflowers', 130, .008, [330, .036], [90, .036], [145, .032], [265, .036]], ['Faded Rainbow', 280, .008, [15, .036], [75, .036], [145, .032], [230, .034], [300, .036]], ['Still Life', 60, .008, [40, .038], [85, .032], [130, .026], [220, .024], [350, .030]], ['Tide Pool', 210, .011, [195, .034], [165, .032], [255, .034], [40, .034]], ['Autumn Park', 50, .010, [35, .044], [65, .042], [95, .038], [130, .032]], ['Spring Window', 160, .008, [355, .034], [120, .032], [200, .030], [85, .034]], ['Evening City', 272, .014, [265, .038], [310, .036], [25, .038], [70, .036]], ['Glass Garden', 185, .010, [150, .032], [190, .032], [235, .032], [285, .034], [330, .032]], ['Linen Stripes', 75, .006, [75, .024], [20, .028], [250, .022], [145, .022]], ['Coral Reef', 220, .011, [25, .040], [60, .036], [185, .034], [225, .034]], ['Lavender Field', 300, .010, [300, .038], [275, .036], [120, .030], [85, .032]], ['Quilt', 0, .008, [0, .034], [50, .034], [165, .030], [245, .034], [320, .032]]]],
  ['Grey with one accent', 'Everything stays neutral, and one colour stands out softly.', [
    ['Modern Neutral', 265, .003, [265, .006], [265, .005, -18], [265, .004, 8]], ['Grey & Sage', 145, .003, [145, .034], [145, .004], [145, .004, -16]], ['Grey & Blue', 250, .004, [248, .042], [250, .005], [250, .005, -16]], ['Grey & Rose', 0, .003, [5, .042], [0, .004], [0, .004, -16]], ['Grey & Honey', 80, .003, [78, .046], [80, .004], [80, .004, -16]], ['Grey & Violet', 295, .004, [298, .044], [295, .005], [295, .005, -16]], ['Grey & Teal', 190, .003, [188, .038], [190, .004], [190, .004, -16]], ['Grey & Clay', 45, .003, [42, .048], [45, .004], [45, .004, -16]], ['Warm Stone & Olive', 70, .006, [115, .038], [70, .010], [70, .010, -16]], ['Charcoal & Peach', 50, .003, [52, .044], [50, .004], [50, .004, -16]], ['Moonstone', 250, .006, [252, .018], [285, .010], [215, .010]], ['Graphite & Lilac', 290, .005, [310, .038], [285, .006], [285, .006, -16]]]],
];
/** Printed colours, the ground first. Their hue and order stay, and how colourful they are is calmed. */
const PICTURES: [name: string, about: string, looks: string][] = [
  ['Quiet and premium', 'Winter, premium and app palettes.', `
Frost Navy 131c2c a1b5d1 4a628e|Pine Forest 21382e c2d6c2 416951 392e27|Winter Violet 2e2a40 cdc6f4 796ba8|Nordic Charcoal 262d35 a08967 6b717d cfd2d9|Cranberry Snow 2c2221 ad4641 eed6d5 775648|Arctic Night 0b0e1d 88e3f5 37736c
Cashmere 332c26 d3c4ad 877666|Midnight Gold 0e101c c2a758 1a213b e3d2a1|Espresso & Gold 211d1a b19a61 867667 d6c7b5|Stone & Umber 292929 bca790 8b8882 73523f|Deep Olive 333c34 bbc4a5 8e9887 59493d|Navy & Copper 1f2431 ac7657 6a7287 dcdfe4
Coffee & Cinnamon 2e2421 ae7a56 765c4b e3d5c3|Greige & Dusty Rose 242422 ac8983 a19a90 e4ded1|Graphite & Blue 18191e 4f7fed a9b0ba 383b40|Terracotta & Olive 3b2e27 ad7158 8c886b d3bea6|Charcoal & Champagne 161616 d2c39c 979289|Dried Flowers 3b2a20 db965d e5cbba a45c36
Butterfly Lavender 2a2140 d9a4f3 f2e59e 8e66bc|Frosted Leaf 1f2a30 7f9cb2 99a9a8 bbcace|Dark Mode Blue 090d14 3b82f6 293241|Soft Finance 12372a 3fa66b 66736d|Creator OS 1b1a1f ff7a66 ffe39a 596068|Lavender App 251a3a f27aa6 7b61a8`],
  ['A dark colour and its partner', 'Pairs from stationery and posters, made soft.', `
Olive & Gold 3b4021 d9c768 3b4021|Navy & Pink 22304a f28fa5 22304a|Plum & Orange 43153f ff8942 43153f|Wine & Sky 7a1f2b 9fd3f5 7a1f2b|Brown & Mint 4a2a1c 8fe3c0 4a2a1c|Brick & Aqua 8c1c1c 8ed1c8 8c1c1c|Forest & Salmon 2f4b3c f2a48f 2f4b3c|Violet & Honey 280a45 ffc53d 280a45
Ocean & Aqua 17536b 8fddd3 17536b|Cocoa & Rose 4b2e2a f3b6c0 4b2e2a|Jellyfish 690164 f970ca 690164|Pistachio Gelato 006b3d 8ef596 006b3d|Christmas Eve 00320f fb5c64 00320f|Easter Basket 6c4271 ead92c 6c4271|Snow Day 174180 ade6fc 174180|Gecko 510519 70d785 510519`],
  ['Colour strips', 'Calm strips of four and five colours.', `
Rose Taupe 5c4c4d 9a626b d5c1a9 8a6b52|River Stone 3d3e38 c2c3c0 a1a09b 7a7a7c|Herb Garden 3f4b3d b7d0a9 6d7d59 b5b29f|Harbour 2a3d4b 7db4b1 3f597a 67939c|Coral & Pine 3c5559 d07769 e4c9ab 5e8888|Pale Lake 405d61 bdd0de 94adb2
Old Library 3c1d29 d2c0a9 702c37 675443|Olive Wood 3f422f c2b195 977d5c 575338|Mint Tea 242428 b0e0d2 669287 50766b|Blue Dusk 252644 aebfd3 50556b|Meadow 54603c cfc29f 87965b|Evening Mix 2f2d3e 995650 684363 615d80 688789
Mossy Stone 3a4a40 abb1a3 607161|Clay Pot 3b3835 cfb3a8 a4a699 828a7f|Garden Mist 2c3a38 bcd3b9 97aca0 dce2bc|Desert Linen 3a2a1e ae6348 c8a563 acb293|Ink & Rose 1e252b c1a5a4 647a92|Ash & Moss 242a3a b4afa4 535d52
Mulberry 2b2145 ce74ac 50407c ebe3f2|Walnut 310f0b 9e7547 55371b|Lilac Petals 2e2438 c5a0d4 985dc7 e8c0c9 cfa1a1|Peach Fade 3a2622 d07769 e1b090 ecd5c8|Late Summer 33291f e98561 efb77a f2d881 919b6b|Berry Garden 362f3c b4416c 739aa1 d35988`],
];

const DEGREE = Math.PI / 180;
const at = (deg: number, chroma: number, lightness: number) => tone(deg * DEGREE, chroma, lightness);
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** `b` laid over `a`, so strong. */
export const blend = (a: string, b: string, strength: number) =>
  `#${channels(a).map((v, i) => Math.round(v + (channels(b)[i] - v) * strength).toString(16).padStart(2, '0')).join('')}`;
/** How strong dots in these colours may be behind words: the words keep 7:1, small ones 4.5:1, even on a full dot. */
export function calmOf(ground: string, text: string[], small: string[], dots: string[]): number {
  let calm = 0;
  for (let step = 1; step <= 50; step++) {
    const under = dots.map((d) => blend(ground, d, step / 50));
    if (!under.every((u) => contrast(text[0], u) >= 7 && [...text, ...small].every((t) => contrast(t, u) >= 4.5))) break;
    calm = step / 50;
  }
  return calm;
}
/** A printed colour, calmed. A dark one stays darker than the others, unless only its hue counts. */
export function calmed(hex: string, deep = true): Hue {
  const { hue, chroma } = hueOf(hex);
  const light = (116 * Math.cbrt(luminance(hex)) - 16 - 70) * 0.45;
  return [Math.round((hue / DEGREE + 360) % 360), Number((0.052 * (1 - Math.exp(-chroma / 0.055))).toFixed(3)), deep ? Math.round(Math.min(9, Math.max(-20, light))) : 0];
}
const printed = (text: string): Look[] =>
  text.trim().split(/[|\n]/).map((entry) => {
    const start = entry.search(/ [0-9a-f]{6}/);
    const [ground, ...colours] = entry.slice(start + 1).split(' ').map((x) => calmed(`#${x}`));
    return [entry.slice(0, start), ground[0], Math.min(0.018, Math.max(0.003, ground[1] * 0.42)), ...colours];
  });
const idOf = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-');

export type LookEntry = { id: string; name: string };
/** The groups, in the order in which the picker shows them. */
export const lookGroups: { name: string; about: string; looks: LookEntry[] }[] = [];
const known = new Map<string, Look>();
for (const [name, about, looks] of [...PICTURES.map(([n, a, l]) => [n, a, printed(l)] as const), ...LIST]) {
  lookGroups.push({ name, about, looks: looks.map((look) => ({ id: idOf(look[0]), name: look[0] })) });
  for (const look of looks) known.set(idOf(look[0]), look);
}
export const LOOK_IDS: string[] = [...known.keys()];
export const isLook = (id: string) => known.has(id);
export const lookName = (id: string) => known.get(id)?.[0];
/** Up to five colours lie side by side in the dots, each faint, middle and full. */
const ORDER = [[0, 0, 0, 0, 0], [0, 0, 1, 1, 0], [0, 0, 1, 2, 2], [0, 1, 2, 3, 0], [0, 1, 2, 3, 4]];
export function dotsOf(colours: Hue[], light: boolean): string[] {
  const stop = (i: number, c: number, dark: number, bright: number, k: number) =>
    at(colours[i][0], colours[i][1] * c, (light ? bright : dark) + (colours[i][2] || 0) * k);
  return ORDER[Math.min(5, colours.length) - 1].flatMap((i) => [stop(i, 0.95, 31, 83, 0.25), stop(i, 1.1, 50, 71, 0.6), stop(i, 1.05, 70, 61, 0.8)]);
}
/** The colours that stand for a look in the picker and for a Milo that does not know it. */
export function lookColours(id: string): string[] {
  const [, , , ...colours] = known.get(id)!;
  return colours.map((c) => at(c[0], c[1], 76 + (c[2] || 0)));
}
/** Every colour of a look. Text keeps its contrast on the hardest ground it can stand on. */
export function resolveLook(id: string, base: 'dark' | 'light' | 'black') {
  const [, hue, chroma, ...colours] = known.get(id)!;
  const hues = [0, 1, 2].map((i) => colours[i] || colours[i % colours.length]);
  const light = base === 'light';
  const pick = (dark: number, bright: number) => (light ? bright : dark);
  const up = (i: number) => hues[i][2] || 0;
  const ground = (lightness: number) => at(hue, light ? chroma * 0.75 : chroma, base === 'black' && lightness < 25 ? Math.max(0, lightness - (lightness < 9 ? 9 : 6)) : lightness);
  const of = (i: number, c: number, dark: number, bright: number) => at(hues[i][0], hues[i][1] * c, pick(dark, bright));
  const highest = ground(pick(23, 87));
  const readable = (deg: number, c: number, dark: number, bright: number, ratio: number) => {
    for (let l = pick(dark, bright); ; l += light ? -1 : 1) {
      const colour = at(deg, c, l);
      if (l <= 0 || l >= 100 || contrast(colour, highest) >= ratio) return colour;
    }
  };
  const ink = (dark: number, bright: number, ratio: number) => readable(hue, chroma * 0.8, dark, bright, ratio);
  const tint = (i: number) => readable(hues[i][0], hues[i][1] * 1.1, 78, 42, 4.5);
  // Where the palette itself is red, what warns is a fuller red, so that it still stands out.
  const reds = hues.some(([h, c]) => c > 0.02 && (h < 62 || h > 335));
  const body = (i: number) => of(i, 1.05, 74, 73);
  return {
    base,
    background: ground(pick(8, 96.5)),
    sidebar: ground(pick(11, 94)),
    surface: ground(pick(14, 92)),
    raised: ground(pick(18, 90)),
    highest,
    code: ground(pick(4, 99)),
    line: ground(pick(30, 80)),
    text: {
      text: ink(90, 14, 7), secondary: ink(80, 32, 5.5), muted: ink(71, 40, 4.8), faint: ink(66, 43, 4.5),
      success: readable(150, 0.07, 79, 40, 4.5), warning: readable(80, 0.08, 80, 40, 4.5), danger: readable(25, reds ? 0.16 : 0.08, reds ? 68 : 78, reds ? 42 : 39, 4.5),
    },
    primary: of(0, 1, 76, 72),
    secondary: at(hues[1][0], hues[1][1], pick(76, 70) + up(1)),
    tertiary: at(hues[2][0], hues[2][1], pick(76, 70) + up(2)),
    accentText: tint(0),
    secondaryText: tint(1),
    onAccent: of(0, 0.7, 18, 14),
    containers: {
      primary: of(0, 0.75, 29, 86), onPrimary: of(0, 0.5, 91, 20),
      secondary: of(1, 0.6, 28, 87), onSecondary: of(1, 0.45, 90, 20),
      tertiary: of(2, 0.6, 28, 88), onTertiary: of(2, 0.45, 90, 20),
      danger: at(25, reds ? 0.13 : 0.09, pick(31, reds ? 84 : 88)), onDanger: at(25, 0.04, pick(93, 20)),
    },
    milo: { body: body(0), shade: of(0, 1.05, 59, 58), belly: of(0, 0.45, 92, 93), spikes: of(2, 1, 80, 64) },
    light: { glint: light ? '#ffffff' : of(0, 0.5, 90, 0), shadow: light ? ground(28) : '#000000', step: ground(pick(3, 82)), hollow: ground(pick(9, 88)) },
    inverse: ground(pick(90, 20)),
    onInverse: ground(pick(20, 95)),
    dots: dotsOf(colours, light),
  };
}
