import { existsSync, realpathSync } from 'node:fs';
import { lstat, mkdir, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Built pages first: the page beside the sources of a bundled app does not run by itself. */
const PAGES = ['dist/index.html', 'build/index.html', 'out/index.html', 'index.html'];

/** The page of a prototype that opens as a file, or null. */
export function prototypePage(root: string): string | null {
  return PAGES.map((p) => path.join(root, p)).find((p) => existsSync(p)) || null;
}

export type PageLook = { text: string; pictures: string[] };
/** Milo's own folder in the project; its ignore file keeps it out of Git. */
export const LOOKS = '.milo';

/**
 * Opens the page once, unseen, the way the user will: from its file. Agents have no browser, so the lead and
 * the final tester get what happened, with pictures of the page on a desktop and on a phone. The page runs without Node, without permissions and with storage
 * that is thrown away, and it reaches no file outside the project.
 */
export async function lookAtPage(root: string, waitMs = 2500): Promise<PageLook | null> {
  const page = prototypePage(root);
  if (!page) return null;
  const { BrowserWindow, session } = await import('electron');
  const storage = session.fromPartition(`auto-look-${Date.now()}`);
  const inside = realpathSync(root).toLowerCase() + path.sep;
  storage.setPermissionRequestHandler((_c, _p, answer) => answer(false));
  storage.on('will-download', (e) => e.preventDefault());
  const problems: string[] = [];
  storage.webRequest.onBeforeRequest((details, answer) => {
    let ok = /^(https|data|blob):/.test(details.url);
    if (details.url.startsWith('file:'))
      try {
        ok = realpathSync(fileURLToPath(details.url)).toLowerCase().startsWith(inside);
      } catch {
        ok = false;
      }
    answer({ cancel: !ok });
  });
  storage.webRequest.onErrorOccurred((d) => void problems.push(`Not loaded: ${name(d.url, root)}`));
  const window = new BrowserWindow({ show: false, paintWhenInitiallyHidden: true, useContentSize: true, width: 1280, height: 800, webPreferences: { session: storage, sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true, backgroundThrottling: false } });
  try {
    const web = window.webContents;
    web.setAudioMuted(true);
    web.setWindowOpenHandler(() => ({ action: 'deny' }));
    web.on('will-navigate', (e) => e.preventDefault());
    web.on('console-message', (e) => {
      if (e.level === 'error') problems.push(`Error in the page: ${e.message.slice(0, 400)}`);
    });
    const late = new Promise<never>((_r, reject) => setTimeout(() => reject(Error('It did not finish loading.')), 15_000));
    await Promise.race([window.loadFile(page), late]);
    await new Promise((r) => setTimeout(r, waitMs));
    const seen: { title: string; text: string; controls: number } = await Promise.race([
      web.executeJavaScript(`({ title: document.title, text: (document.body?.innerText || '').slice(0, 1500), controls: document.querySelectorAll('button,input,select,textarea,a[href]').length })`),
      late,
    ]);
    const pictures: string[] = [];
    let narrow = '';
    // A picture that fails is only missing: the facts below still count.
    try {
      const folder = await looksFolder(root);
      for (const { name: picture, width, height } of [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }]) {
        window.setContentSize(width, height);
        await new Promise((r) => setTimeout(r, 400));
        const size: { full: number; wide: number } = await Promise.race([web.executeJavaScript('({ full: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth })'), late]);
        if (picture === 'phone' && size.wide > width + 1) narrow = `At a phone width of ${width} the page is ${size.wide} wide, so it scrolls sideways.`;
        // The whole page, as far as it is still readable.
        window.setContentSize(width, Math.min(Math.max(size.full, height), 2400));
        await new Promise((r) => setTimeout(r, 400));
        const image = await Promise.race([web.capturePage(undefined, { stayHidden: true }), late]);
        if (image.isEmpty()) continue;
        await writeFile(path.join(folder, `${picture}.png`), image.toPNG());
        pictures.push(`${LOOKS}/${picture}.png`);
      }
    } catch {}
    return { pictures, text: [
      `Milo opened ${path.relative(root, page).replaceAll('\\', '/')} as a file in a browser window of 1280 by 800, without clicking anything.`,
      `Title: ${seen.title || '(none)'}. Buttons, fields and links: ${seen.controls}.`,
      problems.length ? [...new Set(problems)].slice(0, 10).join('\n') : 'No errors in the page.',
      narrow,
      seen.text.trim() ? `Visible text:\n${seen.text.trim()}` : 'The page shows no text.',
      pictures.length ? `Pictures of it, in the project folder: ${pictures.join(' (1280 wide) and ')} (390 wide). Open them with your tool for reading files or viewing images, if you can see images.` : '',
    ].filter(Boolean).join('\n') };
  } catch (e) {
    return { pictures: [], text: `Milo tried to open ${path.relative(root, page).replaceAll('\\', '/')} in a browser window, but: ${(e as Error).message.slice(0, 300)}\n${[...new Set(problems)].slice(0, 10).join('\n')}`.trim() };
  } finally {
    window.destroy();
  }
}

/** `.milo` in the project, never a link to somewhere else. */
async function looksFolder(root: string) {
  const folder = path.join(root, LOOKS);
  await mkdir(folder, { recursive: true });
  if ((await lstat(folder)).isSymbolicLink() || path.dirname(await realpath(folder)) !== (await realpath(root))) throw Error('Not a folder of this project.');
  for (const file of ['.gitignore', 'desktop.png', 'phone.png'])
    if ((await lstat(path.join(folder, file)).catch(() => null))?.isSymbolicLink()) throw Error('A link is in the way.');
  await writeFile(path.join(folder, '.gitignore'), '*\n');
  return folder;
}

/** Never this computer's own folders in what an agent reads. */
function name(url: string, root: string) {
  try {
    return path.relative(root, fileURLToPath(url)).replaceAll('\\', '/');
  } catch {
    return url.slice(0, 200);
  }
}
