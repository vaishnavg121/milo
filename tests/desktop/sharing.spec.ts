// Sharing one chat between two Milos of two people: both real windows and main processes, through the real relay in
// Cloudflare's own runtime on this computer. No agent and no real account takes part.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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
const taken = async (page: Page, name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `share-${name}.png`) })));

for (const way of ['cloud', 'own'] as const) test(`two people share one chat (${way}): invitation, six digits, reading along, answers, files, and the end of it`, async () => {
  test.setTimeout(180_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-sharing-'));
  const [mine, theirs] = [path.join(root, 'asha'), path.join(root, 'riya')];
  for (const folder of [mine, theirs]) await mkdir(folder, { recursive: true });
  const repo = new Repository(path.join(mine, 'milo.sqlite3'));
  const chat = repo.createChat('A page for the bakery');
  const asked = repo.addRuntimeMessage(chat.id, 'user', 'Make the opening hours easier to find.', { runtime: 'codex' });
  // A picture that was attached to it.
  const logo = await readFile(path.join(process.env.MILO_REPO || '.', 'phone', 'public', 'icon.png'));
  const attachment = { id: 'logo', name: 'logo.png', size: logo.length, mime: 'image/png', kind: 'image' };
  await mkdir(path.join(mine, 'attachments'), { recursive: true });
  await writeFile(path.join(mine, 'attachments', 'logo.png'), logo);
  repo.saveSetting('attachment/logo', { ...attachment, blob: 'logo.png' });
  repo.db.prepare('UPDATE messages SET contextRefs=? WHERE id=?').run(JSON.stringify([attachment]), asked.id);
  repo.addRuntimeMessage(chat.id, 'assistant', 'The hours stand at the top now.\n\n- Monday to Friday, 7 to 18\n- Saturday, 8 to 14', {
    runtime: 'codex', toolEvents: [{ id: 'c', name: 'Command', status: 'completed', target: 'npm test', detail: '', kind: 'command', command: 'npm test', exitCode: 0 }, { id: 'f', name: 'Edited', status: 'completed', target: 'index.html', detail: '', kind: 'file', paths: ['index.html'] }],
  });
  repo.saveSetting('ui.route', { page: 'chat', id: chat.id });
  repo.close();
  const far = way === 'cloud' ? await relay() : null;
  const shot = (page: Page, name: string) => taken(page, way === 'cloud' ? name : `own-${name}`);
  const a = await milo(mine);
  const b = await milo(theirs);
  try {
    await a.page.getByRole('button', { name: 'Chat actions' }).click();
    await a.page.getByRole('menuitem', { name: 'Collaborators', exact: true }).click();
    const dialog = a.page.getByRole('dialog', { name: 'Add collaborators' });
    await expect(dialog).toContainText('2 messages');
    await expect(dialog).toContainText('Attached files go along too (1, ');
    await expect(dialog.getByRole('switch')).not.toBeChecked();
    await expect(dialog.getByRole('button', { name: 'Share and invite' })).toBeDisabled();
    await dialog.getByLabel('Your name, as the others see it').fill('Asha');
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await expect(dialog.getByRole('radio', { name: /In your Cloudflare/ })).toBeChecked();
    if (far) {
      await dialog.getByLabel('Your Cloudflare address').fill(far.url);
      await shot(a.page, '1-before');
      await dialog.getByRole('button', { name: 'Save address' }).click();
    } else {
      await dialog.getByRole('radio', { name: /Only on this computer/ }).check();
      await expect(dialog.getByLabel('Your Cloudflare address')).toHaveCount(0);
      await shot(a.page, '1-before');
    }
    await dialog.getByRole('button', { name: 'Share and invite' }).click();
    const shared = a.page.getByRole('dialog', { name: 'Collaborators', exact: true });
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
    // The picture stays with its owner until they switch it on, and then it is there and can be saved.
    await expect(page).toContainText('1 attached file stayed with Asha.');
    await shared.getByRole('switch', { name: /Attached files go along too/ }).check();
    await expect(page.getByRole('img', { name: 'logo.png' })).toBeVisible();
    await expect(page).not.toContainText('stayed with Asha');
    const saved = path.join(root, 'saved.png');
    await b.app.evaluate(({ dialog }, filePath) => void (dialog.showSaveDialog = async () => ({ canceled: false, filePath })), saved);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => readFile(saved).then((x) => x.equals(logo), () => false)).toBe(true);
    // There is nothing to write in here, and the chat is in none of the friend's own lists.
    await expect(b.page.locator('main textarea')).toHaveCount(0);
    expect(await b.page.evaluate(async () => (await (window as any).milo.invoke('snapshot', undefined)).value.chats.length)).toBe(0);
    await shot(a.page, '6-shared');
    await shot(b.page, '7-reading');

    // The friend writes: in a chat of their own, which has what was shared as a document.
    await page.locator('.message').nth(1).getByRole('button', { name: 'Go on from here' }).click();
    await shot(b.page, '9-go-on');
    await page.getByRole('button', { name: 'The others read it too' }).click();
    const own = b.page.getByRole('note', { name: 'Others see this chat' });
    await expect(own).toContainText('Asha and the others see what you and your agents write here');
    await expect(b.page.locator('main')).toContainText('A page for the bakery.md');
    await shot(b.page, '10-own-chat');
    // What an agent would have written there.
    const theirRepo = new Repository(path.join(theirs, 'milo.sqlite3'));
    const ownChat = theirRepo.snapshot().chats[0].id;
    theirRepo.addRuntimeMessage(ownChat, 'user', 'Could Sunday be there as well?', { runtime: 'codex' });
    theirRepo.addRuntimeMessage(ownChat, 'assistant', 'Yes: one more line, “Sunday, closed”.', { runtime: 'codex' });
    theirRepo.close();
    await shared.getByRole('button', { name: 'Read the answer' }).click();
    const answers = a.page.locator('.shared-page');
    await expect(answers.locator('.shared-answer')).toContainText('Riya went on from here');
    await expect(answers.locator('.shared-answer')).toContainText('Could Sunday be there as well?');
    await expect(answers).toContainText('Your chat, with the answers of the people you let in.');
    await a.page.waitForTimeout(600);
    await shot(a.page, '11-answer');
    // It is taken back with one press, and stays the friend's own.
    await own.getByRole('button', { name: 'Show it there' }).click();
    await expect(page.locator('.shared-answer')).toContainText('You went on from here');
    await page.getByRole('button', { name: 'Open your chat' }).click();
    await own.getByRole('button', { name: 'Keep it to myself' }).click();
    await expect(own).toHaveCount(0);
    await expect(answers.locator('.shared-answer')).toHaveCount(0);
    await b.page.locator('.sidebar').getByTitle('A page for the bakery, from Asha').click();

    await a.page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'sharing' } })));
    await a.page.locator('.sharing-settings').getByRole('button', { name: 'Manage' }).click();
    const rest = a.page.locator('.share-one');
    await rest.getByRole('button', { name: 'Stop sharing' }).click();
    await rest.getByRole('button', { name: 'Stop and delete' }).click();
    await expect(a.page.locator('.sharing-settings')).toContainText('You have no collaborators now.');
    await expect(page).toContainText('Asha stopped sharing. What you received stays here.');
    await shot(b.page, '8-ended');
    await page.getByRole('button', { name: 'Remove from my list' }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(b.page.locator('.sidebar')).not.toContainText('Shared with you');
    expect([...a.errors, ...b.errors]).toEqual([]);
  } finally {
    await closeMilo(a.app);
    await closeMilo(b.app);
    far?.stop();
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
