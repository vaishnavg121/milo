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

/** A Milo of its own with stand-in agents that answer after `ms`, and a project with a page. */
async function setup(prefix: string) {
  const root = await mkdtemp(path.join(tmpdir(), prefix));
  const project = path.join(root, 'tip calculator');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Tips\n');
  const fakes = installFakeClis(root);
  const delay = (ms: number) => {
    writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: fakes.codexState().log || [], signedIn: true, autoDelay: ms }));
    writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: fakes.claudeState().log || [], loggedIn: true, autoDelay: ms }));
  };
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
  }, project);
  return { root, project, delay, app, page, fakes };
}

test('several agents at once in a conversation: named in the message box, live cards, and their work added with one click', async () => {
  test.setTimeout(110_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-team-'));
  const project = path.join(root, 'term planner');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Term\n');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 5000 }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true, autoDelay: 5000 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  try {
    const page = await app.firstWindow();
    const shot = async (name: string) => {
      if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) });
    };
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => {
      const r = await (window as any).milo.invoke('workspace.open', {});
      if (!r.ok) throw Error(r.error);
    });
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    const box = page.locator('.agent-configuration textarea, .agent-composer textarea').first();
    await box.fill('@Codex TEAMPART week. @Claude TEAMPART marks.');
    const hint = page.locator('.team-hint');
    await expect(hint).toContainText('Codex and Claude Code work at the same time, each in its own copy of the project.');
    await shot('team-hint');
    // OpenCode's free models can take a minute to answer. Nobody waits for them.
    await app.evaluate(({ ipcMain }) => {
      const g = globalThis as any;
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        if (op !== 'team.agents' || !input.runtimes?.includes('opencode')) return original(e, op, input);
        await new Promise((r) => (g.answerOpenCode = r));
        return { ok: true, value: [{ runtime: 'opencode', route: 'subscription', name: 'OpenCode', ready: true, reason: '', models: [{ id: 'nvidia/free', name: 'Free Model', efforts: [], cost: 0 }], usual: 'nvidia/free' }] };
      });
    });
    await hint.getByRole('button', { name: 'Choose models' }).click();
    const dialog = page.getByRole('dialog', { name: 'Several agents at once' });
    await expect(dialog.getByLabel('Task of agent 2')).toHaveValue('TEAMPART marks.', { timeout: 20_000 });
    await expect(dialog.getByRole('status')).toContainText('OpenCode is trying its free models');
    await expect(dialog.getByRole('button', { name: 'Start 2 agents' })).toBeEnabled();
    const second = dialog.getByLabel('Agent 2', { exact: true });
    await second.selectOption({ label: 'OpenCode, finding free models…' });
    await expect(dialog.getByRole('button', { name: 'Start 2 agents' })).toBeDisabled();
    await shot('team-dialog-waits');
    await app.evaluate(() => (globalThis as any).answerOpenCode());
    await expect(dialog.getByLabel('Model of agent 2')).toHaveValue('nvidia/free');
    await expect(dialog.getByRole('status')).toHaveCount(0);
    await expect(dialog.getByLabel('Task of agent 2')).toHaveValue('TEAMPART marks.');
    await expect(dialog.getByRole('button', { name: 'Start 2 agents' })).toBeEnabled();
    await shot('team-dialog');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await hint.getByRole('button', { name: 'Start 2 agents' }).click();
    const board = page.getByRole('region', { name: 'Agents at work' });
    const working = board.getByRole('article', { name: /^Working/ });
    await expect(working).toHaveCount(2, { timeout: 15_000 });
    await expect(box).toHaveValue('');
    await page.waitForTimeout(2000);
    await shot('team-working');
    const done = board.getByRole('article', { name: /^Finished/ });
    await expect(done).toHaveCount(2, { timeout: 30_000 });
    expect(existsSync(path.join(project, 'week.js'))).toBe(false);
    await expect(page.getByText('I wrote week.js and its test.')).toBeVisible();
    await expect(page.getByText('I wrote marks.js and its test.')).toBeVisible();
    // Everything stands in this conversation, so no news of it comes up beside it. News is read every 1.5 seconds.
    await page.waitForTimeout(2000);
    await expect(page.locator('.auto-popup')).toHaveCount(0);
    const told = await page.evaluate(async () => (await (window as any).milo.invoke('auto.news', { after: '2020-01-01T00:00:00.000Z' })).value.map((n: any) => n.items[0].text));
    expect(told).toEqual(['2 changed files to look at', '2 changed files to look at']);
    await shot('team-done');
    await done.first().getByRole('button', { name: 'Changes' }).click();
    await expect(page.locator('.team-diff')).toContainText('+exports.');
    await shot('team-diff');
    await page.keyboard.press('Escape');
    await done.first().getByRole('button', { name: 'Add to project' }).click();
    await expect(done).toHaveCount(1);
    await done.first().getByRole('button', { name: 'Add to project' }).click();
    await expect(board).toHaveCount(0);
    expect(readFileSync(path.join(project, 'week.js'), 'utf8') + readFileSync(path.join(project, 'marks.js'), 'utf8')).toContain('exports.week');
    // Their conversations stay out of the sidebar.
    await expect(page.getByText('Codex · TEAMPART')).toHaveCount(0);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
