// Who picks the agents in Milo mode: Milo without a Jev key, and either of them with one. No agent and no request to Jev.
import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, launch } from './helpers';
import { fakeJevKey } from '../support/jevKey';
import { openPage } from '../support/ui';

const shots = process.env.MILO_SHOTS;

test('the user chooses between Milo and Jev, and Milo is the usual one without a key', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-picker-'));
  const data = path.join(root, 'data');
  await mkdir(data);
  const setup = async (page: Awaited<ReturnType<Awaited<ReturnType<typeof launch>>['firstWindow']>>) => {
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await page.getByRole('group', { name: 'How Milo starts' }).getByRole('button', { name: 'Quick' }).click();
    const dialog = page.getByRole('dialog', { name: 'Set up your project' });
    await dialog.getByText('More settings').click();
    return dialog;
  };
  const settings = async (page: Parameters<typeof setup>[0]) => {
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.getByLabel('Settings sections').getByRole('button', { name: 'AI & Agents' }).click();
    await openPage(page, 'Jev');
    return page.locator('#jev-management');
  };
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    let dialog = await setup(page);
    let who = dialog.getByLabel('Who picks the agents');
    await expect(who).toHaveValue('milo');
    await expect(who.getByRole('option', { name: 'Jev (needs a key)' })).toBeDisabled();
    if (shots) await dialog.screenshot({ path: path.join(shots, 'picker-without-key.png') });
    await dialog.getByRole('button', { name: 'Back' }).click();
    let jev = await settings(page);
    await expect(jev.getByLabel('Who picks the agents')).toHaveValue('milo');
    await expect(jev.getByRole('option', { name: 'Jev (needs a key)' })).toBeDisabled();
    await closeMilo(app);

    await fakeJevKey(path.join(data, 'credentials'));
    app = await launch(data);
    page = await app.firstWindow();
    dialog = await setup(page);
    who = dialog.getByLabel('Who picks the agents');
    await expect(who).toHaveValue('jev');
    await who.selectOption('milo');
    await expect(who).toHaveValue('milo');
    await expect(dialog.getByText(/I pick by test results/)).toBeVisible();
    if (shots) await dialog.screenshot({ path: path.join(shots, 'picker-with-key.png') });
    await dialog.getByRole('button', { name: 'Back' }).click();
    // That was for one project. Settings keeps what new ones start with, and the key is still there.
    jev = await settings(page);
    await expect(jev.getByLabel('Who picks the agents')).toHaveValue('jev');
    await jev.getByLabel('Who picks the agents').selectOption('milo');
    await expect(jev.getByLabel('Who picks the agents')).toHaveValue('milo');
    await expect(jev.getByRole('button', { name: 'Remove key' })).toBeVisible();
    if (shots) await jev.screenshot({ path: path.join(shots, 'picker-settings.png') });
    await jev.getByLabel('Who picks the agents').selectOption('jev');
    await expect(jev.getByLabel('Who picks the agents')).toHaveValue('jev');
    await expect(jev.getByText(/choices are billed by your Jev provider/)).toBeVisible();
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
