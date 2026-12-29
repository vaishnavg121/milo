import { openPage } from './ui';
import { expect, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { fakeAgyEnvironment, installFakeAgy } from './fakeAgy';
import { openCliModelPicker, pickAgent } from './choices';

/**
 * End-to-end Antigravity journey through Milo's real main process, IPC, ConPTY terminals and
 * ACP client. Only the CLI is a test double (STUB: tests/fixtures/fake-agy), installed at
 * Google's default path so ordinary discovery finds it. The system browser and native
 * dialogs are recorded instead of shown. No Google service or model is contacted.
 */
export async function antigravityAccountJourney(
  launch: (env: Record<string, string>) => Promise<ElectronApplication>,
  evidence?: string,
) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-account-journey-'));
  const data = path.join(root, 'data');
  const local = path.join(root, 'Local App Data');
  const project = path.join(root, 'disposable project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'calculator.py'), 'def add(a, b):\n    return a + b\n');
  const fake = installFakeAgy(local, 'none');
  const env = fakeAgyEnvironment(environment(data), local);
  if (evidence) await mkdir(evidence, { recursive: true });
  const stub = (app: ElectronApplication) =>
    app.evaluate(({ dialog, shell }, folder) => {
      const g = globalThis as any;
      g.journey = { opened: [] as string[], prompts: [] as { title: string; detail: string }[] };
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = (async (_w: unknown, o: any) => {
        g.journey.prompts.push({ title: o.title, detail: o.detail });
        return { response: 1, checkboxChecked: false };
      }) as any;
      shell.openExternal = async (url: string) => {
        g.journey.opened.push(url);
      };
    }, project);
  const tabs = (page: Page, name: string) =>
    page.getByRole('region', { name: 'Dockable workspace' }).getByRole('tab', { name, exact: true });
  const screen = (page: Page) => page.locator('.dock-pane-body:visible .xterm-accessibility, .xterm-accessibility:visible').first();
  let app = await launch(env);
  try {
    let page = await app.firstWindow();
    await stub(app);
    const journey = () => app.evaluate(() => (globalThis as any).journey);
    const draft = 'Keep this draft through Antigravity setup.';
    await page.getByLabel('Draft message').fill(draft);

    // Picker → Antigravity → Connect opens one dialog in place; the CLI is found at its default path.
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Choose model', exact: true });
    await pickAgent(picker, 'Antigravity');
    await openCliModelPicker(page.getByRole('button', { name: 'Choose Antigravity model', exact: true }));
    await picker.getByRole('button', { name: 'Connect Antigravity', exact: true }).click();
    const connect = page.getByRole('dialog', { name: 'Connect Antigravity' });
    await expect(connect.getByText('Antigravity CLI 1.5.16 found')).toBeVisible();
    await connect.getByRole('tab', { name: 'Personal Google account' }).click();
    await expect(connect.getByText(/don’t allow third-party apps like Milo/)).toBeVisible();
    await expect(connect.getByText(/opens in your Work terminal\. Type \/logout there/)).toBeVisible();
    await expect(connect.locator('.xterm')).toHaveCount(0); // No terminal inside the dialog.
    if (evidence) await page.screenshot({ path: path.join(evidence, 'connect-dialog.png') });

    // No folder is open: Milo asks for one instead of using a temp folder, then continues.
    await connect.getByRole('button', { name: 'Open Antigravity CLI', exact: true }).click();
    await expect(connect.getByText('Open a folder to use Antigravity CLI.', { exact: false })).toBeVisible();
    expect(fake.state().log.filter((l) => l.startsWith('interactive-start'))).toEqual([]);
    await connect.getByRole('button', { name: 'Open Folder', exact: true }).click();

    // The CLI opens as a focused Work tools tab in the open folder; the dialog is gone.
    await expect(connect).toBeHidden({ timeout: 20000 });
    await expect(tabs(page, 'Antigravity CLI')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Work', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(screen(page)).toContainText('Do you trust the files in', { timeout: 20000 });
    await expect.poll(() => fake.state().log.find((l) => l.startsWith('interactive-start'))).toBe(`interactive-start:${project}`);
    await expect(page.locator('.antigravity-terminal-toolbar .terminal-cwd')).toHaveText(project);
    await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('.xterm')))).toBe(true);
    // Milo never answers the CLI's trust prompt.
    await page.waitForTimeout(500);
    expect(fake.state().log.filter((l) => l.startsWith('input:'))).toEqual([]);
    await expect(page.getByLabel('Antigravity draft message')).toHaveValue(draft);
    if (evidence) await page.screenshot({ path: path.join(evidence, 'cli-work-tab.png') });

    // Asking again (from the + menu) focuses the same running tab instead of a duplicate.
    await tabs(page, 'Files').click().catch(() => {});
    await page.getByRole('button', { name: 'Open a tool', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Antigravity CLI' }).click();
    await expect(tabs(page, 'Antigravity CLI')).toHaveAttribute('aria-selected', 'true');
    await expect(tabs(page, 'Antigravity CLI')).toHaveCount(1);
    expect(fake.state().log.filter((l) => l.startsWith('interactive-start'))).toHaveLength(1);

    // The user's own keystrokes reach the CLI; /exit leaves the tab with Restart and Close.
    await page.locator('.xterm:visible').first().click();
    await page.keyboard.type('/exit');
    await page.keyboard.press('Enter');
    const exitLine = page.getByText('Antigravity CLI exited with code 0.');
    await expect(exitLine).toBeVisible({ timeout: 20000 });
    expect(fake.state().log).toContain('input:/exit');
    if (evidence) await page.screenshot({ path: path.join(evidence, 'cli-exited.png') });
    await page.getByRole('button', { name: 'Restart', exact: true }).click();
    await expect(exitLine).toBeHidden({ timeout: 20000 });
    await expect.poll(() => fake.state().log.filter((l) => l.startsWith('interactive-start')).length).toBe(2);
    await expect(tabs(page, 'Antigravity CLI')).toHaveCount(1);

    // Closing a running CLI asks first; keeping it changes nothing, closing ends it.
    await page.getByRole('button', { name: 'Close Antigravity CLI', exact: true }).click();
    await page.getByRole('button', { name: 'Keep terminal', exact: true }).click();
    await expect(tabs(page, 'Antigravity CLI')).toHaveCount(1);
    await page.getByRole('button', { name: 'Close Antigravity CLI', exact: true }).click();
    await page.getByRole('button', { name: 'Close terminal', exact: true }).click();
    await expect(tabs(page, 'Antigravity CLI')).toHaveCount(0);

    // Sign in with Google from Settings: a Work tools tab runs `agy acp --login` in Milo's folder.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Antigravity');
    await page
      .getByRole('region', { name: 'Antigravity CLI Google account' })
      .getByRole('button', { name: 'Sign in with Google', exact: true })
      .click();
    await expect(tabs(page, 'Antigravity sign-in')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 });
    await expect(screen(page)).toContainText('paste the authorization code', { timeout: 20000 });
    await expect.poll(async () => ((await journey()).opened as string[]).length, { timeout: 20000 }).toBe(1);
    const opened = (await journey()).opened as string[];
    expect(new URL(opened[0]).host).toBe('accounts.google.com');
    if (evidence) await page.screenshot({ path: path.join(evidence, 'signin-work-tab.png') });
    await page.locator('.xterm:visible').first().click();
    await page.keyboard.type('fixture-code-42');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Signed in to Antigravity CLI.')).toBeVisible({ timeout: 20000 });
    await expect(page.getByText('Antigravity sign-in exited with code 0.')).toBeVisible();
    expect(fake.state().signedIn).toBe('consumer');

    // Work account: the CLI's browser step completes and Milo returns to the picker with models.
    const native = page.getByRole('button', { name: 'Choose Antigravity model', exact: true });
    await openCliModelPicker(native);
    await picker.getByRole('button', { name: 'Connect Antigravity', exact: true }).click();
    await connect.getByRole('tab', { name: 'Work account' }).click();
    await connect.getByRole('button', { name: 'Sign in with Google', exact: true }).click();
    await expect.poll(() => fake.state().log.includes('browser-opened'), { timeout: 20000 }).toBe(true);
    fake.set('business');
    await expect(connect).toBeHidden({ timeout: 20000 });
    await openCliModelPicker(native);
    await picker.getByRole('option', { name: /Gemini 4 Hydrogen/ }).click();
    await expect.poll(() => fake.state().log.includes('set:model=gemini-4-hydrogen')).toBe(true);
    await expect(page.getByLabel('Antigravity draft message')).toHaveValue(draft);
    expect(fake.state().log.filter((l) => l.startsWith('unauthenticated-session'))).toEqual([]);

    // Sign Out in Settings: confirmed, official logout, verified.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Antigravity');
    const account = page.getByRole('region', { name: 'Antigravity CLI Google account' });
    await account.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(account.getByText(/Signed out\. Antigravity CLI confirmed/)).toBeVisible({ timeout: 20000 });
    expect((await journey()).prompts.at(-1).detail).toContain('1 open Gemini Enterprise conversation');
    expect(fake.state().signedIn).toBe('none');

    // Open the CLI again, then restart Milo: nothing is shown as running or signed in.
    await account.getByRole('button', { name: 'Open Antigravity CLI', exact: true }).click();
    await expect(tabs(page, 'Antigravity CLI')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 });
    await app.close();
    app = await launch(env);
    page = await app.firstWindow();
    await stub(app);
    const restoredCli = tabs(page, 'Antigravity CLI');
    if (await page.getByRole('button', { name: 'Tools', exact: true }).isVisible().catch(() => false))
      await page.getByRole('button', { name: 'Tools', exact: true }).click();
    if (await restoredCli.count()) {
      await restoredCli.click();
      await expect(page.getByText('Antigravity CLI is not running.', { exact: false })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Antigravity');
    await expect(
      page.getByRole('region', { name: 'Antigravity CLI Google account' }).getByText(/Not checked yet/),
    ).toBeVisible();
  } finally {
    await app.close().catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 }).catch(() => {});
  }
}
