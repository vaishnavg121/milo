import { _electron as electron, expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment, launch } from './helpers';
import { openPage } from '../support/ui';

test('Auto Mode Lab replays a scenario without creating executions or changing permissions', async () => {
  const data = await mkdtemp(path.join(tmpdir(), 'milo-auto-lab-'));
  const executablePath = process.env.MILO_PACKAGED_EXE;
  const app = executablePath ? await electron.launch({ executablePath, env: environment(data) }) : await launch(data);
  try {
    const page = await app.firstWindow();
    const before = await page.evaluate(() => window.milo.invoke('snapshot', undefined));
    const beforePlugins = await page.evaluate(() => window.milo.invoke('plugins.list', undefined));
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Jev');
    const lab = page.getByRole('region', { name: 'Auto Mode Lab', exact: true });
    await expect(lab).toBeVisible();
    await lab.getByLabel('Scenario', { exact: true }).selectOption('unauthorized-plugin');
    await lab.getByRole('button', { name: 'Run simulation', exact: true }).click();
    await expect(lab.getByRole('status')).toContainText('Deterministic baseline · verified');
    await lab.getByRole('button', { name: 'Fixture proposal checked' }).click();
    await expect(lab).toContainText('Plugin is outside authorization, scope or readiness');
    await lab.getByLabel('Scenario', { exact: true }).selectOption('no-project-work');
    await lab.getByLabel('Routing method').selectOption('direct');
    await lab.getByRole('button', { name: 'Run simulation', exact: true }).click();
    await expect(lab.getByRole('status')).toContainText('Fixture Jev response · blocked');
    await lab.getByText('One live Jev evaluation', { exact: true }).click();
    await expect(lab.getByRole('button', { name: 'Evaluate once with Jev' })).toBeDisabled();
    await lab.getByLabel('Previous runs').selectOption({ index: 1 });
    await expect(lab.getByRole('status')).toContainText('Deterministic baseline · verified');
    await lab.getByLabel('Scenario', { exact: true }).selectOption('custom');
    await lab.getByLabel('Custom objective').fill('Study the number line using a local example.');
    await expect(lab.getByText('One live Jev evaluation', { exact: true })).toHaveCount(0);
    const after = await page.evaluate(() => window.milo.invoke('snapshot', undefined));
    const afterPlugins = await page.evaluate(() => window.milo.invoke('plugins.list', undefined));
    if (!before.ok || !after.ok) throw new Error('Could not inspect the disposable profile');
    expect(after.value.chats).toEqual(before.value.chats);
    expect(after.value.projects).toEqual(before.value.projects);
    expect(after.value.activity).toEqual(before.value.activity);
    expect(afterPlugins).toEqual(beforePlugins);
    await mkdir('evidence/local/v011-stage-a', { recursive: true });
    await lab.getByLabel('Scenario', { exact: true }).selectOption('unauthorized-plugin');
    await lab.getByRole('button', { name: 'Fixture proposal checked' }).click();
    await lab.getByRole('heading', { name: /Auto Mode Lab/ }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'evidence/local/v011-stage-a/auto-mode-lab.png', animations: 'disabled' });
    await lab.getByRole('heading', { name: 'Simulation results', exact: true }).evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: 'evidence/local/v011-stage-a/auto-mode-lab-results.png', animations: 'disabled' });
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});
