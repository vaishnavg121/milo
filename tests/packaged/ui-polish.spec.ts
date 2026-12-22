import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';

const exe = () => process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');

test('packaged 0.10.1: press feedback, spaced action rows, Settings collapses by its own width', async () => {
  test.setTimeout(120000);
  const data = path.join(await mkdtemp(path.join(tmpdir(), 'milo-packaged-polish-')), 'data');
  const app = await electron.launch({ executablePath: exe(), env: environment(data) });
  const page = await app.firstWindow();
  try {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    const jev = page.locator('#jev-management');
    await jev.scrollIntoViewIfNeeded();
    // Action rows are spaced; content is padded inside the card.
    expect(await jev.locator('.settings-actions').first().evaluate((el) => getComputedStyle(el).columnGap)).toBe('8px');
    expect(await jev.locator('.jev-settings').evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft))).toBeGreaterThanOrEqual(16);
    // Press feedback on an ordinary button.
    const button = jev.getByRole('button', { name: /^(Preview|Hide) request$/ });
    await button.scrollIntoViewIfNeeded();
    // Press only once the scroll has settled (the position is stable over two checks).
    await expect.poll(async () => JSON.stringify(await button.boundingBox()), { intervals: [100, 100, 100] }).toBe(JSON.stringify(await button.boundingBox()));
    const b = (await button.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(120);
    expect(await button.evaluate((el) => getComputedStyle(el).transform)).toMatch(/matrix\(0\.9[5-8]/);
    await page.mouse.up();
    // A narrow window with zoom: the section list becomes the compact selector.
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.unmaximize();
      w.setContentSize(1024, 768);
      w.webContents.setZoomFactor(1.25);
    });
    await page.waitForTimeout(600);
    await expect(page.locator('.settings-mobile-navigation')).toBeVisible();
    expect(await page.locator('.settings-content').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
  } finally {
    await app.close();
  }
});
