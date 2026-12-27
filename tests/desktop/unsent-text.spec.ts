// Text and edits that arrive while Milo is busy with the previous one are kept, not dropped.
// STUB Claude Code CLI, disposable folder.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { pickAgent } from '../support/choices';

test('text typed while a message is being sent stays, and a second save during a save is written', async () => {
  test.setTimeout(120000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-unsent-'));
  const project = path.join(root, 'project');
  await mkdir(project);
  await writeFile(path.join(project, 'a.py'), 'print("first")\n');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  try {
    const page = await app.firstWindow();
    // Slow answers for two operations, so the second action always lands during the first.
    await app.evaluate(({ dialog, ipcMain }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (event, op, input) => {
        const result = await original(event, op, input);
        if (op === 'cliRuntime.send' || op === 'workspace.write') await new Promise((r) => setTimeout(r, 1500));
        return result;
      });
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));

    await page.getByRole('button', { name: /^Choose .+ model$/ }).first().click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await pickAgent(picker, 'Claude Code');
    const draft = page.getByLabel('Claude Code draft message');
    await expect(draft).toBeVisible({ timeout: 30000 });
    await page.keyboard.press('Escape');
    await draft.fill('First message.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await draft.fill('Typed while sending.');
    await expect(page.locator('.chat-view')).toContainText('Claude stub reply.', { timeout: 30000 });
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeEnabled({ timeout: 30000 });
    await expect(draft).toHaveValue('Typed while sending.');
    // With nothing new typed, sending still empties the box.
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(draft).toHaveValue('', { timeout: 30000 });

    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await page.getByRole('navigation', { name: 'Work tools', exact: true }).getByRole('button', { name: 'Files', exact: true }).click();
    await page.getByRole('treeitem', { name: 'a.py', exact: true }).click();
    await page.getByRole('textbox', { name: 'Source code editor', exact: true }).focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('one');
    await page.keyboard.press('Control+s');
    await page.keyboard.type(' two');
    await page.keyboard.press('Control+s');
    await expect.poll(() => readFile(path.join(project, 'a.py'), 'utf8')).toBe('one two');
    await expect(page.getByRole('tab', { name: 'a.py', exact: true })).toBeVisible();
    await expect(page.locator('.dock-editor-actions')).not.toContainText('Unsaved');
  } finally {
    await closeMilo(app);
  }
});
