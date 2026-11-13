import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
test('secure native desktop boot', async () => {
  const data = await mkdtemp(path.join(os.tmpdir(), 'milo-boot-'));
  const env: Record<string, string> = Object.fromEntries(
    Object.entries({ ...process.env, MILO_TEST_DATA: data }).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: ['.'], env });
  try {
    const page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'New chat' })).toBeVisible();
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()))
      .toBe(true);
    const security = await app.evaluate(({ BrowserWindow }) => {
      const prefs = (BrowserWindow.getAllWindows()[0].webContents as any).getLastWebPreferences();
      return {
        contextIsolation: prefs.contextIsolation,
        sandbox: prefs.sandbox,
        nodeIntegration: prefs.nodeIntegration,
      };
    });
    expect(security).toEqual({ contextIsolation: true, sandbox: true, nodeIntegration: false });
    expect(await page.evaluate(() => typeof (window as any).require)).toBe('undefined');
    expect(await page.evaluate(() => window.milo.invoke('search', { query: '' }))).toEqual({
      ok: true,
      value: [],
    });
    const second = spawn(createRequire(import.meta.url)('electron'), ['.'], {
      env,
      stdio: 'ignore',
    });
    const [code] = await once(second, 'exit');
    expect(code).toBe(0);
    expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setBounds({ width: 900, height: 640 }),
    );
    await mkdir('evidence/local/071-complete/regression', { recursive: true });
    await page.screenshot({
      path: 'evidence/local/071-complete/regression/compact.png',
      animations: 'disabled',
    });
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});
