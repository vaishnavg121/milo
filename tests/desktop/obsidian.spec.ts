// The steps that connect Obsidian, and Milo's plugin on the other end of the pipe. The vault and its notes are made up.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeOf } from '../../src/main/brain/obsidian';
import { brainVault } from '../support/brainVault';
import { closeMilo, environment } from './helpers';

const shots = process.env.MILO_SHOTS;

test('Obsidian is connected step by step, and its plugin shows a note and asks about it', async () => {
  test.setTimeout(180_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-connect-'));
  const data = path.join(root, 'data'), vault = path.join(root, 'My notes'), other = path.join(root, 'College');
  await mkdir(path.join(data, 'obsidian'), { recursive: true });
  await brainVault(vault, { notes: 300, subjects: 5 });
  await mkdir(path.join(vault, '.obsidian'), { recursive: true });
  await mkdir(path.join(other, '.obsidian'), { recursive: true });
  await writeFile(path.join(vault, 'Loose.md'), '---\nprivate: true\n---\nA secret about beekeeping\n');
  await writeFile(path.join(data, 'obsidian', 'obsidian.json'), JSON.stringify({ vaults: { a: { path: other }, b: { path: vault, open: true } } }));
  const app = await electron.launch({ args: [process.env.MILO_TEST_APP || '.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env: environment(data) });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = async (name: string) => void (shots && (await page.waitForTimeout(600), await page.screenshot({ path: path.join(shots, `${name}.png`) })));
  let socket: net.Socket | undefined;
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1440, height: 900 }));
    await page.getByRole('button', { name: 'Second brain', exact: true }).click();
    await page.getByRole('button', { name: 'Connect your vault' }).click();
    const box = page.locator('dialog.connect-obsidian');
    await expect(box).toContainText('Nothing is uploaded');
    await shot('connect-1');
    await box.getByRole('button', { name: 'Connect', exact: true }).click();
    // The one that was changed last stands first and is chosen.
    await expect(box.getByRole('radio')).toHaveCount(2);
    await expect(box.getByRole('radio', { name: /My notes/ })).toBeChecked();
    await shot('connect-2');
    await box.getByRole('button', { name: 'Next' }).click();
    const loose = box.getByRole('switch', { name: 'Notes outside of folders' });
    await expect(loose).toBeChecked();
    await shot('connect-3');
    await box.getByRole('button', { name: 'Next' }).click();

    await expect(box).toContainText('changes nothing else');
    await shot('connect-4');
    await box.getByRole('button', { name: 'Add to Obsidian' }).click();
    await expect(box).toContainText('Milo waits for it here');
    expect((await readdir(path.join(vault, '.obsidian', 'plugins', 'milo'))).sort()).toEqual(['main.js', 'manifest.json']);
    await shot('connect-5');

    // The other end. What the plugin itself does is tested in tests/unit/obsidianLink.test.ts.
    const heard: Record<string, unknown>[] = [];
    socket = net.connect(pipeOf(data));
    let text = '';
    socket.setEncoding('utf8').on('data', (d) => {
      const lines = (text += d).split('\n');
      text = lines.pop()!;
      heard.push(...lines.map((l) => JSON.parse(l)));
    });
    const say = (m: object) => socket!.write(`${JSON.stringify(m)}\n`);
    say({ hello: 1, vault });
    await expect.poll(() => heard[0]?.code).toMatch(/^\d{4}$/);
    const code = heard[0].code as string;
    await expect(box.locator('.connect-code')).toHaveText(`${code.slice(0, 2)} ${code.slice(2)}`);
    await shot('connect-6');
    say({ yes: code });
    await expect(box).toContainText('Obsidian is connected.');
    await shot('connect-7');
    await box.getByRole('button', { name: 'Next' }).click();
    await shot('connect-8');
    await box.getByRole('button', { name: 'See my second brain' }).click();
    await expect(page.locator('.brain-view')).toBeVisible({ timeout: 30_000 });

    // From another page to the note, also one that was made a moment ago.
    await page.getByRole('button', { name: 'Skills', exact: true }).click();
    await writeFile(path.join(vault, 'Topics', 'Beekeeping.md'), 'New\n');
    say({ changed: true });
    say({ show: 'Topics/Beekeeping.md' });
    const card = page.getByRole('region', { name: 'The chosen note' });
    await expect(card).toContainText('Beekeeping', { timeout: 20_000 });
    await shot('connect-show');

    // A private note is attached only after a yes, and the chat keeps the mark of the vault.
    say({ ask: 'Loose.md' });
    await expect(page.getByRole('dialog', { name: 'Ask about a private note?' })).toBeVisible();
    await shot('connect-ask');
    await page.getByRole('button', { name: 'Attach it' }).click();
    await expect(page.getByText('Loose.md').first()).toBeVisible();
    await shot('connect-asked');
    const marked = await page.evaluate(async () => {
      const s = (await (window as any).milo.invoke('snapshot')).value;
      return s.chats.map((c: any) => c.title);
    });
    expect(marked).toContain('About Loose');

    // The same steps again from the Plugins page. Taking the plugin away ends the talk.
    await page.getByRole('button', { name: 'Plugins', exact: true }).click();
    const entry = page.getByRole('region', { name: 'Obsidian' });
    await expect(entry).toContainText('Connected: My notes');
    await shot('connect-plugins');
    await entry.getByRole('button', { name: 'Change' }).click();
    await box.getByRole('switch', { name: 'Notes outside of folders' }).click();
    await box.getByRole('button', { name: 'Next' }).click();
    await box.getByRole('button', { name: 'Remove the plugin' }).click();
    await expect(box.getByRole('button', { name: 'Add to Obsidian' })).toBeVisible();
    await expect.poll(() => socket!.destroyed || socket!.readableEnded).toBe(true);
    expect(await readdir(path.join(vault, '.obsidian', 'plugins'))).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    socket?.destroy();
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(() => {});
  }
});
