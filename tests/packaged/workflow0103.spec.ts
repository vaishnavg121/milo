import { openPage } from '../support/ui';
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const exe = () => process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');

test('packaged 0.10.3: telemetry records a verified Codex turn, project intelligence builds with provenance, math fonts load under the CSP (STUB Codex)', async () => {
  test.setTimeout(240000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-packaged-0103-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'package.json'), JSON.stringify({ packageManager: 'pnpm@10.32.1', scripts: { test: 'vitest run' } }));
  await writeFile(path.join(project, 'calc.py'), 'def add(a, b):\n    return a + b\n');
  await writeFile(path.join(project, '.env'), 'TOKEN=never-read');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ executablePath: exe(), env });
  const page = await app.firstWindow();
  const fontErrors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && /font/i.test(m.text())) fontErrors.push(m.text().slice(0, 120));
  });
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await picker.getByRole('button', { name: 'Codex', exact: true }).click();
    const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
    const option = picker.getByRole('option', { name: /Stub Model/ }).first();
    // Choosing a runtime may close the picker (with an exit animation): reopen it once it has settled.
    for (let i = 0; i < 60 && !(await option.isVisible().catch(() => false)); i++) {
      if (!(await picker.isVisible().catch(() => false)) && (await chip.isVisible().catch(() => false))) await chip.click();
      await page.waitForTimeout(500);
    }
    await option.click({ timeout: 60000 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByLabel('Codex draft message').fill('Please edit calc.py and run tests.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const approval = page.getByRole('region', { name: 'Codex approval request' });
    await approval.getByRole('button', { name: 'Approve once', exact: true }).click();
    await approval.getByRole('button', { name: 'Approve once', exact: true }).click();
    const history = page.locator('.history-scroll');
    await expect(history).toContainText('Done with the request.', { timeout: 30000 });
    // Math in a rich reply: its fonts are files allowed by font-src 'self'.
    await page.getByLabel('Codex draft message').fill('Give me a rich reply please.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(history.locator('.markdown .katex').first()).toBeVisible({ timeout: 20000 });
    await page.evaluate(() => document.fonts.ready);
    expect(fontErrors).toEqual([]);

    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Settings sections' });
    await nav.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Performance');
    const perf = page.locator('#performance-management');
    await perf.scrollIntoViewIfNeeded();
    await expect(perf.getByRole('table', { name: 'Performance by runtime and model' })).toContainText('Codex · stub-model');
    await perf.getByText(/Recent turns/).click();
    await expect(perf.getByRole('list', { name: 'Recent turns' })).toContainText('Verified by a reported check');

    await nav.getByRole('button', { name: 'Workspace', exact: true }).click();
    await openPage(page, 'Project intelligence');
    const intel = page.locator('#project-intelligence');
    await intel.getByRole('button', { name: 'Build profile', exact: true }).click();
    await expect(intel.getByLabel('Project facts')).toContainText('vitest run');
    await expect(intel.getByLabel('Project facts')).not.toContainText('never-read');
    await expect(intel.getByLabel('Recent outcomes in this folder')).toContainText('verified by a reported check');
  } finally {
    await app.close();
  }
});
