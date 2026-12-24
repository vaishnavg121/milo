import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, launch } from './helpers';

const out = 'evidence/local/0110/work-tools';

test('one + opens the tools, browser logins stay after a restart until cleared, and quoted text travels as an attachment', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-tools-'));
  const data = path.join(root, 'data');
  await mkdir(data, { recursive: true });
  await mkdir(out, { recursive: true });
  // A site with an ordinary sign-in: a cookie that lasts.
  let cleared = false;
  const afterClear: string[] = [];
  const server = createServer((request, response) => {
    if (cleared) afterClear.push(request.headers.cookie || '');
    // A tab still on /login loads again after clearing; that must not count as a new sign-in.
    if (request.url === '/mail' || request.url === '/welcome') return void response.writeHead(302, { location: 'https://accounts.google.com/ServiceLogin?continue=x' }).end();
    if (request.url === '/login' && !cleared) response.setHeader('set-cookie', 'session=yes; Max-Age=86400; Path=/; HttpOnly');
    const signedIn = (request.url === '/login' && !cleared) || /session=yes/.test(request.headers.cookie || '');
    response.setHeader('content-type', 'text/html');
    response.end(`<title>${signedIn ? 'Signed in' : 'Signed out'}</title><h1>${signedIn ? 'Signed in' : 'Signed out'}</h1>`);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const site = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  const database = () => new Repository(path.join(data, 'milo.sqlite3'));
  let repo = database();
  const chat = repo.createChat('Retries');
  repo.addRuntimeMessage(chat.id, 'user', 'How should retries work?', { runtime: 'codex' });
  repo.addRuntimeMessage(chat.id, 'assistant', 'Retry three times with a delay.', { runtime: 'codex' });
  repo.saveSetting(`chat.runtime/${chat.id}`, 'codex');
  repo.saveSetting(`chat.activeRuntime/${chat.id}`, 'codex');
  repo.saveSetting('ui.route', { page: 'chat', id: chat.id });
  repo.close();
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    const openChat = () => page.locator('.sidebar').getByText('Retries').first().click();
    const openTools = async () => {
      await page.getByRole('button', { name: 'Work', exact: true }).click();
      await page.getByRole('button', { name: 'Tools', exact: true }).click();
    };
    const plus = () => page.getByRole('button', { name: 'Open a tool', exact: true });
    const address = () => page.locator('.browser-panel:visible').getByLabel('Browser preview address');
    const visit = async (url: string) => {
      await address().fill(url);
      await page.locator('.browser-panel:visible').getByLabel('Browser preview address').press('Enter');
    };
    await openChat();
    await openTools();
    await plus().click();
    const menu = page.getByRole('menu', { name: 'Open a tool' });
    await expect(menu.getByRole('menuitem', { name: 'New browser tab' })).toBeFocused();
    for (const name of [/New terminal/, /Codex CLI/, /Claude Code/, /Cursor/, /Antigravity CLI/]) await expect(menu.getByRole('menuitem', { name })).toBeDisabled();
    for (const name of ['Files', 'Editor', 'Git']) await expect(menu.getByRole('menuitem', { name })).toBeEnabled();
    const title = (await page.locator('.chat-header > div:first-child').boundingBox())!;
    const modes = (await page.locator('.chat-header .interface-mode').boundingBox())!;
    expect(modes.y >= title.y + title.height || modes.x >= title.x + title.width, 'the mode buttons do not cover the title').toBe(true);
    const box = (await menu.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
    await page.screenshot({ path: `${out}/menu.png` });
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(plus()).toBeFocused();
    await plus().click();
    await page.keyboard.press('Enter');
    await expect(address()).toHaveValue('');
    await visit(site);
    await expect(page.getByRole('tab', { name: 'Signed out', exact: true })).toBeVisible();
    await visit(`${site}/login`);
    await expect(page.getByRole('tab', { name: 'Signed in', exact: true })).toBeVisible();

    // Three rows above the page: tools, tabs, address.
    const surface = async () => (await page.locator('.browser-surface:visible').boundingBox())!;
    const top = (await page.locator('.dock-workspace').boundingBox())!;
    expect((await surface()).y - top.y, 'space above the page').toBeLessThanOrEqual(125);
    await page.screenshot({ path: `${out}/browser.png` });
    await page.getByRole('button', { name: 'Browser actions', exact: true }).click();
    await page.screenshot({ path: `${out}/browser-actions.png` });
    await page.keyboard.press('Escape');

    // A narrow panel keeps one row: the tool names become icons with the same accessible names.
    const strip = page.locator('.dock-tool-strip');
    const splitter = page.getByRole('separator', { name: 'Resize chat and work tools', exact: true });
    await splitter.press('End');
    await expect.poll(async () => (await strip.boundingBox())!.width).toBeLessThan(430);
    expect((await strip.boundingBox())!.height).toBeLessThanOrEqual(45);
    await expect(strip.getByRole('button', { name: 'Terminal', exact: true })).toBeVisible();
    await page.screenshot({ path: `${out}/narrow.png` });
    await splitter.press('Home');

    // Google sign-in: the page stays, nothing opens by itself, and the page itself can open in the normal browser.
    await app.evaluate(({ shell }) => {
      (globalThis as any).external = [];
      shell.openExternal = async (url: string) => void (globalThis as any).external.push(url);
    });
    const external = () => app.evaluate(() => (globalThis as any).external as string[]);
    const run = (script: string) =>
      app.evaluate(({ webContents }, { site, script }) => webContents.getAllWebContents().find((w) => w.getURL().includes(site))!.executeJavaScript(script, true), { site, script });
    const notice = page.locator('.browser-notice');
    for (const script of ["location.href='https://accounts.google.com/ServiceLogin';1", "window.open('https://accounts.google.com/o/oauth2/auth?client_id=x');1"]) {
      await run(script);
      await expect(notice).toContainText('Google does not allow signing in inside apps like Milo', { timeout: 10_000 });
      expect(await external()).toEqual([]);
      await page.screenshot({ path: `${out}/google-sign-in.png` });
      await notice.getByRole('button', { name: 'Dismiss message' }).click();
      await expect(notice).toHaveCount(0);
    }
    await run("location.href='https://accounts.google.com/ServiceLogin';1");
    await notice.getByRole('button', { name: 'Open in my browser', exact: true }).click();
    await expect.poll(external).toEqual([`http://${site}/login`]);
    // With Chrome installed, the first choice is a window of its own, and Milo decides what it opens.
    await app.evaluate(({ ipcMain }) => {
      const g = globalThis as any, original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      g.outside = [];
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        if (op === 'preview.outside' && input.where === 'window') return g.outside.push(Object.keys(input).sort().join()), { ok: true, value: true };
        const answer = await original(e, op, input);
        return op === 'preview.action' && answer.ok ? { ok: true, value: { ...answer.value, chrome: true } } : answer;
      });
    });
    await expect(notice).toContainText('Sign in once in a Chrome window that belongs to Milo');
    await page.screenshot({ path: `${out}/google-window.png` });
    await notice.getByRole('button', { name: 'Open Chrome window', exact: true }).click();
    await expect.poll(() => app.evaluate(() => (globalThis as any).outside)).toEqual(['id,where']);
    // An address that leads straight to Google (as gmail.com does) and Google's own: their button used to be grey or missing.
    for (const typed of [`http://${site}/mail`, 'https://accounts.google.com/signin']) {
      await visit(typed);
      await expect(notice).toContainText('only in a real browser');
      await notice.getByRole('button', { name: 'Open in my browser', exact: true }).click();
      await expect.poll(async () => (await external()).at(-1)).toBe(typed);
    }
    // "Continue with Google" as a pop-up: the site's own page opens, because the pop-up has to answer it.
    await visit(`http://${site}/`);
    await run("window.open('/start_google_sso');1");
    await expect(notice).toContainText('only in a real browser');
    await notice.getByRole('button', { name: 'Open in my browser', exact: true }).click();
    await expect.poll(async () => (await external()).at(-1)).toBe(`http://${site}/`);
    await run("window.open('/welcome');1");
    await page.getByRole('button', { name: 'Open requested tab', exact: true }).click();
    await expect(page.locator('.browser-panel:visible .browser-notice')).toContainText('only in a real browser');
    await page.locator('.browser-panel:visible .browser-notice').getByRole('button', { name: 'Open in my browser', exact: true }).click();
    await expect.poll(async () => (await external()).length).toBe(5);
    expect((await external()).at(-1)).toBe(`http://${site}/`);
    await page.locator('.dock-tab.active').getByRole('button', { name: /^Close/ }).click();
    await page.getByRole('tab', { name: 'Signed in', exact: true }).click();
    await run("window.open('about:blank');1");
    await page.screenshot({ path: `${out}/own-window.png` });
    await expect(notice).toContainText('wants a window of its own');
    // Sign-in pages have long addresses.
    await run(`location.href='/login?state=${'x'.repeat(4000)}';1`);
    await expect(notice).toHaveCount(0);
    await expect(address()).toHaveValue(/state=x{4000}$/);
    // The message goes with the next page.
    await visit(`${site}/login`);
    await expect(notice).toHaveCount(0);

    // Text from Main Chat goes to Side Chat as an attachment, with the message box left empty.
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await page.locator('.message.agent-message .message-body p').last().selectText();
    await page.locator('.message.agent-message .message-body p').last().dispatchEvent('mouseup');
    await page.getByRole('button', { name: 'Ask Side Chat' }).click();
    const side = page.getByRole('complementary', { name: 'Side Chat panel' }).getByLabel('Side Chat', { exact: true });
    await expect(side.locator('.attachment-chip')).toContainText('From Main Chat (Codex)', { timeout: 20_000 });
    await expect(side.getByRole('textbox', { name: /draft message/ })).toHaveValue('');
    await side.getByRole('button', { name: 'Simplify', exact: true }).click();
    await expect(side.getByRole('textbox', { name: /draft message/ })).toHaveValue('Explain the attached text more simply.');
    await page.screenshot({ path: `${out}/ask-side-chat.png` });

    await closeMilo(app);
    repo = database();
    const sideId = (repo.db.prepare("SELECT id FROM chats WHERE id<>? ORDER BY createdAt DESC").get(chat.id) as { id: string }).id;
    repo.addRuntimeMessage(sideId, 'assistant', 'Cap the retries at 3.', { runtime: 'claude-code' });
    repo.close();
    app = await launch(data);
    page = await app.firstWindow();
    await openChat();

    // A side reply comes back the same way; what was typed stays as it was.
    const main = page.locator('.chat-view');
    await main.getByLabel('Codex draft message').fill('My own words.');
    await page.getByRole('button', { name: 'Send to Main Chat', exact: true }).click();
    await expect(main.locator('.attachment-chip')).toContainText('From Side Chat (Claude Code)');
    await expect(main.getByLabel('Codex draft message')).toHaveValue('My own words.');
    await page.screenshot({ path: `${out}/side-reply-attached.png` });
    await main.locator('.attachment-chip button').first().click();
    await expect(page.getByRole('dialog', { name: 'From Side Chat (Claude Code)' })).toContainText('Cap the retries at 3.');
    await page.keyboard.press('Escape');

    await openTools();
    await plus().click();
    await page.getByRole('menuitem', { name: 'New browser tab' }).click();
    await visit(site);
    await expect(page.getByRole('tab', { name: 'Signed in', exact: true }).first()).toBeVisible();
    await expect.poll(async () => (await page.locator('.dock-tab.active [role=tab]').innerText())).toBe('Signed in');
    page.on('dialog', (dialog) => void dialog.accept());
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.locator('.settings-categories').getByRole('button', { name: /Workspace/ }).click();
    cleared = true;
    await page.getByRole('button', { name: 'Clear browser logins', exact: true }).click();
    await expect(page.getByText('Browser logins and site data cleared.')).toBeVisible();
    const left = await app.evaluate(({ session }) => session.fromPartition('persist:milo-browser').cookies.get({}));
    expect(left).toEqual([]);
    await expect.poll(() => afterClear.length, 'the open page loads again').toBeGreaterThanOrEqual(1);
    expect(afterClear.filter(Boolean), 'every page that loads again is signed out').toEqual([]);
  } finally {
    await closeMilo(app);
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});
