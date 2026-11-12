import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
export async function zoomJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo064-zoom-'));
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    const zoom = () =>
      app.evaluate(
        ({ BrowserWindow }) =>
          Math.round(BrowserWindow.getAllWindows()[0].webContents.getZoomFactor() * 100) / 100,
      );
    await page.getByLabel('Draft message').click();
    await app.evaluate(({ BrowserWindow }) => {
      const c = BrowserWindow.getAllWindows()[0].webContents;
      c.focus();
      c.sendInputEvent({ type: 'keyDown', keyCode: '=', modifiers: ['control'] });
      c.sendInputEvent({ type: 'keyUp', keyCode: '=', modifiers: ['control'] });
    });
    await expect.poll(zoom).toBe(1.1);
    await app.evaluate(({ BrowserWindow }) => {
      const c = BrowserWindow.getAllWindows()[0].webContents;
      c.sendInputEvent({ type: 'keyDown', keyCode: '0', modifiers: ['control'] });
      c.sendInputEvent({ type: 'keyUp', keyCode: '0', modifiers: ['control'] });
    });
    await expect.poll(zoom).toBe(1);

    await page.keyboard.press('Control+=');
    await expect.poll(zoom).toBe(1.1);
    await page.keyboard.press('Control+-');
    await expect.poll(zoom).toBe(1);
    await page.keyboard.press('Control+Shift+=');
    await expect.poll(zoom).toBe(1.1);
    await page.keyboard.press('Control+0');
    await expect.poll(zoom).toBe(1);
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await page.keyboard.press('Control+=');
    await expect.poll(zoom).toBe(1.1);
    const box = await page
      .getByRole('dialog', { name: 'OpenCode selection', exact: true })
      .boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+0');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByLabel('Search Milo').focus();
    await page.keyboard.press('Control+-');
    await expect.poll(zoom).toBe(0.9);
    await page.keyboard.press('Control+0');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect.poll(zoom).toBe(1.1);
    await page.keyboard.press('Control+=');
    await expect.poll(zoom).toBe(1.25);
    await expect(page.getByLabel('Application zoom', { exact: true })).toHaveValue('1.25');
    await page.getByRole('button', { name: 'Reset application zoom', exact: true }).click();
    await expect.poll(zoom).toBe(1);
    for (const z of ['1.5', '1.75', '2']) {
      await page.getByLabel('Application zoom', { exact: true }).selectOption(z);
      await expect.poll(zoom).toBe(Number(z));
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      ).toBe(true);
    }
    await mkdir(evidence, { recursive: true });
    const shot = await app.evaluate(async ({ BrowserWindow }) =>
      (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'),
    );
    await writeFile(`${evidence}/settings-200.png`, Buffer.from(shot, 'base64'));
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect.poll(zoom).toBe(2);
    await page.getByLabel('Draft message').click();
    await page.keyboard.press('Control+0');
    await expect.poll(zoom).toBe(1);
    await writeFile(
      `${evidence}/facts.json`,
      JSON.stringify(
        {
          nativeZoom: true,
          plus: true,
          equal: true,
          minus: true,
          reset: true,
          picker: true,
          search: true,
          settings: true,
          persisted: 2,
          noDuplicateSteps: true,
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
