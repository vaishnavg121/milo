// Settings > AI & Agents > Free models: LM Studio's server, loading and ejecting. LM Studio is a stand-in.
import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, launch } from './helpers';
import { fakeStudio } from '../support/fakeStudio';
import { openPage } from '../support/ui';

const shots = process.env.MILO_SHOTS;

test('LM Studio is turned on from Milo, and what Milo loaded can be taken out again at once', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-card-'));
  const studio = await fakeStudio([{ key: 'maker/gemma', name: 'Gemma 4' }, { key: 'maker/mine', name: 'Mine' }]);
  studio.state.loaded.set('maker/mine', { key: 'maker/mine', context: 8000 });
  studio.state.loaded.set('maker/gemma', { key: 'maker/gemma', context: 32_000 });
  await mkdir(path.join(root, 'data'));
  const repo = new Repository(path.join(root, 'data', 'milo.sqlite3'));
  // Milo loaded one of them earlier.
  repo.saveSetting('local.loaded', [{ source: 'lmstudio', model: 'maker/gemma', name: 'Gemma 4', instance: 'maker/gemma', context: 32_000, last: 0 }]);
  repo.saveSetting('local.rest', 'keep');
  repo.close();
  process.env.MILO_TEST_CARD = '1';
  const app = await launch(path.join(root, 'data'));
  delete process.env.MILO_TEST_CARD;
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }, origin) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1400, height: 1080 });
      const g = globalThis as any;
      const real = g.fetch;
      g.studio = 'http://127.0.0.1:9';
      g.miloTestServe = () => (g.studio = origin);
      g.fetch = (url: string, init: unknown) => real(String(url).replace('http://127.0.0.1:11434', 'http://127.0.0.1:9').replace('http://127.0.0.1:1234', g.studio), init);
    }, studio.origin);
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.getByLabel('Settings sections').getByRole('button', { name: 'AI & Agents' }).click();
    await openPage(page, 'Free models');
    const part = page.locator('#free-models');
    await expect(part.getByText('Installed, but its server is off.')).toBeVisible();
    await expect(part.getByText('Installed, but not running. Start it, then check again.')).toBeVisible();
    if (shots) await part.screenshot({ path: path.join(shots, 'local-off.png') });
    await part.getByRole('button', { name: 'Turn it on' }).click();
    await expect(part.getByText('Running, 2 models')).toBeVisible({ timeout: 15_000 });
    const serves = part.getByRole('switch', { name: 'Turn LM Studio’s server on by itself' });
    await expect(serves).toBeChecked();
    await expect(part.getByText('Gemma 4 is loaded.')).toBeVisible();
    await expect(part.getByText('Reads only 8,000 tokens at once: too little for an agent')).toBeVisible();
    if (shots) await part.screenshot({ path: path.join(shots, 'local-loaded.png') });
    // Only Milo's own goes.
    await part.getByRole('button', { name: 'Free it now' }).click();
    await expect(part.getByText('Milo has nothing loaded now.')).toBeVisible();
    await expect(part.getByText('Milo loads it when you use it')).toBeVisible();
    expect([...studio.state.loaded.keys()]).toEqual(['maker/mine']);
    // When models go, and the server, are the user's choice.
    await part.getByRole('button', { name: 'Take models out', exact: false }).click();
    await page.getByRole('option', { name: 'Right after use' }).click();
    await serves.click();
    await expect(serves).not.toBeChecked();
    const card = () => page.evaluate(async () => (await (window as any).milo.invoke('free.view', {})).value.card);
    expect(await card()).toMatchObject({ rest: 'now', serves: false, loaded: [] });
    // Asks for a token.
    studio.state.locked = true;
    await part.getByRole('button', { name: 'Check again' }).click();
    await expect(part.getByText(/It asks for a token/)).toBeVisible();
  } finally {
    await closeMilo(app);
    await studio.close();
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
