// Folders with a home page, Milo's questions in its own window, and the Git page of the hub with long names.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';

const shots = process.env.MILO_SHOTS;
const shot = async (page: Page, name: string) => void (shots && (await page.waitForTimeout(500), await page.screenshot({ path: path.join(shots, `${name}.png`) })));
const start = async (data: string) => {
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env: environment(data) });
  const page = await app.firstWindow();
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())).toBe(true);
  const size = (w: number, h: number) =>
    app.evaluate(({ BrowserWindow }, [w, h]) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.unmaximize();
      win.setContentSize(w, h);
    }, [w, h] as const);
  const ask = (op: string, input?: unknown) => page.evaluate(async ([op, input]) => ((await (window as any).milo.invoke(op, input)) as any).value, [op, input] as const);
  return { app, page, size, ask };
};

test('a folder has a home page, chats can be started in it, and Milo asks in its own window', async () => {
  const data = await mkdtemp(path.join(tmpdir(), 'milo-folder-home-'));
  const { app, page, size, ask } = await start(data);
  try {
    await size(1360, 860);
    const made: Record<string, string> = {};
    for (const title of ['Essay outline', 'Lab report on lenses', 'Explain photosynthesis', 'Dinner ideas', 'Fix the login page']) {
      made[title] = (await ask('chat.create', { title })).id;
      await ask('chat.send', { chatId: made[title], text: 'Hello' }).catch(() => {});
    }
    const folder = (await ask('folder.save', { name: 'University', chatId: made['Essay outline'] })) as unknown;
    expect(folder).toBeTruthy();
    await ask('folder.save', { name: 'Work' });
    await page.reload();
    const sidebar = page.locator('.sidebar');
    const row = sidebar.locator('.folder-item', { hasText: 'University' });
    for (const title of ['Lab report on lenses', 'Explain photosynthesis']) await sidebar.locator('.sidebar-chat-row').filter({ hasText: title }).dragTo(row);
    await expect(row.locator('em')).toHaveText('3');

    // The pill comes with a click on the name, not with the pointer, and stays in the row of the name.
    const pill = sidebar.getByRole('group', { name: 'University' });
    const inside = sidebar.locator('.folder-inside');
    await row.hover();
    await expect(pill).toHaveCount(0);
    await expect(row.locator('em')).toBeVisible();
    await row.click({ position: { x: 60, y: 12 } });
    await expect(inside).toBeVisible();
    await expect(pill).toBeVisible();
    await page.mouse.move(900, 600);
    await shot(page, 'folder-pill-open');
    const middle = async (l: ReturnType<Page['locator']>) => { const b = (await l.boundingBox())!; return b.y + b.height / 2; };
    expect(Math.abs((await middle(pill)) - (await middle(row)))).toBeLessThan(2);
    // The next click closes both. The keyboard opens them again, and reaches the pill next.
    await row.click({ position: { x: 60, y: 12 } });
    await expect(inside).toHaveCount(0);
    await expect(pill).toHaveCount(0);
    await shot(page, 'folder-pill-shut');
    await row.press('Enter');
    await page.keyboard.press('Tab');
    await expect(pill.getByRole('button', { name: 'Home page of University' })).toBeFocused();
    // Another folder takes the pill over, and a click on an open folder brings it back before anything is closed.
    await sidebar.locator('.folder-item', { hasText: 'Work' }).click();
    await expect(pill).toHaveCount(0);
    await row.click({ position: { x: 60, y: 12 } });
    await expect(inside.first()).toBeVisible();
    await expect(pill).toBeVisible();
    await pill.getByRole('button', { name: 'Home page of University' }).click();
    const home = page.locator('.folder-page');
    await expect(home.getByRole('heading', { name: 'University' })).toBeVisible();
    await expect(home.locator('.chat-library-row')).toHaveCount(3);
    await page.mouse.move(900, 800);
    await shot(page, 'folder-home');
    await home.getByRole('button', { name: 'Actions for the folder University' }).click();
    for (const name of ['New chat in this folder', 'Pin folder', 'Remove folder, keep its chats']) await expect(page.getByRole('menuitem', { name, exact: true })).toBeVisible();
    await shot(page, 'folder-menu');
    await page.keyboard.press('Escape');

    // A chat started here belongs to the folder.
    await app.evaluate(({ ipcMain }) => {
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        const r = await original(e, op, input);
        if (op === 'chat.create') (globalThis as any).began = r.value.id;
        return r;
      });
    });
    await home.getByRole('button', { name: 'New chat', exact: true }).click();
    await expect(page.locator('.chat-view')).toBeVisible();
    await expect.poll(() => app.evaluate(() => (globalThis as any).began)).toBeTruthy();
    await ask('message.save', { chatId: await app.evaluate(() => (globalThis as any).began), content: 'What is a lens?' });
    await expect.poll(async () => (await ask('snapshot')).chats.filter((c: any) => c.folder).length).toBe(4);

    // Milo's question stands in the window, and No keeps everything.
    const chat = sidebar.locator('.sidebar-chat-row').filter({ hasText: 'Dinner ideas' });
    const remove = async () => {
      await chat.click({ button: 'right' });
      await page.getByRole('menuitem', { name: /^Delete/ }).click();
    };
    await remove();
    const box = page.getByRole('dialog', { name: 'Delete “Dinner ideas”?' });
    await expect(box).toBeVisible();
    await expect(box.locator('button:focus')).toHaveText('Keep chat');
    await shot(page, 'ask-box');
    await page.keyboard.press('Escape');
    await expect(box).toHaveCount(0);
    await expect(chat).toHaveCount(1);
    await remove();
    await box.locator('.dialog-actions button').last().click();
    await expect(chat).toHaveCount(0);

    await sidebar.getByRole('button', { name: 'New incognito chat' }).click();
    await expect(page.getByText('Not kept.')).toBeVisible();
    await shot(page, 'incognito-note');
  } finally {
    await closeMilo(app);
    await rm(data, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

test('the Git page of the hub keeps its buttons and names in view, with many files, long names and a narrow panel', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-hub-git-'));
  const project = path.join(root, 'an-app-with-a-long-name');
  const g = (...a: string[]) => execFileSync('git', ['-C', project, '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...a]);
  await mkdir(path.join(project, 'src/renderer/src/components/settings'), { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# A\n');
  const deep = (i: number) => path.join(project, `src/renderer/src/components/settings/AVeryLongComponentNameNumber${i}Settings.tsx`);
  for (let i = 0; i < 24; i++) await writeFile(deep(i), 'one\n');
  g('init', '-q', '-b', 'main');
  g('add', '-A');
  g('commit', '-q', '-m', 'Start the app with a first line that says rather a lot about what it does and why');
  g('checkout', '-q', '-b', 'feature/a-really-long-branch-name-that-somebody-typed-in-a-hurry-and-kept');
  for (let i = 0; i < 24; i++) await writeFile(deep(i), 'two\n');
  for (let i = 0; i < 12; i++) await writeFile(path.join(project, `src/new-file-with-a-long-name-${i}.test.ts`), 'x\n');
  const { app, page, size } = await start(path.join(root, 'data'));
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async (path) => {
      const ask = async (op: string, input?: unknown) => ((await (window as any).milo.invoke(op, input)) as any).value;
      await ask('workspace.open', {});
      const { id } = await ask('chat.create', { title: 'Tidy the settings' });
      await ask('project.setForChat', { chatId: id, target: { kind: 'path', path } });
    }, project);
    await page.reload();
    await page.locator('.sidebar-chat-row').filter({ hasText: 'Tidy the settings' }).click();
    await size(1440, 900);
    await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
    const pop = page.getByRole('dialog', { name: 'Workspace Hub' });
    /** Nothing stands out sideways, and the names can be told apart. */
    const fits = async (hub: ReturnType<Page['locator']>, what: string) => {
      const wide = await hub.evaluate((el) => {
        const edge = el.getBoundingClientRect().right + 1;
        return [...el.querySelectorAll<HTMLElement>('*')].filter((e) => {
          if (!e.checkVisibility() || e.closest('svg') || e.scrollWidth === 0) return false;
          for (let p = e.parentElement; p && p !== el.parentElement; p = p.parentElement) if (['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(p).overflowX) && p !== el) { if (p.scrollWidth <= p.clientWidth + 1 || getComputedStyle(p).overflowX === 'hidden') break; }
          return e.getBoundingClientRect().right > edge;
        }).map((e) => `${e.tagName}.${e.className}`).slice(0, 5);
      });
      expect(wide, what).toEqual([]);
      expect(await hub.evaluate((el) => [el, ...el.querySelectorAll('*')].filter((e) => ['auto', 'scroll'].includes(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1).map((e) => e.className)), what).toEqual([]);
    };
    await expect(pop.getByRole('tab')).toHaveCount(5);
    const tabs = await pop.getByRole('tab').allTextContents();
    for (const t of tabs) {
      await pop.getByRole('tab', { name: t, exact: true }).click();
      await page.waitForTimeout(400);
      await shot(page, `hub-pop-${t.toLowerCase().replace(/\W+/g, '-')}`);
      await fits(pop, `${t} in the pop-up`);
    }
    await pop.getByRole('tab', { name: 'Git', exact: true }).click();
    const names = pop.locator('.file-path');
    await expect(names.first()).toBeVisible();
    await expect(pop.getByText(/Number23Settings\.tsx/)).toHaveCount(1);
    // The same as a panel at the side, as narrow as it gets.
    await pop.getByText('Open full view').click();
    const panel = page.locator('.right-dock .workspace-hub');
    for (const width of [1440, 1100]) {
      await size(width, 860);
      for (const t of tabs) {
        await panel.getByRole('tab', { name: t, exact: true }).click();
        await page.waitForTimeout(400);
        await shot(page, `hub-side-${width}-${t.toLowerCase().replace(/\W+/g, '-')}`);
        await fits(panel, `${t} at the side, ${width}`);
      }
    }
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
