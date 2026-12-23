import { test, expect } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { ProjectIntelService } from '../../src/main/projectIntelService';
import { closeMilo, launch } from './helpers';

test('"Remember for this project" keeps a message, or the selected part of it, as a project note', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-notes-'));
  const data = path.join(root, 'data');
  const project = path.join(root, 'shop');
  await mkdir(data, { recursive: true });
  await mkdir(project, { recursive: true });
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const add = (title: string, text: string, folder: string | null) => {
    const chat = repo.createChat(title);
    repo.addRuntimeMessage(chat.id, 'user', text, { runtime: 'codex' });
    repo.addRuntimeMessage(chat.id, 'assistant', 'Understood.', { runtime: 'codex' });
    repo.saveSetting(`chat.runtime/${chat.id}`, 'codex');
    repo.saveSetting(`chat.activeRuntime/${chat.id}`, 'codex');
    if (folder) repo.saveSetting(`chat.project/${chat.id}`, { kind: 'folder', path: folder });
  };
  add('Prices', 'Store prices in paise.', project);
  add('Loose', 'Use short names.', null);
  repo.close();
  const app = await launch(data);
  try {
    const page = await app.firstWindow();
    const open = (title: string) => page.locator('.sidebar').getByText(title).first().click();
    const remember = page.getByRole('button', { name: 'Remember for this project', exact: true });
    await open('Prices');
    await expect(remember).toHaveCount(1); // Yours only, not the agent's reply.
    await remember.click({ force: true });
    await expect(page.getByRole('status').filter({ hasText: 'Every agent in shop will be told this' })).toBeVisible();
    await page.locator('.message .markdown p').first().evaluate((p) => {
      const range = document.createRange();
      range.setStart(p.firstChild!, 6);
      range.setEnd(p.firstChild!, 12);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
    });
    await remember.click({ force: true });
    await open('Loose');
    await remember.click({ force: true });
    await expect(page.getByRole('alert').filter({ hasText: 'This conversation has no project' })).toBeVisible();
  } finally {
    await closeMilo(app);
  }
  const after = new Repository(path.join(data, 'milo.sqlite3'));
  const notes = after.setting<{ notes: { text: string }[] }>(`project.intel.user/${ProjectIntelService.key(project)}`, { notes: [] }).notes.map((n) => n.text);
  after.close();
  expect(notes).toEqual(['Store prices in paise.', 'prices']);
  await rm(root, { recursive: true, force: true }).catch(() => {});
});
