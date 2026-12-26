import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, launch } from './helpers';

const out = 'evidence/local/0110/chat-kinds';

test('the list shows every conversation with its sign, and the dropdown narrows it to Chat, Work or Milo', async () => {
  await mkdir(out, { recursive: true });
  const data = await mkdtemp(path.join(tmpdir(), 'milo-kinds-'));
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await page.evaluate(async () => {
      const ask = async (operation: string, input: unknown) => {
        const r = await (window.milo.invoke as any)(operation, input);
        if (!r.ok) throw Error(r.error);
        return r.value;
      };
      for (const [title, mode] of [['Explain photosynthesis', 'chat'], ['Essay outline', 'chat'], ['Fix the login page', 'work'], ['Semester planner', 'milo'], ['Pinned timetable', 'work']]) {
        const chat = await ask('chat.create', { title });
        if (mode === 'work') await ask('chat.mode', { id: chat.id, mode });
        if (mode === 'milo') await ask('auto.open', { chatId: chat.id, open: true });
        if (title.startsWith('Pinned')) await ask('chat.update', { id: chat.id, pinned: true });
      }
    });
    await page.reload();
    const sidebar = page.locator('.sidebar');
    const row = (title: string) => sidebar.locator('.recent-item').filter({ hasText: title });
    const signs = async () => Object.fromEntries(await sidebar.locator('.recent-item').evaluateAll((all) => all.map((e) => [e.textContent, e.querySelector('svg')?.getAttribute('data-kind')])));
    const select = page.getByRole('button', { name: 'Show conversations', exact: true });
    const choose = async (name: string) => {
      await select.click();
      await page.getByRole('option', { name, exact: false }).click();
    };
    await expect(select).toContainText('All chats');
    await expect(sidebar.locator('.recent-item')).toHaveCount(5);
    expect(await signs()).toEqual({ 'Explain photosynthesis': 'chat', 'Essay outline': 'chat', 'Fix the login page': 'work', 'Semester planner': 'milo', 'Pinned timetable': 'work' });
    await expect(row('Fix the login page').locator('svg')).toBeVisible();
    await expect(row('Fix the login page')).toHaveAttribute('title', 'Fix the login page · Work');
    await page.screenshot({ path: `${out}/all.png` });

    await select.click();
    const list = page.getByRole('listbox', { name: 'Show conversations' });
    await expect(list.getByRole('option')).toHaveText([/All chats5/, /Chat2/, /Work2/, /Milo1/]);
    // It opens below its button, not over the menu above it.
    expect((await list.boundingBox())!.y).toBeGreaterThan((await select.boundingBox())!.y);
    await page.screenshot({ path: `${out}/dropdown.png` });
    await page.keyboard.press('Escape');

    // The choice counts for pinned conversations too.
    await choose('Work');
    await expect(sidebar.locator('.recent-item')).toHaveText(['Pinned timetable', 'Fix the login page']);
    await page.screenshot({ path: `${out}/work.png` });
    await choose('Milo');
    await expect(sidebar.locator('.recent-item')).toHaveText(['Semester planner']);
    await row('Semester planner').click();
    await expect(select).toContainText('Milo');
    await choose('All chats');

    // Switching the mode changes the sign and the lists at once.
    await row('Essay outline').click();
    const modes = page.getByRole('group', { name: 'Milo interface mode' });
    await modes.getByRole('button', { name: 'Work', exact: true }).click();
    await expect(row('Essay outline').locator('svg')).toHaveAttribute('data-kind', 'work');
    await modes.getByRole('button', { name: 'Milo', exact: true }).click();
    await expect(row('Essay outline').locator('svg')).toHaveAttribute('data-kind', 'milo');
    await modes.getByRole('button', { name: 'Chat', exact: true }).click();
    await expect(row('Essay outline').locator('svg')).toHaveAttribute('data-kind', 'chat');

    // The page of all conversations has the same signs and its own dropdown.
    await page.keyboard.press('Control+Shift+L');
    const library = page.locator('.library-page');
    await expect(library.locator('.chat-library-row')).toHaveCount(5);
    await library.getByRole('button', { name: 'Show conversations' }).click();
    await page.getByRole('option', { name: 'Milo' }).click();
    await expect(library.locator('.chat-library-row')).toHaveCount(1);
    await expect(library.locator('.chat-library-row svg').first()).toHaveAttribute('data-kind', 'milo');
    await page.screenshot({ path: `${out}/library.png` });

    // Search shows the same signs.
    await page.keyboard.press('Control+K');
    await page.getByLabel('Search Milo').fill('Semester');
    await expect(page.locator('.search-results svg').first()).toHaveAttribute('data-kind', 'milo');
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);

    // A kind without conversations says so, and a new start shows everything again.
    await row('Semester planner').click();
    await modes.getByRole('button', { name: 'Chat', exact: true }).click();
    await expect(row('Semester planner').locator('svg')).toHaveAttribute('data-kind', 'chat');
    await choose('Milo');
    await expect(sidebar.locator('.sidebar-hint')).toHaveText('No projects in Milo mode yet.');
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.getByRole('button', { name: 'Show conversations', exact: true })).toContainText('All chats');
    await expect(page.locator('.sidebar .recent-item')).toHaveCount(5);
  } finally {
    await closeMilo(app);
    await rm(data, { recursive: true, force: true });
  }
});
