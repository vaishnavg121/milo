import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
export async function readabilityJourney(
  launch: (data: string, scale: number) => Promise<ElectronApplication>,
  evidence: string,
) {
  await mkdir(evidence, { recursive: true });
  const facts = [];
  for (const scale of [1, 1.25, 1.5]) {
    const data = await mkdtemp(path.join(tmpdir(), 'milo061-scale-'));
    const app = await launch(data, scale);
    try {
      const page = await app.firstWindow();
      await expect
        .poll(() =>
          app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()),
        )
        .toBe(true);
      await expect(page.getByRole('heading', { name: 'New chat', exact: true })).toBeVisible();
      await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows()[0];
        w.setContentSize(900, 640);
        w.webContents.focus();
      });
      await expect
        .poll(() =>
          app.evaluate(({ BrowserWindow }) =>
            Math.abs(BrowserWindow.getAllWindows()[0].getContentSize()[0] - 900),
          ),
        )
        .toBeLessThanOrEqual(2);
      for (const zoom of [1, 0.8, 1.5]) {
        await page.evaluate(async (zoom) => {
          const r = await window.milo.invoke('preferences.update', { zoomFactor: zoom });
          if (!r.ok) throw Error(r.error);
        }, zoom);
        await expect
          .poll(() =>
            app.evaluate(({ BrowserWindow }) =>
              BrowserWindow.getAllWindows()[0].webContents.getZoomFactor(),
            ),
          )
          .toBe(zoom);
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
        await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeInViewport({
          ratio: 1,
        });
        const form = page.locator('.conversation-agent .agent-configuration');
        const controls = page.locator('.conversation-agent .composer-bottom');
        expect(await controls.locator('.session-toolbar .model-chip').count()).toBe(1);
        await expect(page.locator('.conversation-agent>.session-toolbar')).toHaveCount(0);
        const metrics = await page.evaluate(() => ({
          width: innerWidth,
          height: innerHeight,
          dpr: devicePixelRatio,
          scrollWidth: document.documentElement.scrollWidth,
          composer: document
            .querySelector('.conversation-agent .agent-configuration')
            ?.getBoundingClientRect()
            .toJSON(),
          // In a very low window the welcome scrolls; what counts is that its area ends above the message box.
          welcome: document
            .querySelector('.conversation-welcome')
            ?.parentElement?.getBoundingClientRect()
            .toJSON(),
        }));
        expect(metrics.dpr).toBeCloseTo(scale * zoom, 1);
        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width + 1);
        expect(metrics.composer!.height).toBeLessThan(245);
        expect(metrics.welcome!.bottom).toBeLessThanOrEqual(metrics.composer!.top + 1);
        facts.push({ scale, zoom, ...metrics });
        if (zoom === 1.5) {
          const native = await app.evaluate(async ({ BrowserWindow }) =>
            (await BrowserWindow.getAllWindows()[0].webContents.capturePage())
              .toPNG()
              .toString('base64'),
          );
          await writeFile(`${evidence}/scale-${scale}-zoom-150.png`, Buffer.from(native, 'base64'));
        }
      }
      await page.getByRole('button', { name: 'Work', exact: true }).click();
      await page.getByRole('button', { name: 'Tools', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Close tools', exact: true })).toBeInViewport({
        ratio: 1,
      });
      await expect(page.getByRole('navigation', { name: 'Work tools', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Close tools', exact: true }).click();
      await page.getByLabel('Draft message').fill('line one');
      await page.getByLabel('Draft message').press('Shift+Enter');
      await page.keyboard.type('line two');
      await expect(page.getByLabel('Draft message')).toHaveValue('line one\nline two');
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await page.getByRole('button', { name: 'Milo home', exact: true }).click();
      await expect(page.getByLabel('Draft message')).toHaveValue('line one\nline two');
    } finally {
      await app.close();
      await rm(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
  await writeFile(
    `${evidence}/readability-verification.json`,
    JSON.stringify(
      {
        host: 'Windows; per-process Chromium device-scale override, not a global OS setting change',
        facts,
        inferenceRequests: 0,
      },
      null,
      2,
    ),
  );
}
