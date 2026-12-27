import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openCliModelPicker, pickAgent } from '../support/choices';

const out = 'evidence/local/0100/picker-readiness';

test('picker readiness: per-model dots from the account registry, ready vs answered, after restart (STUB CLIs)', async () => {
  test.setTimeout(300000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-ready-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const setup = async () => {
    const app = await electron.launch({ args: ['.'], env });
    const page = await app.firstWindow();
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    return { app, page };
  };
  let { app, page } = await setup();
  try {
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    const codexTab = picker.getByRole('button', { name: 'Codex', exact: true });
    // The runtime row carries the same indicator, computed from the account registry.
    await expect(codexTab.locator('.ready-dot')).toHaveAttribute('data-level', /ready|connecting|pending/, { timeout: 20000 });
    await expect(picker.getByRole('button', { name: 'Antigravity', exact: true }).locator('.ready-dot')).toHaveAttribute('data-level', 'restricted');
    await pickAgent(picker, 'Codex');
    const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
    await openCliModelPicker(chip);
    const option = picker.getByRole('option', { name: /Stub Model/ }).first();
    await expect(option).toBeVisible({ timeout: 20000 });
    await expect(codexTab.locator('.ready-dot')).toHaveAttribute('data-level', 'ready');
    // Listed by Codex but never used here: "ready", not "verified".
    await expect(option.locator('.ready-dot')).toHaveAttribute('data-level', 'ready');
    await expect(option.locator('.ready-dot')).toHaveAttribute('title', /Answered in Milo: not yet/);
    await page.screenshot({ path: `${out}/before-answer.png` });
    await option.click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    // One real (stub) answer with that model turns it into "verified".
    await page.getByLabel('Codex draft message').fill('Say hello.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 20000 });
    await chip.click();
    await expect(picker.getByRole('option', { name: /Stub Model/ }).first().locator('.ready-dot')).toHaveAttribute('data-level', 'verified', { timeout: 20000 });
    await page.screenshot({ path: `${out}/after-answer.png` });

    // OpenCode providers connect from the picker (OpenCode's own sign-in window; Milo never sees keys).
    await pickAgent(picker, 'OpenCode', true);
    await picker.getByRole('button', { name: 'Continue', exact: true }).click();
    await openCliModelPicker(page.getByRole('button', { name: 'Choose OpenCode model', exact: true }));
    const footer = picker.getByRole('button', { name: 'Connect a provider', exact: true });
    if (await footer.isVisible().catch(() => false)) {
      await footer.click();
      await expect(picker.getByRole('list', { name: 'Providers' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Connect a provider' })).toBeVisible();
    }
    await page.keyboard.press('Escape');
  } finally {
    await app.close();
  }

  // After a restart the evidence is still there: no new sign-in is asked for.
  ({ app, page } = await setup());
  try {
    await page.getByRole('button', { name: /Say hello/ }).first().click();
    // The conversation is with OpenCode now: back to Codex.
    const picker = await openCliModelPicker(page.getByRole('button', { name: 'Choose OpenCode model', exact: true }));
    await pickAgent(picker, 'Codex', true);
    await picker.getByRole('button', { name: 'Continue', exact: true }).click();
    await openCliModelPicker(page.getByRole('button', { name: 'Choose Codex model', exact: true }));
    await expect(picker.getByRole('option', { name: /Stub Model/ }).first().locator('.ready-dot')).toHaveAttribute('data-level', 'verified', { timeout: 30000 });
    await expect(picker).not.toContainText('Connect Codex');
  } finally {
    await app.close();
  }
});

test('picker → Settings → back: the conversation, its draft and the picker come back (STUB CLIs)', async () => {
  test.setTimeout(180000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-return-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await pickAgent(picker, 'Codex');
    const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
    await page.keyboard.press('Escape');
    const draft = page.getByLabel('Codex draft message');
    await draft.fill('Keep this draft while I check something.');
    await chip.click();
    await picker.getByRole('list', { name: 'Runtimes that need attention' }).getByRole('button', { name: 'Learn why' }).first().click();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    const back = page.getByRole('button', { name: 'Back to conversation', exact: true });
    await expect(back).toBeVisible();
    await back.click();
    await expect(page.getByRole('dialog', { name: 'Choose model' })).toBeVisible({ timeout: 10000 });
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Codex draft message')).toHaveValue('Keep this draft while I check something.');
  } finally {
    await app.close();
  }
});
