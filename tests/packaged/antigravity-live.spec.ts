import { openPage } from '../support/ui';
import { test, expect, _electron as electron } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';

/**
 * Opt-in live checks against the REAL installed Antigravity CLI (MILO_LIVE_ANTIGRAVITY=1).
 * - Never sends a model prompt and never changes the CLI's Google sign-in: the real
 *   `agy acp --login` is started, Milo's captured link is checked, then it is cancelled.
 * - The API-key check needs GEMINI_API_KEY in the environment and reads metadata only.
 */
const live = process.env.MILO_LIVE_ANTIGRAVITY === '1';
const exe = () => process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');
const signedIn = () => {
  try {
    return execFileSync('cmdkey', ['/list:LegacyGeneric:target=gemini:antigravity'], { encoding: 'utf8' }).includes('Target:');
  } catch {
    return false;
  }
};

test('live: real CLI is detected, real sign-in link is captured, cancel leaves the sign-in untouched', async () => {
  test.skip(!live, 'Set MILO_LIVE_ANTIGRAVITY=1 to run against the installed CLI.');
  test.setTimeout(180000);
  const before = signedIn();
  const root = await mkdtemp(path.join(tmpdir(), 'milo-live-'));
  const env = environment(path.join(root, 'data'));
  // Stale PATH: hide the CLI from the process PATH; Milo must still find it.
  for (const key of Object.keys(env))
    if (key.toLowerCase() === 'path') env[key] = env[key].split(';').filter((d) => !/agy[\\/]bin/i.test(d)).join(';');
  const app = await electron.launch({ executablePath: exe(), env });
  const out = 'evidence/local/076/live';
  await mkdir(out, { recursive: true });
  try {
    await app.evaluate(({ shell }) => {
      (globalThis as any).opened = [];
      shell.openExternal = async (url: string) => void (globalThis as any).opened.push(url);
    });
    const page = await app.firstWindow();
    const detected = await page.evaluate(async () => {
      const r = await (window as any).milo.invoke('antigravity.detect', undefined);
      if (!r.ok) throw Error(r.error);
      return r.value;
    });
    expect(detected.installed && detected.compatible).toBe(true);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Antigravity');
    const account = page.getByRole('region', { name: 'Antigravity CLI Google account' });
    await account.getByRole('button', { name: 'Sign in with Google', exact: true }).click();
    // Sign-in runs in its own Work tools tab; the link opens in the (recorded) system browser.
    const signinTab = page.getByRole('region', { name: 'Dockable workspace' }).getByRole('tab', { name: 'Antigravity sign-in', exact: true });
    await expect(signinTab).toHaveAttribute('aria-selected', 'true', { timeout: 30000 });
    await expect.poll(async () => ((await app.evaluate(() => (globalThis as any).opened)) as string[]).length, { timeout: 30000 }).toBe(1);
    const opened: string[] = await app.evaluate(() => (globalThis as any).opened);
    const url = new URL(opened[0]);
    expect(url.origin).toBe('https://accounts.google.com');
    await page.screenshot({ path: `${out}/real-sign-in-terminal.png` });
    // Cancel by closing the running tab: Milo asks first, then ends the CLI.
    await page.getByRole('button', { name: 'Close Antigravity sign-in', exact: true }).click();
    await page.getByRole('button', { name: 'Close terminal', exact: true }).click();
    await expect
      .poll(async () => (await page.evaluate(async () => (await (window as any).milo.invoke('antigravity.cliAccount', { action: 'state' })).value.phase)), { timeout: 20000 })
      .toBe('cancelled');
    await writeFile(
      `${out}/sign-in-facts.json`,
      JSON.stringify(
        {
          cliVersion: detected.version,
          foundWithoutProcessPath: true,
          authorizationOrigin: url.origin,
          authorizationPath: url.pathname,
          browserLaunchRecordedNotShown: true,
          cancelled: true,
          signInEntryBefore: before,
          signInEntryAfter: signedIn(),
          modelPrompts: 0,
        },
        null,
        2,
      ),
    );
    expect(signedIn()).toBe(before);
  } finally {
    await app.close().catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }).catch(() => {});
  }
});

test('live: API-key connection loads its own models with explicit authentication and no prompt', async () => {
  test.skip(!live || !process.env.GEMINI_API_KEY, 'Needs MILO_LIVE_ANTIGRAVITY=1 and GEMINI_API_KEY.');
  test.setTimeout(180000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-live-key-'));
  const project = path.join(root, 'calculator project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'calculator.py'), 'def add(a, b):\n    return a + b\n');
  const app = await electron.launch({ executablePath: exe(), env: environment(path.join(root, 'data')) });
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    const page = await app.firstWindow();
    await page.getByLabel('Draft message').fill('Draft kept while connecting.');
    await page.evaluate(async () => {
      const r = await (window as any).milo.invoke('workspace.open', {});
      if (!r.ok) throw Error(r.error);
    });
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Choose model', exact: true });
    await picker.getByRole('button', { name: 'Other providers' }).click();
    await picker.getByRole('button', { name: 'Antigravity', exact: true }).click();
    await picker.getByRole('button', { name: 'Connect Antigravity', exact: true }).click();
    // The environment key is the legacy connection: Milo connects without asking again.
    await expect(picker.getByRole('listbox', { name: 'Models' }).getByRole('option').first()).toBeVisible({ timeout: 60000 });
    const models = await picker.getByRole('listbox', { name: 'Models' }).getByRole('option').allInnerTexts();
    await page.screenshot({ path: 'evidence/local/076/live/api-key-models.png' });
    await writeFile(
      'evidence/local/076/live/api-key-facts.json',
      JSON.stringify({ models: models.map((m) => m.split('\n')[0]), modelPrompts: 0 }, null, 2),
    );
    expect(models.length).toBeGreaterThan(0);
    await expect(page.getByLabel(/[Dd]raft message/)).toHaveValue('Draft kept while connecting.');
  } finally {
    await app.close().catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }).catch(() => {});
  }
});

test('live: real CLI opens in a Work tools tab in the open folder and reaches its own trust prompt', async () => {
  test.skip(!live, 'Set MILO_LIVE_ANTIGRAVITY=1 to run against the installed CLI.');
  test.setTimeout(180000);
  const before = signedIn();
  const root = await mkdtemp(path.join(tmpdir(), 'milo-live-tab-'));
  const project = path.join(root, 'live calculator project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'calculator.py'), 'def add(a, b):\n    return a + b\n');
  const env = environment(path.join(root, 'data'));
  delete env.GEMINI_API_KEY; // No Milo connection: the picker must offer Connect.
  const app = await electron.launch({ executablePath: exe(), env });
  const out = 'evidence/local/077/live';
  await mkdir(out, { recursive: true });
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    const page = await app.firstWindow();
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Choose model', exact: true });
    await picker.getByRole('button', { name: 'Other providers' }).click();
    await picker.getByRole('button', { name: 'Antigravity', exact: true }).click();
    await picker.getByRole('button', { name: 'Connect Antigravity', exact: true }).click();
    const connect = page.getByRole('dialog', { name: 'Connect Antigravity' });
    await connect.getByRole('tab', { name: 'Personal Google account' }).click();
    await page.screenshot({ path: `${out}/connect-dialog.png` });
    await connect.getByRole('button', { name: 'Open Antigravity CLI', exact: true }).click();
    await connect.getByRole('button', { name: 'Open Folder', exact: true }).click();
    const tab = page.getByRole('region', { name: 'Dockable workspace' }).getByRole('tab', { name: 'Antigravity CLI', exact: true });
    await expect(tab).toHaveAttribute('aria-selected', 'true', { timeout: 30000 });
    const screen = page.locator('.xterm-accessibility:visible').first();
    await expect(screen).toContainText(/trust/i, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const text = (await screen.innerText()).replace(/\s+\n/g, '\n');
    await page.screenshot({ path: `${out}/real-cli-trust-prompt.png` });
    await writeFile(`${out}/trust-prompt.txt`, text);
    expect(await page.locator('.antigravity-terminal-toolbar .terminal-cwd').innerText()).toBe(project);
    // Leave without trusting the folder. Keys are set from the real prompt's own options.
    for (const key of (process.env.MILO_LIVE_EXIT_KEYS || '').split(',').filter(Boolean)) {
      await page.keyboard.press(key);
      await page.waitForTimeout(400);
    }
    if (process.env.MILO_LIVE_EXIT_KEYS) {
      await expect(page.getByText(/Antigravity CLI exited with code \d+\./)).toBeVisible({ timeout: 30000 });
      await page.screenshot({ path: `${out}/real-cli-exited.png` });
    }
    expect(signedIn()).toBe(before);
  } finally {
    await app.close().catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }).catch(() => {});
  }
});
