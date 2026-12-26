import { test, expect } from '@playwright/test';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch } from './helpers';
import { openPage } from '../support/ui';
test('theme surfaces and controlled ambient animation are visible and reduced motion suppresses them', async () => {
  const data = await mkdtemp(path.join(tmpdir(), 'milo065-effects-'));
  const app = await launch(data);
  const out = 'evidence/local/072/theme-effects';
  await mkdir(out, { recursive: true });
  try {
    const page = await app.firstWindow();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    const sidebar = () =>
      page.locator('.sidebar').evaluate((e) => getComputedStyle(e).backgroundColor);
    const before = await sidebar();
    await page.getByRole('button', { name: 'Forest palette', exact: true }).click();
    await expect.poll(sidebar).not.toBe(before);
    await openPage(page, 'Background and motion');
    await page.getByLabel('Background style').selectOption('solid');
    await expect(page.getByLabel('Ambient motion', { exact: true })).toBeDisabled();
    await page.getByLabel('Background style').selectOption('aurora');
    await page.getByLabel('Ambient motion', { exact: true }).selectOption('normal');
    await expect
      .poll(() =>
        page
          .locator('html')
          .evaluate((e) => getComputedStyle(e).getPropertyValue('--gradient-opacity')),
      )
      .not.toBe('0');
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].focus());
    await expect(page.locator('html')).toHaveAttribute('data-paused', 'false');
    const seek = async (fraction: number) =>
      page.locator('.ambient-background i').evaluateAll((nodes, fraction) => {
        for (const e of nodes)
          for (const a of e.getAnimations()) {
            a.pause();
            a.currentTime = Number(a.effect!.getTiming().duration) * fraction;
          }
        return getComputedStyle(nodes[0]).transform;
      }, fraction);
    const first = await seek(0);
    await page.screenshot({ path: `${out}/aurora-start.png`, caret: 'hide' });
    const second = await seek(0.5);
    expect(second).not.toBe(first);
    await page.screenshot({ path: `${out}/aurora-midpoint.png`, caret: 'hide' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    await expect
      .poll(() =>
        page
          .locator('.ambient-background i')
          .first()
          .evaluate((e) => getComputedStyle(e).animationName),
      )
      .toBe('none');
    await writeFile(
      `${out}/facts.json`,
      JSON.stringify(
        {
          sidebarChangesWithPalette: true,
          effectVisible: true,
          controlledTransforms: [first, second],
          reducedMotion: true,
          externalInference: 0,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});
