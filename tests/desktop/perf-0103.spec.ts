// v0.10.3 measurements (development build, STUB CLIs, this computer): startup, picker, conversation
// loading after restart, Performance and Project intelligence panels, memory. Written to
// artifacts/v0.10.3-verification/performance.json. Measurements only; loose bounds.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openPage } from '../support/ui';
import { pickAgent } from '../support/choices';

const out = 'artifacts/v0.10.3-verification';

test('measurements: startup, picker, conversation reload, new panels, memory', async () => {
  test.setTimeout(300000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-perf-desktop-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'package.json'), JSON.stringify({ scripts: { test: 'vitest' } }));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const results: Record<string, number | string> = { conditions: 'development build, Windows, stub Codex, disposable profile; single run, wall-clock ms' };
  const time = async (name: string, work: () => Promise<unknown>) => {
    const start = Date.now();
    await work();
    results[name] = Date.now() - start;
  };
  let app = await electron.launch({ args: ['.'], env });
  let page = await app.firstWindow();
  try {
    let start = Date.now();
    await page.getByRole('button', { name: 'Settings', exact: true }).waitFor();
    results.startupToInteractiveFirstRun = Date.now() - start;
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await time('pickerOpen', async () => {
      await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
      await picker.waitFor();
    });
    await pickAgent(picker, 'Codex');
    const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
    const option = picker.getByRole('option', { name: /Stub Model/ }).first();
    // Choosing a runtime may close the picker (with an exit animation): reopen it once it has settled.
    for (let i = 0; i < 60 && !(await option.isVisible().catch(() => false)); i++) {
      if (!(await picker.isVisible().catch(() => false)) && (await chip.isVisible().catch(() => false))) await chip.click();
      await page.waitForTimeout(500);
    }
    await option.click({ timeout: 60000 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    for (let i = 0; i < 5; i++) {
      await page.getByLabel('Codex draft message').fill(`rich reply please ${i}`);
      const send = page.getByRole('button', { name: 'Send', exact: true });
      await expect(send).toBeEnabled({ timeout: 60000 }).catch(async (e) => {
        await page.screenshot({ path: `${out}/failure-perf-send.png` });
        throw e;
      });
      await send.click();
      // The reply has finished when its table is rendered.
      await expect(page.locator('.history-scroll .markdown table')).toHaveCount(i + 1, { timeout: 60000 });
    }
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Settings sections' });
    await time('performancePanel', async () => {
      await nav.getByRole('button', { name: 'AI & Agents', exact: true }).click();
      await openPage(page, 'Performance');
      await page.locator('#performance-management').getByRole('table').waitFor();
    });
    await nav.getByRole('button', { name: 'Workspace', exact: true }).click();
    await openPage(page, 'Project intelligence');
    await time('projectProfileBuild', async () => {
      await page.locator('#project-intelligence').getByRole('button', { name: 'Build profile', exact: true }).click();
      await page.locator('#project-intelligence').getByLabel('Project facts').waitFor();
    });
    const metrics = await app.evaluate(({ app }) => app.getAppMetrics().reduce((n, p) => n + p.memory.workingSetSize, 0));
    results.memoryWorkingSetKBAllProcesses = metrics;
    await app.close();

    // Restart: startup with existing data, and reopening the conversation (5 rich replies).
    app = await electron.launch({ args: ['.'], env });
    page = await app.firstWindow();
    start = Date.now();
    await page.getByRole('button', { name: 'Settings', exact: true }).waitFor();
    results.startupToInteractiveWithData = Date.now() - start;
    await time('conversationReload', async () => {
      // The last conversation may already be restored at startup; otherwise open it from the sidebar.
      const table = page.locator('.history-scroll .markdown table').first();
      if (!(await table.isVisible().catch(() => false))) await page.getByRole('button', { name: /rich reply please/i }).first().click();
      await page.locator('.history-scroll .markdown table').first().waitFor({ timeout: 30000 });
    });
    writeFileSync(`${out}/performance.json`, JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results));
    expect(Number(results.pickerOpen)).toBeLessThan(5000);
  } finally {
    await app.close().catch(() => {});
  }
});
