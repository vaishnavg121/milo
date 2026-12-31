// Sharing one chat between two Milos of two people: both real windows and main processes, through the real relay in
// Cloudflare's own runtime on this computer. No agent and no real account takes part.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment, miloUnderTest } from './helpers';

const shots = process.env.MILO_SHOTS;
async function relay() {
  const child = spawn(process.execPath, ['--import', 'tsx', process.env.MILO_SERVE || 'test/serve.ts'], { cwd: path.resolve(process.env.MILO_REPO || '.', 'relay'), stdio: ['ignore', 'pipe', 'inherit'] });
  const url = await new Promise<string>((done, failed) => {
    child.stdout.once('data', (line) => done(String(line).trim()));
    child.once('exit', () => failed(Error('The relay did not start.')));
  });
  return { url, stop: () => child.kill() };
}
async function milo(data: string) {
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env: environment(data) });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 }));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { app, page, errors };
}
const shot = async (page: Page, name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `share-${name}.png`) })));

test('two people share one chat: invitation, six digits, reading along, and the end of it', async () => {
  test.setTimeout(180_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-sharing-'));
  const [mine, theirs] = [path.join(root, 'asha'), path.join(root, 'riya')];
  for (const folder of [mine, theirs]) await mkdir(folder, { recursive: true });
  const repo = new Repository(path.join(mine, 'milo.sqlite3'));
  const chat = repo.createChat('A page for the bakery');
  repo.addRuntimeMessage(chat.id, 'user', 'Make the opening hours easier to find.', { runtime: 'codex' });
  repo.addRuntimeMessage(chat.id, 'assistant', 'The hours stand at the top now.\n\n- Monday to Friday, 7 to 18\n- Saturday, 8 to 14', {
    runtime: 'codex', toolEvents: [{ id: 'c', name: 'Command', status: 'completed', target: 'npm test', detail: '', kind: 'command', command: 'npm test', exitCode: 0 }, { id: 'f', name: 'Edited', status: 'completed', target: 'index.html', detail: '', kind: 'file', paths: ['index.html'] }],
  });
  repo.saveSetting('ui.route', { page: 'chat', id: chat.id });
  repo.close();
  const far = await relay();
  const a = await milo(mine);
  const b = await milo(theirs);
  try {
    await a.page.getByRole('button', { name: 'Chat actions' }).click();
    await a.page.getByRole('menuitem', { name: 'Share', exact: true }).click();
    const dialog = a.page.getByRole('dialog', { name: 'Share this chat' });
    await expect(dialog).toContainText('2 messages');
    await expect(dialog.getByRole('button', { name: 'Share and invite' })).toBeDisabled();
    await dialog.getByLabel('Your name, as the others see it').fill('Asha');
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await dialog.getByLabel('Your Cloudflare address').fill(far.url);
    await shot(a.page, '1-before');
    await dialog.getByRole('button', { name: 'Save address' }).click();
    await dialog.getByRole('button', { name: 'Share and invite' }).click();
    const shared = a.page.getByRole('dialog', { name: 'Shared chat' });
    await expect(shared).toContainText('Everything is sent');
    await shot(a.page, '2-invite');
    const link = await a.page.evaluate(async () => (await (window as any).milo.invoke('share.view', undefined)).value.mine[0].invites[0].link as string);

    await b.page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'sharing' } })));
    const settings = b.page.locator('.sharing-settings');
    await settings.getByLabel('Your name, as the others see it').first().fill('Riya');
    await settings.getByRole('button', { name: 'Save name' }).first().click();
    await settings.getByLabel('Invitation').fill(`Here you go: ${link}`);
    await shot(b.page, '3-join');
    await settings.getByRole('button', { name: 'Open', exact: true }).click();

    const page = b.page.locator('.shared-page');
    const digits = page.locator('.phone-check');
    await expect(digits).toHaveText(/^\d{3} \d{3}$/);
    await expect(shared.locator('.phone-check')).toHaveText((await digits.textContent())!);
    await expect(page).not.toContainText('opening hours');
    await shot(a.page, '4-owner');
    await shot(b.page, '5-friend');
    await shared.getByRole('button', { name: 'Yes, add them' }).click();
    await expect(shared.getByRole('list', { name: 'People who can read it' })).toContainText('Riya');
    await expect(page).toContainText('Make the opening hours easier to find.');
    await expect(page).toContainText('1 command, 1 changed file');
    await expect(b.page.locator('.sidebar')).toContainText('Shared with you');
    // There is nothing to write in, and the chat is in none of the friend's own lists.
    await expect(b.page.locator('main textarea')).toHaveCount(0);
    expect(await b.page.evaluate(async () => (await (window as any).milo.invoke('snapshot', undefined)).value.chats.length)).toBe(0);
    await shot(a.page, '6-shared');
    await shot(b.page, '7-reading');

    await shared.getByRole('button', { name: 'Stop sharing' }).click();
    await shared.getByRole('button', { name: 'Stop and delete' }).click();
    await expect(dialog).toBeVisible();
    await expect(page).toContainText('Asha stopped sharing. What you received stays here.');
    await shot(b.page, '8-ended');
    await page.getByRole('button', { name: 'Remove from my list' }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(b.page.locator('.sidebar')).not.toContainText('Shared with you');
    expect([...a.errors, ...b.errors]).toEqual([]);
  } finally {
    await closeMilo(a.app);
    await closeMilo(b.app);
    far.stop();
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
