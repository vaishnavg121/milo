import { useLook } from './ui';
import { expect, type ElectronApplication } from '@playwright/test';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';

export async function workspaceJourney(app: ElectronApplication, root: string, evidence: string) {
  await mkdir(evidence, { recursive: true });
  const page = await app.firstWindow();
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await app.evaluate(({ dialog }, root) => {
    (globalThis as any).workspaceConfirmation = 0;
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
    dialog.showMessageBox = async (_window: any, options?: any) => {
      (globalThis as any).lastWorkspaceDialog = options.title;
      return { response: (globalThis as any).workspaceConfirmation, checkboxChecked: false };
    };
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: root + '\\copy.ts' });
  }, root);
  await page.keyboard.press('Control+Shift+W');
  await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
  await expect(page.getByRole('tree', { name: 'Workspace files' })).toBeVisible();
  await expect(page.locator('.workspace-pathbar')).toContainText(root);
  await page.getByRole('treeitem', { name: 'src', exact: true }).click();
  await page.getByRole('treeitem', { name: 'first.ts', exact: true }).click();
  const editor = page.getByRole('textbox', { name: 'Source code editor', exact: true });
  await expect(page.locator('.monaco-host .monaco-editor')).toBeVisible();
  await editor.focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('\n// Local buffer retained');
  await expect(page.getByRole('tab', { name: /first.ts/ })).toContainText('●');
  // Closing usually only hides Milo (background.spec.ts). Without that, it asks first.
  await page.evaluate(async () => {
    const r = await (window as any).milo.invoke('preferences.update', { keepRunning: false });
    if (!r.ok) throw Error(r.error);
  });
  await page.getByRole('button', { name: 'Close window', exact: true }).click();
  expect(await app.evaluate(() => (globalThis as any).lastWorkspaceDialog)).toBe(
    'Close workspace?',
  );
  await expect(page.getByRole('tab', { name: /first.ts/ })).toBeVisible();
  await page.getByRole('treeitem', { name: 'second.py', exact: true }).click();
  await expect(page.getByRole('tab', { name: /first.ts/ })).toBeVisible();
  await page.getByRole('tab', { name: /first.ts/ }).click();
  await page.getByRole('button', { name: 'Close src/first.ts', exact: true }).click();
  await expect(page.getByRole('tab', { name: /first.ts/ })).toBeVisible();
  expect(await app.evaluate(() => (globalThis as any).lastWorkspaceDialog)).toBe(
    'Discard unsaved changes?',
  );
  await page.getByRole('button', { name: 'Milo home', exact: true }).click();
  await page.keyboard.press('Control+Shift+W');
  await editor.focus();
  await page.keyboard.press('Control+s');
  await expect
    .poll(() => readFile(path.join(root, 'src/first.ts'), 'utf8'))
    .toContain('// Local buffer retained');
  await editor.focus();
  await page.keyboard.press('Control+h');
  await page.getByRole('textbox', { name: 'Find', exact: true }).fill('answer');
  await page.getByRole('textbox', { name: 'Replace', exact: true }).fill('computed');
  await page.getByRole('button', { name: /^Replace All/ }).click();
  await page.keyboard.press('Escape');
  await editor.focus();
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+y');
  await page.keyboard.press('Control+s');
  await expect
    .poll(() => readFile(path.join(root, 'src/first.ts'), 'utf8'))
    .toContain('const computed');
  await page.getByRole('button', { name: 'Save As…', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'copy.ts', exact: true })).toBeVisible();
  expect(await readFile(path.join(root, 'copy.ts'), 'utf8')).toContain('// Local buffer retained');
  await page.getByRole('treeitem', { name: 'first.ts', exact: true }).click();
  await writeFile(path.join(root, 'src/first.ts'), 'export const external = 2;\r\n');
  await expect(page.getByText('File changed outside Milo.', { exact: true })).toBeVisible();
  await editor.focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('// Local conflict');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'File changed on disk', exact: true }),
  ).toBeVisible();
  expect(await readFile(path.join(root, 'src/first.ts'), 'utf8')).toBe(
    'export const external = 2;\r\n',
  );
  await page.getByRole('button', { name: 'Cancel · keep editing', exact: true }).click();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await page.getByRole('button', { name: 'Overwrite disk with my version', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'File changed on disk', exact: true })).toHaveCount(
    0,
  );
  expect(await readFile(path.join(root, 'src/first.ts'), 'utf8')).toContain('// Local conflict');
  await writeFile(path.join(root, 'src/first.ts'), 'export const reloaded = true;\r\n');
  await expect(page.getByText('File changed outside Milo.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await expect(page.getByText('File changed outside Milo.', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'New file', exact: true }).click();
  await page.getByLabel('File or folder name').fill('created.ts');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect.poll(() => readFile(path.join(root, 'src/created.ts'), 'utf8')).toBe('');
  await page.getByRole('treeitem', { name: 'created.ts', exact: true }).click();
  await page.getByRole('button', { name: 'Rename selected', exact: true }).click();
  await page.getByLabel('File or folder name').fill('renamed.ts');
  await page.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(page.getByRole('treeitem', { name: 'renamed.ts', exact: true })).toBeVisible();
  await page.getByRole('treeitem', { name: 'renamed.ts', exact: true }).click();
  await page.getByRole('button', { name: 'Delete selected', exact: true }).click();
  await access(path.join(root, 'src/renamed.ts'));
  expect(await app.evaluate(() => (globalThis as any).lastWorkspaceDialog)).toBe(
    'Move to Recycle Bin?',
  );
  await app.evaluate(() => {
    (globalThis as any).workspaceConfirmation = 1;
  });
  await page.getByRole('treeitem', { name: 'renamed.ts', exact: true }).click();
  await page.getByRole('button', { name: 'Delete selected', exact: true }).click();
  await expect
    .poll(async () => {
      try {
        await access(path.join(root, 'src/renamed.ts'));
        return true;
      } catch {
        return false;
      }
    })
    .toBe(false);
  await page.getByRole('button', { name: 'New folder', exact: true }).click();
  await page.getByLabel('File or folder name').fill('new-folder');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('treeitem', { name: 'new-folder', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Refresh Git status', exact: true }).click();
  await expect(page.locator('.git-panel')).toContainText('milo-workspace-test');
  await expect(page.locator('.git-panel')).toContainText('changed / untracked');
  await page.getByRole('button', { name: 'Assistant', exact: true }).click();
  await page.getByRole('button', { name: 'Start PowerShell', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'PowerShell 1', exact: true })).toBeVisible();
  const terminal = page.locator('.terminal-instance:not([style*="none"]) .xterm-helper-textarea');
  await terminal.focus();
  await page.keyboard.type("Write-Output ('MILO_' + 'TERMINAL_READY'); (Get-Location).Path");
  await page.keyboard.press('Enter');
  await expect(page.locator('.xterm-accessibility')).toContainText('MILO_TERMINAL_READY', {
    timeout: 15000,
  });
  await expect(page.locator('.xterm-accessibility')).toContainText(root);
  await terminal.focus();
  await page.keyboard.type(
    "node --version; python --version; Write-Output ('PNPM_VERSION=' + (pnpm --version)); git status --short",
  );
  await page.keyboard.press('Enter');
  await expect(page.locator('.xterm-accessibility')).toContainText(/v\d+\./);
  await expect(page.locator('.xterm-accessibility')).toContainText(/Python \d+\./);
  await expect(page.locator('.xterm-accessibility')).toContainText(/PNPM_VERSION=\d+\.\d+\.\d+/);
  await page.screenshot({
    path: path.join(evidence, 'terminal-running.png'),
    animations: 'disabled',
  });
  const divider = page.getByRole('separator', { name: 'Resize terminal panel' });
  await divider.focus();
  await page.keyboard.press('ArrowUp');
  await expect(divider).toHaveAttribute('aria-valuenow', '31');
  await page.getByRole('button', { name: 'Restart terminal', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'PowerShell 1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close PowerShell 1', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'PowerShell 1', exact: true })).toHaveCount(0);
  // A direct session lets us assert the exact OS process is gone after close.
  const session = await page.evaluate(async () => {
    const state = await window.milo.invoke('workspace.state', undefined);
    if (!state.ok) throw new Error(state.error);
    const started = await window.milo.invoke('terminal.start', {
      workspaceId: state.value.activeId!,
      cwd: '',
      cols: 90,
      rows: 25,
    });
    if (!started.ok) throw new Error(started.error);
    return started.value;
  });
  expect(session.pid).toBeGreaterThan(0);
  await page.evaluate(
    (id) =>
      window.milo.invoke('terminal.input', {
        id,
        data: 'node -e "console.log(\'MILO_CHILD_PID=\' + process.pid); setInterval(()=>{},1000)"\r',
      }),
    session.id,
  );
  let childPid = 0;
  await expect
    .poll(async () => {
      const output = await page.evaluate(
        (id) => window.milo.invoke('terminal.read', { id, cursor: 0 }),
        session.id,
      );
      if (output.ok) childPid = Number(output.value.data.match(/MILO_CHILD_PID=(\d+)/)?.[1] || 0);
      return childPid;
    })
    .toBeGreaterThan(0);
  expect(
    await page.evaluate((id) => window.milo.invoke('terminal.close', { id }), session.id),
  ).toMatchObject({ ok: true });
  await expect
    .poll(() =>
      app.evaluate((_electron, pid) => {
        try {
          process.kill(pid, 0);
          return true;
        } catch {
          return false;
        }
      }, session.pid),
    )
    .toBe(false);
  await expect
    .poll(() =>
      app.evaluate((_electron, pid) => {
        try {
          process.kill(pid, 0);
          return true;
        } catch {
          return false;
        }
      }, childPid),
    )
    .toBe(false);
  const rejected = await page.evaluate(async () => {
    const state = await window.milo.invoke('workspace.state', undefined);
    if (!state.ok) throw new Error(state.error);
    return window.milo.invoke('workspace.read', {
      workspaceId: state.value.activeId!,
      path: '../outside',
    });
  });
  expect(rejected).toMatchObject({ ok: false });
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: path.join(evidence, 'workspace.png'), animations: 'disabled' });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await useLook(page);
  await page.keyboard.press('Control+Shift+W');
  await page.screenshot({
    path: path.join(evidence, 'workspace-light.png'),
    animations: 'disabled',
  });
  expect(errors).toEqual([]);
  const shutdown = await page.evaluate(async () => {
    const state = await window.milo.invoke('workspace.state', undefined);
    if (!state.ok) throw new Error(state.error);
    const started = await window.milo.invoke('terminal.start', {
      workspaceId: state.value.activeId!,
      cwd: 'src',
      cols: 80,
      rows: 24,
    });
    if (!started.ok) throw new Error(started.error);
    return started.value;
  });
  return { shutdownPid: shutdown.pid };
}
