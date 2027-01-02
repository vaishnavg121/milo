import { test, expect } from '@playwright/test';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { closeMilo, launch } from './helpers';

test('a copy of everything in Milo: saved with a password, brought back after a restart, and undone', async () => {
  test.setTimeout(120_000);
  const directory = await mkdtemp(path.join(tmpdir(), 'milo-backup-window-'));
  const data = path.join(directory, 'data'), file = path.join(directory, 'mine.milo-backup');
  let app = await launch(data);
  const chat = async (title: string) => {
    const page = await app.firstWindow();
    await page.evaluate((title) => window.milo.invoke('chat.create', { title }), title);
  };
  const titles = async () => {
    const page = await app.firstWindow();
    return page.evaluate(async () => {
      const s = await window.milo.invoke('snapshot', undefined);
      return s.ok ? s.value.chats.map((c) => c.title).sort() : s.error;
    });
  };
  const settings = async () => {
    const page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Data & Privacy', exact: true }).click();
    await page.getByRole('button', { name: /Copy and restore/ }).click();
    return page;
  };
  const answer = (n: number) => app.evaluate(({ dialog }, n) => { dialog.showMessageBox = async () => ({ response: n, checkboxChecked: false }); }, n);
  const again = async () => {
    await expect.poll(() => app.process().exitCode, { timeout: 30_000 }).not.toBeNull();
    app = await launch(data);
  };
  try {
    await chat('Before the copy');
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, file);
    let page = await settings();
    await expect(page.getByText('There is no copy yet.')).toBeVisible();
    await page.getByLabel('Password for the copy, if you want one').fill('short');
    await expect(page.getByRole('button', { name: 'Save a copy…' })).toBeDisabled();
    await page.getByLabel('Password for the copy, if you want one').fill('correct horse');
    if (process.env.MILO_SHOTS) await page.screenshot({ path: path.join(process.env.MILO_SHOTS, 'backup-make.png') });
    await page.getByRole('button', { name: 'Save a copy…' }).click();
    await expect(page.getByText('Your copy is ready: 1 conversation.')).toBeVisible();
    await expect(page.getByText(/The last copy is from/)).toBeVisible();
    expect((await readdir(directory)).sort()).toEqual(['data', 'mine.milo-backup']);
    await chat('After the copy');
    await page.getByRole('button', { name: 'Choose a copy…' }).click();
    await expect(page.getByText(/: 1 conversation, /)).toBeVisible();
    const secret = page.getByLabel('Password of the copy', { exact: true });
    await secret.fill('wrong horse');
    await page.getByRole('button', { name: 'Bring it back…' }).click();
    await expect(page.getByText(/The password is not right/)).toBeVisible();
    if (process.env.MILO_SHOTS) await page.screenshot({ path: path.join(process.env.MILO_SHOTS, 'backup-restore.png') });
    await secret.fill('correct horse');
    // A no changes nothing and leaves nothing behind.
    await answer(0);
    await page.getByRole('button', { name: 'Bring it back…' }).click();
    await expect.poll(async () => (await readdir(data)).includes('restore-ready')).toBe(false);
    await expect(page.getByRole('button', { name: 'Bring it back…' })).toBeEnabled();
    expect(await titles()).toEqual(['After the copy', 'Before the copy']);
    await answer(1);
    await page.getByRole('button', { name: 'Bring it back…' }).click();
    await again();
    expect(await titles()).toEqual(['Before the copy']);
    page = await settings();
    if (process.env.MILO_SHOTS) await page.screenshot({ path: path.join(process.env.MILO_SHOTS, 'backup-before.png') });
    await answer(1);
    await page.getByRole('button', { name: 'Return to it…' }).click();
    await again();
    expect(await titles()).toEqual(['After the copy', 'Before the copy']);
  } finally {
    await closeMilo(app);
    await rm(directory, { recursive: true, force: true, maxRetries: 5 });
  }
});
