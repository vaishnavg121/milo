import { useEffect, useRef } from 'react';
import { isStill, onBeat, onTheme } from './Milo';

/** Screen pixels for one art pixel, and the art pixels of ground under Milo's feet. */
export const ART = 5;
const GROUND = 22;
/** Where the ground starts, in screen pixels from the top of a stage of this height. */
export const groundAt = (height: number) => (Math.floor(height / ART) - GROUND) * ART;

/** The pixel world behind Milo: night in dark themes, day in light ones, in the colours of the theme. It passes by while he walks. */
export function Landscape({ moving }: { moving: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const goes = useRef(moving);
  goes.current = moving;
  useEffect(() => {
    const at = canvas.current!;
    const pen = at.getContext('2d')!;
    let walked = 0;
    let colour: Record<string, string> = {};
    const recolour = () => {
      const root = getComputedStyle(document.documentElement);
      const name = (n: string) => root.getPropertyValue(n).trim();
      const day = document.documentElement.dataset.theme === 'light';
      const mix = (percent: number) => `color-mix(in srgb, ${name('--milo-body')} ${percent}%, ${name('--surface')})`;
      colour = {
        sky: name('--surface'), star: name('--faint'), light: day ? '#f0bd4a' : name('--milo-belly'), flower: name('--milo-spikes'), day: day ? '1' : '',
        far: mix(day ? 11 : 9), mid: mix(day ? 19 : 18), near: mix(day ? 32 : 33), grass: mix(day ? 40 : 46), edge: mix(day ? 50 : 58),
      };
      paint();
    };
    const paint = () => {
      const w = Math.floor(at.clientWidth / ART);
      const h = Math.floor(at.clientHeight / ART);
      if (w < 20 || h < 30) return;
      if (at.width !== w || at.height !== h) {
        at.width = w;
        at.height = h;
      }
      const ground = h - GROUND;
      const box = (c: string, x: number, y: number, bw: number, bh: number) => {
        pen.fillStyle = c;
        pen.fillRect(Math.round(x), Math.round(y), bw, bh);
      };
      box(colour.sky, 0, 0, w, h);
      if (!colour.day) for (let i = 0; i < 26; i++) box(colour.star, (i * 53 + 17) % w, 18 + ((i * 29 + 9) % Math.floor(h * 0.5)), 1, 1);
      const [mx, my] = [w - 68, 36];
      for (let y = -8; y < 9; y++) for (let x = -8; x < 9; x++) if (x * x + y * y < 54 && (colour.day || (x - 5) ** 2 + (y + 4) ** 2 > 58)) box(colour.light, mx + x, my + y, 1, 1);
      for (let x = 0; x < w; x++) {
        box(colour.far, x, ground - 37 - Math.sin((x + walked * 0.15) / 29) * 6, 1, h);
        box(colour.mid, x, ground - 19 - Math.sin((x + walked * 0.35) / 37 + 2) * 5, 1, h);
      }
      const span = Math.ceil(w / 26 + 1) * 26;
      for (let i = 0; i < span / 26; i++) {
        const x = ((((i * 26 + 9 - walked * 0.7) % span) + span) % span) - 8;
        const tall = 12 + ((i * 7) % 8);
        for (let r = 0; r < tall; r++) {
          const wide = 1 + 2 * Math.floor(((r % 6) + r / 3) / 1.6);
          box(colour.near, x - (wide >> 1), ground - 4 - tall + r, wide, 1);
        }
        box('#8d6244', x - 1, ground - 4, 2, 4);
      }
      const row = Math.ceil(w / 23) * 23;
      for (let i = 0; i < row / 23; i++) box([colour.flower, '#f0bd4a', '#f2a48f'][i % 3], (((i * 23 + 6 - walked) % row) + row) % row, ground - 2, 2, 2);
      box(colour.grass, 0, ground, w, 2);
      box(colour.edge, 0, ground + 2, w, 1);
      box(colour.near, 0, ground + 3, w, h);
      for (let i = 0; i < 34; i++) box(colour.grass, (((i * 41 - walked) % w) + w) % w, ground + 6 + ((i * 7) % 15), 2, 1);
    };
    recolour();
    const size = new ResizeObserver(paint);
    size.observe(at);
    const stops = [
      onTheme(recolour),
      onBeat(() => {
        if (!goes.current || isStill()) return;
        walked += 1.4;
        paint();
      }),
      () => size.disconnect(),
    ];
    return () => stops.forEach((stop) => stop());
  }, []);
  return <canvas ref={canvas} className="landscape" aria-hidden="true" />;
}
