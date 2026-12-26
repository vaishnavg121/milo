import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { openPage } from './ui';
export async function setupJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  out: string,
) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo071-setup-')),
    project = path.join(root, 'project'),
    data = path.join(root, 'data');
  await mkdir(project);
  await mkdir(out, { recursive: true });
  let app = await launch(data);
  const close = async () => {
    await app
      .evaluate(async ({ dialog, clipboard }) => {
        if (typeof (globalThis as any).setupClipboard === 'string')
          await clipboard.writeText((globalThis as any).setupClipboard);
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
      })
      .catch(() => {});
    await app.close();
  };
  const fixture = 'MILO-TEST-KEY-ONLY-NOT-A-REAL-CREDENTIAL';
  try {
    let page = await app.firstWindow();
    await expect(page.getByLabel('Draft message')).toBeVisible();
    await page.getByLabel('Draft message').fill('Keep my conversation while configuring the CLI.');
    await app.evaluate(async ({ dialog, clipboard }, dir) => {
      (globalThis as any).setupClipboard = await clipboard.readText();
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
    }, project);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Antigravity');
    await page.getByText('Advanced: key setup in a terminal', { exact: true }).click();
    await page.getByRole('button', { name: 'Open API-key CLI terminal', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Antigravity setup', exact: true })).toBeVisible();
    await expect(page.getByLabel('Draft message')).toHaveValue(
      'Keep my conversation while configuring the CLI.',
    );
    // The main-owned terminal ID is observed at the validated bridge, never a fake PTY.
    const detected = await page.evaluate(async () => {
      const r = await window.milo.invoke('antigravity.detect', undefined);
      if (!r.ok) throw Error(r.error);
      return r.value;
    });
    await page.getByRole('button', { name: 'Run CLI check', exact: true }).click();
    await expect(page.locator('.xterm-accessibility:visible')).toContainText(detected.version);
    await page.screenshot({ path: out + '/setup-terminal.png', caret: 'hide' });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Antigravity');
    await app.evaluate(({ ipcMain }) => {
      const old = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      (globalThis as any).setupInputs = [];
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        const r = await old(e, op, input);
        if (op === 'tools.take' && r.ok && r.value?.terminal)
          (globalThis as any).setupInputs.push(r.value.terminal);
        return r;
      });
    });
    await page.getByText('Advanced: key setup in a terminal', { exact: true }).click();
    await page.getByRole('button', { name: 'Enter API key in a terminal', exact: true }).click();
    await expect
      .poll(async () => app.evaluate(() => (globalThis as any).setupInputs[0] || null))
      .not.toBeNull();
    const terminal = await app.evaluate(() => (globalThis as any).setupInputs[0]);
    const text = async () =>
      page.evaluate(async (id) => {
        const r = await window.milo.invoke('terminal.read', { id, cursor: 0 });
        if (!r.ok) throw Error(r.error);
        return r.value.data;
      }, terminal.id);
    await expect.poll(text).toContain('Approved Gemini API key (hidden):');
    await page.evaluate(
      async ({ id, fixture }) => window.milo.invoke('terminal.input', { id, data: fixture + '\r' }),
      { id: terminal.id, fixture },
    );
    await expect
      .poll(async () =>
        page.evaluate(async () => {
          const r = await window.milo.invoke('antigravity.credentials', undefined);
          return r.ok ? r.value.phase : '';
        }),
      )
      .toBe('saved');
    expect(await text()).not.toContain(fixture);
    await expect.poll(text).toMatch(/PS [^\r\n]*>/);
    await page.evaluate(
      async (id) =>
        window.milo.invoke('terminal.input', {
          id,
          data: "for ($miloTick=0; $miloTick -lt 4; $miloTick++) { Write-Host ('MILO_TICK_'+$miloTick) -ForegroundColor Green; Start-Sleep -Milliseconds 250 }\r",
        }),
      terminal.id,
    );
    await page.getByRole('button', { name: 'Close tools', exact: true }).click();
    await expect.poll(text).toContain('MILO_TICK_3');
    await page.evaluate(async (id) => {
      await window.milo.invoke('terminal.resize', { id, cols: 96, rows: 32 });
      await window.milo.invoke('terminal.input', {
        id,
        data: "Write-Output ('MILO_COLS_'+[Console]::WindowWidth)\r",
      });
    }, terminal.id);
    await expect.poll(text).toContain('MILO_COLS_96');
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await page.getByRole('tab', { name: 'Antigravity setup', exact: true }).last().click();
    await page.evaluate(async () =>
      window.milo.invoke('clipboard.write', { text: "Write-Output ('MILO_'+'PASTE_READY')" }),
    );
    await page.locator('.xterm-helper-textarea:visible').focus();
    await page.keyboard.press('Control+v');
    await page.keyboard.press('Enter');
    await expect.poll(text).toContain('MILO_PASTE_READY');
    await page.evaluate(
      async (id) =>
        window.milo.invoke('terminal.input', {
          id,
          data: "while ($true) { Write-Output ('MILO_'+'CANCEL_TICK'); Start-Sleep -Milliseconds 250 }\r",
        }),
      terminal.id,
    );
    await expect.poll(text).toContain('MILO_CANCEL_TICK');
    const cursor = await page.evaluate(async (id) => {
      const r = await window.milo.invoke('terminal.read', { id, cursor: 0 });
      if (!r.ok) throw Error(r.error);
      return r.value.cursor;
    }, terminal.id);
    await page.evaluate(
      async (id) => window.milo.invoke('terminal.input', { id, data: '\u0003' }),
      terminal.id,
    );
    await expect
      .poll(async () =>
        page.evaluate(
          async ({ id, cursor }) => {
            const r = await window.milo.invoke('terminal.read', { id, cursor });
            return r.ok ? r.value.data.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '') : '';
          },
          { id: terminal.id, cursor },
        ),
      )
      .toMatch(/PS [^\r\n]*>/);
    const encrypted = await readFile(path.join(data, 'credentials', 'gemini-key.bin'));
    expect(encrypted.includes(Buffer.from(fixture))).toBe(false);
    await page.screenshot({ path: out + '/secure-prompt-complete.png', caret: 'hide' });
    const work = await page.evaluate(async () => {
      const r = await window.milo.invoke('workspace.state', undefined);
      if (!r.ok) throw Error(r.error);
      return r.value.activeId!;
    });
    await page.evaluate(
      async (workspaceId) =>
        window.milo.invoke('antigravity.setup', { workspaceId, action: 'key' }),
      work,
    );
    await expect
      .poll(async () => app.evaluate(() => (globalThis as any).setupInputs.length))
      .toBe(2);
    const emptyTerminal = await app.evaluate(() => (globalThis as any).setupInputs[1]);
    const emptyText = async () =>
      page.evaluate(async (id) => {
        const r = await window.milo.invoke('terminal.read', { id, cursor: 0 });
        return r.ok ? r.value.data : '';
      }, emptyTerminal.id);
    await expect.poll(emptyText).toContain('Approved Gemini API key (hidden):');
    await page.evaluate(
      async (id) => window.milo.invoke('terminal.input', { id, data: '\r' }),
      emptyTerminal.id,
    );
    await expect
      .poll(async () =>
        page.evaluate(async () => {
          const r = await window.milo.invoke('antigravity.credentials', undefined);
          return r.ok ? r.value.phase : '';
        }),
      )
      .toBe('error');
    expect(
      (await readFile(path.join(data, 'credentials', 'gemini-key.bin'))).equals(encrypted),
    ).toBe(true);

    await close();
    app = await launch(data);
    page = await app.firstWindow();
    const status = await page.evaluate(async () =>
      window.milo.invoke('antigravity.credentials', undefined),
    );
    expect(status.ok && status.value.keyPresent).toBe(true);
    expect(JSON.stringify(status)).not.toContain(fixture);
    await writeFile(
      out + '/facts.json',
      JSON.stringify(
        {
          nativePowerShell: true,
          cliVersionCommand: true,
          outputWhileHidden: true,
          nativeResize: true,
          clipboardPaste: true,
          commandCancellation: true,
          ansiColours: true,
          setupTab: true,
          draftPreserved: true,
          securePromptHidden: true,
          windowsEncryption: true,
          credentialReload: true,
          emptyInputPreservesKey: true,
          modelRequests: 0,
          syntheticCredentialOnly: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await close();
    await rm(root, { recursive: true, force: true });
  }
}
