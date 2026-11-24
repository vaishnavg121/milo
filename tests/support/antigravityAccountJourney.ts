import { expect, type ElectronApplication } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { fakeAgyEnvironment, installFakeAgy } from './fakeAgy';

/**
 * End-to-end Antigravity account journey through Milo's real main process, IPC, PTY terminal
 * and ACP code. Only the CLI is a test double (tests/fixtures/fake-agy), installed at Google's
 * default location so ordinary discovery finds it. The system browser and native dialogs are
 * recorded instead of shown. No Google service or model is contacted.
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
  let app = await launch(env);
  try {
    let page = await app.firstWindow();
    await app.evaluate(({ dialog, shell }, folder) => {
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
    const journey = () => app.evaluate(() => (globalThis as any).journey);

    const draft = 'Keep this draft through Antigravity setup.';
    await page.getByLabel('Draft message').fill(draft);
    await page.evaluate(async () => {
      const r = await (window as any).milo.invoke('workspace.open', {});
      if (!r.ok) throw Error(r.error);
    });

    // Picker → Antigravity → Connect opens one dialog in place.
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Choose model', exact: true });
    await picker.getByRole('button', { name: 'Antigravity', exact: true }).click();
    await picker.getByRole('button', { name: 'Connect Antigravity', exact: true }).click();
    const connect = page.getByRole('dialog', { name: 'Connect Antigravity' });
    await expect(connect).toBeVisible();
    // The existing CLI is found at the default location without PATH: no installer.
    await expect(connect.getByText('Antigravity CLI 1.5.16 found')).toBeVisible();

    // Personal account: real PTY sign-in with the CLI's own link and exit code.
    await connect.getByRole('tab', { name: 'Personal Google account' }).click();
    await expect(connect.getByText(/don’t allow third-party apps like Milo/)).toBeVisible();
    await connect.getByRole('button', { name: 'Sign in with Google', exact: true }).click();
    await expect(connect.getByText(/Google sign-in opened in your browser/)).toBeVisible({ timeout: 20000 });
    const opened = (await journey()).opened as string[];
    expect(opened).toHaveLength(1);
    expect(new URL(opened[0]).host).toBe('accounts.google.com');
    expect(new URL(opened[0]).searchParams.get('client_id')).toBe('fake-agy-fixture');
    expect((await journey()).prompts).toHaveLength(0);
    const terminal = connect.locator('.setup-terminal .xterm');
    await expect(terminal).toBeVisible();
    await expect(connect.locator('.setup-terminal')).toContainText('paste the authorization code');
    if (evidence) await page.screenshot({ path: path.join(evidence, 'sign-in-terminal.png') });
    await terminal.click();
    await page.keyboard.type('fixture-code-42');
    await page.keyboard.press('Enter');
    await expect(connect.getByText('Signed in. Antigravity CLI completed Google sign-in.')).toBeVisible({ timeout: 20000 });
    expect(fake.state().signedIn).toBe('consumer');
    expect(fake.state().log).toContain('login-completed');

    // Work account: the official CLI runs the browser sign-in; Milo continues on its own.
    await connect.getByRole('tab', { name: 'Work account' }).click();
    await connect.getByRole('button', { name: 'Sign in with Google', exact: true }).click();
    await expect(connect.getByText(/opened Google sign-in in your browser/)).toBeVisible();
    await expect.poll(() => fake.state().log.includes('browser-opened'), { timeout: 20000 }).toBe(true);
    fake.set('business');
    // Success returns to the picker with the connection’s real models.
    await expect(connect).toBeHidden({ timeout: 20000 });
    await expect(picker).toBeVisible();
    await picker.getByRole('option', { name: /Gemini 4 Hydrogen/ }).click();
    await expect.poll(() => fake.state().log.includes('set:model=gemini-4-hydrogen')).toBe(true);
    await expect(page.getByRole('button', { name: 'Choose Antigravity model', exact: true })).toContainText('Gemini 4 Hydrogen');
    await expect(page.getByLabel('Draft message')).toHaveValue(draft);
    // Milo never used the stored personal sign-in.
    expect(fake.state().log.filter((l) => l.startsWith('unauthenticated-session'))).toEqual([]);
    expect(fake.state().log).toContain('authenticate:oauth-business');
    if (evidence) await page.screenshot({ path: path.join(evidence, 'enterprise-models.png') });

    // Settings → Antigravity → Sign Out: confirmed, official logout, verified.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    const account = page.getByRole('region', { name: 'Antigravity CLI Google account' });
    await account.getByRole('button', { name: 'Sign Out', exact: true }).click();
    await expect(account.getByText(/Signed out\. Antigravity CLI confirmed/)).toBeVisible({ timeout: 20000 });
    const prompt = (await journey()).prompts.at(-1);
    expect(prompt.title).toBe('Sign out of Antigravity?');
    expect(prompt.detail).toContain('1 open Gemini Enterprise conversation');
    expect(fake.state().signedIn).toBe('none');
    expect(fake.state().log).toContain('logout');
    if (evidence) await page.screenshot({ path: path.join(evidence, 'signed-out.png') });

    // Restart: no saved "connected" flag is restored; status is re-evaluated.
    await app.close();
    app = await launch(env);
    page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await expect(
      page.getByRole('region', { name: 'Antigravity CLI Google account' }).getByText(/Not checked yet/),
    ).toBeVisible();
  } finally {
    await app.close().catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 }).catch(() => {});
  }
}
