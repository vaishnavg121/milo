import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { environment } from '../desktop/helpers';
import { workspaceJourney } from '../support/workspaceJourney';

test('packaged workspace bundles Monaco workers and native ConPTY; real edits, shell, Git and restart work offline', async () => {
  test.setTimeout(120000);
  const directory = await mkdtemp(path.join(tmpdir(), 'milo-packaged-workspace-'));
  const root = path.join(directory, 'source'),
    data = path.join(directory, 'data');
  await mkdir(path.join(root, 'src'), { recursive: true });
  await writeFile(path.join(root, 'src/first.ts'), 'export const answer = 42;\r\n');
  await writeFile(path.join(root, 'src/second.py'), 'print("Local workspace")\n');
  execFileSync('git', ['-C', root, 'init', '-b', 'milo-workspace-test'], { windowsHide: true });
  const executablePath =
    process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');
  const launch = () => electron.launch({ executablePath, env: environment(data) });
  let app = await launch();
  try {
    const page = await app.firstWindow();
    expect(page.url()).toBe('milo://app/index.html');
    const external: string[] = [],
      workers: string[] = [];
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) external.push(r.url());
    });
    page.on('worker', (w) => workers.push(w.url()));
    const { shutdownPid } = await workspaceJourney(app, root, 'evidence/local/071-complete/packaged');
    expect(external).toEqual([]);
    expect(workers.some((url) => url.startsWith('milo://app/') && /worker/.test(url))).toBe(true);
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
    app = await launch();
    const restored = await app.firstWindow();
    // Launch is conversation-first; workspace buffers and layout still restore.
    await restored.getByRole('button', { name: 'Settings', exact: true }).waitFor();
    await restored.keyboard.press('Control+Shift+W');
    await expect(restored.getByRole('tab', { name: 'second.py', exact: true })).toBeVisible();
    await expect(restored.getByRole('button', { name: 'Assistant', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(restored.getByRole('tab', { name: 'PowerShell 1', exact: true })).toHaveCount(0);
    await expect(restored.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(
      await app.evaluate(({ BrowserWindow }) => {
        const p = (BrowserWindow.getAllWindows()[0].webContents as any).getLastWebPreferences();
        return {
          sandbox: p.sandbox,
          nodeIntegration: p.nodeIntegration,
          contextIsolation: p.contextIsolation,
        };
      }),
    ).toEqual({ sandbox: true, nodeIntegration: false, contextIsolation: true });
  } finally {
    await app.close().catch(() => {});
    await rm(directory, { recursive: true, force: true });
  }
});
