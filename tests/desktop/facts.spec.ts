// What agents may know: the switch, a yes for one sentence at a time, and taking it back.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Facts } from '../../src/main/brain/facts';
import { closeMilo, environment } from './helpers';
import { brainVault } from '../support/brainVault';

const shots = process.env.MILO_SHOTS;

test('facts wait for a yes of their own, and can be taken back', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-facts-'));
  const [data, vault] = [path.join(root, 'data'), path.join(root, 'My notes')];
  await mkdir(path.join(data, 'obsidian'), { recursive: true });
  await brainVault(vault, { notes: 120, subjects: 4 });
  await mkdir(path.join(vault, '.obsidian'), { recursive: true });
  await writeFile(path.join(data, 'obsidian', 'obsidian.json'), JSON.stringify({ vaults: { a: { path: vault, open: true } } }));
  const made = new Facts(path.join(data, 'facts.sqlite3'), () => false);
  const note = { subject: 'Coding', day: '2027-01-02', note: 'Topics/x.md' };
  made.offer(['Prefers dark pages with few colours', 'Asks Rahul before every release', 'Wants small changes, each one tested', 'Works from a hostel room'].map((text) => ({ text, ...note })));
  made.close();
  const app = await electron.launch({ args: [process.env.MILO_TEST_APP || '.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env: environment(data) });
  try {
    const page = await app.firstWindow();
    const shot = async (name: string) => void (shots && (await page.waitForTimeout(600), await page.screenshot({ path: path.join(shots, `${name}.png`) })));
    const ask = (op: string, input?: unknown) => page.evaluate(async ([op, input]) => {
      const r = await (window as any).milo.invoke(op, input);
      if (!r.ok) throw Error(`${op}: ${JSON.stringify(r.error)}`);
      return r.value;
    }, [op, input] as const);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1440, height: 900 }));
    await ask('vault.choose', { path: vault });
    await ask('brain.show', { folders: (await ask('brain.folders')).map((f: any) => f.path) });
    await page.getByRole('button', { name: 'Second brain', exact: true }).click();
    await page.getByRole('button', { name: 'Options', exact: true }).click({ timeout: 30_000 });
    await page.getByRole('button', { name: 'What agents may know' }).click();
    const box = page.getByRole('dialog', { name: 'What agents may know' });
    const on = box.getByRole('switch', { name: 'Find such facts and give them to agents' });
    await expect(on).not.toBeChecked();
    await expect(box).toContainText('facts that look harmless go to agents without a question', { timeout: 10_000 });
    await on.click();
    await expect(on).toBeChecked();
    await expect(box).toContainText('Milo looks for facts while it writes your nightly notes.');
    await expect(box).toContainText('Waiting for you (4)');
    await expect(box).toContainText('50 of the first 50 questions to go');
    await expect(box.getByRole('listitem').filter({ hasText: 'Rahul' })).toContainText('It may name a person, a place or a company.');
    await shot('facts-1');
    await box.getByRole('button', { name: 'Allow: Prefers dark pages with few colours' }).click();
    await box.getByRole('button', { name: 'No: Asks Rahul before every release' }).click();
    await expect(box).toContainText('Waiting for you (2)');
    await expect(box).toContainText('Agents may know (1)');
    await expect(box).toContainText('48 of the first 50 questions to go');
    await expect(box).not.toContainText('Rahul');
    await shot('facts-2');
    await box.getByRole('button', { name: 'Remove: Prefers dark pages with few colours' }).click();
    await expect(box).not.toContainText('Prefers dark pages');
    await expect(box).toContainText('Nothing yet.');
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(() => {});
  }
});
