// “Ask Milo” through the real main process and window: from Home and from the message box, without a free model, so the
// fitting cards stand for themselves. Its button fills in the words and starts nothing.
import { expect, test, _electron as electron } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { setUpMilo } from '../support/choices';
import { closeMilo, environment, miloUnderTest } from './helpers';

const shots = process.env.MILO_SHOTS;

test('Ask Milo finds the way that fits, and opens it with the words filled in', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-ask-'));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  const page = await app.firstWindow();
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `ask-${name}.png`) })));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 }));
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await shot('0-home');
    await page.getByRole('button', { name: 'Ask Milo how' }).click();
    const box = page.getByRole('dialog', { name: 'Ask Milo' });
    await shot('1-empty');
    await box.getByLabel('What do you want to get done?').fill('I have a 10-minute talk and want a short reel');
    await box.getByRole('button', { name: 'Ask', exact: true }).click();
    const first = box.locator('.ask-milo-ways > li').first();
    await expect(first).toContainText('Edit my recording');
    await expect(box).toContainText('No free model could answer just now');
    await expect(first).toContainText('Videos, then Edit my recording');
    await shot('2-answer');
    await first.getByRole('button', { name: 'Open it' }).click();
    await expect(box).toBeHidden();
    await expect(page.getByLabel('What should happen to your recording?')).toHaveValue('I have a 10-minute talk and want a short reel');

    // From the message box, with the words that are there. Nothing of it stays as a conversation.
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    const text = page.locator(':is(.agent-configuration, .agent-composer) textarea');
    await text.fill('Build a website for my bakery ');
    await text.press('End');
    await text.pressSequentially('@mil');
    await page.getByRole('option', { name: /^Milo/ }).click();
    await expect(box.getByLabel('What do you want to get done?')).toHaveValue('Build a website for my bakery');
    await box.getByText('Everything Milo can do').click();
    await shot('3-all');
    await box.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(first).toContainText('Milo mode');
    await first.getByRole('button', { name: 'Open it' }).click();
    await setUpMilo(page, 'Quick');
    await expect(page.getByLabel('Project statement')).toHaveValue('Build a website for my bakery');
    await shot('4-milo-mode');
    await expect(page.locator('.sidebar-scroll')).not.toContainText('Ask Milo');
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
