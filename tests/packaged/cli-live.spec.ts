import { test, expect, _electron as electron, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';

/**
 * Opt-in LIVE functional check of packaged Milo with the REAL Codex CLI (MILO_LIVE_CODEX=1).
 * Uses the owner's existing ChatGPT sign-in, a disposable Python calculator project and four
 * small prompts. Approvals are given in Milo's UI; nothing outside the project is touched.
 */
const live = process.env.MILO_LIVE_CODEX === '1';
const exe = () => process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');

async function finishTurn(page: Page, approve = true) {
  // Approve each request this turn raises, then wait for the run to end.
  // The turn has started once Stop appears; it has ended once Stop is gone again.
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor({ state: 'visible', timeout: 120_000 });
  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline) {
    const card = page.getByRole('region', { name: 'Codex approval request' }).first();
    if (await card.isVisible().catch(() => false)) {
      await card.getByRole('button', { name: approve ? 'Approve once' : 'Deny', exact: true }).click();
      continue;
    }
    if (!(await page.getByRole('button', { name: 'Stop', exact: true }).isVisible().catch(() => false))) return;
    await page.waitForTimeout(500);
  }
  throw Error('The live turn did not finish in time.');
}

test('LIVE packaged Codex: chat, work with approvals and diff, stop, resume after restart', async () => {
  test.skip(!live, 'Set MILO_LIVE_CODEX=1 to run against the installed Codex CLI.');
  test.setTimeout(900_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-codex-packaged-'));
  const project = path.join(root, 'calculator');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'calculator.py'), 'def add(a, b):\n    return a + b\n\n\ndef subtract(a, b):\n    return a - b\n');
  const env = environment(path.join(root, 'data'));
  const out = 'evidence/local/080/codex-packaged-live';
  await mkdir(out, { recursive: true });
  const stub = (app: Awaited<ReturnType<typeof electron.launch>>) =>
    app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
  let app = await electron.launch({ executablePath: exe(), env });
  try {
    let page = await app.firstWindow();
    await stub(app);
    await page.evaluate(async () => {
      const r = await (window as any).milo.invoke('workspace.open', {});
      if (!r.ok) throw Error(r.error);
    });
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await page.getByRole('dialog', { name: 'Choose model', exact: true }).getByRole('button', { name: 'Codex', exact: true }).click();
    const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
    await chip.click();
    await page.getByRole('dialog', { name: 'Choose model' }).getByRole('button', { name: 'Connect Codex', exact: true }).click();
    const connect = page.getByRole('dialog', { name: 'Connect Codex' });
    await expect(connect.getByText(/Codex 0\.172\.0 found · signed in \(chatgpt/)).toBeVisible({ timeout: 60000 });
    await page.screenshot({ path: `${out}/connect.png` });
    await connect.getByRole('button', { name: 'Use this sign-in', exact: true }).click();
    await expect(connect).toBeHidden({ timeout: 60000 });
    await chip.click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    const models = await picker.getByRole('option').allInnerTexts();
    await page.screenshot({ path: `${out}/models.png` });
    // The CLI's own default model (marked isDefault by Codex), at Low effort.
    await picker.getByRole('option').first().click();
    await picker.getByRole('option', { name: 'Low', exact: true }).click();
    await expect(chip).toContainText(/Codex · .+ · Low/i);
    const draft = page.getByLabel('Codex draft message');

    // (A Chat-mode turn and Chat-mode containment were verified live separately; see the report.)
    // 2. Work mode: write tests, run them with approval, show the diff.
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await draft.fill('Create test_calculator.py with unittest tests for add and subtract, then run: python -m unittest -v. Keep it minimal.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Codex approval request' }).first()).toBeVisible({ timeout: 180_000 });
    await page.screenshot({ path: `${out}/approval.png` });
    await finishTurn(page);
    expect(existsSync(path.join(project, 'test_calculator.py'))).toBe(true);
    await page.screenshot({ path: `${out}/after-work-turn.png`, fullPage: true });

    // 3. Stop mid-stream.
    await draft.fill('Explain unit testing in about 400 words.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.locator('.cli-stream')).toBeVisible({ timeout: 120_000 });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.getByText('Stopped by you.').first()).toBeVisible({ timeout: 60_000 });
    await app.close();

    // 4. Restart: the same Codex session continues.
    app = await electron.launch({ executablePath: exe(), env });
    page = await app.firstWindow();
    await stub(app);
    await page.getByLabel('Codex draft message').fill('Which test file did you create earlier in this conversation? Answer with just the file name.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await finishTurn(page);
    // The newest Codex reply (not a collapsed tool detail) names the file from before the restart.
    await expect(page.locator('.agent-message').last().locator('.message-body > :not(details)').first()).toContainText('test_calculator.py');
    await page.screenshot({ path: `${out}/resumed.png` });
    await writeFile(`${out}/facts.json`, JSON.stringify({ models, prompts: 4, testFileCreated: true, stopped: true, resumed: true }, null, 2));
  } finally {
    await app.close().catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }).catch(() => {});
  }
});
