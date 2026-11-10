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

export async function settingsEverydayJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo063-everyday-'));
  await mkdir(evidence, { recursive: true });
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Interface font', { exact: true }).selectOption('arial');
    await page.getByRole('switch', { name: 'Send with Enter', exact: true }).uncheck();
    await page.getByLabel('Application zoom', { exact: true }).selectOption('1.25');
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].webContents.getZoomFactor(),
        ),
      )
      .toBe(1.25);
    await page.getByLabel('Search keyboard shortcuts').fill('zoom');
    await expect(page.locator('.shortcuts-list>div')).toHaveCount(3);
    await page.screenshot({ path: `${evidence}/general.png` });
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await page.getByRole('button', { name: 'Forest palette', exact: true }).click();
    await page.getByRole('button', { name: 'Triple', exact: true }).click();
    await page.getByLabel('Primary accent color').fill('#ccbbef');
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'custom');
    await page.getByText('Advanced Appearance', { exact: true }).click();
    await page.getByLabel('Background style').selectOption('mesh');
    await page.getByLabel('Ambient motion').selectOption('subtle');
    await page.getByLabel('Motion preference').selectOption('reduced');
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved on this device' }),
    ).toBeVisible();
    await page.screenshot({ path: `${evidence}/appearance.png` });
    await page.getByRole('button', { name: 'Reset theme', exact: true }).click();
    await page.getByRole('button', { name: 'Keep theme', exact: true }).click();
    await expect(page.getByLabel('Background style')).toHaveValue('mesh');
    await page.getByRole('button', { name: 'Reset theme', exact: true }).click();
    await page.getByRole('button', { name: 'Restore default theme', exact: true }).click();
    await expect(page.getByLabel('Background style')).toHaveValue('solid');
    const prefs = await page.evaluate(async () => {
      const r = await window.milo.invoke('snapshot', undefined);
      return r.ok ? r.value.preferences : null;
    });
    expect(prefs?.fontFamily).toBe('arial');
    expect(prefs?.sendWithEnter).toBe(false);
    expect(prefs?.zoomFactor).toBe(1.25);
    expect(prefs?.motion).toBe('reduced');
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Appearance', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: 'General', exact: true }).click();
    await expect(page.getByLabel('Interface font', { exact: true })).toHaveValue('arial');
    await expect(
      page.getByRole('switch', { name: 'Send with Enter', exact: true }),
    ).not.toBeChecked();
    await expect(page.getByLabel('Application zoom')).toHaveValue('1.25');
    await writeFile(
      `${evidence}/everyday.json`,
      JSON.stringify(
        {
          fontPersisted: true,
          zoomPersisted: true,
          keyboardPreferencePersisted: true,
          themeResetConfirmed: true,
          resetOnlyTheme: true,
          customAccents: true,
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
