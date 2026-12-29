// The Material You look: Milo's character, agents as pills, settings as pages, and no scroll bars.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openPage } from '../support/ui';

test('Milo reacts, the working agent is a pill that opens, settings open as pages, and nothing shows a scroll bar', async () => {
  test.setTimeout(90_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-redesign-'));
  const project = path.join(root, 'planner');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Planner\n');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 200 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const errors: string[] = [];
  try {
    const page = await app.firstWindow();
    page.on('pageerror', (e) => errors.push(e.message));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1300, height: 820 }));

    // Everything that scrolls does so without a bar.
    const bars = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('*')]
          .filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.offsetWidth - e.clientWidth > 3 && e.scrollHeight > e.clientHeight)
          .map((e) => e.className),
      );
    await expect(page.locator('.conversation-welcome canvas, .auto-setup-body canvas').first()).toBeVisible();
    expect(await bars()).toEqual([]);

    // Settings: a list of rows; a row opens its page alone, one level deeper where there is more, and Back returns.
    await page.getByRole('button', { name: 'Agents', exact: true }).click();
    const rows = page.locator('.page-row:visible');
    await expect(rows.first()).toContainText('OpenCode');
    await expect(rows).toHaveCount(13);
    expect(await bars()).toEqual([]);
    await openPage(page, 'OpenCode', 'Connection');
    await expect(page.locator('.page-head h2:visible')).toHaveText('Connection');
    await expect(rows).toHaveCount(0);
    await page.getByRole('button', { name: 'Back to the list' }).click();
    await expect(page.locator('.page-head h2:visible')).toHaveText('OpenCode');
    await page.getByRole('button', { name: 'Back to the list' }).click();
    await expect(rows).toHaveCount(13);
    // Searching for a setting opens the page that holds it.
    await page.getByLabel('Find a Setting', { exact: true }).fill('zoom');
    await page.getByLabel('Settings search results').getByRole('button', { name: /Application zoom/ }).click();
    await expect(page.getByLabel('Application zoom', { exact: true })).toBeVisible();
    await expect(page.locator('.page-head h2:visible')).toHaveText('Interface');

    // A project without a folder can get one while it is set up.
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await page.getByRole('group', { name: 'How Milo starts' }).getByRole('button', { name: 'Discuss first' }).click();
    const ask = page.getByRole('dialog', { name: 'Set up your project' });
    const go = ask.getByRole('button', { name: 'Continue', exact: true });
    // Nobody has to choose one: Milo says where it makes it.
    await expect(ask).toContainText('Documents > Milo Projects');
    await expect(go).toBeEnabled();
    await ask.getByRole('button', { name: 'Choose a folder', exact: true }).click();
    await expect(ask.getByRole('alert')).toHaveCount(0);
    await go.click();
    await expect(page.locator('.way-chip')).toHaveText('Discuss first');
    await expect(page.getByRole('button', { name: /^Project: planner/ }).first()).toBeVisible();

    // The message box glides to its new place when a panel opens beside it, and ends exactly where the layout puts it.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 820 }));
    const box = () =>
      page.evaluate(() => {
        const el = [...document.querySelectorAll<HTMLElement>('.chat-composer, .agent-composer, .agent-configuration')].find((e) => e.offsetWidth)!;
        const r = el.getBoundingClientRect();
        const around = el.closest('.milo-main, .auto-setup, .chat-view')?.getBoundingClientRect();
        return { left: Math.round(r.left), right: Math.round(r.right), room: Math.round(around?.right ?? innerWidth) };
      });
    await expect.poll(async () => (await box()).room).toBeGreaterThan(1400);
    await page.waitForTimeout(400);
    const before = await box();
    const way = page.evaluate(async () => {
      const seen = new Set<number>();
      for (const end = performance.now() + 1500; performance.now() < end; await new Promise(requestAnimationFrame)) {
        const el = document.querySelector<HTMLElement>('[data-gliding]');
        if (el) seen.add(Math.round(el.getBoundingClientRect().left));
      }
      return seen.size;
    });
    await page.getByRole('button', { name: /^Side chat/i }).first().click();
    expect(await way, 'places on the way').toBeGreaterThan(3);
    await expect(page.locator('[data-gliding]')).toHaveCount(0);
    expect((await box()).left).toBeLessThan(before.left);
    await page.getByRole('button', { name: /^Side chat/i }).first().click();
    await expect.poll(box).toEqual(before);

    // Milo stands still for people who ask for less motion, and is still there.
    await page.evaluate(() => window.milo.invoke('preferences.update', { motion: 'reduced' }));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
    await page.getByRole('button', { name: 'New chat', exact: false }).first().click();
    await expect(page.locator('.conversation-welcome canvas, .auto-setup-body canvas').first()).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

test('news has its own place in the sidebar and never lies over a button', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-news-'));
  const fakes = installFakeClis(root);
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 900 }));
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Milo', exact: true })).toBeVisible();
    // One piece of news from a project that is not on the screen.
    await app.evaluate(({ ipcMain }) => {
      const kept = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers.get('milo:invoke')!;
      let told = false;
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', (e, op, input) => {
        if (op !== 'auto.news' || told) return kept(e, op, input);
        told = true;
        return { ok: true, value: [{ chatId: 'elsewhere', title: 'Term planner', items: [{ id: 'n1', at: new Date().toISOString(), kind: 'needs-you', title: 'Milo needs you for the timetable', text: 'Which week comes first?' }] }] };
      });
    });
    const news = page.locator('.sidebar .auto-popup');
    await expect(news).toContainText('Milo needs you for the timetable');
    // It takes room of its own: every button below it stays free, in the wide and in the narrow sidebar.
    const free = async () => {
      const [n, a] = [await news.boundingBox(), await page.getByRole('button', { name: 'Agents', exact: true }).boundingBox()];
      return n!.y + n!.height <= a!.y;
    };
    expect(await free()).toBe(true);
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect.poll(async () => (await news.boundingBox())!.width).toBeLessThan(60);
    expect(await free()).toBe(true);
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await news.getByRole('button', { name: 'Dismiss' }).click();
    await expect(news).toHaveCount(0);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
