// Voice typing through a free online service, and the reminders about keys and changed terms, in Milo's real window.
// The service is a stand-in on this computer, and the sound is Chromium's own test sound.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment, launch, miloUnderTest } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openPage } from '../support/ui';

const shots = process.env.MILO_SHOTS;
async function choose(page: Page, label: string, option: string) {
  await page.getByRole('button', { name: new RegExp(`^${label}`) }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test('voice typing online: off at first, on after the choice and a key that works, and off again', async () => {
  test.setTimeout(120_000);
  const heard: { url: string; key: string; bytes: number; body: string }[] = [];
  let full = false;
  const server = createServer((q, r) => {
    const parts: Buffer[] = [];
    q.on('data', (d) => parts.push(d)).on('end', () => {
      const body = Buffer.concat(parts);
      heard.push({ url: q.url!, key: String(q.headers.authorization), bytes: body.length, body: body.toString('latin1') });
      const wrong = String(q.headers.authorization).includes('wrong');
      r.writeHead(wrong ? 401 : full && q.url!.includes('audio') ? 429 : 200, { 'content-type': 'application/json' });
      r.end(JSON.stringify({ text: 'make the page blue' }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const root = await mkdtemp(path.join(tmpdir(), 'milo-far-voice-'));
  await mkdir(path.join(root, 'data'), { recursive: true });
  const repo = new Repository(path.join(root, 'data', 'milo.sqlite3'));
  const chat = repo.createChat('Voice');
  repo.addRuntimeMessage(chat.id, 'assistant', 'Hello.', { runtime: 'codex' });
  repo.saveSetting(`chat.runtime/${chat.id}`, 'codex');
  repo.close();
  const fakes = installFakeClis(root);
  const app = await electron.launch({
    ...miloUnderTest('--use-fake-device-for-media-stream'),
    env: { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir]), MILO_VERIFY_CLI_EXECUTION: '1', MILO_TEST_VOICE: JSON.stringify({ services: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }) },
  });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1400, height: 900 }));
    await page.getByRole('button', { name: /^Voice/ }).first().click();
    const box = page.getByLabel('Codex draft message');
    await expect(box).toBeVisible({ timeout: 20_000 });
    const mic = page.getByRole('button', { name: 'Speak your message', exact: true });
    await mic.click();
    await page.getByRole('dialog', { name: 'Voice typing' }).getByRole('button', { name: 'Choose one' }).click();
    const settings = page.locator('#voice-typing');
    await expect(settings.getByRole('heading', { name: 'Who writes it down' })).toBeVisible();
    await choose(page, 'Who writes it down', 'Groq');
    await settings.getByLabel('Groq key').fill('gsk_wrong_wrong');
    await settings.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(settings.getByRole('alert')).toHaveText('Groq does not accept this key.');
    await settings.getByLabel('Groq key').fill('gsk_good_good');
    await settings.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(settings.getByRole('heading', { name: 'Language you speak' })).toBeVisible();
    await choose(page, 'Language you speak', 'Telugu');
    if (shots) await page.screenshot({ path: path.join(shots, 'voice-online-settings.png') });

    await page.getByRole('button', { name: /^Voice/ }).first().click();
    await mic.click();
    await expect(box).toHaveAttribute('placeholder', /Groq writes your words down/);
    await page.waitForTimeout(3000);
    if (shots) await page.screenshot({ path: path.join(shots, 'voice-online-listening.png') });
    await page.getByRole('button', { name: 'Stop voice typing' }).click();
    await expect(box).toHaveValue('make the page blue', { timeout: 15_000 });
    const sent = heard.at(-1)!;
    expect(sent.url).toBe('/openai/v1/audio/transcriptions');
    expect(sent.key).toBe('Bearer gsk_good_good');
    expect(sent.body).toContain('name="language"\r\n\r\nte');
    expect(sent.bytes).toBeGreaterThan(2 * 16_000 * 2);

    // A limit is said in words, and what is written stays.
    full = true;
    await mic.click();
    await page.waitForTimeout(2500);
    await page.getByRole('button', { name: 'Stop voice typing' }).click();
    await expect(page.getByText('The free voice typing of Groq is used up for now.')).toBeVisible({ timeout: 15_000 });
    await expect(box).toHaveValue('make the page blue');

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('milo:shortcut', 'settings'));
    await openPage(page, 'Voice typing');
    await settings.getByRole('button', { name: 'Remove key' }).click();
    await expect(settings.getByRole('button', { name: /Who writes it down/ })).toContainText('This computer');
  } finally {
    await closeMilo(app);
    server.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('a key that runs out and changed terms are told in the sidebar until they are put away', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-key-ends-'));
  await mkdir(path.join(root, 'data'), { recursive: true });
  const repo = new Repository(path.join(root, 'data', 'milo.sqlite3'));
  repo.saveSetting('free.keyDates', { openrouter: { service: 'openrouter', ends: new Date(Date.now() + 5.5 * 86_400_000).toISOString(), from: 'service', told: 7 } });
  repo.saveSetting('free.termsNews', [{ service: 'nvidia', name: 'NVIDIA', what: 'terms', url: 'https://example.test/terms', at: new Date().toISOString() }]);
  repo.close();
  const app = await launch(path.join(root, 'data'));
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1280, height: 900 }));
    const notices = page.locator('.free-notices');
    await expect(notices).toContainText('Your OpenRouter key runs out in 6 days');
    await expect(notices).toContainText('NVIDIA changed its terms');
    if (shots) await page.screenshot({ path: path.join(shots, 'key-ends.png') });
    await notices.getByRole('button', { name: 'Dismiss: NVIDIA changed its terms' }).click();
    await expect(notices).not.toContainText('NVIDIA');
    await notices.getByRole('button', { name: /^Your OpenRouter key/ }).click();
    await expect(page.getByRole('dialog', { name: 'Connect all free services' })).toBeVisible();
    await page.keyboard.press('Escape');
    await notices.getByRole('button', { name: /^Dismiss: Your OpenRouter/ }).click();
    await expect(notices).toHaveCount(0);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
});
