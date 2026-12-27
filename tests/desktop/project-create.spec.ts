// A project can be created and chosen from every mode: Chat, Work, Auto, notes, and an OpenCode
// conversation, which stays in its folder while a new conversation opens in the project chosen there.
import { expect, test, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { closeMilo, launch } from './helpers';
import { chatAction } from '../support/ui';
import { setUpMilo } from '../support/choices';

const shots = process.env.MILO_SHOTS;
const chip = (page: Page, name: string | RegExp) => page.locator('.chat-header, .composer-bottom, .composer-toolbar, .agent-resume').locator('visible=true').getByRole('button', { name: typeof name === 'string' ? `Project: ${name}. Change project` : name });
const any = /^Project: /;
const menu = (page: Page) => page.getByRole('dialog', { name: 'Choose project' });
const newChat = (page: Page) => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: /New chat/ }).click();

async function create(page: Page, name: string) {
  await menu(page).getByRole('button', { name: 'New project…' }).click();
  await menu(page).getByLabel('Project name').fill(name);
  await menu(page).getByRole('button', { name: 'Create project' }).click();
}

test('create and choose a project in Chat, Work, Auto, notes and OpenCode conversations', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-project-create-'));
  const data = path.join(root, 'data');
  const place = path.join(root, 'Projects');
  await mkdir(place);
  let app = await launch(data);
  let page = await app.firstWindow();
  const shot = async (name: string) => void (shots && (await page.waitForTimeout(400), await page.screenshot({ path: path.join(shots, `${name}.png`) })));
  const size = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 840));
  try {
    await size();
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, place);
    // Chat: a new project in a place the user picks.
    await newChat(page);
    await chip(page, 'No project').click();
    await shot('chat-picker');
    await menu(page).getByRole('button', { name: 'New project…' }).click();
    await expect(menu(page).getByRole('button', { name: 'Create project' })).toBeDisabled();
    await menu(page).getByRole('button', { name: 'Change…' }).click();
    await menu(page).getByLabel('Project name').fill('Recipe book');
    await expect(menu(page).locator('.project-place')).toContainText(path.join(place, 'Recipe book'));
    await shot('chat-create');
    await menu(page).getByRole('button', { name: 'Create project' }).click();
    await expect(chip(page, 'Recipe book')).toBeVisible();
    expect(existsSync(path.join(place, 'Recipe book'))).toBe(true);

    // Work: the place is remembered, and an earlier project can be chosen again.
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await expect(chip(page, 'Recipe book')).toBeVisible();
    await chip(page, any).click();
    await create(page, 'Weather');
    await expect(chip(page, 'Weather')).toBeVisible();
    await chip(page, any).click();
    await menu(page).getByRole('option', { name: /Recipe book/ }).click();
    await expect(chip(page, 'Recipe book')).toBeVisible();

    // Milo mode: the same picker while a project is set up, then in the message bar.
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await setUpMilo(page, 'Quick', async (dialog) => {
      await dialog.getByRole('button', { name: any }).click();
      await create(page, 'Tip calculator');
      await expect(dialog.getByRole('button', { name: /Tip calculator/ })).toBeVisible();
    });
    await expect(chip(page, 'Tip calculator')).toBeVisible();
    await shot('auto-start');

    // Notes: the same picker, and a project without a folder can hold them.
    await page.evaluate(async () => void (await (window as any).milo.invoke('project.create', { name: 'Someday', description: '' })));
    await newChat(page);
    await chatAction(page, 'Local notes');
    await chip(page, any).click();
    await menu(page).getByRole('option', { name: /Someday/ }).click();
    await expect(chip(page, 'Someday')).toBeVisible();
    await shot('notes');

    // A chat started from a project works in its folder.
    await page.getByRole('button', { name: 'Projects', exact: true }).click();
    await page.locator('.project-card').filter({ hasText: 'Weather' }).first().click();
    await page.getByRole('button', { name: 'New project chat', exact: true }).click();
    await expect(chip(page, 'Weather')).toBeVisible();

    // A saved OpenCode conversation in the folder of "Weather".
    const id: string = await page.evaluate(async () => {
      const milo = (window as any).milo;
      const project = (await milo.invoke('project.choices', undefined)).value.projects.find((p: any) => p.name === 'Weather');
      return (await milo.invoke('chat.create', { title: 'Forecast', projectId: project.id })).value.id;
    });
    await closeMilo(app);
    const db = new DatabaseSync(path.join(data, 'milo.sqlite3'));
    const at = new Date().toISOString();
    const columns = (db.prepare('PRAGMA table_info(agent_sessions)').all() as { name: string; type: string; notnull: number }[]).filter((c) => c.notnull || ['id', 'chatId', 'directory'].includes(c.name));
    const known: Record<string, string> = { id: crypto.randomUUID(), chatId: id, directory: path.join(place, 'Weather'), workspaceId: crypto.randomUUID(), createdAt: at, updatedAt: at };
    db.prepare(`INSERT INTO agent_sessions(${columns.map((c) => c.name).join(',')}) VALUES(${columns.map(() => '?').join(',')})`).run(...columns.map((c) => known[c.name] ?? (/INT/.test(c.type) ? 0 : 'fixture')));
    db.close();
    app = await launch(data);
    page = await app.firstWindow();
    await size();
    await page.locator('.desktop-shell').getByRole('button', { name: /Forecast/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Forecast' })).toBeVisible();
    await chip(page, 'Weather').click();
    await expect(menu(page)).toContainText('stays in its folder');
    await shot('opencode-picker');
    await create(page, 'Tide table');
    await expect(chip(page, 'Tide table')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'New chat' })).toBeVisible();
    await page.locator('.desktop-shell').getByRole('button', { name: /Forecast/ }).first().click();
    await expect(chip(page, 'Weather')).toBeVisible();
  } finally {
    await closeMilo(app);
  }
});
