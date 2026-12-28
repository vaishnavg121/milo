import { useEffect, useRef } from 'react';
import { logoOf } from '../components/AgentLogo';
import { INK, isStill, onBeat, onTheme } from './Milo';
import { PARTS } from './sprite';

export const ROBOT = { width: 24, height: 25 };
const TOOL = { lead: 'clip', worker: 'wrench', tester: 'glass', tryout: 'pad' } as const;
export type RobotRole = keyof typeof TOOL;

/** An agent on Milo's stage: a small robot in a quiet shade of the theme. The logo on its screen says who it is. */
export function Robot({ runtime, model, role, busy, size, greeted }: { runtime: string; model: string; role: RobotRole; busy: boolean; /** Screen pixels for one art pixel. */ size: number; /** Milo stands beside it: it turns to him. */ greeted: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const face = useRef<HTMLImageElement>(null);
  const now = useRef({ busy, greeted });
  now.current = { busy, greeted };
  useEffect(() => {
    const pen = canvas.current!.getContext('2d')!;
    let body = '';
    let shade = '';
    let frame = Math.floor(Math.random() * 8);
    let shown = '';
    const paint = () => {
      const { busy, greeted } = now.current;
      const f = isStill() ? 0 : frame % 8;
      const early = f % 4 < 2;
      const key = `${f}${busy}${greeted}`;
      if (key === shown) return;
      shown = key;
      const lean = greeted ? -1 : 0;
      const bob = (busy || greeted) && early ? 1 : 0;
      const box = (c: string, x: number, y: number, w: number, h: number) => {
        pen.fillStyle = c;
        pen.fillRect(x, y, w, h);
      };
      const part = (name: string, x: number, y: number) =>
        PARTS[name].forEach((row, j) => {
          for (let i = 0; i < row.length; i++) if (row[i] !== '.') box(INK[row[i]] || body, x + i, y + j, 1, 1);
        });
      pen.clearRect(0, 0, ROBOT.width, ROBOT.height);
      const hx = 2 + lean;
      // Aerial, head with its screen, and ears.
      box(shade, hx + 7, 1 + bob, 1, 3);
      box(busy && f < 4 ? '#f0bd4a' : shade, hx + 6, bob, 3, 2);
      box(body, hx + 1, 3 + bob, 13, 12);
      box(body, hx, 4 + bob, 15, 10);
      box(shade, hx - 1, 7 + bob, 1, 4);
      box(shade, hx + 15, 7 + bob, 1, 4);
      box('#f4f5f0', hx + 2, 5 + bob, 11, 8);
      // Body, arms and legs.
      box(shade, 7, 15 + bob, 5, 1);
      box(body, 4, 16 + bob, 11, 7 - bob);
      box(shade, 4, 21, 11, 2);
      box('#f0bd4a', 6, 18 + bob, 2, 1);
      box(shade, 9, 18 + bob, 2, 1);
      const up = busy && early ? 2 : 0;
      box(shade, 2, (greeted && early ? 14 : 17) + bob, 2, 4);
      box(shade, 15, 17 + bob - up, 3, 2);
      box(shade, 5, 23, 3, 2);
      box(shade, 11, 23, 3, 2);
      part(TOOL[role], 18, 13 + bob - up);
      // The animation clock can tick between React detaching the canvas and effect cleanup.
      if (!face.current) return;
      face.current.style.transform = `translate(${lean * size}px, ${bob * size}px)`;
    };
    const recolour = () => {
      const milo = getComputedStyle(document.documentElement).getPropertyValue('--milo-body').trim();
      body = `color-mix(in srgb, ${milo} 26%, #b3b9bb)`;
      shade = `color-mix(in srgb, ${milo} 26%, #7d8588)`;
      shown = '';
      paint();
    };
    recolour();
    const stops = [onTheme(recolour), onBeat(() => {
      if (isStill()) return paint();
      frame++;
      // One that waits only blinks slowly.
      if (now.current.busy || now.current.greeted || frame % 4 === 0) paint();
    })];
    return () => stops.forEach((stop) => stop());
  }, [runtime, role, size]);
  const logo = size * 7;
  return (
    <span className="robot" aria-hidden="true" style={{ width: ROBOT.width * size, height: ROBOT.height * size }}>
      <canvas ref={canvas} className="milo-sprite" width={ROBOT.width} height={ROBOT.height} style={{ width: ROBOT.width * size, height: ROBOT.height * size }} />
      <img ref={face} src={logoOf(runtime, model)} alt="" draggable={false} style={{ width: logo, height: logo, left: 9.5 * size - logo / 2, top: 9 * size - logo / 2 }} />
    </span>
  );
}
