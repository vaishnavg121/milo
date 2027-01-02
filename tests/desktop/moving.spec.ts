// The moving background, the calm palettes, the button for light and dark, and the mark of the open chat.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { defaultStudio, type ThemeStudio } from '../../src/shared/appearance';
import { openPage, useLook } from '../support/ui';
import { closeMilo, environment } from './helpers';

const shots = process.env.MILO_SHOTS;
const shot = async (page: Page, name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `${name}.png`) })));
async function start(studio: Partial<ThemeStudio> = {}) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo-moving-'));
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const chat = repo.createChat('Why leaves change colour');
  repo.addRuntimeMessage(chat.id, 'user', 'Why do leaves turn yellow in autumn?', { runtime: 'codex' });
  repo.addRuntimeMessage(chat.id, 'assistant', 'The green goes first. **Chlorophyll** is expensive to keep, so the tree takes it back before winter.\n\n## What was there all along\n\nYellow and orange come from carotenoids. They were in the leaf the whole summer, hidden under the green.\n\n| Colour | Made by |\n|---|---|\n| Green | Chlorophyll |\n| Yellow | Carotenoids |\n| Red | Anthocyanins, made new in autumn |', { runtime: 'codex' });
  const other = repo.createChat('Packing list for the hills');
  repo.addRuntimeMessage(other.id, 'user', 'What do I need?', { runtime: 'codex' });
  for (const id of [chat.id, other.id]) for (const key of ['runtime', 'activeRuntime']) repo.saveSetting(`chat.${key}/${id}`, 'codex');
  repo.updatePreferences({ themeStudio: { ...defaultStudio, ...studio } });
  repo.close();
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env: environment(data) });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.unmaximize();
    win.setContentSize(1360, 860);
  });
  await expect(page.locator('.day-night')).toBeVisible({ timeout: 20_000 });
  return { app, page, end: async () => (await closeMilo(app), await rm(data, { recursive: true, force: true })) };
}
/** The dots as they are on the canvas now: how many pixels are painted, in all and in the middle of the message column. */
const painted = (page: Page) =>
  page.evaluate(async () => {
    const dots = document.querySelector<HTMLCanvasElement>('.moving-dots')!;
    const copy = document.createElement('canvas');
    copy.width = dots.width;
    copy.height = dots.height;
    const pen = copy.getContext('2d')!;
    window.dispatchEvent(new Event('resize'));
    pen.drawImage(dots, 0, 0);
    const { data } = pen.getImageData(0, 0, copy.width, copy.height);
    const ground = data.slice(data.length - 4);
    let n = 0, sum = 0;
    for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i + 1] - ground[1]) > 6) (n++, (sum += data[i + 1]));
    return { n, sum };
  });

test('dots move behind the start page and the chats, hold still for words, and can be switched off', async () => {
  const { app, page, end } = await start();
  try {
    const dots = page.locator('.moving-dots');
    await expect(dots).toBeVisible();
    await page.waitForTimeout(1500);
    expect((await painted(page)).n).toBeGreaterThan(2000);
    await page.getByRole('button', { name: 'New chat', exact: true }).first().click();
    await expect(page.locator('.conversation-welcome')).toBeVisible();
    await page.waitForTimeout(1500);
    await shot(page, 'moving-start');
    await page.locator('.sidebar').getByText('Why leaves change colour').click();
    await expect(page.locator('.message.agent-message')).toBeVisible();
    await expect(page.locator('.sidebar .recent-item.selected')).toHaveText('Why leaves change colour');
    await page.waitForTimeout(1500);
    await shot(page, 'moving-chat');
    // A key holds them still at once.
    await page.getByRole('textbox').first().press('a');
    await expect(dots).toHaveAttribute('data-still', 'true');
    const held = await painted(page);
    expect(await painted(page)).toEqual(held);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(dots).toHaveCount(0);
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await page.waitForTimeout(400);
    await shot(page, 'moving-settings');
    const way = page.getByRole('button', { name: /^Moving background: / });
    await way.click();
    await page.waitForTimeout(2500);
    await shot(page, 'moving-ways');
    // An open menu covers nothing of the small window.
    const view = (await page.getByRole('group', { name: 'Preview' }).boundingBox())!, menu = (await page.locator('.pick-popover').boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(view.x + view.width - 1);
    await page.getByRole('option', { name: 'Dissolve', exact: true }).click();
    await expect(way).toHaveAccessibleName('Moving background: Dissolve');
    await useLook(page);
    await way.click();
    await page.getByRole('option', { name: 'Off', exact: true }).click();
    await useLook(page);
    await openPage(page, 'Movement');
    const moves = page.getByRole('switch', { name: 'Moving background', exact: true });
    await expect(moves).not.toBeChecked();
    await moves.click();
    await page.getByRole('button', { name: 'Back to the list' }).click();
    await expect(way).toHaveAccessibleName('Moving background: Dissolve');
    // Each change of light and dark plays in the small window, and the theme of Milo stays.
    const theme = await page.locator('html').getAttribute('data-theme');
    await page.getByRole('button', { name: /^Light and dark change: / }).click();
    await page.getByRole('option', { name: 'Ink', exact: true }).click();
    await expect(page.locator('.look-layer')).toHaveCount(2);
    await shot(page, 'moving-try');
    await expect(page.locator('.look-layer')).toHaveCount(1, { timeout: 8000 });
    // So does every other choice: light or dark, the kind of colours and the palette.
    const plays = async (name: string) => {
      await expect(page.locator('.look-layer')).toHaveCount(2);
      await page.waitForTimeout(900);
      await shot(page, `plays-${name}`);
      await expect(page.locator('.look-layer')).toHaveCount(1, { timeout: 8000 });
    };
    await page.getByRole('group', { name: 'Appearance mode' }).getByRole('button', { name: 'Light', exact: true }).click();
    await plays('light');
    await page.getByRole('button', { name: 'Try the change of light and dark' }).first().click();
    await plays('button');
    await page.getByRole('button', { name: /^Colours: / }).click();
    await page.waitForTimeout(400);
    await shot(page, 'kinds');
    await page.getByRole('option', { name: 'Two tones', exact: true }).click();
    await plays('kind');
    await expect(page.getByRole('button', { name: 'Palette: Smoky Lavender' })).toBeVisible();
    await page.getByRole('button', { name: /^Palette: / }).click();
    await expect(page.getByRole('listbox', { name: 'Palette' }).getByRole('group')).toHaveCount(1);
    await page.waitForTimeout(400);
    await shot(page, 'palettes-of-kind');
    await page.getByRole('option', { name: 'Sage & Clay', exact: true }).click();
    await plays('palette');
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await plays('undo');
    await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme!);
    await shot(page, 'moving-light-dark');
  } finally {
    await end();
  }
});
test('a palette is found by its name, and the sun and moon change the theme from where they are', async () => {
  const { page, end } = await start({ palette: 'smoky-lavender', base: 'black', night: 'black' });
  try {
    const root = page.locator('html');
    await expect(root).toHaveAttribute('data-theme', 'black');
    const button = page.getByRole('switch', { name: 'Light theme' });
    await expect(button).toHaveAttribute('aria-checked', 'false');
    await button.click();
    await expect(root).toHaveAttribute('data-theme', 'light');
    await expect(root).toHaveAttribute('data-spread', 'Colour dots');
    if (shots) for (let i = 0; i < 5; i++) (await page.waitForTimeout(150), await shot(page, `spread-${i}`));
    await expect(root).not.toHaveAttribute('data-spread', /./, { timeout: 8000 });
    await shot(page, 'moving-light');
    // True Black comes back as True Black, and a second press ends a change that is on its way.
    await button.press('Enter');
    await expect(root).toHaveAttribute('data-theme', 'black');
    await button.press('Enter');
    await expect(root).toHaveAttribute('data-theme', 'light');
    await expect(root).not.toHaveAttribute('data-spread', /./, { timeout: 8000 });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await page.getByRole('button', { name: /^Palette: / }).click();
    await page.getByLabel('Search all palettes').fill('pine');
    await expect(page.getByRole('listbox', { name: 'Palette' }).getByRole('option')).toHaveText(['Pine Forest', 'Coral & Pine']);
    await page.getByRole('option', { name: 'Pine Forest' }).click();
    await expect(root).not.toHaveAttribute('data-palette', 'pine-forest');
    await useLook(page);
    await expect(root).toHaveAttribute('data-palette', 'pine-forest');
    await shot(page, 'moving-palettes');
  } finally {
    await end();
  }
});
