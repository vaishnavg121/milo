import { pose } from '../renderer/src/mascot/sprite';
import { resolveTheme, type ThemeStudio } from './appearance';

/** Milo's logo: he waves. It is the same as on the phone (phone/android/app/src/main/res/drawable/milo.xml). */
export type LogoInk = 'g' | 'd' | 'l' | 's' | 'e' | 'w' | 'c';
export const LOGO_WIDTH = 23;
export const LOGO_HEIGHT = 19;
/** What does not change with the theme: the eye, its light and the cheek. */
export const LOGO_FIXED = { e: '#14231b', w: '#ffffff', c: '#f2a48f' };
const LEFT = 3;
const TOP = 10;
/** Every row as few long boxes: colour, place and length. */
export const LOGO: { ink: LogoInk; x: number; y: number; width: number }[] = Object.entries(pose('wave', 2)).flatMap(([y, row]) => {
  const boxes: { ink: LogoInk; x: number; y: number; width: number }[] = [];
  for (const x of Object.keys(row).map(Number).sort((a, b) => a - b)) {
    const last = boxes.at(-1);
    if (last && last.ink === row[x] && last.x + last.width === x - LEFT) last.width++;
    else boxes.push({ ink: row[x] as LogoInk, x: x - LEFT, y: Number(y) - TOP, width: 1 });
  }
  return boxes;
});

export type LogoColours = Record<LogoInk | 'tile', string>;
/** The logo in the colours of a theme. Its ground stays dark, so that he stands out on every desktop. */
export function logoColours(studio: ThemeStudio, systemLight = false): LogoColours {
  const { milo } = resolveTheme(studio, systemLight);
  return { ...LOGO_FIXED, g: milo.body, d: milo.shade, l: milo.belly, s: milo.spikes, tile: resolveTheme({ ...studio, base: 'dark' }).background };
}
