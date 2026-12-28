// The two choices of a project in Milo mode: which models work, and whether services that may learn from it may too.
// Codex and Claude Code are stand-ins; OpenCode is only shown as ready, and nothing is sent to it.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const shots = process.env.MILO_SHOTS;

test('a project keeps which models work in it, starts private, and offers a way on when limits run out', async () => {
  test.setTimeout(100_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-choices-'));
  const project = path.join(root, 'tip calculator');
  await mkdir(project);
  await writeFile(path.join(project, 'README.md'), '# Tips\n');
  const fakes = installFakeClis(root);
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `${name}.png`) })));
    await app.evaluate(({ dialog, ipcMain }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      const f: any = ((globalThis as any).choices = { asked: [], run: null });
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        if (['auto.start', 'auto.choices'].includes(op)) f.asked.push([op, input.options || input]);
        // The project itself starts with the stand-ins: no real OpenCode program does any work here.
        const result = await original(e, op, op === 'auto.start' ? { ...input, options: { ...input.options, free: false, openCode: false } } : op === 'auto.resume' ? undefined : input);
        if (!result.ok || !result.value?.agents || !op.startsWith('auto.')) return result;
        const agents = [...result.value.agents.filter((a: any) => a.runtime !== 'opencode'), { runtime: 'opencode', ready: true, reason: '', until: null, accounts: [] }];
        const run = result.value.run && f.run ? { ...result.value.run, ...f.run, options: { ...result.value.run.options, ...f.run.options } } : result.value.run;
        return { ok: true, value: { ...result.value, agents, run, ...(f.resting ? { resting: f.resting } : {}) } };
      });
    }, project);
    const asked = () => app.evaluate(() => (globalThis as any).choices.asked);
    const setup = async () => {
      await page.getByRole('button', { name: 'New chat', exact: true }).click();
      await page.getByRole('button', { name: 'Milo', exact: true }).click();
      await page.getByRole('group', { name: 'How Milo starts' }).getByRole('button', { name: 'Discuss first' }).click();
      return page.getByRole('dialog', { name: 'Set up your project' });
    };
    await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));
    let dialog = await setup();
    const share = () => dialog.getByRole('checkbox', { name: /may learn from it/ });
    await expect(dialog.getByRole('radio', { name: 'Codex and Claude, helped by free models' })).toBeChecked();
    await expect(share()).not.toBeChecked();
    await dialog.getByRole('radio', { name: 'Only Codex and Claude' }).check();
    await expect(share()).toHaveCount(0);
    await dialog.getByRole('radio', { name: 'Only free models' }).check();
    await share().check();
    await expect(dialog.getByLabel('Who picks the agents')).toHaveValue('milo');
    await shot('choices-setup');
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Project statement').fill('A tip calculator for a table of friends.');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.locator('.auto-status')).toContainText('Your turn', { timeout: 30_000 });
    expect((await asked())[0]).toMatchObject(['auto.start', { free: true, openCode: true, share: true, picker: 'milo', budget: 0 }]);

    // They can change while it runs, and the folder remembers them.
    await page.getByRole('button', { name: 'Controls', exact: true }).click();
    const controls = page.getByRole('region', { name: 'Who works here' });
    await expect(controls.getByLabel('Which models work')).toHaveValue('paid');
    await controls.getByLabel('Which models work').selectOption('helped');
    await expect(controls.getByLabel('Which models work')).toHaveValue('helped');
    await expect(controls.getByRole('checkbox', { name: /A free model may lead/ })).not.toBeChecked();
    await controls.getByRole('checkbox', { name: /may learn from it/ }).check();
    await expect(controls.getByRole('checkbox', { name: /may learn from it/ })).toBeChecked();
    // While every free service rests: when it goes on, who rests, and what the user can allow with one click.
    await app.evaluate(() => {
      const until = new Date(Date.now() + 3_600_000).toISOString();
      Object.assign((globalThis as any).choices, {
        run: { status: 'waiting', awaiting: null, until, note: 'Every free service that this project may use is at its limit. Your work is saved, and Milo goes on by itself.', options: { free: true, openCode: true } },
        resting: [{ id: 'groq', name: 'Groq', until, why: 'Its limit for today is used up' }],
      });
    });
    const allow = page.getByRole('button', { name: 'Allow Codex and Claude' });
    await expect(allow).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try now' })).toBeVisible();
    await expect(page.locator('.auto-side').getByText(/Groq rests until .* Its limit for today is used up\./)).toBeVisible();
    await expect(page.locator('.status-note small')).toBeInViewport({ ratio: 1 });
    expect(await page.locator('.status-note').evaluate((e) => e.scrollHeight - e.clientHeight), 'the time is not cut off').toBeLessThan(2);
    await shot('choices-waiting');
    await allow.click();
    await expect.poll(async () => (await asked()).at(-1)).toMatchObject(['auto.choices', { team: 'helped' }]);
    await app.evaluate(() => void ((globalThis as any).choices.run = null));

    dialog = await setup();
    await expect(dialog.getByRole('radio', { name: 'Codex and Claude, helped by free models' })).toBeChecked();
    await expect(share(), 'the same folder, so the same choices').toBeChecked();
    await dialog.getByRole('button', { name: 'Back' }).click();
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
