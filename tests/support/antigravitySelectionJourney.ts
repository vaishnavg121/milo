import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
export async function antigravitySelectionJourney(launch: (data: string) => Promise<ElectronApplication>, out: string) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo070-acp-picker-'));
  await mkdir(out, { recursive: true });
  const app = await launch(path.join(root, 'data'));
  try {
    await app.evaluate(({ ipcMain, dialog }, root) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      const detection = { installed: true, compatible: true, path: 'synthetic-fixture-only', version: 'fixture', error: '', checks: [] };
      const state: any = { detection, phase: 'disconnected', error: '', protocolVersion: 1, server: 'Synthetic ACP fixture', authMethods: [{ id: 'native-fixture-auth', name: 'Fixture sign-in' }], options: [], sessionId: null, text: '', activity: [], permissions: [], turn: 'idle', executionSupported: false, executionReason: 'Synthetic UI fixture; execution is blocked.', usage: null };
      const options = [
        { id: 'native-model-id', name: 'Model', category: 'model', currentValue: 'fixture/model-a', values: [{ value: 'fixture/model-a', name: 'Synthetic Model A' }, { value: 'fixture/model-b', name: 'Synthetic Model B' }] },
        { id: 'native-thinking-id', name: 'Thinking level', category: 'thought_level', currentValue: 'native-extra', values: [{ value: 'native-extra', name: 'Extra native' }, { value: 'native-lower', name: 'Lower native' }] },
      ];
      const calls: any[] = [];
      (globalThis as any).acpPickerFixture = { state, calls };
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        switch(op) {
          case 'antigravity.detect': return { ok: true, value: detection };
          case 'antigravity.state': return { ok: true, value: state };
          case 'antigravity.connect': state.phase = 'setup-required'; return { ok: true, value: state };
          case 'antigravity.authenticate': calls.push({ auth: input.methodId }); state.phase = 'connected'; state.options = options; state.sessionId = 'synthetic-agy-session'; return { ok: true, value: state };
          case 'antigravity.configure': calls.push({ values: input.values }); for(const o of options) if(input.values[o.id]) o.currentValue = input.values[o.id]; return { ok: true, value: state };
          default: return original(e, op, input);
        }
      });
    }, root);
    const page = await app.firstWindow();
    await expect(page.getByLabel('Draft message')).toBeVisible();
    await page.evaluate(async () => { const r = await window.milo.invoke('workspace.open', {}); if(!r.ok) throw Error(r.error); });
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await page.getByRole('button', { name: 'Change runtime', exact: true }).click();
    await page.getByRole('button', { name: 'Google Antigravity', exact: false }).click();
    await page.getByRole('button', { name: 'Use Antigravity', exact: true }).click();
    const chip = page.getByRole('button', { name: 'Choose Antigravity model', exact: true });
    await chip.click();
    const pop = page.getByRole('dialog', { name: 'Antigravity selection', exact: true });
    await pop.getByRole('button', { name: 'Connect Antigravity', exact: true }).click();
    await pop.getByRole('button', { name: 'Fixture sign-in', exact: true }).click();
    await pop.getByRole('button', { name: 'Model Synthetic Model A', exact: true }).click();
    await expect(pop.getByRole('button', { name: 'Back', exact: true })).toHaveCount(1);
    await pop.getByLabel('Search Model', { exact: true }).fill('Model B');
    await page.screenshot({ path: `${out}/synthetic-models.png`, caret: 'hide' });
    await pop.getByRole('button', { name: 'Synthetic Model B', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await expect(chip).toContainText('Synthetic Model A');
    expect(await app.evaluate(() => (globalThis as any).acpPickerFixture.calls.filter((c: any) => c.values).length)).toBe(0);
    await chip.click();
    await pop.getByRole('button', { name: 'Model Synthetic Model A', exact: true }).click();
    await pop.getByRole('button', { name: 'Synthetic Model B', exact: true }).click();
    await pop.getByRole('button', { name: 'Thinking level Extra native', exact: true }).click();
    await pop.getByRole('button', { name: 'Lower native', exact: true }).click();
    await expect(pop.getByText('Build', { exact: true })).toHaveCount(0);
    await pop.getByRole('button', { name: 'Apply selection', exact: true }).click();
    await expect(chip).toContainText('Synthetic Model B · Lower native');
    expect(await app.evaluate(() => (globalThis as any).acpPickerFixture.calls)).toEqual([{ auth: 'native-fixture-auth' }, { values: { 'native-model-id': 'fixture/model-b', 'native-thinking-id': 'native-lower' } }]);
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
    await writeFile(`${out}/facts.json`, JSON.stringify({ source: 'synthetic native-IPC UI fixture, not real Antigravity account or inference', exactOptionIds: true, exactAuthMethod: true, stagedCancellation: true, onePopover: true, executionBlocked: true, externalInference: 0 }, null, 2));
  } finally { await app.close(); await rm(root, { recursive: true, force: true }); }
}
