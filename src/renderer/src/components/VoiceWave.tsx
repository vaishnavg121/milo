import { useEffect, useRef, type RefObject } from 'react';
import { isStill } from '../mascot/Milo';

/** How loud the voice is, from 0 to 1. The microphone writes it ten times a second; the wave moves smoothly in between. */
export type Loudness = { now: number };
/** Loudness as the ear hears it: a whisper is seen, and a loud voice does not stand at the top all the time. */
export const heard = (rms: number) => Math.min(1, Math.max(0, (20 * Math.log10(rms + 1e-6) + 52) / 40));

const BAR = 3, STEP = 6;
/** A new bar begins this often, so the wave runs at the same calm speed on every screen. */
const EVERY_MS = 95;

/**
 * The voice as it is said: every bar is a moment, the newest at the right, and they glide to the left. Before the first
 * word and while the last ones are written there is nothing to hear: then a small swell runs through resting dots.
 */
export function VoiceWave({ loud, busy }: { loud: RefObject<Loudness>; busy: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const waits = useRef(busy);
  waits.current = busy;
  useEffect(() => {
    const field = canvas.current!;
    const pen = field.getContext('2d')!;
    const colour = getComputedStyle(field).color;
    /** Newest first. */
    let bars: number[] = [0];
    let level = 0, rest = waits.current ? 1 : 0, begun = 0, last = 0, frame = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(100, last ? now - last : 16);
      last = now;
      begun += dt;
      // Up at once, down a little slower, as a voice fades.
      const to = loud.current.now;
      level += (to - level) * (1 - Math.exp(-dt / (to > level ? 45 : 130)));
      rest += ((waits.current ? 1 : 0) - rest) * (1 - Math.exp(-dt / 160));
      const still = isStill();
      while (begun >= EVERY_MS) {
        begun -= EVERY_MS;
        bars.unshift(level);
      }
      bars[0] = Math.max(bars[0], level);
      const w = field.clientWidth, h = field.clientHeight, dpr = window.devicePixelRatio || 1;
      if (field.width !== Math.round(w * dpr) || field.height !== Math.round(h * dpr)) {
        field.width = Math.round(w * dpr);
        field.height = Math.round(h * dpr);
      }
      const room = Math.ceil(w / STEP) + 2;
      if (bars.length > room) bars = bars.slice(0, room);
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
      pen.clearRect(0, 0, w, h);
      pen.fillStyle = colour;
      const glide = still ? 0 : (begun / EVERY_MS) * STEP;
      const swell = still ? -1 : ((now % 1400) / 1400) * (w + 80) - 40;
      for (let i = 0; i < room; i++) {
        const x = w - STEP * (i + 1) - glide + STEP;
        // Without movement all bars show the same moment, highest in the middle.
        const said = still ? level * (0.35 + 0.65 * Math.sin((Math.PI * (x + STEP / 2)) / w)) : bars[i] || 0;
        const near = Math.exp(-(((x - swell) / 22) ** 2));
        const tall = BAR + (h - BAR) * Math.min(1, said * (1 - rest) + (still ? 0 : near * 0.42 * rest));
        // At both ends a bar grows out of nothing, so none jumps into view.
        const size = Math.min(1, Math.max(0, Math.min(x + BAR, w - x) / 9));
        if (size <= 0) continue;
        pen.beginPath();
        pen.roundRect(x + (BAR * (1 - size)) / 2, (h - tall * size) / 2, BAR * size, tall * size, BAR / 2);
        pen.fill();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={canvas} className="voice-wave" />;
}
