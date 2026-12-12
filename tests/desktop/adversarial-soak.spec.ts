import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';

test('repeated picker, Hub and Side Chat transitions preserve a No Project draft', async () => {
  test.setTimeout(180000);
  const output = 'artifacts/adversarial-qa';
  await mkdir(output, { recursive: true });
  const data = await mkdtemp(path.join(tmpdir(), 'milo-adversarial-ui-'));
  const executablePath = process.env.MILO_PACKAGED_EXE;
  const launch = () => electron.launch({ ...(executablePath ? { executablePath } : { args: ['.'] }), env: environment(data) });
  let app = await launch();
  const samples: { cycle: number; workingSetKb: number; processes: number; elapsedMs: number }[] = [];
  const durations: number[] = [];
  const draftText = 'The corrected study requirement remains in the draft.';
  try {
    let page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'New chat', exact: true })).toBeVisible();
    const draft = page.getByLabel('Draft message', { exact: true });
    await draft.fill(draftText);
    for (let cycle = 1; cycle <= 12; cycle++) {
      const start = performance.now();
      const hub = page.getByRole('dialog', { name: 'Workspace Hub' });
      await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
      await expect(hub.getByLabel('Git summary')).toContainText('No project selected');
      await page.keyboard.press('Escape');
      await expect(hub).toBeHidden();

      const switcher = page.getByRole('dialog', { name: 'Choose model' });
      await page.locator('.chat-view').getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
      await expect(switcher).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(switcher).toBeHidden();

      const side = page.getByRole('complementary', { name: 'Side Chat panel' });
      const sideButton = page.getByRole('button', { name: 'Side chat', exact: true });
      await sideButton.click();
      await expect(side.getByRole('heading', { name: 'Build with Milo', exact: true })).toBeVisible();
      if (cycle === 8) await page.screenshot({ path: `${output}/soak-${executablePath ? 'packaged' : 'desktop'}-side-chat.png`, animations: 'disabled' });
      await sideButton.click();
      await expect(side).toBeHidden();
      await expect(draft).toHaveValue(draftText);
      await expect(page.locator('.chat-view .message')).toHaveCount(0);
      durations.push(Math.round(performance.now() - start));
      if ([3, 6, 9, 12].includes(cycle)) {
        const stats = await app.evaluate(({ app }) => {
          const processes = app.getAppMetrics();
          return { workingSetKb: processes.reduce((sum, process) => sum + process.memory.workingSetSize, 0), processes: processes.length };
        });
        samples.push({ cycle, ...stats, elapsedMs: durations.at(-1)! });
      }
    }
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await expect(page.getByLabel('Draft message', { exact: true })).toHaveValue(draftText);
    const identity = await app.evaluate(({ app }) => ({ version: app.getVersion(), packaged: app.isPackaged }));
    await writeFile(`${output}/soak-${executablePath ? 'packaged' : 'desktop'}.json`, JSON.stringify({ ...identity, cycles: durations.length, durations, samples, persistence: 'passed', inferenceRequests: 0 }, null, 2));
  } finally {
    await app.close().catch(() => {});
  }
});
