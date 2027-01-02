import { useEffect, useLayoutEffect, useRef } from 'react';
import { calmFor, type Moving } from '../../../shared/appearance';
import { dotsOn } from '../look/dots';
import type { Look } from '../theme';
import { DOTS, SPEED, STRONG } from './MovingBackground';

const WIDE = 168, HIGH = 92;
type Shown = { moving: Moving; look: Look };
/** The pictures on the screen. One canvas draws them all and is copied; it goes away with the last picture. */
const pictures = new Map<HTMLCanvasElement, Shown>();
let stop: (() => void) | null = null;
let drawNow: ((one: HTMLCanvasElement) => void) | null = null;
function begin() {
  const source = document.createElement('canvas');
  const paint = dotsOn(source, true);
  if (!paint) return () => {};
  const seen = new Set<HTMLCanvasElement>();
  const known = new Map<HTMLCanvasElement, Shown>();
  let timer: ReturnType<typeof setTimeout>;
  let t = 40;
  const draw = (one: HTMLCanvasElement) => {
    const { moving: m, look: l } = pictures.get(one)!;
    const r = Math.min(devicePixelRatio, 2);
    const { width, height } = one.dataset.wide ? { width: Math.round(one.clientWidth) || 2 * WIDE, height: Math.round(one.clientHeight) || HIGH } : { width: WIDE, height: HIGH };
    // As in the real one, the dots grow quiet behind words.
    const words = one.dataset.wide ? one.parentElement?.querySelector('strong')?.getBoundingClientRect() : undefined, at = one.getBoundingClientRect();
    const zones: [number, number, number, number][] = words ? [[words.left + words.width / 2 - at.left, words.top + words.height / 2 - at.top, words.width / 2, 8]] : [];
    paint({ width, height, r, left: 0, way: one.dataset.way!, pitch: Math.max(DOTS[m.dots].pitch, 3.6 / r) * 0.8, grain: DOTS[m.dots].grain, strong: STRONG[m.strength], calm: words ? Math.min(calmFor(l), STRONG[m.strength]) * 0.5 : 1, zones, dots: l.dots, ground: l.background, t });
    if (one.width !== source.width || one.height !== source.height) (one.width = source.width), (one.height = source.height);
    const pen = one.getContext('2d')!;
    pen.clearRect(0, 0, one.width, one.height);
    pen.drawImage(source, 0, 0);
  };
  drawNow = (one) => (draw(one), known.set(one, pictures.get(one)!), void seen.add(one));
  const watch = new IntersectionObserver((entries) => {
    for (const e of entries) (e.isIntersecting ? seen.add(e.target as HTMLCanvasElement) : seen.delete(e.target as HTMLCanvasElement));
  });
  const step = () => {
    for (const c of pictures.keys()) if (!c.dataset.watched) (watch.observe(c), (c.dataset.watched = 'yes'));
    for (const c of seen) if (!pictures.has(c)) seen.delete(c);
    const still = !document.hasFocus() || document.hidden || document.documentElement.dataset.reducedMotion === 'true';
    // One new picture in a step, because each has to be prepared first.
    const fresh = [...seen].find((c) => known.get(c) !== pictures.get(c));
    if (fresh) (draw(fresh), known.set(fresh, pictures.get(fresh)!));
    if (!still) {
      t += 0.1 * SPEED[[...pictures.values()][0]?.moving.speed || 'normal'];
      for (const c of seen) if (known.has(c)) draw(c);
    }
    timer = setTimeout(step, fresh ? 30 : still ? 500 : 100);
  };
  step();
  return () => {
    clearTimeout(timer);
    drawNow = null;
    watch.disconnect();
    source.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
  };
}
/** A small moving picture of one animation, in the colours of `look`. */
export function WayPicture({ way, moving, look, wide }: { way: string; moving: Moving; look: Look; wide?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => void (ref.current && pictures.set(ref.current, { moving, look })), [moving, look, way]);
  useLayoutEffect(() => {
    const one = ref.current!;
    delete one.dataset.watched;
    pictures.set(one, { moving, look });
    stop ??= begin();
    // The large one is there at once: the change of light and dark starts with it.
    if (wide) drawNow?.(one);
    return () => {
      pictures.delete(one);
      // The next page may show pictures again at once.
      setTimeout(() => void (!pictures.size && (stop?.(), (stop = null))), 200);
    };
  }, []);
  return <canvas ref={ref} className="way-picture" data-way={way} data-wide={wide || undefined} aria-hidden="true" />;
}
