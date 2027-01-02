// The second brain through Milo's real main process and window, and on the phone's page. All notes are made up.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { brainVault } from '../support/brainVault';
import { closeMilo, environment } from './helpers';

const shots = process.env.MILO_SHOTS;
const many = { notes: Number(process.env.MILO_BRAIN_NOTES || 900), subjects: Number(process.env.MILO_BRAIN_SUBJECTS || 9) };
const DESIGNS = ['nebula', 'layers', 'hole', 'city', 'tree', 'peaks', 'globe', 'helix', 'galaxy', 'web', 'planet', 'comet', 'aurora', 'ocean', 'lotus', 'reactor', 'storm', 'butterfly'];

async function open(prefix: string, notes?: { notes: number; subjects: number }) {
  const root = await mkdtemp(path.join(tmpdir(), prefix));
  await mkdir(path.join(root, 'data'), { recursive: true });
  const place = path.join(root, 'My notes');
  const folders = notes ? await brainVault(place, notes) : [];
  const app = await electron.launch({ args: [process.env.MILO_TEST_APP || '.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env: environment(path.join(root, 'data')) });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await app.evaluate(({ BrowserWindow, dialog, shell }, folder) => {
    BrowserWindow.getAllWindows()[0].setBounds({ width: 1440, height: 900 });
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    shell.openExternal = async (url: string) => void ((globalThis as any).opened = url);
  }, place);
  const call = (op: string, input?: unknown) => page.evaluate(async ([o, i]) => {
    const r = await (window as any).milo.invoke(o, i);
    if (!r.ok) throw Error(r.error);
    return r.value;
  }, [op, input] as const);
  return { root, place, folders, app, page, errors, call, end: async () => (await closeMilo(app), await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(() => {})) };
}
/** What the picture says of itself, and whether something is drawn on it at all. */
const state = (page: import('@playwright/test').Page) => page.locator('.brain-view').evaluate((c: any) => c.stage.state() as { still: boolean; pictures: number; ms: number; dust: number; sharp: number; names: string[] });

test('The second brain: nothing without a vault, then all designs, a note, the search and the layers', async () => {
  test.setTimeout(240_000);
  const s = await open('milo-brain-', many);
  const { page, app, errors, call } = s;
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `${name}.png`) })));
  try {
    await page.getByRole('button', { name: 'Second brain', exact: true }).click();
    await expect(page.locator('.brain')).toContainText('Connect your vault');
    await shot('brain-none');
    await call('vault.choose');
    for (const folder of s.folders) await call('vault.read', { path: folder, on: true });
    const view = page.locator('.brain-view');
    await expect(view).toHaveAttribute('data-design', 'nebula', { timeout: 30_000 });
    await expect(page.locator('.brain-head h1')).toHaveText('Nebula');

    for (const id of DESIGNS) {
      await expect(view).toHaveAttribute('data-design', id);
      await page.waitForTimeout(shots ? 2600 : 500);
      await shot(`brain-${id}`);
      await page.getByRole('button', { name: 'Next design' }).click();
    }
    await expect(view).toHaveAttribute('data-design', 'nebula');
    await page.getByRole('button', { name: 'All designs' }).click();
    await expect(page.getByRole('region', { name: 'All designs' }).getByRole('button')).toHaveCount(DESIGNS.length + 1);
    await shot('brain-designs');
    await page.getByRole('region', { name: 'All designs' }).getByRole('button', { name: 'Galaxy' }).click();
    await expect(view).toHaveAttribute('data-design', 'galaxy');
    await page.waitForTimeout(2200);

    // At first only the subjects have names. A click on one goes into it, then into a topic, then to a note.
    const where = page.getByRole('navigation', { name: 'Where you are' });
    const names = (await state(page)).names;
    expect(names.length).toBeGreaterThan(3);
    for (const name of names) await expect(page.getByRole('group', { name: 'Subjects' }).getByRole('button', { name, exact: true })).toHaveCount(1);
    await page.locator('.brain-names span', { hasText: /^Cooking$/ }).evaluate((e) => { const b = e.getBoundingClientRect(); (window as any).at = [b.left + b.width / 2, b.top + b.height / 2]; });
    const spot = await page.evaluate(() => (window as any).at as [number, number]);
    await page.mouse.click(...spot);
    await expect(page.locator('.brain-head h1')).toHaveText('Cooking');
    await expect(where.getByRole('button')).toHaveText(['All', 'Cooking']);
    await page.waitForTimeout(1800);
    await shot('brain-in-subject');
    await page.getByRole('group', { name: 'Topics' }).getByRole('button', { name: 'Bread', exact: true }).click();
    await expect(page.locator('.brain-head h1')).toHaveText('Bread');
    await page.waitForTimeout(1800);
    await shot('brain-in-topic');
    expect((await state(page)).names).toContain('Bread');

    const at = await view.evaluate((c: any, n) => {
      const box = c.getBoundingClientRect();
      for (let i = 0; i < n; i++) {
        const [x, y] = c.stage.place(i);
        if (c.stage.hit(x, y) === i && y > 160 && y < box.height - 260) return [box.left + x, box.top + y];
      }
      return null;
    }, Math.min(many.notes, 900));
    expect(at).not.toBeNull();
    await page.mouse.move(at![0], at![1]);
    await page.mouse.down();
    await page.mouse.up();
    const card = page.getByRole('region', { name: 'The chosen note' });
    await expect(card).toContainText('Linked to');
    await page.waitForTimeout(700);
    await shot('brain-note');
    // Of very many chats those of one day are one dot, which is no single note.
    if (many.notes < 5000) {
      await card.getByRole('button', { name: 'Open in Obsidian' }).click();
      await expect.poll(() => app.evaluate(() => (globalThis as any).opened as string)).toMatch(/^obsidian:\/\/open\?path=/);
    }
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
    await expect(page.locator('.brain-head h1')).toHaveText('Bread');
    await page.keyboard.press('Escape');
    await expect(page.locator('.brain-head h1')).toHaveText('Cooking');
    await where.getByRole('button', { name: 'All' }).click();
    await expect(page.locator('.brain-head h1')).toHaveText('Galaxy');

    // The search: words of a text that no title has, a place to go to, and an honest no.
    const search = page.getByRole('searchbox', { name: 'Is it in my notes?' });
    const answer = page.getByRole('region', { name: 'What was found' });
    await search.fill('bread');
    await expect(answer.getByRole('status')).toHaveText(/^Yes, \d+ notes in \d+ places?$/);
    await page.waitForTimeout(2600);
    await shot('brain-search');
    await answer.getByRole('button', { name: /^Bread/ }).first().click();
    await expect(page.locator('.brain-head h1')).toHaveText('Bread');
    await page.waitForTimeout(1500);
    await shot('brain-search-there');
    await search.fill('worked');
    await expect(answer.getByRole('status')).toContainText('Yes, ');
    await search.fill('zeppelin');
    await expect(answer.getByRole('status')).toContainText('Nothing about');
    await search.fill('');
    await expect(answer).toBeHidden();

    // The same notes as words, without the mouse.
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    const options = page.getByRole('complementary', { name: 'Options' });
    await options.getByRole('button', { name: /^Coding/ }).click();
    await expect(options.getByRole('button', { name: /^Git ?Topic$/ })).toBeVisible();
    await options.getByRole('button', { name: /^Cooking/ }).click();
    await shot('brain-options');
    await options.getByRole('button', { name: /^Bread ?Topic$/ }).click();
    await expect(card).toContainText('Cooking');
    await where.getByRole('button', { name: 'All' }).click();
    for (const by of ['Kind', 'Age', 'Who can see it']) {
      await options.getByRole('button', { name: by, exact: true }).click();
      await expect(options.getByRole('button', { name: by, exact: true })).toHaveAttribute('aria-pressed', 'true');
      await page.waitForTimeout(shots ? 900 : 100);
      await shot(`brain-by-${by.split(' ')[0].toLowerCase()}`);
    }
    await options.getByRole('button', { name: 'Subject', exact: true }).click();
    await options.getByRole('switch', { name: 'Chats' }).click();
    await expect(options.getByRole('switch', { name: 'Chats' })).not.toBeChecked();
    await options.getByRole('button', { name: 'Grow' }).click();
    await expect(options.getByRole('button', { name: 'Stop' })).toBeVisible();
    await expect(options.getByRole('button', { name: 'Grow' })).toBeVisible({ timeout: 15_000 });

    // The button for light and dark: the picture changes with the window, inside the spread.
    await options.getByRole('button', { name: 'Close the options' }).click();
    await page.locator('.brain-bar .day-night').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.waitForTimeout(1500);
    await shot('brain-day');
    await page.locator('.brain-bar .day-night').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.waitForTimeout(1500);

    // It is the same the next time, and another page leaves nothing running.
    await page.getByRole('button', { name: 'Skills', exact: true }).click();
    await expect(view).toBeHidden();
    await page.getByRole('button', { name: 'Second brain', exact: true }).click();
    await expect(view).toHaveAttribute('data-design', 'galaxy');

    // Nobody touches it: after 20 seconds and a soft end nothing is drawn any more.
    await expect.poll(async () => (await state(page)).still, { timeout: 40_000 }).toBe(true);
    const then = (await state(page)).pictures;
    await page.waitForTimeout(1500);
    const now = await state(page);
    expect(now.pictures).toBe(then);
    console.log(`brain: ${now.ms.toFixed(1)} ms of work for a picture, ${now.dust} specks, ${now.sharp.toFixed(1)} times sharp`);
    await page.mouse.move(600, 500);
    await page.mouse.move(620, 510);
    await expect.poll(async () => (await state(page)).pictures).toBeGreaterThan(then);

    // In a light Milo the picture has a light ground.
    await page.evaluate(() => (window as any).milo.invoke('preferences.update', { themeStudio: { version: 4, base: 'light', palette: 'milo', accentMode: 'single', colors: ['#3a8f5c', '#3a8f5c', '#3a8f5c'], glass: 'off' } }));
    await page.reload();
    await page.getByRole('button', { name: 'Second brain', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(view).toHaveAttribute('data-design', 'galaxy');
    await page.waitForTimeout(1000);
    const corner = await app.evaluate(async ({ BrowserWindow }) => {
      const p = (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toBitmap();
      return [...p.subarray(p.length - 40, p.length - 36)];
    });
    expect(Math.min(...corner)).toBeGreaterThan(200);
    if (shots)
      for (const [i, id] of DESIGNS.entries()) {
        await view.evaluate((c: any, n) => c.stage.show(n), i);
        await page.waitForTimeout(2300);
        await shot(`light-${id}`);
      }
    // The picture takes the colours of the chosen theme.
    for (const look of ['desert-linen', 'mint-tea', 'graphite-blue']) {
      await page.evaluate((palette) => (window as any).milo.invoke('preferences.update', { themeStudio: { version: 4, base: 'dark', palette, accentMode: 'single', colors: ['#3a8f5c', '#3a8f5c', '#3a8f5c'], glass: 'off' } }), look);
      await page.reload();
      await page.getByRole('button', { name: 'Second brain', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('data-palette', look);
      await expect(view).toHaveAttribute('data-design', 'galaxy');
      if (!shots) continue;
      for (const id of ['galaxy', 'aurora', 'hole', 'city']) {
        await view.evaluate((c: any, n) => c.stage.show(n), DESIGNS.indexOf(id));
        await page.waitForTimeout(2300);
        await shot(`theme-${look}-${id}`);
      }
    }
    expect(errors).toEqual([]);
  } finally {
    await s.end();
  }
});

test('The second brain with one subject and few notes', async () => {
  test.setTimeout(120_000);
  const s = await open('milo-brain-few-', { notes: 12, subjects: 1 });
  try {
    await s.call('vault.choose');
    for (const folder of s.folders) await s.call('vault.read', { path: folder, on: true });
    await s.page.getByRole('button', { name: 'Second brain', exact: true }).click();
    const view = s.page.locator('.brain-view');
    for (const id of DESIGNS) {
      await expect(view).toHaveAttribute('data-design', id, { timeout: 30_000 });
      await s.page.waitForTimeout(shots ? 2400 : 150);
      const bad = await view.evaluate((c: any) => Array.from({ length: 12 }, (_, i) => c.stage.place(i)).flat().some((v: number) => !Number.isFinite(v)));
      expect(bad).toBe(false);
      if (shots) await s.page.screenshot({ path: path.join(shots, `few-${id}.png`) });
      await s.page.getByRole('button', { name: 'Next design' }).click();
    }
    expect(s.errors).toEqual([]);
  } finally {
    await s.end();
  }
});
