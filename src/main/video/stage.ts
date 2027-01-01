import { BrowserWindow, nativeImage, session, type NativeImage } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { VideoTurn } from '../../shared/videos';
import { LEAVE, TURN_SECONDS } from './effects';
import type { Line } from './words';
import { CAPTIONS as PLACE } from './shape';

/**
 * Films a scene: a page whose movement depends on the time and on nothing else. Milo stops the page's clock and sets it
 * for every single picture, so a slow computer gives the same video as a fast one.
 *
 * A page moves with CSS animations, with the Web Animations API, or with `window.draw = (seconds) => …`.
 */
const ANSWER_MS = 20_000;
/** The first picture takes longest: people and their clothes are read first, and the computer may be busy. */
const FIRST_MS = 90_000;
export type Change = { pace?: number; light?: number; warmth?: number };
export type Frame = { width: number; height: number; /** BGRA, row by row. */ pixels: Buffer };

/** Runs before the page's own scripts: no clock, no chance, no internet. */
const BEFORE = `(() => {
  let now = 0, seed = 7;
  const waiting = new Map(); let next = 1;
  Math.random = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
  const Real = Date; const start = Real.UTC(2026, 0, 1, 9);
  window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(start + now); } static now() { return start + now; } };
  performance.now = () => now;
  const frame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => (waiting.set(next, f), next++);
  window.cancelAnimationFrame = (id) => waiting.delete(id);
  let words = null, over = null, pace = 1;
  Object.defineProperty(window, '__milo', { value: {
    words(show) { words = show; },
    over(show) { over = show; },
    pace(n) { pace = n; },
    async ready() {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
      // An animation that has just begun needs a moment until it lets itself be set.
      await this.at(0);
      await this.at(0);
    },
    async at(seconds) {
      now = seconds * pace * 1000;
      const due = [...waiting.values()]; waiting.clear();
      for (const f of due) f(now);
      if (typeof window.draw === 'function') await window.draw(seconds * pace);
      for (const a of document.getAnimations()) { a.pause(); a.currentTime = now; }
      if (words) words(seconds);
      if (over) over(seconds);
      // One picture to lay it out, one more until it is painted.
      await new Promise((done) => frame(() => frame(done)));
    },
  } });
})()`;

/** On an upright video the apps cover about the last 420 pixels and the right edge, so the words stand above that. */
const CAPTIONS = `(lines, shape, big) => {
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;font-family:' + getComputedStyle(document.body).fontFamily.replace(/"/g, "'");
  const root = host.attachShadow({ mode: 'closed' });
  const tall = shape === 'tall';
  const look = getComputedStyle(document.documentElement);
  // The colour of the spoken word has to stand out on the dark box, whatever the look chose.
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  dot.fillStyle = '#ffd84d';
  dot.fillStyle = look.getPropertyValue('--caption-key').trim() || '#ffd84d';
  dot.fillRect(0, 0, 1, 1);
  let rgb = [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3);
  const light = () => rgb.map((c) => (c / 255) ** 2.2).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (let i = 0; i < 12 && light() < 0.42; i++) rgb = rgb.map((c) => c + (255 - c) * 0.15);
  const key = 'rgb(' + rgb.map(Math.round).join(',') + ')';
  root.innerHTML = '<style>p{position:absolute;margin:0;left:50%;transform:translateX(-50%);' + (tall ? 'top:${PLACE.tall[0] + 10}px;font-size:' + 58 * big + 'px;max-width:900px' : 'bottom:64px;font-size:' + 50 * big + 'px;max-width:1500px')
    + ';width:max-content;padding:.24em .62em .3em;border-radius:.62em;background:#0a0f0ccc;color:#fff;font-weight:720;line-height:1.24;text-align:center;letter-spacing:-.01em}b{font-weight:inherit;color:' + key + '}</style><p hidden></p>';
  document.documentElement.append(host);
  const p = root.querySelector('p');
  window.__milo.words((t) => {
    const line = lines.find((l) => t >= l.from && t < l.to);
    p.hidden = !line;
    if (!line) return;
    const now = line.words.findLastIndex((w) => t >= w.from);
    p.replaceChildren(...line.words.flatMap((w, i) => { const e = document.createElement(i === now ? 'b' : 'span'); e.textContent = w.text; return i ? [' ', e] : [e]; }));
  });
}`;

export class Stage {
  private constructor(private window: BrowserWindow, readonly width: number, readonly height: number, readonly faults: string[]) {}

  /** Opens a page of the video's own folder. It reaches nothing outside of that folder. */
  static async open(file: string, folder: string, width: number, height: number): Promise<Stage> {
    const home = pathToFileURL(path.resolve(folder)).href.replace(/\/?$/, '/').toLowerCase();
    const faults: string[] = [];
    // In memory only, and a new one for each scene.
    const own = session.fromPartition(`video-${Date.now()}-${Math.random()}`);
    own.setPermissionRequestHandler((_c, _p, answer) => answer(false));
    own.webRequest.onBeforeRequest((d, answer) => {
      const fine = /^(data|blob):/.test(d.url) || d.url.toLowerCase().startsWith(home);
      if (!fine) faults.push(`The scene wants something from outside its folder: ${d.url.slice(0, 200)}`);
      answer({ cancel: !fine });
    });
    const window = new BrowserWindow({
      show: false, width, height, useContentSize: true, frame: false, enableLargerThanScreen: true,
      webPreferences: { offscreen: { deviceScaleFactor: 1 }, session: own, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, webviewTag: false },
    });
    // Windows makes a new window no larger than the screen. This one is never on a screen.
    window.setContentSize(width, height);
    const web = window.webContents;
    web.setWindowOpenHandler(() => ({ action: 'deny' }));
    web.on('will-navigate', (e) => e.preventDefault());
    web.on('console-message', (e) => { if (e.level === 'error') faults.push(e.message.slice(0, 300)); });
    web.setFrameRate(60);
    const stage = new Stage(window, width, height, faults);
    try {
      // The page has to exist before anything can be said to it.
      await web.loadURL('about:blank');
      web.debugger.attach('1.3');
      await web.debugger.sendCommand('Page.enable');
      // Somebody who wants a calm Windows still wants a video that moves.
      await web.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
      await web.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: BEFORE });
      let timer: NodeJS.Timeout | undefined;
      await Promise.race([web.loadURL(pathToFileURL(path.resolve(file)).href), new Promise((_r, reject) => (timer = setTimeout(() => reject(Error('The scene’s page did not load.')), ANSWER_MS)))]).finally(() => clearTimeout(timer));
      await stage.ask('window.__milo.ready()', FIRST_MS);
      return stage;
    } catch (e) {
      stage.close();
      throw e;
    }
  }

  /** Asks the page. One that never answers ends here, so that nothing waits for it forever. */
  async ask<T>(script: string, limit = ANSWER_MS): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_r, reject) => (timer = setTimeout(() => reject(Error('The scene’s page stopped answering.')), limit)));
    try {
      return await Promise.race([this.window.webContents.executeJavaScript(script) as Promise<T>, late]);
    } finally {
      clearTimeout(timer);
    }
  }
  /** Windows may round the window up by a pixel. */
  private get whole() {
    return { x: 0, y: 0, width: this.width, height: this.height };
  }
  /** Captions above the page, where the page's own styles do not reach them. The word that is spoken stands out. */
  async captions(lines: Line[], shape: 'tall' | 'wide', big = 1) {
    if (lines.length) await this.ask(`(${CAPTIONS})(${JSON.stringify(lines)}, ${JSON.stringify(shape)}, ${big})`);
  }
  /** The page's own time runs so much faster than the film, and light and warmth lie over what it draws, below the captions. */
  async change({ pace = 1, light = 1, warmth = 0 }: Change) {
    if (pace !== 1) await this.ask(`window.__milo.pace(${Number(pace)})`);
    const over = [...(light !== 1 ? [`backdrop-filter:brightness(${light})`] : []), ...(warmth ? [`mix-blend-mode:soft-light;background:${warmth > 0 ? '#ff9a2e' : '#2e8bff'};opacity:${Math.abs(warmth) * 0.6}`] : [])];
    if (over.length) await this.ask(`(${JSON.stringify(over)}).forEach((css) => { const e = document.createElement('div'); e.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483645;' + css; document.documentElement.append(e); })`);
  }
  /** The scene begins under the last picture of the one before. */
  async after(last: Buffer, turn: VideoTurn, shape: 'tall' | 'wide') {
    await this.ask(`(${LEAVE})(${JSON.stringify(`data:image/jpeg;base64,${last.toString('base64')}`)}, ${JSON.stringify(turn)}, ${TURN_SECONDS}, ${shape === 'tall'})`);
  }
  async at(seconds: number): Promise<Frame> {
    const web = this.window.webContents;
    await this.ask(`window.__milo.at(${seconds})`);
    let image: NativeImage = await web.capturePage(this.whole);
    const size = image.getSize();
    if (size.width !== this.width || size.height !== this.height) image = image.resize({ width: this.width, height: this.height, quality: 'best' });
    return { width: this.width, height: this.height, pixels: image.toBitmap() };
  }
  /** A smaller picture for the window, or the full one as a cover. */
  async picture(seconds: number, width = this.width): Promise<Buffer> {
    await this.ask(`window.__milo.at(${seconds})`);
    const image = await this.window.webContents.capturePage(this.whole);
    return (width === this.width ? image : image.resize({ width, quality: 'best' })).toJPEG(88);
  }
  /** Several moments side by side in one picture, for a model that looks at the scene. */
  async sheet(moments: number[], width: number): Promise<Buffer> {
    const gap = 12;
    const seen: { row: number; high: number; pixels: Buffer }[] = [];
    for (const t of moments) {
      const { pixels } = await this.at(t);
      const small = nativeImage.createFromBitmap(pixels, { width: this.width, height: this.height }).resize({ width, quality: 'best' });
      seen.push({ row: small.getSize().width * 4, high: small.getSize().height, pixels: small.toBitmap() });
    }
    const wide = seen.reduce((n, s) => n + s.row / 4, gap * (seen.length - 1));
    const { high } = seen[0];
    const whole = Buffer.alloc(wide * high * 4, 255);
    let x = 0;
    for (const s of seen) {
      for (let y = 0; y < high; y++) s.pixels.copy(whole, (y * wide + x) * 4, y * s.row, (y + 1) * s.row);
      x += s.row / 4 + gap;
    }
    return nativeImage.createFromBitmap(whole, { width: wide, height: high }).toJPEG(88);
  }
  close() {
    if (!this.window.isDestroyed()) this.window.destroy();
  }
}
