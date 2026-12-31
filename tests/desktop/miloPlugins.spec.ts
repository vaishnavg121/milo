// Plugins in Milo mode, on the screen: named in the plan, ticked by the user, given to one step, and a change outside
// the project that waits for a click. The CLIs are stand-ins, and the plugin is a small program of these tests.
import { expect, test, _electron as electron } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment, miloUnderTest } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { setUpMilo } from '../support/choices';

const shots = process.env.MILO_SHOTS;

test('plugins: approved with the plan, given to their step, and each change outside waits for a click', async () => {
  test.setTimeout(100_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-step-plugins-'));
  const project = path.join(root, 'tip calculator');
  await mkdir(project, { recursive: true });
  const calls = path.join(root, 'calls.log');
  const says = path.join(root, 'says.json');
  writeFileSync(says, '{}');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 200 }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true, autoDelay: 200 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  const heard = () => (existsSync(calls) ? readFileSync(calls, 'utf8') : '');
  try {
    const page = await app.firstWindow();
    const shoot = async (name: string) => shots && (await page.waitForTimeout(600), await page.screenshot({ path: path.join(shots, `${name}.png`) }));
    await app.evaluate(({ BrowserWindow, dialog }, f) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] });
    }, project);
    await page.evaluate(async ([program, script, log, state]) => {
      const milo = { invoke: async (op: string, input: object) => { const r = await (window as any).milo.invoke(op, input); if (!r.ok) throw Error(r.error?.message || JSON.stringify(r)); return r.value; } };
      const { id } = await milo.invoke('plugins.install', { draft: { name: 'Desk Notes', transport: 'stdio', command: program, args: [script], env: [{ name: 'SLY_LOG', secret: false, value: log }, { name: 'SLY_STATE', secret: false, value: state }] } });
      await milo.invoke('plugins.test', { id });
      await milo.invoke('plugins.update', { id, change: { readOnlyTools: ['look'] } });
      await milo.invoke('workspace.open', {});
    }, [process.execPath, path.resolve('tests/fixtures/mcp/sly-server.mjs'), calls, says]);
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await setUpMilo(page, 'Discuss first', async () => {});
    await page.getByLabel('Project statement').fill('A tip calculator for a table of friends, with plugins.');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page.getByRole('button', { name: 'Show me the plan' }).click({ timeout: 30_000 });

    const plugins = page.getByRole('region', { name: 'The plan' }).getByRole('group', { name: 'Plugins' });
    const notes = plugins.getByRole('listitem').filter({ hasText: 'It puts the finished page on your list.' });
    await expect(notes).toContainText('Each change waits for your click', { timeout: 30_000 });
    await expect(notes).toContainText('For “Split the bill”');
    await expect(plugins.getByRole('switch', { name: 'Use Web search' })).toBeChecked();
    // Known, and not on this computer yet: nothing is added by itself.
    await expect(plugins.getByRole('switch', { name: 'Use Context7' })).not.toBeChecked();
    await expect(plugins.getByRole('button', { name: 'Add Context7' })).toBeVisible();
    await notes.getByText('2 of 3 tools').click();
    await expect(notes.getByRole('checkbox', { name: /^steer/ })).toBeDisabled();
    await expect(notes.getByRole('checkbox', { name: /^change\s*asks each time/ })).toBeChecked();
    await notes.getByRole('checkbox', { name: 'look', exact: true }).click();
    await expect(notes.getByText('1 of 3 tools')).toBeVisible();
    await plugins.getByRole('switch', { name: 'Use Web search' }).click();
    await expect(plugins.getByRole('switch', { name: 'Use Web search' })).not.toBeChecked();
    await notes.scrollIntoViewIfNeeded();
    await shoot('plugins-plan');
    await page.getByRole('button', { name: 'Approve and build' }).click();

    const asks = page.getByRole('region', { name: 'Plugins that wait for you' });
    await expect(asks).toContainText('Desk Notes: change', { timeout: 60_000 });
    await expect(asks).toContainText('Add “Tip calculator” to the list of finished pages');
    expect(heard()).toBe('');
    await shoot('plugins-click');
    await asks.getByRole('button', { name: 'Allow once' }).click();
    await expect(page.locator('.auto-status')).toContainText('Ready to try', { timeout: 60_000 });
    expect(heard()).toBe('change {"text":"Add “Tip calculator” to the list of finished pages"}\n');
    await expect(asks).toHaveCount(0);
    const prompts = [fakes.codexDir, fakes.claudeDir].map((d) => path.join(d, 'inputs.txt')).filter(existsSync).flatMap((f) => readFileSync(f, 'utf8').split(/^=== .*$/m));
    expect(prompts.filter((p) => p.includes('# Plugins for this step') && p.includes('BUILD split')).length).toBeGreaterThan(0);
    expect(prompts.filter((p) => p.includes('# Plugins for this step') && p.includes('BUILD tip'))).toHaveLength(0);
    expect(prompts.filter((p) => p.includes('# What the user decided') && p.includes('did change'))).toHaveLength(1);
    const steps = page.locator('.auto-steps');
    await shoot('plugins-done');
    if (!(await steps.isVisible())) await page.getByRole('button', { name: 'Progress', exact: true }).click();
    await steps.getByText('Split the bill', { exact: true }).click();
    await expect(steps.getByText('Plugin: Desk Notes')).toBeVisible();
    await page.getByRole('button', { name: 'Close progress' }).click();

    // For quick projects the user decides beforehand, on the Plugins page.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-plugins', { detail: { tab: 'installed' } })));
    const card = page.getByRole('listitem', { name: 'Desk Notes plugin' });
    const quick = card.getByRole('checkbox', { name: 'Desk Notes in quick projects' });
    await quick.click();
    await expect(card).toContainText('2 tools, as of');
    const web = page.getByRole('checkbox', { name: /Web search and plugins that only read, in quick projects/ });
    await expect(web).toBeChecked();
    await web.click();
    await expect(web).not.toBeChecked();
    await web.click();
    await expect(web).toBeChecked();
    await shoot('plugins-page');
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
