// Enter sends and Shift+Enter makes a new line in the message box of an agent and of Milo. The CLIs are stand-ins.
import { expect, test, _electron as electron } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { setUpMilo } from '../support/choices';

test('Enter sends, Shift+Enter makes a new line, and the setting is respected', async () => {
  test.setTimeout(100_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-enter-'));
  const project = path.join(root, 'planner');
  await mkdir(project);
  await mkdir(path.join(root, 'data'));
  const repo = new Repository(path.join(root, 'data', 'milo.sqlite3'));
  const chat = repo.createChat('Enter key');
  repo.addRuntimeMessage(chat.id, 'assistant', 'Hello.', { runtime: 'claude-code' });
  repo.saveSetting(`chat.runtime/${chat.id}`, 'claude-code');
  repo.close();
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 300 }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true, autoDelay: 300 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  try {
    const page = await app.firstWindow();
    await page.getByRole('button', { name: /^Enter key/ }).first().click();
    const box = page.getByLabel('Claude Code draft message');
    const send = page.getByRole('button', { name: 'Send', exact: true });
    const given = () => (existsSync(path.join(fakes.claudeDir, 'last-input.txt')) ? readFileSync(path.join(fakes.claudeDir, 'last-input.txt'), 'utf8') : '');
    await box.fill('first line');
    await box.press('Shift+Enter');
    await box.pressSequentially('second line');
    await expect(box).toHaveValue('first line\nsecond line');
    await expect(send).toBeEnabled({ timeout: 20_000 });
    await box.press('Enter');
    await expect(box).toHaveValue('', { timeout: 20_000 });
    await expect.poll(given, { timeout: 20_000 }).toMatch(/first line\r?\n?.*second line/s);

    // An empty box sends nothing and gets no empty line.
    await expect(send).toBeVisible({ timeout: 20_000 });
    await box.press('Enter');
    await expect(box).toHaveValue('');

    // Switched off in Settings, Enter writes a line and Ctrl+Enter sends.
    await page.evaluate(async () => void (await (window as any).milo.invoke('preferences.update', { sendWithEnter: false })));
    await page.reload();
    await page.getByRole('button', { name: /^Enter key/ }).first().click();
    await box.fill('one');
    await box.press('Enter');
    await expect(box).toHaveValue('one\n');
    await expect(send).toBeEnabled({ timeout: 20_000 });
    await box.press('Control+Enter');
    await expect(box).toHaveValue('', { timeout: 20_000 });
    await expect(send).toBeVisible({ timeout: 20_000 });

    // Milo: Enter starts the project.
    await page.evaluate(async () => void (await (window as any).milo.invoke('preferences.update', { sendWithEnter: true })));
    await app.evaluate(({ dialog }, folder) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })), project);
    await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));
    await page.reload();
    await page.getByRole('button', { name: /^New chat/ }).first().click();
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await setUpMilo(page);
    const statement = page.getByLabel('Project statement');
    await statement.fill('A term planner');
    await statement.press('Enter');
    await expect(page.locator('.auto-status')).toBeVisible({ timeout: 20_000 });
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
