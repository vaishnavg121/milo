import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DESKTOP, SHORT_DESKTOP, type Chapter } from '../../src/renderer/src/tour/stops';
import { closeMilo, environment } from './helpers';

/** A new user's Milo, with nothing in it yet. */
async function fresh(run: (page: Page) => Promise<void>, byItself = false) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo-tour-'));
  const app = await electron.launch({ args: ['.'], env: { ...environment(data), ...(byItself ? { MILO_TEST_TOUR: '1' } : {}) } });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await expect(page.locator('.sidebar')).toBeVisible({ timeout: 30_000 });
    await run(page);
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app);
  }
}
const begin = (page: Page, chapter?: string) => page.evaluate((c) => window.dispatchEvent(new CustomEvent('milo:tour', { detail: { chapter: c } })), chapter);
const card = (page: Page) => page.locator('.tour-card.is-shown');
/** Goes through one part. Gives back the titles of the stops that found nothing to light up. */
async function walk(page: Page, chapter: Chapter) {
  const unlit: string[] = [];
  await expect(page.locator('.tour-map-head h2')).toHaveText(chapter.name);
  await page.locator('.tour-go').click();
  for (const [i, stop] of chapter.stops.entries()) {
    await expect(card(page).locator('#tour-title')).toHaveText(stop.title, { timeout: 10_000 });
    await page.waitForTimeout(450);
    // The title changes a moment before the popup has run to its new place.
    if (stop.at) await expect(page.locator('.tour-ring')).toHaveCSS('opacity', '1', { timeout: 4000 }).catch(() => unlit.push(stop.title));
    await expect(card(page)).toBeVisible();
    const box = (await card(page).boundingBox())!, size = await page.evaluate(() => [innerWidth, innerHeight]);
    expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= size[0] && box.y + box.height <= size[1], `“${stop.title}” is in the window`).toBe(true);
    if (process.env.MILO_SHOTS) await page.screenshot({ path: `${process.env.MILO_SHOTS}/${chapter.id}-${String(i).padStart(2, '0')}.png` });
    await page.locator('.tour-next').click();
  }
  return unlit;
}

test('the short way, the list of parts, and going on later', async () => {
  test.setTimeout(150_000);
  await fresh(async (page) => {
    await begin(page);
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await page.getByRole('button', { name: /^The basics/ }).click();
    const unlit: string[] = [];
    for (const chapter of SHORT_DESKTOP) unlit.push(...(await walk(page, chapter)));
    expect(unlit).toEqual([]);
    await expect(page.getByRole('heading', { name: 'You know your way now' })).toBeVisible();
    await page.getByRole('button', { name: 'Show me everything in detail' }).click();
    await page.getByRole('button', { name: 'All parts' }).click();
    await expect(page.locator('.tour-parts li')).toHaveCount(DESKTOP.length);
    await page.locator('.tour-parts').getByRole('button', { name: /^Free models/ }).click();
    await expect(card(page)).toBeVisible();
    await page.locator('.tour-next').click();
    await expect(page.locator('#tour-title')).toHaveText('First, OpenCode');
    await expect(card(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tour')).toHaveCount(0);
    await begin(page);
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await page.getByRole('button', { name: 'Go on with “Free models”' }).click();
    await expect(card(page).locator('#tour-title')).toHaveText('First, OpenCode');
  });
});

// In four windows at once, so that it stays quick.
const PARTS = 4;
/** What a new user does not have yet: then the popup stands in the middle. */
const NOT_YET = ['Is it in my notes?', 'Eighteen skies', 'What agents may know'];
for (let n = 0; n < PARTS; n++) {
  test(`every stop of the detailed way finds its place (${n + 1} of ${PARTS})`, async () => {
    test.setTimeout(180_000);
    await fresh(async (page) => {
      const unlit: string[] = [], mine = DESKTOP.filter((_, i) => i % PARTS === n);
      for (const chapter of mine) {
        await begin(page, chapter.id);
        unlit.push(...(await walk(page, chapter)));
        await expect(page.locator('.tour-go').or(page.locator('.tour-big'))).toBeVisible();
      }
      expect(unlit.filter((t) => !NOT_YET.includes(t)), 'These stops found nothing to light up.').toEqual([]);
    });
  });
}

test('somebody new is shown the film once, and finds the walkthrough again in Ask Milo and in Settings', async () => {
  test.setTimeout(120_000);
  await fresh(async (page) => {
    // By itself, and never again once it is closed.
    await expect(page.locator('.tour-film')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await page.getByRole('button', { name: 'I’ll look around myself' }).click();
    await expect(page.locator('.tour')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.sidebar')).toBeVisible();
    await page.waitForTimeout(3000);
    await expect(page.locator('.tour')).toHaveCount(0);

    await page.getByRole('button', { name: 'Ask Milo how' }).first().click();
    await page.getByRole('button', { name: 'Show me around Milo' }).click();
    await expect(page.locator('.tour-film')).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Ask Milo' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await page.keyboard.press('Escape');
    if (await page.locator('.tour').count()) await page.getByRole('button', { name: 'I’ll look around myself' }).click();

    await page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'general', target: '#walkthrough' } })));
    await page.getByRole('button', { name: 'Show me around', exact: true }).click();
    await expect(page.locator('.tour-film')).toBeVisible();
  }, true);
});
test('whoever uses Milo already gets one quiet line, which is gone for good after a no', async () => {
  test.setTimeout(120_000);
  await fresh(async (page) => {
    // As if this computer had been used before the walkthrough existed.
    await page.evaluate(async () => {
      localStorage.removeItem('milo.tour');
      const milo = (window as any).milo;
      const chat = (await milo.invoke('chat.create', {})).value;
      await milo.invoke('message.save', { chatId: chat.id, content: 'An old note' });
    });
    await page.reload();
    await expect(page.locator('.sidebar')).toBeVisible();
    await page.locator('.new-chat-action').first().click();
    const line = page.getByRole('button', { name: 'Shall I show you around?' });
    await expect(line).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.tour')).toHaveCount(0);
    if (process.env.MILO_SHOTS) await page.screenshot({ path: `${process.env.MILO_SHOTS}/offer.png` });
    await page.getByRole('button', { name: 'No, thank you' }).click();
    await expect(line).toHaveCount(0);
    await page.reload();
    await page.locator('.new-chat-action').first().click();
    await page.waitForTimeout(2500);
    await expect(line).toHaveCount(0);
  }, true);
});
