import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openCliModelPicker } from '../support/choices';

const out = 'evidence/local/082/composer';

/** Composer box, history scroll and status for the CLI panel. */
const measure = (page: Page) =>
  page.evaluate(() => {
    const form = document.querySelector('.cli-runtime-panel .agent-configuration')!.getBoundingClientRect();
    const history = document.querySelector('.cli-runtime-panel .history-scroll') as HTMLElement;
    const chip = document.querySelector('.cli-runtime-panel .model-chip') as HTMLElement;
    return {
      top: form.top, left: form.left, width: form.width, height: form.height,
      atBottom: Math.abs(history.scrollHeight - history.clientHeight - history.scrollTop) < 4,
      chipTruncates: chip.scrollWidth > chip.clientWidth || (chip.querySelector('.model-choice-label') as HTMLElement).scrollWidth > (chip.querySelector('.model-choice-label') as HTMLElement).clientWidth,
      chipTitle: chip.title,
      action: (document.querySelector('.cli-runtime-panel .composer-action') as HTMLElement).getBoundingClientRect().toJSON(),
    };
  });

async function launch(root: string) {
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  const env = {
    ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]),
    MILO_VERIFY_CLI_EXECUTION: '1',
    // Test timing: quiet notice after 3 s, Stop confirmation window 2.5 s.
    MILO_TEST_TURN_TIMING: '3000,2500',
  };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
  }, project);
  await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
  await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
  await page.getByRole('dialog', { name: 'Choose model', exact: true }).getByRole('button', { name: 'Codex', exact: true }).click();
  const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
  const picker = await openCliModelPicker(chip);
  await picker.getByLabel('Codex account').getByRole('button', { name: 'Manage', exact: true }).click();
  await page.getByRole('dialog', { name: 'Connect Codex' }).getByRole('button', { name: 'Use this sign-in', exact: true }).click();
  await openCliModelPicker(chip);
  await picker.getByRole('option', { name: /Stub Model/ }).click();
  await page.keyboard.press('Escape');
  return { app, page };
}

const zoom = (app: ElectronApplication, z: number) =>
  app.evaluate(({ BrowserWindow }, factor) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(factor), z);

test('composer keeps its exact box from typing through done, at 100% and 200% zoom (STUB CLI)', async () => {
  test.setTimeout(300000);
  await mkdir(out, { recursive: true });
  const { app, page } = await launch(await mkdtemp(path.join(tmpdir(), 'milo-composer-')));
  const samples: Record<string, unknown>[] = [];
  try {
    for (const z of [1, 2]) {
      await zoom(app, z);
      await page.waitForTimeout(400);
      const draft = page.getByLabel('Codex draft message');
      await draft.fill('Write a slow answer.');
      const base = await measure(page);
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      const stages: [string, Awaited<ReturnType<typeof measure>>][] = [['typed', base], ['just-sent', await measure(page)]];
      for (let i = 0; i < 6; i++) {
        await page.waitForTimeout(500);
        stages.push([`streaming-${i}`, await measure(page)]);
      }
      if (z === 1) await page.screenshot({ path: `${out}/streaming-100.png` });
      await page.getByRole('button', { name: 'Stop', exact: true }).click();
      stages.push(['stopping', await measure(page)]);
      await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 30000 });
      await page.waitForTimeout(500);
      stages.push(['done', await measure(page)]);
      for (const [stage, m] of stages) {
        samples.push({ zoom: z, stage, ...m });
        // Within 1 px of the typed state: position and size of the composer and its action button.
        for (const k of ['top', 'left', 'width', 'height'] as const) expect(Math.abs(m[k] - base[k]), `${stage} ${k} at ${z * 100}%`).toBeLessThanOrEqual(1);
        expect(Math.abs(m.action.width - base.action.width), `${stage} Send/Stop width`).toBeLessThanOrEqual(1);
        expect(Math.abs(m.action.left - base.action.left), `${stage} Send/Stop position`).toBeLessThanOrEqual(1);
        if (stage.startsWith('streaming')) expect(m.atBottom, `${stage}: newest output stays in view`).toBe(true);
      }
      expect(base.chipTitle).toContain('Codex · Stub Model');
    }
  } finally {
    await writeFile(`${out}/geometry.json`, JSON.stringify(samples, null, 1));
    await zoom(app, 1);
    await app.close();
  }
});

test('turn indicator: crash, quiet notice with Stop and Retry, unconfirmed stop, Jump to latest (STUB CLI)', async () => {
  test.setTimeout(300000);
  await mkdir(out, { recursive: true });
  const { app, page } = await launch(await mkdtemp(path.join(tmpdir(), 'milo-indicator-')));
  const status = page.locator('.cli-runtime-panel .composer-status');
  const draft = page.getByLabel('Codex draft message');
  const send = page.getByRole('button', { name: 'Send', exact: true });
  try {
    // 1. Crash mid-turn: the indicator ends and a classified error is shown and saved.
    await draft.fill('Please crash now.');
    await send.click();
    await expect(page.getByRole('alert').filter({ hasText: 'Codex stopped unexpectedly' })).toBeVisible({ timeout: 20000 });
    await expect(send).toBeVisible();
    await expect(page.locator('.cli-live')).toHaveCount(0);
    // The existing recovery dialog opens for connection issues; keep the current session.
    const recovery = page.getByRole('dialog', { name: 'Codex stopped unexpectedly' });
    await expect(recovery).toBeVisible();
    await page.screenshot({ path: `${out}/crash.png` });
    await recovery.getByRole('button', { name: 'Keep current session' }).click();
    await expect(page.locator('.cli-runtime-panel .history-scroll')).toContainText('Codex stopped unexpectedly');

    // 2. Silence: the quiet notice appears with Stop and Retry; Stop is not confirmed, so Milo ends it honestly.
    await draft.fill('Stay silent please.');
    await send.click();
    await expect(status).toContainText('Codex is working', { timeout: 10000 });
    await expect(status).toContainText('No response from Codex yet', { timeout: 15000 });
    await expect(status.getByRole('button', { name: 'Retry' })).toBeVisible();
    await page.screenshot({ path: `${out}/quiet.png` });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Stopping…' })).toBeVisible();
    await expect(status).toContainText('did not confirm it stopped', { timeout: 15000 });
    await expect(send).toBeVisible();
    await expect(page.locator('.cli-runtime-panel .history-scroll')).toContainText('Milo ignored any later output');
    await page.screenshot({ path: `${out}/unconfirmed-stop.png` });

    // 3. Retry: stops the quiet turn and sends the same prompt again.
    await draft.fill('Stay silent again.');
    await send.click();
    await expect(status).toContainText('No response from Codex yet', { timeout: 15000 });
    await status.getByRole('button', { name: 'Retry' }).click();
    await expect(page.locator('.cli-runtime-panel .history-scroll .message').filter({ hasText: 'Stay silent again.' })).toHaveCount(2, { timeout: 20000 });

    // Let the retried turn end.
    await expect(status).toContainText('No response from Codex yet', { timeout: 15000 });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(send).toBeVisible({ timeout: 15000 });

    // 4. Jump to latest: scrolling up while output streams keeps the user's place.
    await draft.fill('Write a slow answer.');
    await send.click();
    await page.waitForTimeout(1200);
    await page.locator('.cli-runtime-panel .history-scroll').evaluate((el) => el.scrollTo({ top: 0 }));
    const jump = page.getByRole('button', { name: /Jump to latest/ });
    await expect(jump).toBeVisible();
    const top = await page.locator('.cli-runtime-panel .history-scroll').evaluate((el) => el.scrollTop);
    await page.waitForTimeout(800);
    expect(await page.locator('.cli-runtime-panel .history-scroll').evaluate((el) => el.scrollTop)).toBe(top);
    await page.screenshot({ path: `${out}/jump-latest.png` });
    await jump.click();
    await expect(jump).toBeHidden();
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(send).toBeVisible({ timeout: 15000 });
  } finally {
    await app.close();
  }
});
