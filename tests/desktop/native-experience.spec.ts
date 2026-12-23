import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const out = 'artifacts/native-agent-experience/desktop';

test('Codex asks a structured question (requestUserInput); the card answers it with the exact option, once (STUB Codex)', async () => {
  test.setTimeout(180000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-native-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  const codexLog = () => fakes.codexState().log.join('\n');
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    await page.getByRole('dialog', { name: 'Choose model' }).getByRole('button', { name: 'Codex', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByLabel('Codex draft message').fill('Please ask me which database to use.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const card = page.getByRole('region', { name: 'Codex question' });
    await expect(card).toBeVisible({ timeout: 20000 });
    await expect(card).toContainText('Which database should the app use?');
    const submit = card.getByRole('button', { name: 'Submit answer', exact: true });
    await expect(submit).toBeDisabled();
    // Nothing is preselected.
    await expect(card.getByRole('radio', { checked: true })).toHaveCount(0);
    await card.getByText('PostgreSQL', { exact: true }).click();
    await page.screenshot({ path: `${out}/question-card.png` });
    await submit.click();
    await expect(card).toHaveCount(0);
    await expect.poll(codexLog, { timeout: 20000 }).toMatch(/user-input:\{"answers":\{"db":\{"answers":\["PostgreSQL"\]\}\}\}/);
    await expect(page.locator('.history-scroll')).toContainText('Using PostgreSQL', { timeout: 20000 });
    // The decision stays in the conversation history.
    const decision = page.locator('.history-scroll').getByRole('note', { name: 'Decision' });
    await expect(decision).toContainText('Which database should the app use?');
    await expect(decision.locator('strong')).toHaveText('PostgreSQL');
    await page.screenshot({ path: `${out}/question-answered.png` });
  } finally {
    await app.close();
  }
});

test('rich reply (FIXTURE events): Markdown, code, table, math, diagrams, image, plan, command, diff; unsafe content stays inert', async () => {
  test.setTimeout(180000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-rich-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  const dialogs: string[] = [];
  page.on('dialog', (d) => (dialogs.push(d.message()), void d.dismiss()));
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    await page.getByRole('dialog', { name: 'Choose model' }).getByRole('button', { name: 'Codex', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByLabel('Codex draft message').fill('Give me a rich reply please.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const history = page.locator('.history-scroll');
    await expect(history.locator('.markdown h2')).toHaveText('Summary', { timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 20000 });
    // Markdown structure.
    await expect(history.locator('.markdown .task-list-item input[type=checkbox]')).toHaveCount(2);
    await expect(history.locator('.markdown-table table td').filter({ hasText: 'nested' })).toBeVisible();
    await expect(history.locator('.markdown .katex').first()).toBeVisible();
    // Code block with its file label and Open action.
    await expect(history.locator('.code-block-label').filter({ hasText: 'parser.js' })).toBeVisible();
    await expect(history.getByRole('button', { name: 'Open parser.js in the editor' })).toBeVisible();
    // Diagrams: two drawn as SVG, the invalid one explained with its source.
    await expect(history.locator('.diagram-svg svg')).toHaveCount(2, { timeout: 20000 });
    await expect(history.locator('.diagram-block').filter({ hasText: 'could not be drawn' })).toHaveCount(1);
    // Untrusted HTML is text, never markup; nothing ran.
    await expect(history.locator('.markdown script')).toHaveCount(0);
    await expect(history.locator('.markdown b')).toHaveCount(0);
    await expect(history).toContainText('<b>raw html stays text</b>');
    expect(dialogs).toEqual([]);
    // Images: the workspace image is shown (twice: Markdown and the image event); the remote one is not fetched.
    await expect(history.locator('.event-image img')).toHaveCount(2, { timeout: 20000 });
    await expect(history.locator('.omitted-image')).toContainText('remote images are not loaded');
    // Activity: plan checklist, failing command with its exit code (ANSI removed), file change with its diff.
    await expect(history.getByLabel('Plan')).toContainText('1 of 3 done');
    await expect(history.locator('.event-exit.is-error')).toHaveText('exit 1');
    // The steps are folded into one line until opened.
    await expect(history.locator('.agent-steps-count')).toContainText('1 failed');
    await history.locator('.agent-steps > summary').click();
    const command = history.locator('details.event-command').first();
    await command.locator('summary').click();
    await expect(command.locator('pre')).not.toContainText('\u001b');
    await expect(command.locator('pre')).toContainText('FAIL parser.test.js');
    await expect(history.locator('details.event-file-change summary')).toContainText('parser.js');
    await expect(history.locator('details.event-file-change summary')).not.toContainText('AppData');
    await expect(history.locator('.cli-diff .diff-add')).toContainText('const n = 3;');
    await history.locator('.event-image-frame').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/rich-reply.png` });
    // Expand an image, then close it with Escape.
    await history.locator('.event-image-frame').first().click();
    await expect(page.getByRole('dialog', { name: /Image screenshot\.png/ })).toBeVisible();
    await page.screenshot({ path: `${out}/image-viewer.png` });
    await page.getByRole('button', { name: 'Close image' }).click();
    // Reopen the conversation: the rich history comes back from storage.
    await page.getByRole('button', { name: 'New chat', exact: true }).first().click();
    await page.getByRole('button', { name: /Give me a rich reply/ }).first().click();
    await expect(page.locator('.history-scroll').getByLabel('Plan')).toContainText('1 of 3 done', { timeout: 20000 });
    await expect(page.locator('.history-scroll .event-exit.is-error')).toHaveText('exit 1');
    await expect(page.locator('.history-scroll .diagram-svg svg')).toHaveCount(2, { timeout: 20000 });
  } finally {
    await app.close();
  }
});
