/**
 * Tonal colours in the manner of Material You: a hue and how colourful it is, at a chosen lightness
 * ("tone", CIE L* from 0 black to 100 white). Two tones 50 apart always read well on each other.
 */
type Triple = [number, number, number];
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Hue (radians) and colourfulness of a colour, in OKLab. */
export function hueOf(hex: string): { hue: number; chroma: number } {
  const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { hue: Math.atan2(bb, a), chroma: Math.hypot(a, bb) };
}
function rgb(L: number, chroma: number, hue: number): Triple {
  const a = chroma * Math.cos(hue), b = chroma * Math.sin(hue);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
const fits = (c: Triple) => c.every((v) => v >= -0.0005 && v <= 1.0005);
const luminance = ([r, g, b]: Triple) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The colour of this hue at `tone`. Where the screen cannot show it so colourful, it is as colourful as it gets. */
export function tone(hue: number, chroma: number, at: number): string {
  if (at <= 0) return '#000000';
  if (at >= 100) return '#ffffff';
  const wanted = at > 8 ? ((at + 16) / 116) ** 3 : at / 903.3;
  const find = (c: number) => {
    let low = 0, high = 1;
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (luminance(rgb(middle, c, hue)) < wanted) low = middle;
      else high = middle;
    }
    return rgb((low + high) / 2, c, hue);
  };
  let color = find(chroma);
  if (!fits(color)) {
    let low = 0, high = chroma;
    for (let i = 0; i < 14; i++) {
      const middle = (low + high) / 2;
      if (fits(find(middle))) low = middle;
      else high = middle;
    }
    color = find(low);
  }
  return `#${color.map((v) => Math.round(gamma(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('')}`;
}
