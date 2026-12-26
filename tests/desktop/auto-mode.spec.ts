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

test('Auto Mode, Discuss first: talk with a file, a plan to approve, the live team and the page in Milo’s browser', async () => {
  test.setTimeout(100_000);
  const { root, project, delay, app, page, fakes } = await setup('milo-auto-talk-');
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `${name}.png`) })));
  try {
    delay(700);
    await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Auto', exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Discuss first' })).toBeChecked();
    await expect(page.getByRole('region', { name: 'Agents' })).toContainText('12% used', { timeout: 20_000 });
    const openCode = page.getByRole('checkbox', { name: /OpenCode’s free models may help/ });
    if (await openCode.isVisible()) await openCode.uncheck();
    await writeFile(path.join(root, 'idea.md'), 'A paper receipt.');
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, path.join(root, 'idea.md'));
    await page.getByRole('button', { name: 'Add attachment' }).click();
    await page.getByRole('menuitem', { name: /Files, images/ }).click();
    await expect(page.locator('.attachment-chip')).toContainText('idea.md');
    await page.getByLabel('Project statement').fill('A tip calculator for a table of friends.');
    await shot('auto-start');
    await page.getByRole('button', { name: 'Start the talk' }).click();
    const status = page.locator('.auto-status');
    await expect(status).toContainText('Your turn', { timeout: 20_000 });
    // The project's folder cannot be changed under an unfinished project.
    await page.locator('.chat-header').getByRole('button', { name: /^Project: / }).click();
    const picker = page.getByRole('dialog', { name: 'Choose project' });
    await picker.getByRole('option', { name: /No project/ }).click();
    await expect(picker.getByRole('alert')).toContainText('Auto Mode has an unfinished project');
    await page.keyboard.press('Escape');
    expect(readFileSync(path.join(project, 'references', 'idea.md'), 'utf8')).toBe('A paper receipt.');
    await expect(page.locator('.attachment-chip')).toHaveCount(0);
    await shot('auto-talk');
    await page.getByRole('button', { name: 'Friends at dinner' }).click();
    await page.getByRole('button', { name: 'Warm and light' }).click();
    await expect(page.getByLabel('Message to Auto Mode')).toHaveValue(/Friends at dinner\n\n.*Warm and light/);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('a warm and light look it is')).toBeVisible({ timeout: 20_000 });
    await expect(status).toContainText('Your turn');
    await page.getByRole('button', { name: 'Show me the plan' }).click();
    const plan = page.getByRole('region', { name: 'The plan', exact: true });
    await expect(plan).toContainText('Tip calculation', { timeout: 20_000 });
    await expect(plan.getByRole('heading', { name: 'The plan' })).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(400);
    await expect(plan.getByLabel('Colours')).toContainText('#c2512e');
    expect(existsSync(path.join(project, 'tip.js'))).toBe(false);
    await shot('auto-plan');
    await page.getByLabel('Message to Auto Mode').fill('Round to cents.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('I changed the plan')).toBeVisible({ timeout: 20_000 });
    delay(2500);
    await plan.getByRole('button', { name: 'Approve and build' }).click();
    const team = page.getByRole('region', { name: 'Team' });
    // Whoever works has a card with what it does right now, and can be told something.
    const board = page.getByRole('region', { name: 'Working now' });
    const builder = board.getByRole('article', { name: /^Builder/ }).first();
    await expect(builder).toBeVisible({ timeout: 20_000 });
    await expect(builder.getByRole('button', { name: 'Pause step' })).toBeVisible();
    await expect(page.locator('.auto-popup').first()).toBeVisible();
    await builder.getByRole('button', { name: 'Guide' }).click();
    await expect(builder.getByRole('textbox')).toBeFocused();
    await builder.getByRole('textbox').press('Escape');
    await expect(page.getByRole('region', { name: 'Usage' })).toContainText('Allowed per service');
    await expect(team).toContainText('Primary agent');
    await shot('auto-live');
    // In a small window the conversation and the progress take turns.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 900, height: 640 }));
    await expect(team).toBeHidden();
    await shot('auto-small');
    await page.getByRole('button', { name: 'Progress', exact: true }).click();
    await expect(team).toBeVisible();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    // The project gets its page while the work goes on: Milo’s browser opens it by itself.
    await writeFile(path.join(project, 'index.html'), '<!doctype html><title>Tips</title><body style="background:#fbf6ec;font:20px sans-serif;padding:40px"><h1>Split the bill</h1><p>48.00</p></body>');
    await expect(page.locator('.has-dock')).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => app.evaluate(({ webContents }) => webContents.getAllWebContents().map((w) => w.getURL()).filter((u) => u.startsWith('http://127.0.0.1')).length), { timeout: 20_000 }).toBe(1);
    // The page is really on the screen, with its address, and not only loaded.
    await expect(page.getByLabel('Browser preview address').filter({ visible: true })).toHaveValue(/^http:\/\/127\.0\.0\.1:\d+\/index\.html$/);
    await expect(page.locator('.browser-notice')).toHaveCount(0);
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].contentView.children.some((v) => (v as Electron.WebContentsView).webContents?.getURL().startsWith('http://127.0.0.1') && v.getVisible() && v.getBounds().width > 100))).toBe(true);
    // Its page never shares a session with the sites the user is signed in to.
    expect(await app.evaluate(({ webContents }) => webContents.getAllWebContents().find((w) => w.getURL().startsWith('http://127.0.0.1'))!.session.getStoragePath())).toContain('milo-project');
    delay(200);
    await expect(page.getByRole('region', { name: 'How it looks' }).getByRole('img')).toHaveCount(2, { timeout: 40_000 });
    await shot('auto-browser');
    await expect(status).toContainText('Finished', { timeout: 60_000 });
    await expect(page.getByText('The prototype is ready for you to try.')).toBeInViewport();
    await shot('auto-done');
    // Its tab closes like any other.
    await page.getByRole('button', { name: 'Close Tips', exact: true }).click();
    await expect.poll(() => app.evaluate(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getURL().startsWith('http://127.0.0.1')).length)).toBe(0);
    expect([...fakes.codexState().log, ...fakes.claudeState().log].join('\n')).not.toMatch(/auto-(push:accept|Bash:allow)/);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

test('Auto Mode: a statement becomes a tested prototype, with pause, feedback and a restart', async () => {
  test.setTimeout(150_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-auto-mode-'));
  const project = path.join(root, 'tip calculator');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Tips\n');
  await writeFile(path.join(project, 'index.html'), '<title>Tips</title><h1>Split the bill</h1><button onclick="this.textContent=1">Go</button>');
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
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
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
    await page.getByRole('radio', { name: 'Quick' }).check();
    await page.getByLabel('Project statement').fill('Build a small tip calculator that splits a bill between friends.');
    await shot(page, 'auto-start');
    // An OpenCode installed on this computer would use a real provider.
    const openCode = page.getByRole('checkbox', { name: /OpenCode’s free models may help/ });
    if (await openCode.isVisible()) await openCode.uncheck();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    const status = page.locator('.auto-status');
    await expect(status).toContainText('Working');
    const side = page.getByLabel('Progress');
    await expect(side.locator('.auto-steps').getByText('Tip calculation', { exact: true })).toBeVisible({ timeout: 20_000 });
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

test('Auto Mode: several agents at once, and a sign-in that holds up only its own step', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-auto-team-'));
  const project = path.join(root, 'term planner');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Term\n');
  const fakes = installFakeClis(root);
  const delay = (ms: number) => {
    writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: fakes.codexState().log || [], signedIn: true, autoDelay: ms }));
    writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: fakes.claudeState().log || [], loggedIn: true, autoDelay: ms }));
  };
  delay(1500);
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
      const workspaceId = (await (window as any).milo.invoke('workspace.state')).value.activeId;
      const n = await (window as any).milo.invoke('intel.note', { workspaceId, action: 'add', text: 'Weeks start on Monday.' });
      if (!n.ok) throw Error(n.error);
    });
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Auto', exact: true }).click();
    await page.getByRole('radio', { name: 'Quick' }).check();
    await page.getByLabel('Project statement').fill('A term planner in parts.');
    const openCode = page.getByRole('checkbox', { name: /OpenCode’s free models may help/ });
    if (await openCode.isVisible()) await openCode.uncheck();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    const board = page.getByRole('region', { name: 'Working now' });
    const builders = board.getByRole('article', { name: /^Builder/ });
    await expect(builders).toHaveCount(1, { timeout: 30_000 });
    delay(6000);
    await expect(builders).toHaveCount(2, { timeout: 40_000 });
    await expect(board).toContainText('The week part');
    await expect(board).toContainText('The marks part');
    const signIns = page.getByRole('region', { name: 'Sign-ins' });
    await expect(signIns).toContainText('Cloud Notes needs your sign-in');
    await shot('auto-team');
    await builders.first().getByRole('button', { name: /^More for/ }).click();
    await expect(page.getByRole('menuitem', { name: 'Change model' })).toBeInViewport({ ratio: 1 });
    await shot('auto-team-menu');
    await page.keyboard.press('Escape');
    // Held by the user: the other one goes on.
    await builders.first().getByRole('button', { name: 'Pause step' }).click();
    const rests = board.getByRole('article', { name: /^Paused by you/ });
    await expect(rests).toBeVisible();
    await expect(builders).toHaveCount(1);
    delay(300);
    await rests.getByRole('button', { name: 'Go on' }).click();
    // Only the step that needs the account is left, and Milo says so.
    const status = page.locator('.auto-status');
    await expect(status).toContainText('Your turn', { timeout: 40_000 });
    expect(existsSync(path.join(project, 'week.js')) && existsSync(path.join(project, 'marks.js'))).toBe(true);
    expect(existsSync(path.join(project, 'cloud.js'))).toBe(false);
    await shot('auto-login');
    await signIns.getByRole('button', { name: 'Enter its values' }).click();
    await signIns.getByLabel('NOTES_URL').fill('https://notes.example/1');
    await signIns.getByRole('button', { name: 'Save and go on' }).click();
    await expect(signIns).toHaveCount(0);
    await expect(status).toContainText('Finished', { timeout: 40_000 });
    expect(existsSync(path.join(project, 'cloud.js'))).toBe(true);
    expect(readFileSync(path.join(project, '.env'), 'utf8')).toContain('NOTES_URL');
    expect(readFileSync(path.join(project, '.gitignore'), 'utf8')).toContain('.env');
    // Each agent knew the project's notes, also the ones that worked in a copy of it.
    const inputs = [fakes.codexDir, fakes.claudeDir].map((d) => path.join(d, 'inputs.txt')).filter(existsSync).flatMap((f) => readFileSync(f, 'utf8').split(/^=== .*$/m));
    for (const part of ['week', 'marks']) expect(inputs.find((x) => x.includes(`TEAMPART ${part}.`) && !x.includes('# Now:'))).toContain('Weeks start on Monday.');
    // The run is in the project's memory, for whoever works here next.
    const memory = await page.evaluate(async () => {
      const invoke = (window as any).milo.invoke;
      return (await invoke('memory.state', { workspaceId: (await invoke('workspace.state')).value.activeId })).value;
    });
    expect(memory.entries.map((e: { kind: string }) => e.kind)).toEqual(expect.arrayContaining(['state', 'fact']));
    expect(JSON.stringify(memory)).not.toContain('notes.example');
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
