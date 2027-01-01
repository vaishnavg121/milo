import { openPage } from '../support/ui';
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
    const html = (body: string) => void response.writeHead(200, { 'content-type': 'text/html' }).end(body);
    if (request.url?.startsWith('/continue'))
      return html(`<title>Continue</title><body style="height:90vh">Continue with Google<script>
        const other = location.origin.replace('127.0.0.1', 'localhost') + '/provider';
        function start() { if (location.search) open('', '_blank').location = other; else open(other, 'signin', 'width=500,height=600'); }
        onclick = start; onmessage = (e) => { if (e.origin === new URL(other).origin) document.title = 'Welcome ' + e.data; };
      </script>`);
    if (request.url === '/provider') return html(`<title>Sign in - Provider</title><body style="height:90vh">Use your account<script>onclick = () => { opener.postMessage('Ada', '*'); close(); }</script>`);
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
    for (const name of ['Files', 'Editor', 'Git']) await expect(menu.getByRole('menuitem', { name, exact: true })).toBeEnabled();
    const title = (await page.locator('.chat-header > div:first-child').boundingBox())!;
    const modes = (await page.locator('.chat-header .interface-mode').boundingBox())!;
    expect(modes.y >= title.y + title.height || modes.x >= title.x + title.width, 'the mode buttons do not cover the title').toBe(true);
    const box = (await menu.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(await page.evaluate(() => innerHeight));
    const last = (await page.getByRole('tab').last().boundingBox())!;
    const add = (await plus().boundingBox())!;
    expect(add.x - (last.x + last.width), 'the + comes right after the last tab').toBeLessThan(80);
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

    // A site whose "Continue with Google" opens a window that reports back to the page, and closes itself.
    const pages = () => app.evaluate(({ webContents }, site) => webContents.getAllWebContents().filter((w) => w.getURL().includes(`${site}/`) || w.getURL().includes('/provider')).length, site);
    const run = (part: string, script: string) =>
      app.evaluate(({ webContents }, { part, script }) => webContents.getAllWebContents().find((w) => w.getURL().includes(part))!.executeJavaScript(script, true), { part, script });
    const click = async (part: string) => {
      // Chromium drops clicks until a new page has painted.
      await run(part, "new Promise((r) => { const on = () => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => r(1), 100))); document.readyState === 'complete' ? on() : addEventListener('load', on); })");
      await app.evaluate(({ webContents }, part) => {
        const wc = webContents.getAllWebContents().find((w) => w.getURL().includes(part))!;
        for (const type of ['mouseDown', 'mouseUp'] as const) wc.sendInputEvent({ type, x: 40, y: 40, button: 'left', clickCount: 1 });
      }, part);
    };
    const back = page.locator('.browser-panel:visible').getByTitle('Back', { exact: true });
    await visit(`${site}/continue`);
    await expect(page.getByRole('tab', { name: 'Continue', exact: true })).toBeVisible();
    // Without a click or a key, a page cannot open one.
    await page.waitForTimeout(5_100);
    await run('/continue', 'start();1');
    await page.waitForTimeout(300);
    await expect.poll(pages).toBe(1);
    for (const kind of ['', '?blank']) {
      await visit(`${site}/continue${kind}`);
      await expect(address()).toHaveValue(new RegExp(`/continue${kind.replace('?', '\\?')}$`));
      await click('/continue');
      await expect(address()).toHaveValue(/\/provider/);
      await page.screenshot({ path: `${out}/sign-in-window.png` });
      // Back closes the window, and the page is as it was.
      await back.click();
      await expect(address()).toHaveValue(/\/continue/);
      await expect.poll(pages).toBe(1);
      await click('/continue');
      await expect(address()).toHaveValue(/\/provider/);
      await click('/provider');
      await expect(page.getByRole('tab', { name: 'Welcome Ada', exact: true })).toBeVisible();
      await expect(address()).toHaveValue(/\/continue/);
      await expect.poll(pages).toBe(1);
      const shown = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].contentView.children.filter((v) => v.getVisible()).length);
      expect(shown, 'the page shows again').toBeGreaterThanOrEqual(1);
    }
    // Milo says what it is. A site must never be told that it is another browser.
    expect(await run('/continue', 'navigator.userAgent')).toMatch(/Electron\//);
    // A new address closes the window too.
    await click('/continue');
    await expect(address()).toHaveValue(/\/provider/);
    await visit(`${site}/login`);
    await expect(page.getByRole('tab', { name: 'Signed in', exact: true })).toBeVisible();
    await expect.poll(pages).toBe(1);
    // Sign-in pages have long addresses.
    await run('/login', `location.href='/login?state=${'x'.repeat(4000)}';1`);
    await expect(address()).toHaveValue(/state=x{4000}$/);
    await visit(`${site}/login`);
    await expect(address()).toHaveValue(/\/login$/);
    await expect(page.locator('.browser-notice')).toHaveCount(0);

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
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.locator('.settings-categories').getByRole('button', { name: /Workspace/ }).click();
    cleared = true;
    await openPage(page, 'Browser and Git');
    await page.getByRole('button', { name: 'Clear browser logins', exact: true }).click();
    await page.getByRole('dialog', { name: 'Sign out of every site in Milo’s browser?' }).getByRole('button', { name: 'Sign out', exact: true }).click();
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
