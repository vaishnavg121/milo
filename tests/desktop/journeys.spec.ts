import { test, expect } from '@playwright/test';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { launch } from './helpers';

test('projects, local notes, search, preferences, window state, and restart', async () => {
  const data = await mkdtemp(path.join(os.tmpdir(), 'milo-journey-'));
  const linked = path.join(data, 'linked-repository');
  await mkdir(linked);
  await writeFile(path.join(linked, 'sentinel.txt'), 'source files are not Milo metadata');
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'New chat' })).toBeVisible();
    await mkdir('evidence/local/072/regression', { recursive: true });
    await page.screenshot({ path: 'evidence/local/072/regression/home.png', animations: 'disabled' });
    // Mock the native picker result, exercising the real directory-grant validation path.
    await app.evaluate(({ dialog }, directory) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [directory] });
    }, linked);
    await page.getByRole('button', { name: 'Projects', exact: true }).click();
    await page.getByRole('button', { name: 'Open project', exact: true }).click();
    await page.getByLabel('Project name').fill('Lighthouse');
    await page.getByLabel('Description optional').fill('A calmer home for our development ideas.');
    await page.getByRole('button', { name: 'Create project', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Lighthouse', exact: true })).toBeVisible();
    await expect(page.getByText(linked, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Pin project', exact: true }).click();
    await expect(
      page.locator('.pinned-section').getByRole('button', { name: 'Lighthouse', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'New project chat', exact: true }).click();
    await page.getByRole('button', { name: 'Local notes', exact: true }).click();
    const note =
      '# Lighthouse architecture\n\nKeep the core small.\n\n```typescript\nconst localFirst = true;\n```\n\nA private nebula for ideas.';
    await page.getByLabel('Write a local note').fill(note);
    await page.getByRole('button', { name: 'Save local note' }).click();
    await expect(
      page.getByRole('heading', { name: 'Lighthouse architecture', exact: true }),
    ).toBeVisible();
    await expect(page.locator('.message')).toHaveCount(1);
    await expect(page.locator('.hljs-keyword').first()).toHaveText('const');
    await expect(page.locator('.chat-view').getByRole('button', { name: 'Project: Lighthouse. Change project' })).toBeVisible();
    await page.getByRole('button', { name: 'Copy code', exact: true }).click();
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(
      'const localFirst = true;',
    );
    await page.getByRole('button', { name: 'Pin chat', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Unpin chat', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Chat actions' }).click();
    await page.getByRole('menuitem', { name: 'Rename chat' }).click();
    await page.getByLabel('Chat title').fill('Architecture notebook');
    await page.getByRole('button', { name: 'Save title' }).click();
    await expect(
      page.getByRole('heading', { name: 'Architecture notebook', exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: 'evidence/local/072/regression/conversation.png',
      animations: 'disabled',
    });
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('combobox', { name: 'Search Milo' })).toBeVisible();
    await page.getByRole('combobox', { name: 'Search Milo' }).fill('nebula');
    await expect(page.getByRole('dialog').getByRole('option')).toHaveCount(1);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'Architecture notebook', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await page.getByRole('button', { name: 'Sunset palette' }).click();
    await page.locator('.advanced-appearance').evaluate((el)=>{(el as HTMLDetailsElement).open=true;});
    await page.getByLabel('Motion preference').selectOption('reduced');
    await page.getByRole('button', { name: 'General', exact: true }).click();
    await page.getByLabel('Send with Enter').uncheck();
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.setBounds({ x: 85, y: 95, width: 1110, height: 730 });
    });
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds().width),
      )
      .toBe(1110);
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.locator('.chat-header h1')).toHaveText('Architecture notebook');
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    await expect(page.locator('.chat-header h1')).toHaveText('Architecture notebook');
    expect(
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds().width),
    ).toBe(1110);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Sunset palette' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByLabel('Motion preference')).toHaveValue('reduced');
    await page.getByRole('button', { name: 'General', exact: true }).click();
    await expect(page.getByLabel('Send with Enter')).not.toBeChecked();
    expect(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
      ),
    ).not.toBe('#17181e');
    await page.keyboard.press('Control+Shift+L');
    await page.locator('.chat-library-row').filter({ hasText: 'Architecture notebook' }).click();
    await expect(page.locator('.message')).toHaveCount(1);
    await expect(page.locator('.message')).toContainText('A private nebula');
    // Both cancellation and acceptance paths of destructive native confirmations are exercised.
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
    });
    await page.getByRole('button', { name: 'Chat actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete chat' }).click();
    await expect(
      page.getByRole('heading', { name: 'Architecture notebook', exact: true }),
    ).toBeVisible();
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
    });
    await page.getByRole('button', { name: 'Projects', exact: true }).click();
    await page.locator('.project-card').filter({ hasText: 'Lighthouse' }).click();
    await page.getByRole('button', { name: 'Edit project', exact: true }).click();
    await page.getByLabel('Project name').fill('Lighthouse studio');
    await page.getByRole('button', { name: 'Save project' }).click();
    await expect(page.getByRole('heading', { name: 'Lighthouse studio' })).toBeVisible();
    await page.screenshot({
      path: 'evidence/local/072/regression/project.png',
      animations: 'disabled',
    });
    await page.getByRole('button', { name: 'Remove project from Milo' }).click();
    await expect(
      page.getByRole('heading', { name: 'Make space for something good' }),
    ).toBeVisible();
    expect(await readFile(path.join(linked, 'sentinel.txt'), 'utf8')).toBe(
      'source files are not Milo metadata',
    );
    await page.keyboard.press('Control+Shift+L');
    await page.locator('.chat-library-row').filter({ hasText: 'Architecture notebook' }).click();
    await expect(page.locator('.chat-view').getByRole('button', { name: /^Project: / })).toBeVisible();
    await page.getByRole('button', { name: 'Chat actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete chat' }).click();
    await expect(page.locator('.chat-library-row')).toHaveCount(0);
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});

test('IPC rejects unsafe input; renderer content and navigation stay isolated; window controls work', async () => {
  const data = await mkdtemp(path.join(os.tmpdir(), 'milo-security-'));
  const app = await launch(data);
  try {
    const page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'New chat' })).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.milo.invoke('project.create', {
          name: 'Unsafe',
          description: '',
          directory: 'C:\\Windows',
        } as any),
      ),
    ).toMatchObject({ ok: false });
    expect(
      await page.evaluate(() => window.milo.invoke('chat.get', { id: '../escape' })),
    ).toMatchObject({ ok: false });
    expect(
      await page.evaluate(() => (window.milo.invoke as any)('shell.execute', { command: 'no' })),
    ).toMatchObject({ ok: false });
    const rejected = await app.evaluate(async ({ ipcMain, BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      const handler = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      return handler(
        { sender: w.webContents, senderFrame: { url: 'https://evil.example/' } },
        'snapshot',
        undefined,
      );
    });
    expect(rejected).toMatchObject({ ok: false, error: 'Untrusted IPC sender.' });
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await page.getByRole('button', { name: 'Local notes', exact: true }).click();
    await page
      .getByLabel('Write a local note')
      .fill(
        '<script>window.compromised = true</script>\n\n[bad](javascript:alert(1))\n\n![remote](https://evil.example/tracker.png)',
      );
    await page.getByRole('button', { name: 'Save local note' }).click();
    await expect(page.locator('.message')).toHaveCount(1);
    expect(await page.evaluate(() => (window as any).compromised)).toBeUndefined();
    expect(await page.locator('.message img').count()).toBe(0);
    expect(await page.locator('.message script').count()).toBe(0);
    await page.getByRole('button', { name: 'Maximize window' }).click();
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMaximized()),
      )
      .toBe(true);
    await page.getByRole('button', { name: 'Restore window' }).click();
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMaximized()),
      )
      .toBe(false);
    await page.getByRole('button', { name: 'Minimize window' }).click();
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized()),
      )
      .toBe(true);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].restore());
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setBounds({ width: 900, height: 640 }),
    );
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const before = page.url();
    await page.evaluate(() => {
      location.href = 'https://example.com/';
    });
    expect(page.url()).toBe(before);
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});
