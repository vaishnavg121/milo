// v0.10.5: OAuth sign-in for a remote MCP server through the Plugins page. The fixture runs a minimal
// OAuth authorization server; "the browser" (shell.openExternal, replaced in the test) follows the
// sign-in page's redirect back to Milo's one-time loopback address. No real service is contacted.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';

const out = 'artifacts/v0.10.5-verification/plugins';
const fixture = path.resolve('tests/fixtures/mcp/fixture-server.mjs');

test('OAuth plugin: authentication required, sign in through the browser, ready with tools, sign out', async () => {
  test.setTimeout(180000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-0105-oauth-'));
  const server = spawn(process.execPath, [fixture, 'http', '0'], { env: { ...process.env, FIXTURE_OAUTH: '1' } });
  const port = await new Promise<number>((resolve) => server.stdout.on('data', (d) => { const m = String(d).match(/listening (\d+)/); if (m) resolve(Number(m[1])); }));
  const app = await electron.launch({ args: ['.'], env: environment(path.join(root, 'data')) });
  const page = await app.firstWindow();
  try {
    await app.evaluate(({ shell, net }) => {
      (globalThis as any).opened = [];
      shell.openExternal = (async (url: string) => {
        (globalThis as any).opened.push(url);
        await net.fetch(url, { redirect: 'follow' });
      }) as any;
    });
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Plugins', exact: true }).click();
    const view = page.locator('.plugins-view');
    await view.getByRole('tab', { name: 'Custom' }).click();
    await view.getByLabel('Server name').fill('Team docs');
    await view.getByLabel('Server type').selectOption('http');
    await view.getByLabel('Server address').fill(`http://127.0.0.1:${port}/mcp`);
    await view.getByRole('button', { name: 'Review and add' }).click();
    await page.getByRole('dialog', { name: 'Add Team docs' }).getByRole('button', { name: 'Add and test' }).click();
    const card = view.getByRole('listitem', { name: 'Team docs plugin' });
    await expect(card).toContainText('Authentication required', { timeout: 30000 });
    const signIn = card.getByRole('group', { name: 'Team docs sign-in' });
    await expect(signIn.getByRole('button', { name: 'Sign in' })).toBeVisible();
    expect(await app.evaluate(() => (globalThis as any).opened.length)).toBe(0);
    await signIn.getByRole('button', { name: 'Sign in' }).click();
    await expect(card).toContainText('Ready', { timeout: 30000 });
    await expect(signIn).toContainText('Signed in');
    await expect(card.getByLabel('Team docs tools')).toContainText('echo');
    const opened = await app.evaluate(() => (globalThis as any).opened as string[]);
    expect(opened).toHaveLength(1);
    expect(new URL(opened[0]).searchParams.get('code_challenge_method')).toBe('S256');
    const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'));
    await writeFile(`${out}/13-oauth-signed-in.png`, Buffer.from(png, 'base64'));
    // The token never reaches the window.
    const listed = await page.evaluate(async () => JSON.stringify((await (window as any).milo.invoke('plugins.list', undefined)).value));
    expect(listed).not.toMatch(/access-\d|refresh-\d/);
    await signIn.getByRole('button', { name: 'Sign out' }).click();
    await expect(card).toContainText('Authentication required', { timeout: 15000 });
  } finally {
    server.kill();
    await app.close();
  }
});
