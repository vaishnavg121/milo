import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
export async function ambientJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  out: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo070-ambient-'));
  await mkdir(out, { recursive: true });
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const appearance = async () => {
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await page.getByRole('button', { name: 'Appearance', exact: true }).click();
      await page.locator('.advanced-appearance').evaluate((e) => {
        (e as HTMLDetailsElement).open = true;
      });
    };
    await appearance();
    await page.getByRole('button', { name: 'Aurora palette', exact: true }).click();
    await page.getByRole('button', { name: 'Triple', exact: true }).click();
    await page.getByLabel('Background style').selectOption('aurora');
    await page.getByLabel('Ambient motion', { exact: true }).selectOption('normal');
    const sample = () =>
      page
        .locator('.ambient-background i')
        .first()
        .evaluate((e) => {
          const a = e.getAnimations()[0];
          return {
            wallTime: Date.now(),
            time: Number(a?.currentTime),
            duration: a?.effect?.getTiming().duration,
            transform: getComputedStyle(e).transform,
            playState: a?.playState,
          };
        });
    const runs = [];
    for (const [label, key, duration] of [
      ['normal', 'Home', 30000],
      ['fast', 'End', 6000],
    ] as const) {
      await appearance();
      const speed = page.getByLabel('Animation speed', { exact: true });
      await speed.focus();
      await page.keyboard.press(key);
      if (label === 'normal') for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowRight');
      await page.getByRole('button', { name: 'Milo home', exact: true }).click();
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].focus());
      await expect(page.locator('html')).toHaveAttribute('data-paused', 'false');
      // Start both samples at the same phase; frames below advance by real elapsed time.
      await page.locator('.ambient-background i').evaluateAll((nodes) =>
        nodes.forEach((e) =>
          e.getAnimations().forEach((a) => {
            a.currentTime = 0;
            a.play();
          }),
        ),
      );
      const first = await sample();
      expect(first.duration).toBe(label === 'normal' ? 12000 : duration);
      await page.screenshot({ path: `${out}/${label}-0.png`, caret: 'hide' });
      await page.waitForTimeout(1800);
      const second = await sample();
      await page.screenshot({ path: `${out}/${label}-1800.png`, caret: 'hide' });
      expect(second.time - first.time).toBeGreaterThan(1500);
      expect(second.transform).not.toBe(first.transform);
      runs.push({
        label,
        first,
        second,
        progress: (second.time - first.time) / Number(first.duration),
      });
    }
    expect(runs[1].progress / runs[0].progress).toBeGreaterThan(1.7);
    await appearance();
    await page.getByLabel('Background style').selectOption('solid');
    expect(
      await page
        .locator('.ambient-background i')
        .evaluateAll((ns) => ns.reduce((n, e) => n + e.getAnimations().length, 0)),
    ).toBe(0);
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    await page.mouse.move(800, 300);
    await page.waitForTimeout(350);
    const solid0 = await page.screenshot({ path: `${out}/solid-0.png`, caret: 'hide' });
    await page.waitForTimeout(900);
    const solid1 = await page.screenshot({ path: `${out}/solid-900.png`, caret: 'hide' });
    expect(solid1.equals(solid0)).toBe(true);
    await appearance();
    await page.getByLabel('Background style').selectOption('mesh');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    expect(
      await page
        .locator('.ambient-background i')
        .first()
        .evaluate((e) => getComputedStyle(e).animationName),
    ).toBe('none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved on this device' }),
    ).toBeVisible();
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.locator('html')).toHaveAttribute('data-background', 'mesh');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'normal');
    expect(
      await page
        .locator('html')
        .evaluate((e) => getComputedStyle(e).getPropertyValue('--ambient-duration')),
    ).toBe('6s');
    await writeFile(
      `${out}/facts.json`,
      JSON.stringify(
        {
          runs,
          fastProgressRatio: runs[1].progress / runs[0].progress,
          solidPixelIdentical: true,
          solidAnimations: 0,
          reducedMotion: true,
          restart: true,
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
}
