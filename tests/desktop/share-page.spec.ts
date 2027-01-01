// A chat shared with anybody: a link that opens in a browser without Milo, and a file that does the same. The link leads
// through the real relay in Cloudflare's own runtime on this computer. No agent and no real account takes part.
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Repository } from '../../src/main/database';
import { TAUGHT } from '../support/richAnswer';
import { closeMilo, environment, miloUnderTest } from './helpers';

// Made up, and put together here, so that nobody takes it for a real one.
const KEY = ['sk', 'proj', 'AAAABBBBCCCCDDDDEEEEFFFF1111222233334444'].join('-');
const shots = process.env.MILO_SHOTS;
const taken = async (page: Page, name: string) => void (shots && (await page.waitForTimeout(600), await page.screenshot({ path: path.join(shots, `page-${name}.png`) })));
async function relay() {
  const child = spawn(process.execPath, ['--import', 'tsx', process.env.MILO_SERVE || 'test/serve.ts'], { cwd: path.resolve(process.env.MILO_REPO || '.', 'relay'), stdio: ['ignore', 'pipe', 'inherit'] });
  const url = await new Promise<string>((done, failed) => {
    child.stdout.once('data', (line) => done(String(line).trim()));
    child.once('exit', () => failed(Error('The relay did not start.')));
  });
  return { url, stop: () => child.kill() };
}
/** A browser that knows nothing of Milo: an empty window without his parts and with storage of its own. */
async function visitor(app: ElectronApplication, url: string, width: number, height: number): Promise<Page> {
  const coming = app.waitForEvent('window');
  await app.evaluate(({ BrowserWindow }, [width, height]) => void new BrowserWindow({ show: false, useContentSize: true, width: width as number, height: height as number, webPreferences: { partition: `visitor-${Math.random()}` } }).loadURL('about:blank'), [width, height]);
  const page = await coming;
  await page.goto(url);
  return page;
}
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('a chat is shared as a link and as a file: read in a browser, tried out, and turned off', async () => {
  test.setTimeout(180_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-page-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const chat = repo.createChat('What a bond is worth');
  const asked = repo.addRuntimeMessage(chat.id, 'user', `Explain the present value of a bond. My key is ${KEY}`, { runtime: 'codex' });
  const logo = await readFile(path.join(process.env.MILO_REPO || '.', 'phone', 'public', 'icon.png'));
  const attachment = { id: 'logo', name: 'logo.png', size: logo.length, mime: 'image/png', kind: 'image' };
  await mkdir(path.join(root, 'attachments'), { recursive: true });
  await writeFile(path.join(root, 'attachments', 'logo.png'), logo);
  repo.saveSetting('attachment/logo', { ...attachment, blob: 'logo.png' });
  repo.db.prepare('UPDATE messages SET contextRefs=? WHERE id=?').run(JSON.stringify([attachment]), asked.id);
  repo.addRuntimeMessage(chat.id, 'assistant', TAUGHT, { runtime: 'codex', toolEvents: [{ id: 'c', name: 'Command', status: 'completed', target: 'npm run secret-plan', detail: '', kind: 'command', command: 'npm run secret-plan', exitCode: 0 }] });
  repo.saveSetting('ui.route', { page: 'chat', id: chat.id });
  repo.close();
  const far = await relay();
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env: environment(root) });
  const errors: string[] = [];
  try {
    const page = await app.firstWindow();
    page.on('pageerror', (e) => errors.push(e.message));
    const saved = path.join(root, 'bond.html');
    await app.evaluate(({ BrowserWindow, dialog }, file) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 });
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, saved);
    await page.getByRole('button', { name: 'Chat actions' }).click();
    await page.getByRole('menuitem', { name: 'Share', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Share', exact: true });
    await expect(dialog).toContainText('They do not need Milo');
    await expect(dialog).toContainText('2 messages');
    await expect(dialog).toContainText('blacks out passwords and keys that he recognises, here in 1 message');
    await taken(page, '1-share');

    // A file needs no account at all.
    await dialog.getByRole('button', { name: 'Save as a file' }).click();
    await expect.poll(() => readFile(saved, 'utf8').then((t) => t.length, () => 0)).toBeGreaterThan(1000);
    const file = await visitor(app, pathToFileURL(saved).href, 1100, 800);
    file.on('pageerror', (e) => errors.push(e.message));
    await expect(file.getByRole('heading', { name: 'What a bond is worth' })).toBeVisible();
    await expect(file.locator('body')).not.toContainText('AAAABBBB');
    expect(await readFile(saved, 'utf8')).not.toMatch(/AAAABBBB|secret-plan/);
    await expect(file.getByText('An attached file is not in this copy.')).toBeVisible();
    await file.close();

    // A link leads through the user's own Cloudflare.
    await dialog.getByRole('button', { name: 'Make a link' }).click();
    await dialog.getByLabel('Your Cloudflare address').fill(far.url);
    await dialog.getByRole('button', { name: 'Save address' }).click();
    await dialog.getByRole('switch').check();
    await dialog.getByRole('button', { name: 'Make a link' }).click();
    const link = await dialog.getByRole('textbox', { name: 'Link' }).inputValue();
    expect(link).toMatch(/\/s\/[0-9a-f]{40}#[\w-]{43}$/);
    await expect(dialog).toContainText('It shows 2 messages from');
    await taken(page, '2-link');

    const friend = await visitor(app, link, 1100, 800);
    friend.on('pageerror', (e) => errors.push(e.message));
    await expect(friend.getByRole('heading', { name: 'What a bond is worth' })).toBeVisible();
    await expect(friend.getByRole('img', { name: 'logo.png' })).toBeVisible();
    await expect(friend.locator('body')).not.toContainText('AAAABBBB');
    // The examples work there as in Milo: another value, another result.
    const result = friend.getByText('Worth today', { exact: true }).first().locator('..');
    const before = await result.textContent();
    await friend.getByRole('slider', { name: /Market interest/ }).first().press('ArrowRight');
    await expect(result).not.toHaveText(before!);
    await friend.getByText('It falls', { exact: true }).first().click();
    for (const theme of ['light', 'dark'] as const) {
      const button = friend.getByRole('button', { name: theme === 'light' ? 'Light' : 'Dark', exact: true });
      if (await button.isVisible()) await button.click();
      await friend.evaluate(() => scrollTo(0, 0));
      await taken(friend, `3-friend-${theme}`);
    }
    expect(await wide(friend)).toBeLessThanOrEqual(0);
    const small = await visitor(app, link, 390, 800);
    await expect(small.getByRole('heading', { name: 'What a bond is worth' })).toBeVisible();
    expect(await wide(small)).toBeLessThanOrEqual(0);
    await taken(small, '4-phone');
    await small.close();
    // Without the part behind the #, nobody reads anything.
    await friend.goto(link.split('#')[0]);
    await expect(friend.getByRole('alert')).toContainText('A part of this link is missing');

    await dialog.getByRole('button', { name: 'Turn the link off' }).click();
    await dialog.getByRole('button', { name: 'Turn off and delete' }).click();
    await expect(dialog.getByRole('button', { name: 'Make a link' })).toBeVisible();
    await friend.goto(link);
    await expect(friend.getByRole('alert')).toContainText('not shared any more');
    await friend.close();
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app);
    far.stop();
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
  }
});
