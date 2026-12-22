import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const packaged = process.env.MILO_PACKAGED_EXE;
const out = process.env.MILO_RELIABILITY_ARTIFACTS === '1'
  ? `artifacts/runtime-reliability-verification/${packaged ? 'packaged' : 'desktop'}-handoff`
  : 'evidence/local/091/handoff-desktop';

test('one conversation: Codex → Claude Code (reviewed handoff) → back to Codex with an update (STUB CLIs)', async () => {
  test.setTimeout(300000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-handoff-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const launch = () => electron.launch(packaged ? { executablePath: packaged, env } : { args: ['.'], env });
  const app = await launch();
  const page = await app.firstWindow();
  const codexLog = () => fakes.codexState().log.join('\n');
  const claudeLog = () => fakes.claudeState().log.join('\n');
  const history = page.locator('.history-scroll');
  try {
    expect(await app.evaluate(({ app }) => app.isPackaged)).toBe(Boolean(packaged));
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await picker.getByRole('button', { name: 'Codex', exact: true }).click();
    const codexChip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
    await codexChip.click();
    await picker.getByRole('option', { name: /Stub Model/ }).click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Work', exact: true }).click();

    // 1. Codex does the first part (edit with approval).
    const send = page.getByRole('button', { name: 'Send', exact: true });
    await page.getByLabel('Codex draft message').fill('Please edit calc.py to add an add function. Do not touch the README.');
    await send.click();
    await page.getByRole('region', { name: 'Codex approval request' }).getByRole('button', { name: 'Approve once', exact: true }).click();
    await expect(history).toContainText('Done with the request.', { timeout: 20000 });

    // 2. Switch to Claude Code in the same conversation: a reviewed handoff.
    await codexChip.click();
    await picker.getByRole('button', { name: 'Claude Code', exact: true }).click();
    const handoff = picker.getByRole('region', { name: 'Continue with Claude Code' });
    await expect(handoff).toContainText('Claude Code starts a new session with context from Codex', { timeout: 20000 });
    await expect(handoff.getByRole('radio', { name: /Maximum context \(suggested\)/ })).toBeChecked();
    await handoff.getByRole('button', { name: 'Review context', exact: true }).click();
    const context = handoff.getByLabel('Context for Claude Code');
    await expect(context).toHaveValue(/Please edit calc\.py to add an add function/);
    await expect(context).toHaveValue(/Do not touch the README\./);
    await page.screenshot({ path: `${out}/handoff-review.png` });
    await handoff.getByRole('button', { name: 'Continue', exact: true }).click();
    const claudeChip = page.getByRole('button', { name: 'Choose Claude Code model', exact: true });
    await expect(claudeChip).toBeVisible({ timeout: 20000 });
    await expect(page.locator('.handoff-event')).toContainText('Switched from Codex to Claude Code');
    await expect(history).toContainText('Please edit calc.py', { timeout: 10000 }); // the whole conversation stays visible

    // Claude Code's own model choice: not Codex's (each runtime keeps its own).
    await expect(claudeChip).not.toContainText('stub-model');
    await page.getByLabel('Claude Code draft message').fill('Please review the change.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 20000 });
    await expect.poll(claudeLog, { timeout: 20000 }).toMatch(/prompt:\[Milo context handoff: you \(Claude Code\)[^\n]*\|message:Please review the change\./);
    await expect(page.locator('.handoff-event')).toContainText('delivered');
    await page.screenshot({ path: `${out}/after-claude.png` });

    // 3. Back to Codex: its own thread resumes, with only what happened since.
    await claudeChip.click();
    await picker.getByRole('button', { name: 'Codex', exact: true }).click();
    const back = picker.getByRole('region', { name: 'Continue with Codex' });
    await expect(back).toContainText('Codex resumes its earlier session in this conversation and gets only what changed since', { timeout: 20000 });
    await expect(back.getByRole('radio', { name: /Incremental \(suggested\)/ })).toBeChecked();
    await back.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(codexChip).toBeVisible({ timeout: 20000 });
    const threadsBefore = (codexLog().match(/thread\/start/g) || []).length;
    await page.getByLabel('Codex draft message').fill('Please summarise where we are.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect.poll(codexLog, { timeout: 20000 }).toMatch(/prompt:\[Milo context update for Codex[^\n]*\|message:Please summarise where we are\./);
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 20000 });
    const threadsAfter = (codexLog().match(/thread\/start/g) || []).length;
    expect(threadsAfter).toBe(threadsBefore);
    await expect(page.locator('.handoff-event')).toHaveCount(2);
    await page.screenshot({ path: `${out}/back-to-codex.png` });

    // 4. Restart: the conversation, its runtime and both native sessions come back.
    await app.close();
    const again = await launch();
    const page2: Page = await again.firstWindow();
    try {
      await page2.getByRole('button', { name: /Please edit calc\.py/ }).first().click();
      await expect(page2.getByRole('button', { name: 'Choose Codex model', exact: true })).toBeVisible({ timeout: 20000 });
      await expect(page2.locator('.handoff-event')).toHaveCount(2);
      await expect(page2.locator('.history-scroll')).toContainText('Please review the change.');
    } finally {
      await again.close();
    }
  } finally {
    await app.close().catch(() => {});
  }
});
