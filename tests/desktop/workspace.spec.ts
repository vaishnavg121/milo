import { test, expect } from '@playwright/test';
import { useLook } from '../support/ui';
import { mkdtemp, mkdir, writeFile, readFile, rm, chmod, access } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { closeMilo, launch } from './helpers';
import { workspaceJourney } from '../support/workspaceJourney';

test('functional workspace: real explorer, Monaco, conflicts, PowerShell, Git, and restart', async () => {
  test.setTimeout(120000);
  const directory = await mkdtemp(path.join(tmpdir(), 'milo-workspace-desktop-'));
  const root = path.join(directory, 'source'),
    data = path.join(directory, 'data');
  await mkdir(path.join(root, 'src'), { recursive: true });
  await writeFile(path.join(root, 'src/first.ts'), 'export const answer = 42;\r\n');
  await writeFile(path.join(root, 'src/second.py'), 'print("Local workspace")\n');
  execFileSync('git', ['-C', root, 'init', '-b', 'milo-workspace-test'], { windowsHide: true });
  let app = await launch(data);
  try {
    const { shutdownPid } = await workspaceJourney(
      app,
      root,
      'evidence/local/072/workspace-desktop',
    );
    await app.close();
    await expect
      .poll(() => {
        try {
          process.kill(shutdownPid, 0);
          return true;
        } catch {
          return false;
        }
      })
      .toBe(false);
    app = await launch(data);
    const page = await app.firstWindow();
    await page.keyboard.press('Control+Shift+W');
    await expect(page.locator('.workspace-pathbar')).toContainText(root);
    await expect(page.getByRole('tab', { name: 'second.py', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'PowerShell 1', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Assistant', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(page.getByRole('separator', { name: 'Resize terminal panel' })).toHaveAttribute(
      'aria-valuenow',
      '31',
    );
    await page.getByRole('tab', { name: 'second.py', exact: true }).click();
    const editor = page.locator('.monaco-editor:visible').first();
    await expect(editor).toHaveClass(/(?:^|\s)vs(?:\s|$)/);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await page
      .getByRole('group', { name: 'Appearance mode' })
      .getByRole('button', { name: 'Dark', exact: true })
      .click();
    await useLook(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.keyboard.press('Control+Shift+W');
    await expect(editor).toHaveClass(/\bvs-dark\b/);
    await expect(page.getByRole('tab', { name: 'second.py', exact: true })).toBeVisible();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setBounds({ width: 900, height: 640 }),
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: 'evidence/local/072/workspace-compact.png',
      animations: 'disabled',
    });
  } finally {
    await closeMilo(app);
    await rm(directory, { recursive: true, force: true });
  }
});

test('workspace errors and unsaved context remain safe across missing files, permissions and recent reopen', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'milo-workspace-errors-'));
  const root = path.join(directory, 'source');
  await mkdir(root);
  await writeFile(path.join(root, 'readonly.txt'), 'preserve');
  await writeFile(path.join(root, 'missing.txt'), 'on disk');
  await writeFile(path.join(root, 'binary.dat'), Buffer.from([0, 255, 1]));
  await chmod(path.join(root, 'readonly.txt'), 0o444);
  const app = await launch(path.join(directory, 'data'));
  try {
    await app.evaluate(({ dialog }, root) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
      dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
    }, root);
    const page = await app.firstWindow();
    await page.keyboard.press('Control+Shift+W');
    await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
    await page.getByRole('treeitem', { name: 'binary.dat', exact: true }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Binary or unsupported encoding' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss workspace error', exact: true }).click();
    await page.getByRole('treeitem', { name: 'readonly.txt', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    const response = await page.evaluate(async () => {
      const state = await window.milo.invoke('workspace.state', undefined);
      if (!state.ok) throw new Error(state.error);
      const doc = await window.milo.invoke('workspace.read', {
        workspaceId: state.value.activeId!,
        path: 'readonly.txt',
      });
      if (!doc.ok) throw new Error(doc.error);
      return window.milo.invoke('workspace.write', {
        workspaceId: state.value.activeId!,
        path: 'readonly.txt',
        content: 'forbidden',
        revision: doc.value.revision,
      });
    });
    expect(response).toMatchObject({ ok: false, error: expect.stringContaining('read-only') });
    expect(await readFile(path.join(root, 'readonly.txt'), 'utf8')).toBe('preserve');
    await page.getByRole('treeitem', { name: 'missing.txt', exact: true }).click();
    const editor = page.getByRole('textbox', { name: 'Source code editor', exact: true });
    await editor.focus();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' retained');
    await rm(path.join(root, 'missing.txt'));
    await expect(
      page.getByText('File missing or inaccessible on disk.', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(
      page.getByRole('dialog', { name: 'File changed on disk', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Overwrite disk with my version', exact: true }),
    ).toBeDisabled();
    await page.getByRole('button', { name: 'Cancel · keep editing', exact: true }).click();
    await app.evaluate(({ dialog }, root) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: root + '\\recovered.txt' });
    }, root);
    await page.getByRole('button', { name: 'Save As…', exact: true }).click();
    await expect
      .poll(() => readFile(path.join(root, 'recovered.txt'), 'utf8'))
      .toBe('on disk retained');
    // Disk writes finish before Save As has replaced the dirty editor buffer.
    await expect(page.getByRole('tab', { name: 'recovered.txt', exact: true })).toBeVisible();
    const state = await page.evaluate(() => window.milo.invoke('workspace.state', undefined));
    if (!state.ok) throw new Error(state.error);
    await page.getByLabel('Recent workspaces').selectOption(state.value.activeId!);
    await expect(page.getByRole('treeitem', { name: 'recovered.txt', exact: true })).toBeVisible();
  } finally {
    await closeMilo(app);
    await chmod(path.join(root, 'readonly.txt'), 0o666);
    await rm(directory, { recursive: true, force: true });
  }
});
