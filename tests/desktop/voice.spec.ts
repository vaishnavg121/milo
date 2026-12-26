// Voice typing through Milo's real window, microphone permission and process. The sound comes from Chromium's stand-in
// microphone; the download and the words are stand-ins too, unless MILO_VOICE_MODEL (a folder with the real model) and
// MILO_VOICE_SOUND (a WAV file of somebody speaking) are set.
import { expect, test, _electron as electron } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment, miloUnderTest } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openPage } from '../support/ui';

const shots = process.env.MILO_SHOTS;
const real = process.env.MILO_VOICE_MODEL;
const words = 'please add a dark mode switch to the settings page and keep the choice when I close the app again thank you'.split(' ');

async function setup(extra: Record<string, string>) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-voice-'));
  await mkdir(path.join(root, 'data'), { recursive: true });
  const repo = new Repository(path.join(root, 'data', 'milo.sqlite3'));
  const chat = repo.createChat('Voice');
  repo.addRuntimeMessage(chat.id, 'assistant', 'Hello.', { runtime: 'codex' });
  repo.saveSetting(`chat.runtime/${chat.id}`, 'codex');
  repo.close();
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 300 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir]), MILO_VERIFY_CLI_EXECUTION: '1', ...extra };
  const sound = process.env.MILO_VOICE_SOUND;
  const app = await electron.launch({
    ...miloUnderTest('--use-fake-device-for-media-stream', ...(real && sound ? [`--use-file-for-fake-audio-capture=${sound}`] : []), ...(shots ? ['--force-device-scale-factor=2'] : [])),
    env,
  });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1400, height: 900 }));
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `${name}.png`) })));
  await page.getByRole('button', { name: /^Voice/ }).first().click();
  await expect(page.getByLabel('Codex draft message')).toBeVisible({ timeout: 20_000 });
  return { root, app, page, shot, box: page.getByLabel('Codex draft message'), end: async () => (await closeMilo(app), await rm(root, { recursive: true, force: true, maxRetries: 5 })) };
}

test('voice typing: one download, words at the cursor beside typed ones, and Enter sends all of it', async () => {
  test.skip(Boolean(real), 'The stand-in journey.');
  test.setTimeout(120_000);
  const names = ['tokens.txt', 'joiner.int8.onnx', 'decoder.int8.onnx', 'encoder.int8.onnx'];
  const body = (name: string) => Buffer.alloc(name.startsWith('encoder') ? 3_000_000 : 1000, name);
  let slow = true;
  const server = createServer((q, r) => {
    const data = body(q.url!.slice(1));
    r.writeHead(200, { 'content-length': data.length });
    if (slow && q.url!.startsWith('/encoder')) r.write(data.subarray(0, 1_000_000));
    else r.end(data);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const source = { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, files: names.map((name) => ({ name, bytes: body(name).length, sha256: createHash('sha256').update(body(name)).digest('hex') })) };
  const { page, app, shot, box, end } = await setup({ MILO_TEST_VOICE: JSON.stringify({ source, words }) });
  try {
    // Outside of a recording no page of Milo's gets the microphone.
    expect(await page.evaluate(() => navigator.mediaDevices.getUserMedia({ audio: true }).then(() => 'given', (e) => e.name))).toBe('NotAllowedError');

    const mic = page.getByRole('button', { name: 'Speak your message', exact: true });
    await mic.click();
    const offer = page.getByRole('dialog', { name: 'Voice typing' });
    await offer.getByRole('button', { name: /^Download once/ }).click();
    await expect(offer.getByText('1 of 3 MB')).toBeVisible();
    await shot('voice-download');
    await offer.getByRole('button', { name: 'Pause' }).click();
    slow = false;
    await offer.getByRole('button', { name: /^Continue/ }).click();
    await offer.getByRole('button', { name: 'Start speaking' }).click();

    const stop = page.getByRole('button', { name: 'Stop voice typing' });
    await expect(stop).toBeVisible();
    await expect(box).toHaveValue(/^please add a dark/, { timeout: 15_000 });
    await shot('voice-listening');
    // Neither the camera nor a second request with it is allowed meanwhile.
    expect(await page.evaluate(() => navigator.mediaDevices.getUserMedia({ audio: true, video: true }).then(() => 'given', (e) => e.name))).toBe('NotAllowedError');
    // Typing goes on beside it: what is there stays, and new words follow the cursor.
    await box.pressSequentially(' QUICKLY');
    await expect(box).toHaveValue(/^please add a dark.* QUICKLY please add/, { timeout: 15_000 });
    await box.press('Escape');
    await expect(mic).toBeEnabled();
    const kept = await box.inputValue();
    await page.waitForTimeout(700);
    expect(await box.inputValue()).toBe(kept);

    // In the middle of a text, started with the keys.
    await box.fill('Start. End');
    await box.evaluate((b: HTMLTextAreaElement) => b.setSelectionRange(6, 6));
    await page.keyboard.press('Control+Shift+M');
    await expect(box).toHaveValue(/^Start\. please add.* End$/, { timeout: 15_000 });
    // Sending waits for the last words.
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.locator('.message', { hasText: /Start\. please add.* End/ }).first()).toBeVisible({ timeout: 20_000 });
    await expect(box).toHaveValue('');
    await expect(mic).toBeVisible();

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('milo:shortcut', 'settings'));
    await openPage(page, 'Voice typing');
    await shot('voice-settings');
    await page.getByRole('button', { name: /^Remove \(/ }).click();
    await expect(page.getByRole('button', { name: /^Download once/ })).toBeVisible();
  } finally {
    await end();
    server.close();
  }
});

test('voice typing: the real model writes what is said', async () => {
  test.skip(!real, 'Needs MILO_VOICE_MODEL and MILO_VOICE_SOUND.');
  test.setTimeout(120_000);
  const { page, box, shot, end } = await setup({
    MILO_TEST_VOICE_MODEL: real!,
    MILO_TEST_VOICE: JSON.stringify({ source: { base: '', files: readdirSync(real!, { withFileTypes: true }).filter((f) => f.isFile()).map(({ name }) => ({ name, bytes: statSync(path.join(real!, name)).size, sha256: '' })) } }),
  });
  try {
    const clicked = Date.now();
    await page.getByRole('button', { name: 'Speak your message', exact: true }).click();
    await expect(box).toHaveValue(/\w+ \w+/, { timeout: 30_000 });
    console.log(`first words after ${Date.now() - clicked} ms`);
    for (let i = 0; i < Number(process.env.MILO_VOICE_SECONDS || 12); i++) {
      await page.waitForTimeout(1000);
      if (i === 5) await shot('voice-real');
    }
    const stopped = Date.now();
    await page.getByRole('button', { name: 'Stop voice typing' }).click();
    await expect(page.getByRole('button', { name: 'Speak your message', exact: true })).toBeEnabled({ timeout: 30_000 });
    console.log(`last words after ${Date.now() - stopped} ms\n${await box.inputValue()}`);
  } finally {
    await end();
  }
});
