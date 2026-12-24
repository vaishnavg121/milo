import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Built pages first: the page beside the sources of a bundled app does not run by itself. */
const PAGES = ['dist/index.html', 'build/index.html', 'out/index.html', 'index.html'];

/** The page of a prototype that opens as a file, or null. */
export function prototypePage(root: string): string | null {
  return PAGES.map((p) => path.join(root, p)).find((p) => existsSync(p)) || null;
}

/**
 * Opens the finished page once, unseen, the way the user will: from its file. Agents have no browser, so
 * the final tester gets what happened. The page runs without Node, without permissions and with storage
 * that is thrown away, and it reaches no file outside the project.
 */
export async function lookAtPage(root: string, waitMs = 2500): Promise<string | null> {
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
  const window = new BrowserWindow({ show: false, width: 1280, height: 800, webPreferences: { session: storage, sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true, backgroundThrottling: false } });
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
    return [
      `Milo opened ${path.relative(root, page).replaceAll('\\', '/')} as a file in a browser window of 1280 by 800, without clicking anything.`,
      `Title: ${seen.title || '(none)'}. Buttons, fields and links: ${seen.controls}.`,
      problems.length ? [...new Set(problems)].slice(0, 10).join('\n') : 'No errors in the page.',
      seen.text.trim() ? `Visible text:\n${seen.text.trim()}` : 'The page shows no text.',
    ].join('\n');
  } catch (e) {
    return `Milo tried to open ${path.relative(root, page).replaceAll('\\', '/')} in a browser window, but: ${(e as Error).message.slice(0, 300)}\n${[...new Set(problems)].slice(0, 10).join('\n')}`.trim();
  } finally {
    window.destroy();
  }
}

/** Never this computer's own folders in what an agent reads. */
function name(url: string, root: string) {
  try {
    return path.relative(root, fileURLToPath(url)).replaceAll('\\', '/');
  } catch {
    return url.slice(0, 200);
  }
}
