import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, launch } from './helpers';

const out = 'evidence/local/0110/folders';

test('conversations go into folders, by menu and by dragging, and a folder can be pinned', async () => {
  await mkdir(out, { recursive: true });
  const data = await mkdtemp(path.join(tmpdir(), 'milo-folders-'));
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await page.evaluate(async () => {
      for (const title of ['Essay outline', 'Lab report', 'Fix the login page', 'Dinner ideas', 'Explain photosynthesis'])
        await (window.milo.invoke as any)('chat.create', { title });
    });
    await page.reload();
    const sidebar = page.locator('.sidebar');
    const recent = sidebar.locator('.sidebar-recent');
    const chat = (title: string) => recent.locator('.sidebar-chat-row').filter({ hasText: title });
    const folder = (name: string) => sidebar.locator('.folder-block').filter({ has: page.locator('.folder-item', { hasText: name }) });
    await expect(recent.locator('.recent-item')).toHaveCount(5);

    // By the menu, into a folder made on the way. It opens, so the conversation doesn't seem gone.
    await chat('Essay outline').click({ button: 'right' });
    await page.screenshot({ path: `${out}/menu.png` });
    await page.getByRole('menuitem', { name: 'Move to folder' }).click();
    await page.getByRole('button', { name: 'New folder', exact: true }).last().click();
    await page.getByLabel('Name', { exact: true }).fill('University');
    await page.getByRole('button', { name: 'Create folder' }).click();
    await expect(folder('University').locator('.sidebar-chat-row')).toHaveText([/Essay outline/]);
    await expect(recent.locator('.recent-item')).toHaveCount(4);

    // An empty one from the heading, then by dragging.
    await sidebar.getByRole('button', { name: 'New folder' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Milo work');
    await page.getByRole('button', { name: 'Create folder' }).click();
    await chat('Fix the login page').dragTo(folder('Milo work'));
    await expect(folder('Milo work').locator('.folder-item em')).toHaveText('1');
    await chat('Lab report').dragTo(folder('University').locator('.folder-item'));
    await expect(folder('University').locator('.sidebar-chat-row')).toHaveCount(2);
    await page.screenshot({ path: `${out}/folders.png` });
    await folder('University').locator('.sidebar-chat-row').filter({ hasText: 'Lab report' }).dragTo(chat('Dinner ideas'));
    await expect(recent.locator('.recent-item')).toHaveCount(3);

    // The same name twice is refused in plain words.
    await sidebar.getByRole('button', { name: 'New folder' }).click();
    await page.getByLabel('Name', { exact: true }).fill('university');
    await page.getByRole('button', { name: 'Create folder' }).click();
    await expect(page.getByText('There is a folder “university” already.')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Pinned, it stands above. It stays so after a restart, open as it was.
    await folder('Milo work').locator('.folder-item').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Pin folder', exact: true }).click();
    await expect(sidebar.locator('.pinned-section .folder-block')).toHaveCount(1);
    await page.screenshot({ path: `${out}/pinned.png` });
    await closeMilo(app);
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.locator('.pinned-section .folder-item')).toContainText('Milo work');
    await expect(page.locator('.folder-inside')).toHaveCount(1);

    // Its conversations stay when it goes.
    await page.locator('.folder-item', { hasText: 'University' }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Remove folder, keep its chats' }).click();
    await expect(page.locator('.sidebar-recent .recent-item')).toHaveCount(4);
  } finally {
    await closeMilo(app);
    await rm(data, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
