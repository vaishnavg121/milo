// Auto Mode through Milo's real main process, IPC, approvals, checks and database. Only the CLIs are
// stand-ins (tests/fixtures/fake-cli); nothing reaches a provider.
import { expect, test, _electron as electron } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const shots = process.env.MILO_SHOTS;

test('Auto Mode: a statement becomes a tested prototype, with pause, feedback and a restart', async () => {
  test.setTimeout(150_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-auto-mode-'));
  const project = path.join(root, 'tip calculator');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Tips\n');
  await writeFile(path.join(root, 'private.js'), 'document.title = "PRIVATE";');
  await writeFile(path.join(project, 'index.html'), '<title>Tips</title><h1>Split the bill</h1><button>Go</button><script>console.error("tip failed")</script><script src="../private.js"></script>');
  const fakes = installFakeClis(root);
  const delay = (ms: number) => {
    writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: fakes.codexState().log || [], signedIn: true, autoDelay: ms }));
    writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: fakes.claudeState().log || [], loggedIn: true, autoDelay: ms }));
  };
  delay(500);
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const start = async () => {
    const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
    const page = await app.firstWindow();
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    return { app, page };
  };
  const shot = async (page: Awaited<ReturnType<typeof start>>['page'], name: string) => {
    if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) });
  };
  let { app, page } = await start();
  try {
    await page.evaluate(async () => {
      const r = await (window as any).milo.invoke('workspace.open', {});
      if (!r.ok) throw Error(r.error);
    });
    // The project folder comes from Work mode's own choice; then Auto.
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Auto', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'What should be built?' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Agents' })).toContainText('Codex');
    await expect(page.getByRole('region', { name: 'Agents' })).toContainText('12% used', { timeout: 20_000 });
    await expect(page.getByText(/No Jev key is saved/)).toBeVisible();
    await page.getByLabel('Project statement').fill('Build a small tip calculator that splits a bill between friends.');
    await shot(page, 'auto-start');
    // An OpenCode installed on this computer would use a real provider.
    const openCode = page.getByRole('checkbox', { name: /OpenCode’s free models/ });
    if (await openCode.isVisible()) await openCode.uncheck();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    const status = page.locator('.auto-status');
    await expect(status).toContainText('Working');
    const side = page.getByLabel('Progress');
    await expect(side.getByText('Tip calculation', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(side.getByText(/Failed:/).first()).toBeVisible({ timeout: 20_000 });
    await shot(page, 'auto-working');

    // Pause ends the turn; Continue goes on.
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(status).toContainText('Paused by you.');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(status).toContainText('Finished', { timeout: 60_000 });
    await expect(page.getByText('The prototype is ready for you to try.')).toBeVisible();
    await expect(page.getByText('No thousands separator')).toBeVisible();
    await shot(page, 'auto-finished');
    expect(readFileSync(path.join(project, 'tip.js'), 'utf8')).toContain('a + b');
    expect(existsSync(path.join(project, 'split.js'))).toBe(true);
    // Ordinary edits ran without a card; pushing was refused.
    const log = [...fakes.codexState().log, ...fakes.claudeState().log].join('\n');
    expect(log).toMatch(/auto-(file:accept|Write:allow)/);
    expect(log).toMatch(/auto-(push:decline|Bash:deny)/);
    expect(log).not.toMatch(/auto-(push:accept|Bash:allow)/);
    await expect(page.getByRole('region', { name: /approval request/ })).toHaveCount(0);

    // One agent's own conversation, and back.
    await side.getByRole('button', { name: 'Open', exact: true }).last().click();
    await expect(page.getByText('One agent’s conversation in an Auto Mode project.')).toBeVisible();
    await page.getByRole('button', { name: 'Back to the project' }).click();
    await expect(status).toContainText('Finished');
    await expect(page.getByText(/^Auto · /)).toHaveCount(0);

    // Feedback starts another round; closing Milo pauses it, and it continues after a restart.
    delay(4000);
    await page.getByLabel('Message to Auto Mode').fill('Please also round to cents.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(status).toContainText('Working');
    await closeMilo(app);
    delay(100);
    ({ app, page } = await start());
    await expect(page.locator('.auto-status')).toContainText('Milo was closed while Auto Mode was working', { timeout: 20_000 });
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.locator('.auto-status')).toContainText('Finished', { timeout: 60_000 });
    await expect(page.getByText('The prototype is ready for you to try.')).toHaveCount(2);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
