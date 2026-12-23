import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const out = 'evidence/local/0110/review-loop';

async function setup() {
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-review-'));
  const [alpha, beta] = [path.join(root, 'alpha'), path.join(root, 'beta')];
  await mkdir(alpha);
  await mkdir(beta);
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const start = async (folder: string) => {
    const app = await electron.launch({ args: ['.'], env });
    const page = await app.firstWindow();
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] });
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
    }, folder);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    return { app, page };
  };
  const lastInput = (dir: string) => (existsSync(path.join(dir, 'last-input.txt')) ? readFileSync(path.join(dir, 'last-input.txt'), 'utf8') : '');
  return { root, alpha, beta, start, codexInput: () => lastInput(fakes.codexDir), claudeInput: () => lastInput(fakes.claudeDir), codexLog: () => fakes.codexState().log };
}
async function codexWork(page: Page) {
  await page.getByRole('button', { name: /^Choose (OpenCode|Codex|Claude Code) model$/ }).first().click();
  const picker = page.getByRole('dialog', { name: 'Choose model' });
  await picker.getByRole('button', { name: 'Codex', exact: true }).click();
  const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true }).first();
  const option = picker.getByRole('option', { name: /Stub Model/ }).first();
  for (let i = 0; i < 60 && !(await option.isVisible().catch(() => false)); i++) {
    if (!(await picker.isVisible().catch(() => false)) && (await chip.isVisible().catch(() => false))) await chip.click();
    await page.waitForTimeout(500);
  }
  await option.click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.locator('.chat-view').getByRole('button', { name: 'Work', exact: true }).click();
}

test('one agent writes, another reviews in Side Chat, the review goes to Main Chat and the second agent takes over with everything', async () => {
  test.setTimeout(120_000);
  const s = await setup();
  const { app, page } = await s.start(s.alpha);
  try {
    const main = page.locator('.chat-view');
    const history = main.locator('.history-scroll');
    await codexWork(page);
    await main.getByLabel('Codex draft message').fill('Please edit calc.py to add an add function, then run tests. Never use eval.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    const approve = main.getByRole('region', { name: 'Codex approval request' }).getByRole('button', { name: 'Approve once', exact: true });
    await approve.click();
    await expect.poll(() => existsSync(path.join(s.alpha, 'calc.py'))).toBe(true);
    await approve.click();
    await expect(history).toContainText('Done with the request.', { timeout: 20000 });

    // Claude Code reviews in Side Chat and really gets Codex's work: the request, the diff and the test run.
    await page.getByRole('button', { name: 'Side chat', exact: true }).click();
    const side = page.getByRole('complementary', { name: 'Side Chat panel' }).getByLabel('Side Chat', { exact: true });
    const chip = side.getByRole('button', { name: /^Choose (Codex|Claude Code|Cursor) model$/ });
    await expect(chip).toBeVisible({ timeout: 20000 });
    if ((await chip.getAttribute('aria-label')) !== 'Choose Claude Code model') {
      await chip.click();
      const p = page.getByRole('dialog', { name: 'Choose model' });
      await p.getByRole('button', { name: 'Claude Code', exact: true }).click();
      await expect(side.getByRole('button', { name: 'Choose Claude Code model', exact: true })).toBeVisible({ timeout: 20000 });
      for (let i = 0; i < 3 && (await p.isVisible().catch(() => false)); i++) await page.keyboard.press('Escape');
    }
    await side.getByLabel('Claude Code draft message').fill('Review what Codex just did.');
    await side.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(side).toContainText('Claude stub reply.', { timeout: 30000 });
    const review = s.claudeInput();
    for (const part of ['Never use eval.', 'return a + b', 'python -m unittest', 'Done with the request.']) expect(review).toContain(part);
    await page.screenshot({ path: `${out}/review.png` });

    // The review becomes an attachment of the main draft.
    await side.getByRole('button', { name: 'Send to Main Chat', exact: true }).click();
    await main.getByRole('button', { name: 'Choose Codex model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await picker.getByRole('button', { name: 'Claude Code', exact: true }).click();
    const handoff = picker.getByRole('region', { name: 'Continue with Claude Code' });
    await expect(handoff.getByRole('radio', { name: /Maximum context \(suggested\)/ })).toBeChecked({ timeout: 20000 });
    await expect(handoff.getByRole('checkbox', { name: /look up the whole conversation/ })).toBeChecked();
    await page.screenshot({ path: `${out}/switch.png` });
    await handoff.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(main.locator('.handoff-event')).toContainText('Switched from Codex to Claude Code', { timeout: 20000 });
    await main.getByLabel('Claude Code draft message').fill('Fix what the review found: edit the file.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await main.getByRole('region', { name: 'Claude Code approval request' }).getByRole('button', { name: 'Approve once', exact: true }).click();
    await expect(history).toContainText('Claude stub reply.', { timeout: 30000 });
    expect(existsSync(path.join(s.alpha, 'notes.md'))).toBe(true);
    const taken = s.claudeInput();
    for (const part of ['Never use eval.', 'return a + b', 'python -m unittest', 'Claude stub reply.', 'Fix what the review found']) expect(taken).toContain(part);
    // The record it may read when it needs more exists and holds the conversation.
    const record = taken.match(/[^\s"'`]*conversation-records[^\s"'`]*for-claude-code\.md/)?.[0];
    expect(record && readFileSync(record, 'utf8')).toContain('Never use eval.');
    await page.screenshot({ path: `${out}/taken-over.png` });
  } finally {
    await app.close().catch(() => {});
  }
});

test('a project folder renamed while Milo is closed is reported as missing, and no other folder is used', async () => {
  test.setTimeout(120_000);
  const s = await setup();
  let { app, page } = await s.start(s.beta);
  try {
    await codexWork(page);
    await page.getByLabel('Codex draft message').fill('Hello from beta.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.locator('.history-scroll')).toContainText('Done with the request.', { timeout: 20000 });
    await app.close();
    await rename(s.beta, path.join(s.root, 'beta2'));
    const turns = s.codexLog().filter((l) => l.startsWith('turn/start')).length;

    // Tools show another project now; the conversation still belongs to beta.
    ({ app, page } = await s.start(s.alpha));
    await page.getByRole('button', { name: /Hello from beta/ }).first().click();
    await expect(page.locator('.history-scroll')).toContainText('Done with the request.', { timeout: 20000 });
    await expect(page.locator('.project-chip.is-missing')).toContainText('beta');
    await page.getByLabel('Codex draft message').fill('Go on.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.locator('.cli-runtime-panel')).toContainText('folder is missing', { timeout: 20000 });
    await expect(page.getByLabel('Codex draft message')).toHaveValue('Go on.');
    expect(s.codexLog().filter((l) => l.startsWith('turn/start')).length).toBe(turns);
    expect(existsSync(s.beta)).toBe(false);
    await page.screenshot({ path: `${out}/missing-folder.png` });
  } finally {
    await app.close().catch(() => {});
  }
});
