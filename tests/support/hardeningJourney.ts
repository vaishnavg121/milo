import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
type Launcher = (data: string) => Promise<ElectronApplication>;
export async function draftNavigationJourney(launch: Launcher) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo-qa-draft-'));
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await page.getByRole('button', { name: 'Local notes', exact: true }).click();
    await page.getByLabel('Write a local note').fill('Saved anchor note');
    await page.getByRole('button', { name: 'Save local note', exact: true }).click();
    await expect(page.locator('.message')).toHaveCount(1);
    await page
      .getByLabel('Write a local note')
      .fill('Keep the final keystrokes when I navigate away');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.locator('.recent-item').first().click();
    await expect(page.getByLabel('Write a local note')).toHaveValue(
      'Keep the final keystrokes when I navigate away',
    );
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.getByLabel('Write a local note')).toHaveValue(
      'Keep the final keystrokes when I navigate away',
    );
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
}
export async function attachmentKeyboardJourney(launch: Launcher) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo-qa-menu-'));
  const app = await launch(data);
  try {
    const page = await app.firstWindow();
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await page.getByRole('button', { name: 'Local notes', exact: true }).click();
    await page.getByRole('button', { name: 'Add attachment', exact: true }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(page.getByRole('menuitem').first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem').last()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add attachment', exact: true })).toBeFocused();
    await page.evaluate(() => {
      const doc = document as any,
        tracked = new Map<string, Set<unknown>>();
      const add = doc.addEventListener.bind(doc),
        remove = doc.removeEventListener.bind(doc);
      doc.addEventListener = (type: string, listener: unknown, options: unknown) => {
        if (['keydown', 'pointerdown'].includes(type)) {
          if (!tracked.has(type)) tracked.set(type, new Set());
          tracked.get(type)!.add(listener);
        }
        return add(type, listener, options);
      };
      doc.removeEventListener = (type: string, listener: unknown, options: unknown) => {
        tracked.get(type)?.delete(listener);
        return remove(type, listener, options);
      };
      doc.qaMenuListeners = () => [...tracked.values()].reduce((n, s) => n + s.size, 0);
    });
    for (let i = 0; i < 20; i++) {
      await page.getByRole('button', { name: 'Add attachment', exact: true }).click();
      await expect(page.getByRole('menu')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);
    }
    await expect.poll(() => page.evaluate(() => (document as any).qaMenuListeners())).toBe(0);
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
}
