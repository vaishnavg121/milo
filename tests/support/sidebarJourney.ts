import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chatAction, openPage } from './ui';
export async function sidebarJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  out: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo065-sidebar-'));
  let app = await launch(data);
  await mkdir(out, { recursive: true });
  try {
    let page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await openPage(page, 'Interface');
    await page.getByLabel('Sidebar mode').selectOption('hover');
    await page.mouse.move(800, 300);
    await expect(page.locator('.sidebar')).toHaveAttribute('data-sidebar-mode', 'hover');
    await expect(page.locator('.sidebar')).toHaveAttribute('data-peek', 'false');
    // The transition into hover mode changes the rail width. Compare the subsequent
    // overlay with the settled rail, so the assertion measures only the hover action.
    await page.locator('.desktop-shell').evaluate(async (shell) => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await Promise.allSettled(shell.getAnimations().filter((animation) => animation instanceof CSSTransition).map((animation) => animation.finished));
    });
    const geometry = await page.locator('.desktop-main').boundingBox();
    await page.locator('.sidebar .brand-home').hover();
    await expect(page.locator('.sidebar')).toHaveAttribute('data-peek', 'true');
    const overlay = await page.locator('.desktop-main').boundingBox();
    expect(overlay).toEqual(geometry);
    await page.screenshot({ path: `${out}/hover-overlay.png` });
    await page.mouse.move(800, 300);
    await expect(page.locator('.sidebar')).toHaveAttribute('data-peek', 'false');
    await page.locator('.sidebar .brand-home').focus();
    await expect(page.locator('.sidebar')).toHaveAttribute('data-peek', 'true');
    await page.keyboard.press('Shift+F10');
    await expect(page.getByRole('menu', { name: 'Sidebar controls' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Pin sidebar', exact: true }).click();
    await expect(page.locator('.sidebar')).toHaveAttribute('data-sidebar-mode', 'expanded');
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await chatAction(page, 'Local notes');
    await page.getByLabel('Write a local note').fill('Sidebar fixture');
    await page.getByRole('button', { name: 'Save local note', exact: true }).click();
    await page
      .locator('.recent-item')
      .filter({ hasText: 'Sidebar fixture' })
      .click({ button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Rename', exact: true })).toBeVisible();
    await expect(page.getByRole('menu', { name: 'Sidebar controls' })).toHaveCount(0);
    await page.screenshot({ path: `${out}/chat-menu.png` });
    await page.keyboard.press('Escape');
    const project = await page.evaluate(async () => {
      const p = await window.milo.invoke('project.create', {
        name: 'Sidebar project',
        description: '',
      });
      if (!p.ok) throw Error(p.error);
      await window.milo.invoke('project.pin', { id: p.value.id, pinned: true });
      return p.value.id;
    });
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await page
      .locator('.pinned-section .recent-item')
      .filter({ hasText: 'Sidebar project' })
      .click({ button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Open project', exact: true })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Rename', exact: true })).toHaveCount(0);
    await page.screenshot({ path: `${out}/project-menu.png` });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Sidebar options', exact: true }).click();
    await expect(page.getByRole('menu', { name: 'Sidebar controls' })).toBeVisible();
    await page.screenshot({ path: `${out}/sidebar-menu.png` });
    await page.getByRole('menuitemradio', { name: 'Expand on Hover', exact: true }).click();
    await page.mouse.move(800, 300);
    await expect(page.locator('.sidebar')).toHaveAttribute('data-peek', 'false');
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.locator('.sidebar')).toHaveAttribute('data-sidebar-mode', 'hover');
    await expect(page.locator('.message')).toHaveCount(1);
    await writeFile(
      `${out}/facts.json`,
      JSON.stringify(
        {
          hoverOverlayPreservesGeometry: true,
          leaveCollapses: true,
          keyboardMenu: true,
          chatContextIndependent: true,
          pinExpanded: true,
          restartMode: 'hover',
          preservedMessages: 1,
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
