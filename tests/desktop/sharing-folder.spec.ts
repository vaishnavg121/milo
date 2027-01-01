// A folder of the sidebar, shared with another Milo: two real windows, and the box on the sharer's own computer.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment, miloUnderTest } from './helpers';

const shots = process.env.MILO_SHOTS;
const FOLDER = '0f9a3c4e-5b1d-4c7a-9e62-1d8b7a6c5e40';
async function milo(data: string) {
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env: environment(data) });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 }));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { app, page, errors };
}
const shot = async (page: Page, name: string) => void (shots && (await page.waitForTimeout(400), await page.screenshot({ path: path.join(shots, `folder-${name}.png`) })));

test('a folder is shared: what is in it, a chat kept out, a new one, and an answer under one of them', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-folder-share-'));
  const [mine, theirs] = [path.join(root, 'asha'), path.join(root, 'riya')];
  for (const folder of [mine, theirs]) await mkdir(folder, { recursive: true });
  const repo = new Repository(path.join(mine, 'milo.sqlite3'));
  const add = (title: string, question: string, answer: string) => {
    const { id } = repo.createChat(title);
    repo.addRuntimeMessage(id, 'user', question, { runtime: 'codex' });
    repo.addRuntimeMessage(id, 'assistant', answer, { runtime: 'codex' });
    return id;
  };
  const ids = [add('Opening hours', 'When should we open?', 'At seven, because the school starts at eight.'), add('Prices', 'What should a loaf cost?', 'Four euros cover the flour and the oven.'), add('Salaries', 'What do I pay Tom?', 'That is between the two of you.')];
  const other = add('Birthday', 'What do I give Lea?', 'A book.');
  repo.saveSetting('ui.folders', [{ id: FOLDER, name: 'Bakery', pinned: false }]);
  repo.saveSetting('ui.folderOf', Object.fromEntries(ids.map((id) => [id, FOLDER])));
  const project = repo.createProject('Second shop', '', null);
  repo.addRuntimeMessage(repo.createChat('The lease', project.id).id, 'user', 'How long is it?', { runtime: 'codex' });
  repo.close();
  const a = await milo(mine);
  const b = await milo(theirs);
  try {
    // A project has the same dialog on its page.
    await a.page.getByRole('button', { name: 'Projects', exact: true }).click();
    await a.page.locator('.project-card').filter({ hasText: 'Second shop' }).click();
    await a.page.locator('.project-actions').getByRole('button', { name: 'Share', exact: true }).click();
    const first = a.page.getByRole('dialog', { name: 'Share this project' });
    await expect(first.getByRole('checkbox', { name: /The lease/ })).toBeChecked();
    await shot(a.page, '0-project');
    await first.getByRole('button', { name: 'Cancel' }).click();

    await a.page.locator('.folder-item', { hasText: 'Bakery' }).hover();
    await a.page.getByRole('button', { name: 'Actions for the folder Bakery' }).click();
    await a.page.getByRole('menuitem', { name: 'Share folder' }).click();
    const dialog = a.page.getByRole('dialog', { name: 'Share this folder' });
    await expect(dialog).toContainText('A new chat that you start in this folder is shared from its first message.');
    await dialog.getByRole('checkbox', { name: /Salaries/ }).uncheck();
    await expect(dialog).toContainText('4 messages (');
    await dialog.getByLabel('Your name, as the others see it').fill('Asha');
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await dialog.getByRole('radio', { name: /Only on this computer/ }).check();
    await shot(a.page, '1-before');
    await dialog.getByRole('button', { name: 'Share and invite' }).click();
    const shared = a.page.getByRole('dialog', { name: 'Shared folder' });
    await expect(shared).toContainText('Everything is sent');
    await expect(shared).toContainText('2 of 3 chats go along');
    const link = await a.page.evaluate(async () => (await (window as any).milo.invoke('share.view', undefined)).value.mine[0].invites[0].link as string);

    await b.page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'sharing' } })));
    const settings = b.page.locator('.sharing-settings');
    await settings.getByLabel('Your name, as the others see it').first().fill('Riya');
    await settings.getByRole('button', { name: 'Save name' }).first().click();
    await settings.getByLabel('Invitation').fill(link);
    await settings.getByRole('button', { name: 'Open', exact: true }).click();
    const page = b.page.locator('.shared-page');
    await expect(page.locator('.phone-check')).toHaveText(/^\d{3} \d{3}$/);
    await shared.getByRole('button', { name: 'Yes, add them' }).click();
    const list = page.getByRole('list', { name: 'Chats in this folder' });
    await expect(list.getByRole('button')).toHaveCount(2);
    await expect(page).toContainText('Asha shares this folder with you.');
    await expect(list).not.toContainText('Salaries');
    await shot(a.page, '2-shared');
    await shot(b.page, '3-reading');

    // An answer under one of its chats.
    await list.getByRole('button', { name: /Prices/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prices');
    await expect(page).toContainText('Four euros');
    await expect(page).not.toContainText('At seven');
    await shot(b.page, '4-chat');
    await page.locator('.message').nth(1).getByRole('button', { name: 'Go on from here' }).click();
    await page.getByRole('button', { name: 'The others read it too' }).click();
    await expect(b.page.locator('main')).toContainText('Prices.md');
    const friend = new Repository(path.join(theirs, 'milo.sqlite3'));
    friend.addRuntimeMessage(friend.snapshot().chats[0].id, 'user', 'And half a loaf?', { runtime: 'codex' });
    friend.close();
    await shared.getByRole('button', { name: 'Read the answer' }).click();
    const own = a.page.locator('.shared-page');
    await expect(own.getByRole('button', { name: /Prices.*1 answer/ })).toBeVisible();
    await own.getByRole('button', { name: /Prices/ }).click();
    await expect(own.locator('.shared-answer')).toContainText('And half a loaf?');
    await shot(a.page, '5-answer');

    // An older chat is moved into the folder. It stays with its owner until they say yes.
    await a.page.evaluate(async (to) => void (await (window as any).milo.invoke('folder.move', to)), { chatId: other, folder: FOLDER });
    await own.getByRole('button', { name: 'Open your chat' }).click();
    await expect(a.page.getByRole('note', { name: 'Others read this chat' })).toContainText('This chat is in the shared folder “Bakery”.');
    await a.page.locator('.sidebar').getByText('Birthday').first().click();
    const note = a.page.getByRole('note', { name: 'Share this chat too?' });
    await expect(note).toContainText('Only you see it so far.');
    await shot(a.page, '6-came-later');
    await b.page.locator('.sidebar').getByTitle('Bakery, from Asha').click();
    await expect(list.getByRole('button')).toHaveCount(2);
    await note.getByRole('button', { name: 'Share it too' }).click();
    await expect(list.getByRole('button')).toHaveCount(3);
    await a.page.getByRole('note', { name: 'Others read this chat' }).getByRole('button', { name: 'Keep this chat out' }).click();
    await expect(list.getByRole('button')).toHaveCount(2);

    // The folder goes, its chats stay, and the others get nothing new.
    await a.page.locator('.folder-item', { hasText: 'Bakery' }).hover();
    await a.page.getByRole('button', { name: 'Actions for the folder Bakery' }).click();
    await a.page.getByRole('menuitem', { name: 'Remove folder, keep its chats' }).click();
    await expect(page).toContainText('Asha stopped sharing. What you received stays here.');
    expect([...a.errors, ...b.errors]).toEqual([]);
  } finally {
    await closeMilo(a.app);
    await closeMilo(b.app);
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
