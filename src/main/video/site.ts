import { BrowserWindow, nativeImage, session, type WebContents } from 'electron';
import { lookup } from 'node:dns/promises';
import { writeFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { inside } from './publicSite';

const WIDE = 1280, HIGH = 900, LOAD_MS = 30_000;
/** Opens a public website unseen, for as long as `work` needs it. Nothing is kept, signed in, downloaded or clicked, and nothing inside this computer or its network can be reached. */
export async function visit<T>(address: string, size: { width: number; height: number }, signal: AbortSignal, work: (web: WebContents, wait: (ms: number) => Promise<void>, went: () => { status: number; at: string }) => Promise<T>): Promise<T> {
  const own = session.fromPartition(`look-${Date.now()}-${Math.random()}`);
  own.setPermissionRequestHandler((_c, _p, answer) => answer(false));
  own.on('will-download', (e) => e.preventDefault());
  const known = new Map<string, Promise<boolean>>();
  const fine = (host: string) => {
    if (!known.has(host)) known.set(host, isIP(host) ? Promise.resolve(!inside(host)) : lookup(host, { all: true }).then((all) => all.length > 0 && all.every((a) => !inside(a.address)), () => false));
    return known.get(host)!;
  };
  own.webRequest.onBeforeRequest((d, answer) => {
    if (/^(?:data|blob|about):/.test(d.url)) return answer({});
    const url = URL.canParse(d.url) ? new URL(d.url) : null;
    if (!url || !/^(?:https?|wss?):$/.test(url.protocol)) return answer({ cancel: true });
    void fine(url.hostname.replace(/^\[|\]$/g, '')).then((ok) => answer({ cancel: !ok }));
  });
  const window = new BrowserWindow({ show: false, ...size, useContentSize: true, frame: false, webPreferences: { offscreen: { deviceScaleFactor: 1 }, session: own, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const web = window.webContents;
  web.setWindowOpenHandler(() => ({ action: 'deny' }));
  web.setAudioMuted(true);
  let status = 0;
  web.on('did-navigate', (_e, _url, code) => void (status = code));
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const end = () => { if (!window.isDestroyed()) window.destroy(); };
  signal.addEventListener('abort', end, { once: true });
  try {
    // Some pages never stop loading. What is there after a while is enough.
    const loaded = web.loadURL(address).then(() => null, (e: Error) => e);
    const failed = await Promise.race([loaded, wait(LOAD_MS).then(() => null)]);
    if (failed && !/ERR_ABORTED/.test(failed.message)) throw Error('This website could not be opened.');
    signal.throwIfAborted();
    return await work(web, wait, () => ({ status, at: web.getURL() }));
  } finally {
    signal.removeEventListener('abort', end);
    end();
    void own.clearStorageData().catch(() => {});
  }
}
/** Takes a picture of a public website, its top and the part below it. */
export const sitePicture = (address: string, file: string, signal: AbortSignal): Promise<void> =>
  visit(address, { width: WIDE, height: HIGH }, signal, async (web, wait) => {
    const shots: Buffer[] = [];
    for (let i = 0; i < 2; i++) {
      if (i) await web.executeJavaScript(`scrollTo(0, ${HIGH * 0.9})`).catch(() => {});
      await wait(1800);
      signal.throwIfAborted();
      shots.push((await web.capturePage()).resize({ width: WIDE, height: HIGH }).toBitmap());
    }
    await writeFile(file, nativeImage.createFromBitmap(Buffer.concat(shots), { width: WIDE, height: HIGH * 2 }).toPNG());
  });
