// Sharing one chat through a private repository at GitHub: two real windows and main processes, and a stand-in for
// GitHub on this computer. Nothing reaches the real one.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { Repositories } from '../fixtures/githubRepositories';
import { closeMilo, environment, miloUnderTest } from './helpers';

const shots = process.env.MILO_SHOTS;
const taken = async (page: Page, name: string) => void (shots && (await page.waitForTimeout(600), await page.screenshot({ path: path.join(shots, `github-${name}.png`) })));

test('two people share one chat through a private repository at GitHub, and what is left of it at the end', async () => {
  test.setTimeout(240_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-sharing-git-'));
  const github = new Repositories('asha-k', 'riya-dev');
  const server = createServer((request, response) => {
    const login = { 'Bearer stand-in-for-asha': 'asha-k', 'Bearer stand-in-for-riya': 'riya-dev' }[request.headers.authorization || ''];
    let body = '';
    request.on('data', (b) => (body += b)).on('end', () => {
      const a = login ? github.answer(login, request.method!, request.url!, body && JSON.parse(body), request.headers['if-none-match']) : { status: 401, value: { message: 'Bad credentials' } };
      response.writeHead(a.status, { 'content-type': 'application/json', ...('etag' in a && a.etag ? { etag: a.etag } : {}) }).end(a.status === 204 || a.status === 304 ? undefined : JSON.stringify(a.value ?? {}));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const milo = async (who: 'asha' | 'riya') => {
    const config = path.join(root, `${who}.gitconfig`);
    await writeFile(config, `[credential]\n\thelper = "!f() { echo username=${who}; echo password=stand-in-for-${who}; }; f"\n`);
    const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env: { ...environment(path.join(root, who)), MILO_TEST_GITHUB: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: '1' } });
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 980 }));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return { app, page, errors };
  };
  for (const who of ['asha', 'riya']) await mkdir(path.join(root, who), { recursive: true });
  const repo = new Repository(path.join(root, 'asha', 'milo.sqlite3'));
  const chat = repo.createChat('A page for the bakery');
  repo.addRuntimeMessage(chat.id, 'user', 'Make the opening hours easier to find.', { runtime: 'codex' });
  repo.addRuntimeMessage(chat.id, 'assistant', 'The hours stand at the top now.', { runtime: 'codex' });
  repo.saveSetting('ui.route', { page: 'chat', id: chat.id });
  repo.close();
  const a = await milo('asha');
  const b = await milo('riya');
  try {
    await a.page.getByRole('button', { name: 'Chat actions' }).click();
    await a.page.getByRole('menuitem', { name: 'Collaborators', exact: true }).click();
    const dialog = a.page.getByRole('dialog', { name: 'Add collaborators' });
    await dialog.getByLabel('Your name, as the others see it').fill('Asha');
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await dialog.getByRole('radio', { name: /In a private repository at GitHub/ }).check();
    const start = dialog.getByRole('button', { name: 'Share and invite' });
    await expect(start).toBeDisabled();
    await dialog.getByRole('button', { name: 'Sign in to GitHub' }).click();
    await dialog.getByLabel('Their name at GitHub').fill('riya-dev');
    await taken(a.page, '1-before');
    await start.click();
    const shared = a.page.getByRole('dialog', { name: 'Collaborators', exact: true });
    await expect(shared).toContainText('Everything is sent', { timeout: 30_000 });
    await expect(shared).toContainText('“riya-dev”, whom Milo also invited to the repository');
    await taken(a.page, '2-invite');
    expect([...github.all.keys()]).toEqual([expect.stringMatching(/^asha-k\/milo-shared-[0-9a-f]{12}$/)]);
    const link = await a.page.evaluate(async () => (await (window as any).milo.invoke('share.view', undefined)).value.mine[0].invites[0].link as string);

    await b.page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'sharing' } })));
    const settings = b.page.locator('.sharing-settings');
    await settings.getByLabel('Your name, as the others see it').first().fill('Riya');
    await settings.getByRole('button', { name: 'Save name' }).first().click();
    await settings.getByLabel('Invitation').fill(link);
    await expect(settings.getByRole('button', { name: 'Open', exact: true })).toBeDisabled();
    await taken(b.page, '3-join');
    await settings.getByRole('button', { name: 'Sign in to GitHub' }).click();
    await settings.getByRole('button', { name: 'Open', exact: true }).click();
    const page = b.page.locator('.shared-page');
    const digits = page.locator('.phone-check');
    await expect(digits).toHaveText(/^\d{3} \d{3}$/, { timeout: 60_000 });
    await expect(shared.locator('.phone-check')).toHaveText((await digits.textContent())!, { timeout: 30_000 });
    await shared.getByRole('button', { name: 'Yes, add them' }).click();
    await expect(shared.getByRole('list', { name: 'People who can read it' })).toContainText('riya-dev at GitHub', { timeout: 30_000 });
    await expect(page).toContainText('Make the opening hours easier to find.', { timeout: 60_000 });
    await taken(a.page, '4-shared');

    await shared.getByRole('button', { name: 'Stop sharing' }).click();
    await shared.getByRole('button', { name: 'Stop and delete' }).click();
    await expect.poll(() => github.reachable([...github.all.keys()][0]).includes('pieces/'), { timeout: 30_000 }).toBe(false);
    await expect(page).toContainText('Asha stopped sharing. What you received stays here.', { timeout: 60_000 });
    await a.page.keyboard.press('Escape');
    await a.page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'sharing' } })));
    const left = a.page.locator('.sharing-settings');
    await expect(left).toContainText('Milo emptied this one');
    await taken(a.page, '5-left');
    await left.getByRole('button', { name: 'It is deleted' }).click();
    await expect(left).not.toContainText('Milo emptied this one');
    expect([...a.errors, ...b.errors]).toEqual([]);
  } finally {
    await closeMilo(a.app);
    await closeMilo(b.app);
    server.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
