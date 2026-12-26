import { test, _electron as electron, type Page } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { pickAgent } from '../support/choices';

/** Audit only (Phase 1): records the composer box through a turn. Uses STUB CLIs. */
test('audit: composer geometry through a Codex turn at 100% and 200% zoom (STUB CLI)', async () => {
  test.skip(process.env.MILO_POLISH_AUDIT !== '1', 'Audit run only');
  test.setTimeout(300000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-audit-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const out = process.env.MILO_POLISH_OUT || 'evidence/local/081/audit';
  await mkdir(out, { recursive: true });
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
  }, project);
  await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
  await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
  await pickAgent(page.getByRole('dialog', { name: 'Choose model', exact: true }), 'Codex');
  const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
  await chip.click();
  await page.getByRole('dialog', { name: 'Choose model' }).getByRole('button', { name: 'Connect Codex', exact: true }).click();
  await page.getByRole('dialog', { name: 'Connect Codex' }).getByRole('button', { name: 'Use this sign-in', exact: true }).click();
  await chip.click();
  await page.getByRole('dialog', { name: 'Choose model' }).getByRole('option', { name: /Stub Model/ }).click();
  await page.keyboard.press('Escape');
  const box = (page: Page) =>
    page.evaluate(() => {
      const form = document.querySelector('.cli-runtime-panel .agent-configuration')!.getBoundingClientRect();
      const history = document.querySelector('.cli-runtime-panel .history-scroll') as HTMLElement | null;
      return {
        top: Math.round(form.top), height: Math.round(form.height), bottom: Math.round(form.bottom),
        historyScrollTop: history?.scrollTop ?? null,
        historyAtBottom: history ? Math.abs(history.scrollHeight - history.clientHeight - history.scrollTop) < 4 : null,
        chipWidth: Math.round(document.querySelector('.cli-runtime-panel .model-chip')!.getBoundingClientRect().width),
      };
    });
  const samples: Record<string, unknown>[] = [];
  for (const zoom of [1, 2]) {
    await app.evaluate(({ BrowserWindow }, z) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(z), zoom);
    await page.waitForTimeout(500);
    const draft = page.getByLabel('Codex draft message');
    samples.push({ zoom, stage: 'empty', ...(await box(page)) });
    await draft.fill('Write a slow answer.');
    samples.push({ zoom, stage: 'typed', ...(await box(page)) });
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    samples.push({ zoom, stage: 'just-sent', ...(await box(page)) });
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(700);
      samples.push({ zoom, stage: `streaming-${i}`, ...(await box(page)) });
    }
    await page.screenshot({ path: `${out}/streaming-zoom${zoom}.png` });
    await page.getByRole('button', { name: 'Stop', exact: true }).click().catch(() => {});
    await page.getByRole('button', { name: 'Send', exact: true }).waitFor({ timeout: 30000 });
    await page.waitForTimeout(800);
    samples.push({ zoom, stage: 'done', ...(await box(page)) });
    await page.screenshot({ path: `${out}/done-zoom${zoom}.png` });
  }
  await writeFile(`${out}/composer-geometry.json`, JSON.stringify(samples, null, 1));
  console.log(JSON.stringify(samples));
  await app.close();
});
