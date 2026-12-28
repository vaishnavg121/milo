import { pickAgent } from '../support/choices';
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const exe = () => process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');

test('packaged 0.10.2: rich reply renders (Markdown, KaTeX, Mermaid, image, plan, exit code) and a Codex question is answered (STUB Codex)', async () => {
  test.setTimeout(180000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-packaged-native-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ executablePath: exe(), env });
  const page = await app.firstWindow();
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    await pickAgent(page.getByRole('dialog', { name: 'Choose model' }), 'Codex');
    await page.keyboard.press('Escape');
    await page.getByLabel('Codex draft message').fill('Give me a rich reply please.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const history = page.locator('.history-scroll');
    await expect(history.locator('.markdown h2')).toHaveText('Summary', { timeout: 20000 });
    await expect(history.locator('.markdown .katex').first()).toBeVisible({ timeout: 20000 });
    await expect(history.locator('.diagram-svg svg')).toHaveCount(2, { timeout: 30000 });
    await expect(history.locator('.event-image img').first()).toBeVisible({ timeout: 20000 });
    await expect(history.getByLabel('Plan')).toContainText('1 of 3 done');
    await expect(history.locator('.event-exit.is-error')).toHaveText('exit 1');
    await page.getByLabel('Codex draft message').fill('Please ask me which database to use.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const card = page.getByRole('region', { name: 'Codex question' });
    await expect(card).toBeVisible({ timeout: 20000 });
    await card.getByText('SQLite', { exact: true }).click();
    await card.getByRole('button', { name: 'Submit answer', exact: true }).click();
    await expect(history).toContainText('Using SQLite', { timeout: 20000 });
  } finally {
    await app.close();
  }
});
