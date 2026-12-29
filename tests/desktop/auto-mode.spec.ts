// Auto Mode through Milo's real main process, IPC, approvals, checks and database. Only the CLIs are
// stand-ins (tests/fixtures/fake-cli); nothing reaches a provider.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';
import { setUpMilo } from '../support/choices';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const shots = process.env.MILO_SHOTS;

const begin = (page: Page) => page.getByRole('button', { name: 'Start', exact: true }).click();
/** Where the conversation and the work take turns: 'talk' has the stage, or the landscape has. */
const onStage = (page: Page, what: 'talk' | 'work') => expect(page.locator('.milo-stage')).toHaveClass(what === 'talk' ? /is-talking/ : /^(?!.*is-talking)/, { timeout: 10_000 });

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
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await writeFile(path.join(root, 'idea.md'), 'A paper receipt.');
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, path.join(root, 'idea.md'));
    await shot('auto-way');
    await setUpMilo(page, 'Discuss first', async (dialog) => {
      await dialog.getByText('More settings', { exact: true }).click();
      await expect(dialog.getByRole('checkbox', { name: /may install npm packages/ })).not.toBeChecked();
      await shot('auto-setup');
    });
    await page.getByRole('button', { name: 'Add attachment' }).click();
    await page.getByRole('menuitem', { name: 'Files of any type' }).click();
    await expect(page.locator('.attachment-chip')).toContainText('idea.md');
    await page.getByLabel('Project statement').fill('A tip calculator for a table of friends.');
    await shot('auto-start');
    await begin(page);
    const status = page.locator('.auto-status');
    await expect(status).toContainText('Your turn', { timeout: 20_000 });
    // The project's folder cannot be changed under an unfinished project.
    await page.locator('.milo-mode').getByRole('button', { name: /^Project: / }).first().click();
    const picker = page.getByRole('dialog', { name: 'Choose project' });
    await expect(picker.getByRole('option', { name: /No project/ })).toBeDisabled();
    await expect(picker).toContainText('This project stays in its folder');
    await page.keyboard.press('Escape');
    expect(readFileSync(path.join(project, 'references', 'idea.md'), 'utf8')).toBe('A paper receipt.');
    await expect(page.locator('.attachment-chip')).toHaveCount(0);
    await shot('auto-talk');
    await page.getByRole('button', { name: 'Controls', exact: true }).click();
    await expect(page.locator('.auto-side')).toBeVisible();
    await expect(page.locator('.milo-rail .is-stop')).toHaveCount(1);
    await expect(page.locator('.milo-side')).toHaveCount(0);
    // The composer glides into place when the panel opens.
    await expect.poll(() => page.evaluate(() => {
      const bounds = ['.auto-status', '.auto-talk', '.milo-main form'].map((selector) => document.querySelector(selector)!.getBoundingClientRect());
      return Math.max(...bounds.map((box) => Math.abs(box.left + box.right - bounds[0].left - bounds[0].right) / 2), Math.abs(bounds[2].width - bounds[0].width));
    })).toBeLessThan(2);
    await shot('discussion-controls');
    await page.getByRole('button', { name: 'Close controls' }).click();
    await page.getByRole('button', { name: 'Friends at dinner' }).click();
    await page.getByRole('button', { name: 'Warm and light' }).click();
    await expect(page.getByLabel('Message to Milo')).toHaveValue(/Friends at dinner\n\n.*Warm and light/);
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
    await page.getByLabel('Message to Milo').fill('Round to cents.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('I changed the plan')).toBeVisible({ timeout: 20_000 });
    delay(2500);
    await plan.getByRole('button', { name: 'Approve and build' }).click();
    const team = page.getByRole('region', { name: 'Team' });
    // Whoever works has a card with what it does right now, and can be told something.
    const board = page.getByRole('region', { name: 'Working now' });
    const builder = board.getByRole('article', { name: /^Builder/ }).first();
    await expect(builder).toBeVisible({ timeout: 20_000 });
    // Its pill opens under the pointer.
    await expect(builder.getByRole('button', { name: 'Pause step' })).toBeHidden();
    await builder.hover();
    await expect(builder.getByRole('button', { name: 'Pause step' })).toBeVisible();
    // Milo tells this project's news on his stage, so no popup says it again.
    await expect(page.locator('.auto-popup')).toHaveCount(0);
    await builder.getByRole('button', { name: 'Guide' }).click();
    await expect(builder.getByRole('textbox')).toBeFocused();
    await builder.getByRole('textbox').press('Escape');
    // Milo has his landscape while the team works, makes room when the user writes, and goes back after Escape.
    await onStage(page, 'work');
    // Buttons and cards take their light from the moon on the stage.
    const light = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--light-x'));
    await expect.poll(light).not.toBe('');
    await shot('auto-stage');
    await page.getByLabel('Message to Milo').pressSequentially('Round');
    await onStage(page, 'talk');
    await expect(page.getByText('You approved the plan.')).toBeVisible();
    await shot('auto-typing');
    await page.keyboard.press('Escape');
    await onStage(page, 'work');
    await expect(page.getByLabel('Message to Milo')).toHaveValue('Round');
    await page.getByLabel('Message to Milo').fill('');
    await page.getByRole('button', { name: 'Conversation', exact: true }).click();
    await onStage(page, 'talk');
    await page.getByRole('button', { name: 'Conversation', exact: true }).click();
    await onStage(page, 'work');
    await expect(team).toBeHidden();
    await page.getByRole('button', { name: 'Progress', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Usage' })).toContainText('Allowed per service');
    await expect(team).toContainText('Primary agent');
    await shot('auto-live');
    // In a small window the stage has no room, so the conversation stays; the progress is one click away.
    await page.getByRole('button', { name: 'Close progress' }).click();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 900, height: 640 }));
    await onStage(page, 'talk');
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
    if (!(await team.isVisible())) await page.getByRole('button', { name: 'Progress', exact: true }).click();
    await expect(page.getByRole('region', { name: 'How it looks' }).getByRole('img')).toHaveCount(2, { timeout: 40_000 });
    await shot('auto-browser');
    await expect(status).toContainText('Ready to try', { timeout: 60_000 });
    // Beside the open browser there is no room for it on the stage; Progress always has it.
    if (!(await team.isVisible())) await page.getByRole('button', { name: 'Progress', exact: true }).click();
    await expect(page.getByRole('region', { name: 'The way so far' }).first().getByText('Ready to try')).toBeVisible();
    if (await page.getByRole('button', { name: 'Conversation', exact: true }).isVisible()) await page.getByRole('button', { name: 'Conversation', exact: true }).click();
    await expect(page.getByText('The prototype is ready for you to try.')).toBeInViewport();
    await expect(page.locator('.auto-try').getByRole('button', { name: 'Try it now' })).toBeInViewport();
    await shot('auto-done');
    // Its tab closes like any other.
    await page.getByRole('button', { name: 'Close Tips', exact: true }).click();
    await expect.poll(() => app.evaluate(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getURL().startsWith('http://127.0.0.1')).length)).toBe(0);
    expect([...fakes.codexState().log, ...fakes.claudeState().log].join('\n')).not.toMatch(/auto-(push:accept|Bash:allow)/);
    // Away from the stage the light has its fixed place again.
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await expect.poll(light).toBe('');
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
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'How shall we start?' })).toBeVisible();
    await setUpMilo(page, 'Quick');
    await page.getByLabel('Project statement').fill('Build a small tip calculator that splits a bill between friends.');
    await shot(page, 'auto-start');
    await begin(page);
    const status = page.locator('.auto-status');
    await expect(status).toContainText(/Planning|Building|Repairing|Polishing|Testing/);
    for (const part of ['Planning', 'Building', 'Testing']) await expect(status.locator('.trail')).toContainText(part);
    // The message box stands under Chat, Work and Milo, and an open panel does not push it aside.
    const offCentre = () => page.evaluate(() => {
      const middle = (q: string) => ((b) => b.left + b.width / 2)(document.querySelector(q)!.getBoundingClientRect());
      return Math.abs(middle('.milo-main form') - middle('.interface-mode'));
    });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1700, height: 950 }));
    await expect.poll(offCentre).toBeLessThan(3);
    await page.getByRole('button', { name: 'Progress', exact: true }).click();
    const side = page.getByRole('complementary', { name: 'Progress' });
    await expect(side).toBeVisible();
    await expect.poll(offCentre).toBeLessThan(3);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    await page.getByRole('button', { name: 'Controls', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Who works here' }).getByLabel('Who picks the agents')).toHaveValue('milo');
    await page.getByRole('button', { name: 'Progress', exact: true }).click();
    if (shots) await side.locator('.auto-agents').screenshot({ path: path.join(shots, 'auto-agents.png') });
    await expect(side.locator('.auto-steps').getByText('Tip calculation', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(side.getByText(/Failed:/).first()).toBeVisible({ timeout: 20_000 });
    await shot(page, 'auto-working');

    // Pause ends the turn; Continue goes on.
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(status).toContainText('Paused by you.');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(status).toContainText('Ready to try', { timeout: 60_000 });
    await page.getByRole('button', { name: 'Conversation', exact: true }).click();
    await expect(page.getByText('The prototype is ready for you to try.')).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Summary' }).getByRole('checkbox', { name: /No thousands separator/ })).toBeVisible();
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
    await page.getByRole('button', { name: 'Progress', exact: true }).click();
    await side.getByRole('button', { name: 'Open', exact: true }).last().click();
    await expect(page.getByText('This agent works for Milo.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Back to Milo' }).click();
    await expect(status).toContainText('Ready to try');
    await expect(page.getByText(/^Auto · /)).toHaveCount(0);

    // A question to the primary agent is answered and starts nothing.
    delay(1500);
    await page.getByLabel('Message to Milo').fill('How far are we?');
    await shot(page, 'auto-ask');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.locator('.auto-answering')).toContainText('answers you', { timeout: 10_000 });
    await expect(page.locator('.auto-answering')).toBeInViewport();
    await shot(page, 'auto-answering');
    await expect(page.getByText('All 2 steps done.')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.auto-answering')).toHaveCount(0);
    await shot(page, 'auto-answered');
    await expect(status).toContainText('Ready to try');

    // Feedback starts another round; closing Milo pauses it, and it continues after a restart.
    delay(2500);
    await page.getByLabel('Message to Milo').fill('Please also round to cents.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    // The line of steps always names Planning and Testing, so wait for the work itself.
    await expect(page.locator('.auto-status.is-working')).toBeVisible({ timeout: 15_000 });
    await closeMilo(app);
    delay(100);
    ({ app, page } = await start());
    await expect(page.locator('.auto-status')).toContainText('Milo was closed during the work', { timeout: 20_000 });
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.locator('.auto-status')).toContainText('Ready to try', { timeout: 60_000 });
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
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await setUpMilo(page, 'Quick');
    await page.getByLabel('Project statement').fill('A term planner in parts.');
    await begin(page);
    const board = page.getByRole('region', { name: 'Working now' });
    const builders = board.getByRole('article', { name: /^Builder/ });
    await expect(builders).toHaveCount(1, { timeout: 30_000 });
    delay(15_000);
    await expect(builders).toHaveCount(2, { timeout: 40_000 });
    await expect(board).toContainText('The week part');
    await expect(board).toContainText('The marks part');
    // What the user said about themselves is only suggested, also in the middle of the work.
    const about = page.getByRole('region', { name: 'Memory' });
    await about.getByRole('button', { name: /suggestion/ }).click({ timeout: 40_000 });
    await expect(about).toContainText('Plans everything by the week');
    await shot('auto-memory');
    await about.getByRole('button', { name: 'Remember it' }).click();
    await expect(about).toHaveCount(0);
    const signIns = page.getByRole('region', { name: 'Sign-ins' });
    await expect(signIns).toContainText('Cloud Notes needs your sign-in');
    await shot('auto-team');
    await builders.first().hover();
    await builders.first().getByRole('button', { name: /^More for/ }).click();
    await expect(page.getByRole('menuitem', { name: 'Change model' })).toBeInViewport({ ratio: 1 });
    await shot('auto-team-menu');
    await page.keyboard.press('Escape');
    // Held by the user: the other one goes on.
    await builders.first().hover();
    await builders.first().getByRole('button', { name: 'Pause step' }).click();
    const rests = board.getByRole('article', { name: /^Paused by you/ });
    await expect(rests).toBeVisible();
    await expect(builders).toHaveCount(1);
    delay(300);
    await rests.hover();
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
    await expect(status).toContainText('Ready to try', { timeout: 40_000 });
    expect(existsSync(path.join(project, 'cloud.js'))).toBe(true);
    expect(readFileSync(path.join(project, '.env'), 'utf8')).toContain('NOTES_URL');
    expect(readFileSync(path.join(project, '.gitignore'), 'utf8')).toContain('.env');
    // Each agent knew the project's notes, also the ones that worked in a copy of it.
    const inputs = [fakes.codexDir, fakes.claudeDir].map((d) => path.join(d, 'inputs.txt')).filter(existsSync).flatMap((f) => readFileSync(f, 'utf8').split(/^=== .*$/m));
    for (const part of ['week', 'marks']) expect(inputs.find((x) => x.includes(`TEAMPART ${part}.`) && !x.includes('# Now:'))).toContain('Weeks start on Monday.');
    // The run is in the project's memory, for whoever works here next.
    const memory = await page.evaluate(async () => (await (window as any).milo.invoke('memory.page')).value.projects.find((p: { entries: unknown[] }) => p.entries.length));
    expect(memory.entries.map((e: { kind: string }) => e.kind)).toEqual(expect.arrayContaining(['state', 'fact']));
    expect(JSON.stringify(memory)).not.toContain('notes.example');
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
