import { test, expect } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, launch } from './helpers';
import { openPage } from '../support/ui';

const out = 'evidence/local/0110/look';

test('quick fonts apply in one click and stay, and menus bounce unless motion is reduced', async () => {
  await mkdir(out, { recursive: true });
  const data = await mkdtemp(path.join(tmpdir(), 'milo-look-'));
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    const typography = async () => {
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await page.getByRole('button', { name: 'Appearance', exact: true }).click();
      await openPage(page, 'Typography');
      const group = page.getByRole('group', { name: 'Quick fonts' });
      await group.scrollIntoViewIfNeeded();
      return group;
    };
    let group = await typography();
    // Every sample is drawn with its own font file, not a fallback.
    for (const family of ['Comic Relief', 'Comic Mono', 'Nunito', 'Quicksand', 'Fredoka', 'Poppins', 'Inter', 'Atkinson Hyperlegible', 'Lora', 'Shantell Sans'])
      expect(await page.evaluate(async (f) => (await document.fonts.load(`16px "${f}"`)).length, family), family).toBeGreaterThan(0);
    await page.screenshot({ path: `${out}/fonts.png` });
    await group.getByRole('button', { name: 'Use Comic Sans MS', exact: true }).click();
    await expect(group.getByRole('button', { name: 'Use Comic Sans MS', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveCSS('font-family', /^"Comic Sans MS", "Comic Relief"/);
    await page.screenshot({ path: `${out}/comic.png` });

    // Only movement is animated on buttons: fading colours and shadows is what made clicking heavy.
    const animated = await page.locator('button').evaluateAll((all) => [...new Set(all.flatMap((el) => getComputedStyle(el).transitionProperty.split(', ')))].sort());
    expect(animated).toEqual(['scale', 'transform', 'translate']);

    // The moving background holds still while something springs, then goes on.
    await openPage(page, 'Background and motion');
    await page.getByLabel('Background style').selectOption('mesh');
    group = await typography();
    const background = () => page.locator('.ambient-background i').first().evaluate((el) => el.getAnimations()[0]?.playState);
    await page.mouse.move(0, 0);
    await expect.poll(background).toBe('running');
    await group.getByRole('button', { name: 'Use Comic Sans MS', exact: true }).hover();
    await expect.poll(background, { intervals: [30] }).toBe('paused');
    await expect.poll(background).toBe('running');

    // The menu overshoots its size a little and then rests; with reduced motion it just appears.
    const menu = async () => {
      await page.getByRole('button', { name: 'New chat', exact: false }).first().click();
      await page.getByRole('button', { name: 'Work', exact: true }).click();
      if (!(await page.getByRole('button', { name: 'Open a tool', exact: true }).isVisible())) await page.getByRole('button', { name: 'Tools', exact: true }).click();
      await page.getByRole('button', { name: 'Open a tool', exact: true }).click();
      const sizes = await page.getByRole('menu', { name: 'Open a tool' }).evaluate((el) => {
        const spring = el.getAnimations().find((a) => (a as CSSAnimation).animationName === 'pop-in');
        if (!spring) return null;
        spring.pause();
        return [0, 0.375, 1].map((at) => {
          spring.currentTime = Number(spring.effect!.getComputedTiming().duration) * at * 0.999;
          return Number(getComputedStyle(el).scale === 'none' ? 1 : getComputedStyle(el).scale);
        });
      });
      await page.keyboard.press('Escape');
      return sizes;
    };
    const [start, peak, end] = (await menu())!;
    expect(start).toBeLessThan(0.95);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.03);
    expect(end).toBeCloseTo(1, 2);
    await page.evaluate(() => window.milo.invoke('preferences.update', { motion: 'reduced' }));
    await app.close();

    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.locator('html')).toHaveCSS('font-family', /^"Comic Sans MS"/);
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
    expect(await menu()).toBeNull();
    group = await typography();
    await group.getByRole('button', { name: 'Use the default font', exact: true }).click();
    await expect(page.locator('html')).toHaveCSS('font-family', /^"Google Sans Flex"/);
  } finally {
    await closeMilo(app);
    await rm(data, { recursive: true, force: true }).catch(() => {});
  }
});
