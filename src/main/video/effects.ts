import type { VideoKind, VideoTurn } from '../../shared/videos';

/**
 * Milo's own small set of ready-made movements, in every scene's base.css. They follow the scene's clock like all CSS
 * animations. `translate`, `scale` and `rotate` stand beside `transform`, so an element keeps the place it was given.
 */
export const EFFECTS_CSS = `
[class*="fx-"]{--at:0;--for:.6;transform-box:fill-box}
.fx-in{animation:fx-in calc(var(--for)*1s) cubic-bezier(.2,.9,.3,1) calc(var(--at)*1s) both}
@keyframes fx-in{from{opacity:0;translate:var(--x,0) var(--y,60px)}}
.fx-pop{transform-origin:center;animation:fx-pop calc(var(--for)*1s) cubic-bezier(.2,1.5,.4,1) calc(var(--at)*1s) both}
@keyframes fx-pop{from{opacity:0;scale:.4}}
.fx-up{transform-origin:50% 100%;animation:fx-up calc(var(--for)*1s) cubic-bezier(.2,.9,.3,1) calc(var(--at)*1s) both}
@keyframes fx-up{from{scale:1 0}}
.fx-along{transform-origin:0 50%;animation:fx-along calc(var(--for)*1s) cubic-bezier(.2,.9,.3,1) calc(var(--at)*1s) both}
@keyframes fx-along{from{scale:0 1}}
.fx-draw{stroke-dasharray:1;animation:fx-draw calc(var(--for)*1s) cubic-bezier(.5,0,.2,1) calc(var(--at)*1s) both}
@keyframes fx-draw{from{stroke-dashoffset:1;opacity:0}1%{opacity:1}to{stroke-dashoffset:0}}
.fx-words>*{display:inline-block;animation:fx-word .5s cubic-bezier(.2,.9,.3,1) calc((var(--at) + var(--i,0)*.09)*1s) both}
@keyframes fx-word{from{opacity:0;translate:0 .5em;rotate:3deg}}
.fx-mark{position:relative;isolation:isolate;display:inline-block}
.fx-mark::before{content:'';position:absolute;z-index:-1;inset:56% -.08em .06em;background:var(--mark,#ffd84d);transform-origin:0 50%;animation:fx-along calc(var(--for)*1s) cubic-bezier(.5,0,.2,1) calc(var(--at)*1s) both}
@property --fx-n{syntax:'<integer>';inherits:true;initial-value:0}
.fx-count{--fx-n:var(--to);font-variant-numeric:tabular-nums;animation:fx-count calc(var(--for)*1s) cubic-bezier(.2,.7,.2,1) calc(var(--at)*1s) both}
.fx-count::after{counter-reset:fx var(--fx-n);content:counter(fx)}
@keyframes fx-count{from{--fx-n:var(--from,0)}}
.fx-bob{animation:fx-bob calc(var(--for)*1s) ease-in-out calc(var(--at)*1s) infinite alternate both}
.fx-bob{--for:1.6}
@keyframes fx-bob{from{translate:0 calc(var(--y,14px)*-.5);rotate:calc(var(--turn,2deg)*-.5)}to{translate:0 calc(var(--y,14px)*.5);rotate:calc(var(--turn,2deg)*.5)}}
.fx-drift{--for:12;animation:fx-drift calc(var(--for)*1s) linear calc(var(--at)*1s) both}
@keyframes fx-drift{to{translate:var(--x,-60px) var(--y,0)}}
.fx-near{animation:fx-near calc(var(--for)*1s) cubic-bezier(.4,0,.2,1) calc(var(--at)*1s) both}
.fx-near{--for:1.6}
@keyframes fx-near{to{scale:var(--z,1.18)}}
`;

/** What the model that draws is told about them. */
export const EFFECTS = `base.css also has these ready-made movements. Use them where they fit, instead of writing your own. Put the class on the element and the times in its style, in seconds without a unit: --at is when it begins, --for how long it takes. One on each element; for two, put one element inside another. They leave your own transform alone.
- fx-in: arrives from a little way off (--x, --y with px). fx-pop: springs up in its place.
- fx-up: grows from its foot, for bars, plants, buildings. fx-along: grows from its left end.
- fx-draw: a line draws itself (SVG path or line with pathLength="1").
- fx-words: a headline arrives word by word: <h1 class="fx-words" style="--at:.2"><span style="--i:0">Ice</span> <span style="--i:1">floats</span></h1>.
- fx-mark: a marker pen goes over words (inline element, --mark is its colour).
- fx-count: a whole number counts up, in an empty element: style="--from:0;--to:64;--at:1;--for:1.2". Put a sign or unit beside it, in an element of its own.
- fx-bob: floats gently for as long as the scene lasts (--y how far, --turn how much it tilts). fx-drift: slides slowly by --x, for clouds and what is far away.
- fx-near: the camera comes nearer: on the element that holds the whole picture, with transform-origin at what matters and --z such as 1.18. The words must still be whole at the end.
Example: <g class="fx-pop" style="--at:1.4;--for:.5">…</g>`;

/** When nobody chose how one scene becomes the next. */
export const TURN_OF: Record<VideoKind, VideoTurn> = { explain: 'slide', product: 'wipe', numbers: 'slide', story: 'fade' };
export const TURN_SECONDS = 0.5;

/** The last picture of the scene before lies over the new one and leaves. Runs inside the page, for each picture of the film. */
export const LEAVE = `(url, turn, long, tall) => {
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none;overflow:hidden';
  const root = host.attachShadow({ mode: 'closed' });
  const old = new Image();
  old.src = url;
  old.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  root.append(old);
  document.documentElement.append(host);
  window.__milo.over((t) => {
    const p = Math.min(1, t / long);
    host.style.display = p < 1 ? 'block' : 'none';
    // It starts gently and ends gently.
    const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    if (turn === 'fade') old.style.opacity = 1 - e;
    else if (turn === 'slide') old.style.transform = tall ? 'translateY(' + -100 * e + '%)' : 'translateX(' + -100 * e + '%)';
    else if (turn === 'wipe') old.style.clipPath = 'polygon(' + (-20 + 120 * e) + '% 0,120% 0,120% 100%,' + (-20 + 140 * e) + '% 100%)';
    else { const r = Math.hypot(innerWidth, innerHeight) / 2 * e, x = innerWidth / 2, y = innerHeight / 2; old.style.clipPath = 'path(evenodd,"M0 0H' + innerWidth + 'V' + innerHeight + 'H0ZM' + (x - r) + ' ' + y + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0Z")'; }
  });
  return old.decode();
}`;
