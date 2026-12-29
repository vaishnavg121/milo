import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { stubOpenCode } from '../support/openCodeStub';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openCliModelPicker, openPicker, pickAgent, toProviders } from '../support/choices';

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
    await stubOpenCode(app, project, { installed: true, phase: 'ready' });
    await app.evaluate(() => {
      (globalThis as any).oc.free = [['nvidia', 'free-one', null]];
      (globalThis as any).oc.refresh();
    });
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    return { app, page };
  };
  let { app, page } = await setup();
  try {
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    // Each provider says in one line how it stands, from what its own program reports.
    await expect(picker.getByRole('button', { name: 'Codex', exact: true })).toContainText('ChatGPT Plus', { timeout: 20000 });
    await picker.getByRole('button', { name: 'Other providers' }).click();
    await expect(picker.getByRole('button', { name: 'Antigravity', exact: true })).toContainText('Coding not available yet');
    await pickAgent(picker, 'Codex');
    const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });

    // A conversation with an answer moves to another agent only after a look at what goes along.
    await page.getByLabel('Codex draft message').fill('Say hello.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 20000 });
    await openPicker(chip);
    await pickAgent(picker, 'OpenCode', true);
    await picker.getByRole('button', { name: 'Continue', exact: true }).click();
    const opencode = page.getByRole('button', { name: 'Choose OpenCode model', exact: true });
    await expect(opencode).toHaveAttribute('data-model', 'free-one', { timeout: 20000 });
    await expect(picker).toBeHidden();
  } finally {
    await app.close();
  }

  // After a restart the evidence is still there: no new sign-in is asked for.
  ({ app, page } = await setup());
  try {
    await page.getByRole('button', { name: /Say hello/ }).first().click();
    // The conversation is with OpenCode now: back to Codex.
    const picker = await openPicker(page.getByRole('button', { name: 'Choose OpenCode model', exact: true }));
    await pickAgent(picker, 'Codex', true);
    await picker.getByRole('button', { name: 'Continue', exact: true }).click();
    await openCliModelPicker(page.getByRole('button', { name: 'Choose Codex model', exact: true }));
    await expect(picker.getByRole('option', { name: 'Stub Model' })).toHaveAttribute('aria-selected', 'true', { timeout: 30000 });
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
    await openPicker(chip);
    await toProviders(picker);
    await picker.getByRole('button', { name: /^(Get more|Connect) free models$/ }).click();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    // It opens with the window for all keys, which is closed first.
    const all = page.getByRole('dialog', { name: 'Connect all free services' });
    await expect(all).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(all).toHaveCount(0);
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
