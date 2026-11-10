import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
export async function settingsShellJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo063-settings-'));
  await mkdir(evidence, { recursive: true });
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Settings sections', exact: true });
    await expect(nav.getByRole('button')).toHaveCount(6);
    await expect(
      page.getByRole('navigation', { name: 'Main navigation', exact: true }),
    ).toBeVisible();
    const first = await nav.getByRole('button').first().boundingBox(),
      last = await nav.getByRole('button').last().boundingBox();
    expect(last!.y).toBeGreaterThan(first!.y + 100);
    await page.getByLabel('Find a Setting', { exact: true }).fill('accent');
    await page.getByRole('button', { name: /Accent colors Appearance/ }).click();
    await expect(page.getByLabel('Primary accent color')).toBeFocused();
    await expect(nav.getByRole('button', { name: 'Appearance', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByLabel('Find a Setting', { exact: true }).fill('no-such-setting');
    await expect(page.getByLabel('Settings search results')).toContainText('No matching settings');
    await page.getByLabel('Find a Setting', { exact: true }).fill('');
    await page.screenshot({ path: `${evidence}/navigation.png` });
    await nav.getByRole('button', { name: 'Workspace', exact: true }).click();
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(nav.getByRole('button', { name: 'Workspace', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(
      page
        .getByRole('navigation', { name: 'Settings sections' })
        .getByRole('button', { name: 'Workspace', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.unmaximize();
      w.setContentSize(900, 640);
    });
    await page.evaluate(async () => {
      await window.milo.invoke('preferences.update', { zoomFactor: 1.5 });
    });
    await expect(page.getByLabel('Settings section', { exact: true })).toBeInViewport({ ratio: 1 });
    await page.getByLabel('Settings section', { exact: true }).selectOption('general');
    await page.screenshot({ path: `${evidence}/narrow-navigation.png` });
    await writeFile(
      `${evidence}/shell.json`,
      JSON.stringify(
        {
          verticalNavigation: true,
          registeredSearch: true,
          lastSectionRestored: true,
          narrowNavigation: true,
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
