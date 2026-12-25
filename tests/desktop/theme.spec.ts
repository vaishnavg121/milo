import { test, expect } from '@playwright/test';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch } from './helpers';
import { chatAction, openPage } from '../support/ui';

test('Theme Studio, shared colors, home composer, Working Mode, motion, and restart', async () => {
  const data = await mkdtemp(path.join(tmpdir(), 'milo-theme-'));
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await mkdir('evidence/local/072/themes', { recursive: true });
    await expect(page.getByRole('heading', { name: 'New chat' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'milo');
    await expect(page.locator('html')).toHaveAttribute('data-background', 'solid');
    await page.screenshot({
      path: 'evidence/local/072/themes/home-aurora.png',
      animations: 'disabled',
    });
    await chatAction(page, 'Local notes');
    await page.getByLabel('Write a local note').fill('A quieter place to build.');
    await page.getByRole('button', { name: 'Save local note' }).click();
    await expect(page.locator('.message')).toContainText('A quieter place to build.');
    await expect(
      page.getByRole('navigation', { name: 'Main navigation', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await page.screenshot({
      path: 'evidence/local/072/themes/chat-aurora.png',
      animations: 'disabled',
    });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    for (const name of ['Forest', 'Oceanic', 'Sunset', 'Cosmic', 'Arctic', 'Obsidian', 'Aurora']) {
      await page.getByRole('button', { name: `${name} palette`, exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('data-palette', name.toLowerCase());
    }
    for (const base of ['Light', 'True Black', 'Dark']) {
      await page.getByRole('button', { name: base, exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute(
        'data-theme',
        base === 'True Black' ? 'black' : base.toLowerCase(),
      );
    }
    await page.getByRole('button', { name: 'System', exact: true }).click();
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Dark', exact: true }).click();
    await openPage(page, 'Your own colours');
    await page.getByRole('button', { name: 'Single', exact: true }).click();
    expect(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--accent-2'),
      ),
    ).toBe(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--accent'),
      ),
    );
    await page.getByRole('button', { name: 'Dual', exact: true }).click();
    expect(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--accent-2'),
      ),
    ).not.toBe(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--accent'),
      ),
    );
    await page.getByRole('button', { name: 'Triple', exact: true }).click();
    for (const [name, value] of [
      ['Primary', '#c1b2e8'],
      ['Secondary', '#abc7b5'],
      ['Tertiary', '#91bdce'],
    ]) {
      await page.getByLabel(`${name} accent color`).evaluate((element, color) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
          element,
          color,
        );
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    }
    await openPage(page, 'Background and motion');
    for (const background of ['solid', 'waves', 'aurora', 'radial', 'mesh']) {
      await page.getByLabel('Background style').selectOption(background);
      await expect(page.locator('html')).toHaveAttribute('data-background', background);
    }
    await page.getByLabel('Glass intensity').selectOption('off');
    expect(
      (
        await page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue('--glass-blur'),
        )
      ).trim(),
    ).toBe('0px');
    await page.getByLabel('Glass intensity').selectOption('frosted');
    await page.getByLabel('Ambient motion').selectOption('normal');
    await page.getByLabel('Animation speed', { exact: true }).focus();
    await page.keyboard.press('End');
    expect(
      (
        await page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue('--ambient-duration'),
        )
      ).trim(),
    ).toBe('3.5s');
    await page.getByLabel('Gradient intensity', { exact: true }).focus();
    await page.keyboard.press('Home');
    for (let step = 0; step < 4; step++) await page.keyboard.press('PageUp');
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved on this device' }),
    ).toBeVisible();
    await page.screenshot({
      path: 'evidence/local/072/themes/theme-studio.png',
      animations: 'disabled',
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    expect(
      await page
        .locator('.ambient-background i')
        .first()
        .evaluate((el) => getComputedStyle(el).animationName),
    ).toBe('none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'normal');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
    await expect(page.locator('html')).toHaveAttribute('data-paused', 'true');
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0];
      window.restore();
      window.focus();
    });
    await page.keyboard.press('Control+Shift+W');
    await expect(page.locator('.terminal-idle:visible')).toBeVisible();
    await expect(
      page.locator('.compact-agent').getByRole('button', { name: 'Connect OpenCode', exact: true }),
    ).toBeDisabled();
    const divider = page.getByRole('separator', { name: 'Resize explorer panel' });
    await divider.focus();
    await divider.press('ArrowRight');
    await expect(divider).toHaveAttribute('aria-valuenow', '23');
    const bounds = await page.getByRole('separator', { name: 'Resize agent panel' }).boundingBox();
    await page.mouse.move(bounds!.x + 2, bounds!.y + bounds!.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds!.x - 35, bounds!.y + bounds!.height / 2);
    await page.mouse.up();
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await expect(
      page.getByRole('textbox', { name: 'Browser preview address', exact: true }),
    ).toBeEnabled();
    await page.screenshot({
      path: 'evidence/local/072/themes/working-mode.png',
      animations: 'disabled',
    });
    await page.getByRole('button', { name: 'Focus Mode', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Terminal', exact: true })).toHaveCount(0);
    await expect(page.getByText('Layout saved locally', { exact: false })).toBeVisible();
    // Shades are worked out from the chosen colour, and come back the same.
    const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'custom');
    expect(
      (
        await page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue('--accent'),
        )
      ).trim(),
    ).toBe(accent);
    await page.keyboard.press('Control+Shift+W');
    await expect(page.getByRole('button', { name: 'Exit Focus Mode' })).toBeVisible();
    await page.getByRole('button', { name: 'Exit Focus Mode' }).click();
    await expect(page.getByRole('separator', { name: 'Resize explorer panel' })).toHaveAttribute(
      'aria-valuenow',
      '23',
    );
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await page.getByRole('button', { name: 'Light', exact: true }).click();
    await page.screenshot({
      path: 'evidence/local/072/themes/light-theme.png',
      animations: 'disabled',
    });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setBounds({ width: 900, height: 640 }),
    );
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: 'evidence/local/072/themes/compact-light.png',
      animations: 'disabled',
    });
    await page.keyboard.press('Control+Shift+W');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: 'evidence/local/072/themes/compact-workspace.png',
      animations: 'disabled',
    });
    await page.keyboard.press('Control+Shift+L');
    await page
      .locator('.chat-library-row')
      .filter({ hasText: 'A quieter place to build' })
      .click();
    await expect(page.locator('.message')).toContainText('A quieter place to build.');
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});
