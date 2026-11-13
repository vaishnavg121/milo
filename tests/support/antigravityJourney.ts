import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
export async function antigravityJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  out: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo070-runtime-'));
  await mkdir(out, { recursive: true });
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await expect(page.getByLabel('Draft message')).toBeVisible();
    const missingInstallation = async () =>
      app.evaluate(({ ipcMain }) => {
        const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
        ipcMain.removeHandler('milo:invoke');
        ipcMain.handle('milo:invoke', (e, op, input) =>
          op === 'antigravity.detect'
            ? {
                ok: true,
                value: {
                  installed: false,
                  path: null,
                  version: '',
                  compatible: false,
                  apiKeyPresent: false,
                  consumerSignInEnabled: false,
                  error: 'Synthetic missing-CLI fixture',
                  checks: [],
                },
              }
            : original(e, op, input),
        );
      });
    await missingInstallation();
    await page.getByLabel('Draft message').fill('Preserve this draft while switching runtimes.');
    const getChatId = () =>
      page.evaluate(async () => {
        const r = await window.milo.invoke('chat.create', { draft: true });
        if (!r.ok) throw Error(r.error);
        return r.value.id;
      });
    const chatId = await getChatId();
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await page.getByRole('button', { name: 'Change runtime', exact: true }).click();
    await page.getByRole('button', { name: 'Google Antigravity', exact: false }).click();
    await expect(page.getByText('Not installed', { exact: true })).toBeVisible();
    const before = await page.evaluate(
      async (chatId) => window.milo.invoke('runtime.get', { chatId }),
      chatId,
    );
    expect(before).toEqual({ ok: true, value: 'opencode' });
    await page.screenshot({ path: `${out}/setup-preview.png`, caret: 'hide' });
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: 'Choose OpenCode model', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await page.getByRole('button', { name: 'Change runtime', exact: true }).click();
    await page.getByRole('button', { name: 'Google Antigravity', exact: false }).click();
    await page.getByRole('button', { name: 'Use Antigravity', exact: true }).click();
    await expect(page.getByLabel('Antigravity draft message')).toHaveValue(
      'Preserve this draft while switching runtimes.',
    );
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Choose Antigravity model', exact: true }).click();
    await expect(page.getByText('Not installed', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Official setup guide', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Choose CLI executable…', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Gemini API-key access only. Consumer Google sign-in is disabled in Milo.', {
        exact: true,
      }),
    ).toBeVisible();
    await page.screenshot({ path: `${out}/antigravity-not-installed.png`, caret: 'hide' });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Context usage', exact: true }).click();
    await expect(page.getByText('Context unavailable', { exact: true }).first()).toBeVisible();
    await page.keyboard.press('Escape');
    const empty = await page.evaluate(
      async (chatId) => window.milo.invoke('chat.get', { id: chatId }),
      chatId,
    );
    expect(empty.ok && empty.value.messages.length).toBe(0);
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.getByLabel('Antigravity draft message')).toHaveValue(
      'Preserve this draft while switching runtimes.',
    );
    await page.getByRole('button', { name: 'Choose Antigravity model', exact: true }).click();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'OpenCode Not connected', exact: true }).click();
    await expect(page.getByLabel('Draft message')).toHaveValue(
      'Preserve this draft while switching runtimes.',
    );
    await expect(
      page.getByRole('button', { name: 'Choose OpenCode model', exact: true }),
    ).toBeVisible();
    await writeFile(
      `${out}/facts.json`,
      JSON.stringify(
        {
          source: 'synthetic missing-CLI native-IPC fixture; not an installed-runtime test',
          cancelledPreviewPreservesRuntime: true,
          runtimeSwitch: true,
          noFabricatedModels: true,
          unknownUsage: true,
          sendDisabled: true,
          draftAndRuntimeSurviveRestart: true,
          switchBackToOpenCode: true,
          externalInference: 0,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
}
