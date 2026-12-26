import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { openPage } from './ui';
async function pixelChange(first: Buffer, second: Buffer) {
  const a = await sharp(first).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(second).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(b.info).toEqual(a.info);
  let changed = 0,
    total = 0,
    sum = 0;
  for (let y = Math.floor(a.info.height * 0.18); y < Math.floor(a.info.height * 0.83); y++)
    for (let x = Math.floor(a.info.width * 0.22); x < Math.floor(a.info.width * 0.98); x++) {
      const i = (y * a.info.width + x) * a.info.channels;
      let delta = 0;
      for (let c = 0; c < 3; c++) {
        const d = Math.abs(a.data[i + c] - b.data[i + c]);
        sum += d;
        delta = Math.max(delta, d);
      }
      if (delta >= 3) changed++;
      total++;
    }
  return {
    changedFraction: changed / total,
    meanChannelDifference: sum / (total * 3),
    pixels: total,
  };
}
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
      await openPage(page, 'Background and motion');
    };
    await appearance();
    await page.getByRole('button', { name: 'Back to the list' }).click();
    await page.getByRole('button', { name: 'Aurora palette', exact: true }).click();
    await openPage(page, 'Your own colours');
    await page.getByRole('button', { name: 'Triple', exact: true }).click();
    await openPage(page, 'Background and motion');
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
    // The background holds still for a moment after a click; measure once it moves again.
    const moving = () => expect.poll(async () => (await sample()).playState).toBe('running');
    const runs = [];
    for (const [label, key, duration] of [
      ['slow', 'Home', 18000],
      ['normal', 'Home', 8000],
      ['fast', 'End', 3500],
    ] as const) {
      await appearance();
      const speed = page.getByLabel('Animation speed', { exact: true });
      await speed.focus();
      await page.keyboard.press(key);
      if (label === 'normal') for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowRight');
      await page.getByRole('button', { name: 'Milo home', exact: true }).click();
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].focus());
      await expect(page.locator('html')).toHaveAttribute('data-paused', 'false');
      await moving();
      // Start both samples at the same phase; frames below advance by real elapsed time.
      await page.locator('.ambient-background i').evaluateAll((nodes) =>
        nodes.forEach((e) =>
          e.getAnimations().forEach((a) => {
            a.currentTime = 0;
          }),
        ),
      );
      const first = await sample();
      expect(first.duration).toBe(duration);
      const pixels0 = await page.screenshot({ path: `${out}/${label}-0.png`, caret: 'hide' });
      await page.waitForTimeout(1800);
      const second = await sample();
      const pixels1 = await page.screenshot({ path: `${out}/${label}-1800.png`, caret: 'hide' });
      const pixels = await pixelChange(pixels0, pixels1);
      expect(pixels.changedFraction).toBeGreaterThan(label === 'slow' ? 0.01 : 0.06);
      expect(second.time - first.time).toBeGreaterThan(1500);
      expect(second.transform).not.toBe(first.transform);
      runs.push({
        label,
        pixels,
        first,
        second,
        progress: (second.time - first.time) / Number(first.duration),
      });
    }
    expect(runs[2].progress / runs[1].progress).toBeGreaterThan(1.7);
    expect(runs[1].progress / runs[0].progress).toBeGreaterThan(1.7);
    const performance = await page.evaluate(
      async () =>
        new Promise<{ frames: number; meanFrameMs: number; maxFrameMs: number }>((resolve) => {
          const samples: number[] = [];
          let previous = window.performance.now();
          const frame = (time: number) => {
            samples.push(time - previous);
            previous = time;
            if (samples.length === 60)
              resolve({
                frames: samples.length,
                meanFrameMs: samples.reduce((a, b) => a + b, 0) / samples.length,
                maxFrameMs: Math.max(...samples),
              });
            else requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        }),
    );
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
    await expect(page.locator('html')).toHaveAttribute('data-paused', 'true');
    await expect.poll(async () => (await sample()).playState).toBe('paused');
    const paused = (await sample()).time;
    await page.waitForTimeout(400);
    expect(Math.abs((await sample()).time - paused)).toBeLessThan(40);
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.restore();
      w.focus();
    });
    await expect(page.locator('html')).toHaveAttribute('data-paused', 'false');
    const freeze = async () => {
      await moving();
      await page.locator('.ambient-background i').evaluateAll((ns) =>
        ns.forEach((e) =>
          e.getAnimations().forEach((a) => {
            a.pause();
            a.currentTime = 0;
          }),
        ),
      );
    };
    const intensityImages: Buffer[] = [];
    for (const value of [15, 85]) {
      await appearance();
      const intensity = page.getByLabel('Gradient intensity', { exact: true });
      await intensity.focus();
      await page.keyboard.press('Home');
      for (let i = 0; i < value; i++) await page.keyboard.press('ArrowRight');
      await page.getByRole('button', { name: 'Milo home', exact: true }).click();
      await freeze();
      intensityImages.push(
        await page.screenshot({ path: `${out}/intensity-${value}.png`, caret: 'hide' }),
      );
    }
    const intensityPixels = await pixelChange(intensityImages[0], intensityImages[1]);
    expect(intensityPixels.changedFraction).toBeGreaterThan(0.15);
    const presets = [];
    let previous: Buffer | null = null;
    for (const [background, palette] of [
      ['waves', 'Sunset'],
      ['aurora', 'Forest'],
      ['mesh', 'Oceanic'],
      ['radial', 'Cosmic'],
    ] as const) {
      await appearance();
      await page.getByRole('button', { name: 'Back to the list' }).click();
      await page.getByRole('button', { name: `${palette} palette`, exact: true }).click();
      await openPage(page, 'Background and motion');
      await page.getByLabel('Background style').selectOption(background);
      const preview = await page.evaluate(() => {
        const main = getComputedStyle(
          document.querySelector('.ambient-background:not(.preview-atmosphere) i')!,
        );
        const preview = getComputedStyle(document.querySelector('.preview-atmosphere i')!);
        return {
          sameGradient: main.backgroundImage === preview.backgroundImage,
          sameAnimation: main.animationName === preview.animationName,
          sameDuration: main.animationDuration === preview.animationDuration,
        };
      });
      expect(preview.sameGradient && preview.sameAnimation && preview.sameDuration).toBe(true);
      await page.getByRole('button', { name: 'Milo home', exact: true }).click();
      await freeze();
      const image = await page.screenshot({
        path: `${out}/preset-${background}.png`,
        caret: 'hide',
      });
      const pixels = previous ? await pixelChange(previous, image) : null;
      if (pixels) expect(pixels.changedFraction).toBeGreaterThan(0.1);
      presets.push({ background, palette, preview, pixels });
      previous = image;
    }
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
    // Milo blinks; the background behind him must not move.
    const mask = [page.locator('canvas')];
    const solid0 = await page.screenshot({ path: `${out}/solid-0.png`, caret: 'hide', mask });
    await page.waitForTimeout(900);
    const solid1 = await page.screenshot({ path: `${out}/solid-900.png`, caret: 'hide', mask });
    expect(solid1.equals(solid0)).toBe(true);
    await appearance();
    await page.getByLabel('Background style').selectOption('mesh');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    await openPage(page, 'Your own colours');
    await expect(
      page.getByText('Reduced motion is active. The preview stays static for accessibility.', {
        exact: true,
      }),
    ).toBeVisible();
    expect(
      await page
        .locator('.ambient-background i')
        .first()
        .evaluate((e) => getComputedStyle(e).animationName),
    ).toBe('none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.getByRole('button', { name: 'Back to the list' }).click();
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
    ).toBe('3.5s');
    await writeFile(
      `${out}/facts.json`,
      JSON.stringify(
        {
          runs,
          intensityPixels,
          presets,
          performance,
          hiddenWindowPaused: true,
          fastProgressRatio: runs[2].progress / runs[1].progress,
          normalToSlowProgressRatio: runs[1].progress / runs[0].progress,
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
