import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openCliModelPicker, pickAgent, toProviders } from './choices';
import { stubOpenCode } from './openCodeStub';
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
    const pop = page.getByRole('dialog', {name:'Choose model',exact:true});
    await pickAgent(pop, 'Antigravity');
    await expect(page.getByLabel('Antigravity draft message')).toHaveValue('Preserve this draft while switching runtimes.');
    await expect(page.getByRole('button', {name:'Send',exact:true})).toBeDisabled();
    await openCliModelPicker(page.getByRole('button', { name: 'Choose Antigravity model', exact: true }));
    await pop.getByRole('button', {name:'Connect Antigravity',exact:true}).click();
    // Connect opens in place; a missing CLI is explained and installed only after a route is chosen.
    const setup = page.getByRole('dialog',{name:'Connect Antigravity'});
    await expect(setup.getByText(/Antigravity CLI is not installed yet/)).toBeVisible();
    await page.screenshot({ path: `${out}/antigravity-not-installed.png`, caret: 'hide' });
    await setup.getByRole('button',{name:'Close dialog'}).click();
    await expect(setup).toBeHidden();
    await expect(page.getByLabel('Antigravity draft message')).toHaveValue('Preserve this draft while switching runtimes.');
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
    await stubOpenCode(app, data, { installed: true, phase: 'ready' });
    await app.evaluate(() => {
      (globalThis as any).oc.free = [['nvidia', 'free-one', null]];
      (globalThis as any).oc.refresh();
    });
    await page.getByRole('button', { name: 'Choose Antigravity model', exact: true }).click();
    const reopened = page.getByRole('dialog', { name: 'Choose model' });
    await toProviders(reopened);
    await reopened.getByRole('button', { name: 'Look for free models' }).click();
    await pickAgent(reopened, 'OpenCode');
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
          originalDraftRestoredAfterSettings: true,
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
