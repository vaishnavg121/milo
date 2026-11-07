import { test, expect } from '@playwright/test';
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { launch } from './helpers';
import { zipFixture } from '../support/zipFixture';
test('chat-first navigation, draft-preserving modes, native attachments and local export', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo050-ux-')),
    textFile = path.join(root, 'note.md'),
    image = path.join(root, 'image.png'),
    archive = path.join(root, 'bundle.zip');
  await writeFile(textFile, 'selected attachment text');
  await writeFile(
    image,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  );
  await writeFile(
    archive,
    zipFixture([{ name: 'selected.txt', data: Buffer.from('safe archive selection') }]),
  );
  let app = await launch(path.join(root, 'data'));
  try {
    let page = await app.firstWindow();
    await mkdir('evidence/v0.5.0/ux', { recursive: true });
    await page.screenshot({ path: 'evidence/v0.5.0/ux/home.png' });
    await expect(page.locator('.primary-nav button')).toHaveCount(3);
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await page.getByRole('button', { name: 'Local notes', exact: true }).click();
    const draft = page.getByLabel('Write a local note');
    await draft.fill('A persistent draft');
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await expect(draft).toHaveValue('A persistent draft');
    await page.getByRole('button', { name: 'Files', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Close tools', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Close tools', exact: true }).click();
    await expect(draft).toHaveValue('A persistent draft');
    await page.getByRole('button', { name: 'Chat', exact: true }).click();
    await app.evaluate(
      ({ dialog }, paths) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
      },
      [textFile, image],
    );
    await page.getByRole('button', { name: 'Add attachment', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Files, images or documents' }).click();
    await expect(page.locator('.attachment-chip')).toHaveCount(2);
    await page.getByRole('button', { name: 'image.png', exact: false }).first().click();
    await expect(page.getByRole('img', { name: 'image.png', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
    await page.getByRole('button', { name: 'Remove image.png', exact: true }).click();
    await expect(page.locator('.attachment-chip')).toHaveCount(1);
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, archive);
    await page.getByRole('button', { name: 'Add attachment', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Files, images or documents' }).click();
    await page.getByRole('button', { name: 'bundle.zip', exact: false }).first().click();
    const zip = page.getByRole('dialog');
    await zip.getByRole('checkbox').check();
    await zip.getByRole('button', { name: 'Attach selected contents' }).click();
    await expect(page.locator('.attachment-chip')).toHaveCount(2);
    await page.getByRole('button', { name: 'Save local note', exact: true }).click();
    await expect(page.locator('.message')).toHaveCount(1);
    await expect(page.locator('.message-attachments')).toContainText('note.md');
    await expect(page.locator('.attachment-chip')).toHaveCount(0);
    await page.screenshot({ path: 'evidence/v0.5.0/ux/chat.png' });
    await app.evaluate(
      ({ dialog }, file) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
      },
      path.join(root, 'export.md'),
    );
    await page.getByRole('button', { name: 'Export conversation', exact: true }).click();
    await expect
      .poll(() => readFile(path.join(root, 'export.md'), 'utf8'))
      .toContain('A persistent draft');
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.screenshot({ path: 'evidence/v0.5.0/ux/work.png' });
    await draft.fill('Keep across restart');
    await expect
      .poll(async () => {
        const r = await page.evaluate(() => window.milo.invoke('snapshot', undefined));
        if (!r.ok) return '';
        const c = await page.evaluate(
          (id) => window.milo.invoke('chat.get', { id }),
          r.value.chats[0].id,
        );
        return c.ok ? c.value.draft : '';
      })
      .toBe('Keep across restart');
    await app.close();
    app = await launch(path.join(root, 'data'));
    page = await app.firstWindow();
    await page.locator('.recent-item').first().click();
    await expect(page.getByLabel('Write a local note')).toHaveValue('Keep across restart');
    await expect(page.locator('.message-attachments')).toContainText('selected.txt');
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
