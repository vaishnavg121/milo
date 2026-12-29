// The user's Obsidian vault through Milo's real main process and window. The vault is made up, and the agents are stand-ins.
import { expect, test, _electron as electron } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { madeUpVault, outsideMilo } from '../support/madeUpVault';

const shots = process.env.MILO_SHOTS;

test('folders are picked, notes go along after one yes for the account, and Milo writes only in its own folder', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-vault-app-'));
  const data = path.join(root, 'data');
  const project = path.join(root, 'bakery site');
  await mkdir(project, { recursive: true });
  await mkdir(data, { recursive: true });
  const place = await madeUpVault();
  const before = await outsideMilo(place);
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const { id: chat } = repo.createChat('Colours of the bakery');
  repo.addRuntimeMessage(chat, 'user', 'About the bakery', { runtime: 'codex' });
  repo.saveSetting(`chat.runtime/${chat}`, 'codex');
  repo.saveSetting(`chat.activeRuntime/${chat}`, 'codex');
  repo.saveSetting(`chat.project/${chat}`, { kind: 'folder', path: project });
  repo.close();
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  // A build beside the usual one can be tested too.
  const app = await electron.launch({ args: [process.env.MILO_TEST_APP || '.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  try {
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await app.evaluate(({ BrowserWindow, dialog, shell }, folder) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 860 });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      shell.openExternal = async (url: string) => void ((globalThis as any).opened = url);
    }, place);
    const call = (op: string, input: unknown) => page.evaluate(async ([o, i]) => {
      const r = await (window as any).milo.invoke(o, i);
      if (!r.ok) throw Error(r.error);
      return r.value;
    }, [op, input] as const);
    const received = (dir: string) => { try { return readFileSync(path.join(dir, 'last-input.txt'), 'utf8'); } catch { return ''; } };
    const settings = async () => {
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Memory', exact: true }).click();
    };

    await settings();
    const content = page.locator('.settings-content');
    await expect(content.locator('#memory-vault .page-row')).toContainText('Connect your Obsidian vault');
    await content.locator('#memory-vault .page-row').click();
    if (shots) await page.screenshot({ path: path.join(shots, 'vault-1.png') });
    await content.getByRole('button', { name: 'Choose your vault' }).click();
    const folders = content.getByRole('region', { name: 'Folders that Milo may read' });
    await expect(folders.getByRole('checkbox')).toHaveCount(10);
    for (const c of await folders.getByRole('checkbox').all()) await expect(c).not.toBeChecked();
    await folders.getByRole('checkbox', { name: 'Archive' }).check();
    await expect(folders.getByRole('checkbox', { name: 'ChatGPT', exact: true })).toBeChecked();
    await expect(folders.getByRole('checkbox', { name: 'ChatGPT', exact: true })).toBeDisabled();
    await expect(folders).toContainText('2 notes can be used. 2 private notes left alone.');
    await expect(folders.getByRole('alert')).toContainText('1 note has a format that this version of Milo does not know');
    if (shots) await page.screenshot({ path: path.join(shots, 'vault-2.png') });

    // The account was never asked for: the message goes without the notes, and Milo asks.
    await page.locator('.sidebar').getByText('Colours of the bakery').first().click();
    const asked = 'Which colours did we choose for the Krumelhof website?';
    await call('cliRuntime.send', { runtime: 'codex', chatId: chat, text: asked });
    await expect.poll(() => received(fakes.codexDir), { timeout: 15_000 }).toContain(asked);
    expect(received(fakes.codexDir)).not.toContain('terracotta');
    const card = page.getByRole('region', { name: 'Your vault' });
    await expect(card).toContainText('May ChatGPT read notes of your vault?', { timeout: 15_000 });
    await expect(card).toContainText('One note fits your message. It went without it.');
    if (shots) await page.screenshot({ path: path.join(shots, 'vault-3.png') });
    await card.getByRole('button', { name: 'Yes, for this account' }).click();
    await expect(card).toHaveCount(0);
    await expect.poll(async () => (await call('cliRuntime.state', { runtime: 'codex', chatId: chat })).phase, { timeout: 15_000 }).toBe('ready');
    await call('cliRuntime.send', { runtime: 'codex', chatId: chat, text: `${asked} Look again.` });
    await expect.poll(() => received(fakes.codexDir), { timeout: 15_000 }).toContain('We take terracotta and cream');
    expect(received(fakes.codexDir)).not.toMatch(/zebrapox|giraffecode|walrusplan/i);
    await expect(card).toContainText('1 note from your vault', { timeout: 15_000 });
    expect((await card.boundingBox())!.height).toBeLessThan(40);
    await card.getByRole('button', { name: /1 note/ }).click();
    if (shots) await page.screenshot({ path: path.join(shots, 'vault-4.png') });
    await card.getByRole('button', { name: 'Bakery website colours' }).click();
    await expect.poll(() => app.evaluate(() => (globalThis as any).opened)).toMatch(/^obsidian:\/\/open\?path=.*Bakery%20website%20colours\.md$/);

    // The conversation holds notes now: another account is asked for, and an unknown service gets nothing.
    await expect.poll(async () => (await call('cliRuntime.state', { runtime: 'codex', chatId: chat })).phase, { timeout: 15_000 }).toBe('ready');
    await expect(call('cliRuntime.send', { runtime: 'claude-code', chatId: chat, text: 'And you?' })).rejects.toThrow(/have not allowed them for Claude[\s\S]*Nothing was sent/);
    await expect(card).toContainText('May Claude read notes of your vault?');
    await expect(call('auto.start', { chatId: chat, statement: 'Build the page', options: { installs: false } })).rejects.toThrow(/new conversation/);

    // What the agent reports goes to the project's memory, and from there into the note in “Milo”.
    await call('cliRuntime.send', { runtime: 'codex', chatId: chat, text: 'LEARN: which database?' });
    const note = path.join(place, 'Milo', 'Projects', 'bakery site.md');
    await expect.poll(() => readFile(note, 'utf8').catch(() => ''), { timeout: 20_000 }).toContain('Database: SQLite');
    const memory = await call('memory.page', undefined);
    expect(memory.main.lines).toEqual([]);
    expect(memory.projects.find((p: any) => p.name === 'bakery site').entries.every((e: any) => e.vault)).toBe(true);
    expect(await outsideMilo(place)).toEqual(before);

    await settings();
    await content.locator('#memory-vault .page-row').click();
    await expect(content.getByLabel('Notes for ChatGPT')).toHaveValue('yes');
    await content.getByLabel('Notes for ChatGPT').scrollIntoViewIfNeeded();
    if (shots) await page.screenshot({ path: path.join(shots, 'vault-5.png') });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 760, height: 700 }));
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (shots) await page.screenshot({ path: path.join(shots, 'vault-6.png') });
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
    await rm(place, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }
});
