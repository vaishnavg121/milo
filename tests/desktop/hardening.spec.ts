import { test, expect } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { launch } from './helpers';
import { draftNavigationJourney, attachmentKeyboardJourney } from '../support/hardeningJourney';

const evidence = 'evidence/local/071-complete/hardening';
test('new-chat OpenCode setup can scroll to its final action in a small window', async () => {
  const data = await mkdtemp(path.join(tmpdir(), 'milo-qa-setup-'));
  const app = await launch(data);
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setBounds({ width: 900, height: 640 }),
    );
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    const panel = page.locator('.chat-view > .opencode-panel');
    await panel.getByLabel('Draft message').fill('Unsent setup draft');
    await panel.hover();
    await page.mouse.wheel(0, 1200);
    await expect(panel.getByRole('button', { name: 'Send', exact: true })).toBeInViewport({
      ratio: 1,
    });
    await page.screenshot({ path: `${evidence}/small-setup-scrolled.png` });
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});
test('a draft survives immediate navigation without waiting for its debounce', async () => {
  await draftNavigationJourney(launch);
});
test('attachment menu supports Escape and returns keyboard focus to its trigger', async () => {
  await attachmentKeyboardJourney(launch);
});

test('last recent-chat actions remain reachable with a long scrollable history', async () => {
  const data = await mkdtemp(path.join(tmpdir(), 'milo-qa-history-'));
  const app = await launch(data);
  try {
    const page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).waitFor();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setBounds({ width: 900, height: 640 }),
    );
    await page.evaluate(async () => {
      for (let i = 0; i < 24; i++) {
        const r = await window.milo.invoke('chat.create', {});
        if (!r.ok) throw Error(r.error);
        const u = await window.milo.invoke('chat.update', {
          id: r.value.id,
          title: `Synthetic history ${i}`,
        });
        if (!u.ok) throw Error(u.error);
      }
    });
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    const last = page.locator('.sidebar-scroll .chat-row-menu').last();
    await last.scrollIntoViewIfNeeded();
    await last.click();
    await page.screenshot({ path: `${evidence}/history-menu.png` });
    const menu = await page.getByRole('menu').boundingBox();
    const scroll = await page.locator('.sidebar-scroll').boundingBox();
    expect(menu!.y + menu!.height).toBeLessThanOrEqual(scroll!.y + scroll!.height);
    await expect(page.getByRole('menuitem', { name: 'Rename', exact: true })).toBeInViewport();
    await page.getByRole('menuitem', { name: 'Rename', exact: true }).click();
    await page.getByLabel('Chat title').fill('Renamed from history');
    await page.getByRole('button', { name: 'Save title', exact: true }).click();
    await page
      .getByRole('button', { name: 'Actions for Renamed from history', exact: true })
      .click();
    await page.getByRole('menuitem', { name: 'Pin', exact: true }).click();
    await expect(
      page
        .locator('.pinned-section')
        .getByRole('button', { name: 'Renamed from history', exact: true }),
    ).toBeVisible();
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});

test('small-window conversation, long titles and attachments keep actions reachable', async () => {
  const data = await mkdtemp(path.join(tmpdir(), 'milo-qa-layout-'));
  const started = Date.now();
  const app = await launch(data);
  try {
    const page = await app.firstWindow(),
      errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await mkdir(evidence, { recursive: true });
    await page.getByRole('button', { name: 'Settings', exact: true }).waitFor();
    const startupMs = Date.now() - started;
    const runtime = await app.evaluate(({ app, screen }) => ({
      version: app.getVersion(),
      scaleFactor: screen.getPrimaryDisplay().scaleFactor,
      processes: app
        .getAppMetrics()
        .map((p) => ({ type: p.type, workingSetKB: p.memory.workingSetSize })),
    }));
    await writeFile(
      `${evidence}/performance-facts.json`,
      JSON.stringify({ startupMs, ...runtime }, null, 2),
    );
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await page.screenshot({ path: `${evidence}/new-chat.png` });
    await page.getByRole('button', { name: 'Local notes', exact: true }).click();
    await page
      .getByLabel('Write a local note')
      .fill('Synthetic conversation for layout verification.\n\n```python\nprint("hello")\n```');
    await page.getByRole('button', { name: 'Save local note', exact: true }).click();
    await page.getByRole('button', { name: 'Chat actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Rename chat', exact: true }).click();
    await page
      .getByLabel('Chat title')
      .fill(
        'A deliberately long conversation title to inspect controls at the minimum supported desktop width',
      );
    await page.getByRole('button', { name: 'Save title', exact: true }).click();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setBounds({ width: 900, height: 640 }),
    );
    await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThanOrEqual(900);
    await page.screenshot({ path: `${evidence}/small-conversation.png` });
    const boxes = await page.locator('.chat-header').evaluate((el) => ({
      width: innerWidth,
      controls: [...el.querySelectorAll('button')].map((b) => {
        const r = b.getBoundingClientRect();
        return {
          name: b.getAttribute('aria-label') || b.textContent,
          x: r.x,
          right: r.right,
          bottom: r.bottom,
        };
      }),
    }));
    expect(boxes.controls.every((b) => b.x >= 0 && b.right <= boxes.width)).toBe(true);
    await page.getByRole('button', { name: 'Add attachment', exact: true }).click();
    await page.screenshot({ path: `${evidence}/attachment-menu.png` });
    const menu = await page.getByRole('menu').boundingBox();
    expect(menu!.y).toBeGreaterThanOrEqual(0);
    await page.getByRole('button', { name: 'Add attachment', exact: true }).click();
    for (const mode of ['Work', 'Chat']) {
      await page.getByRole('button', { name: mode, exact: true }).click();
      await expect(
        page.getByRole('button', { name: 'Save local note', exact: true }),
      ).toBeInViewport();
    }
    await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Expand sidebar', exact: true }),
    ).toBeInViewport();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.screenshot({ path: `${evidence}/small-settings.png` });
    await app.evaluate(({ webContents }) =>
      webContents
        .getAllWebContents()
        .find((w) => w.getType() === 'window')!
        .setZoomFactor(1.25),
    );
    await expect
      .poll(() =>
        page.evaluate(() => {
          const r = document.querySelector('.window-controls')!.getBoundingClientRect();
          return r.right <= innerWidth + 1 && r.left >= 0;
        }),
      )
      .toBe(true);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    const scaled = await app.evaluate(async ({ BrowserWindow }) =>
      (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'),
    );
    await writeFile(`${evidence}/scaled-settings.png`, Buffer.from(scaled, 'base64'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(errors).toEqual([]);
    await writeFile(`${evidence}/layout-facts.json`, JSON.stringify(boxes, null, 2));
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});
