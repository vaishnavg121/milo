// A voice of ElevenLabs in a video: connected in the settings, chosen by the user, its cost said before it is made, and paid once.
// ElevenLabs and the agents are stand-ins; the scenes are really drawn.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findFfmpeg } from '../../src/main/media/ffmpeg';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { standIn } from '../support/skillSites';
import { openPage } from '../support/ui';
import { closeMilo, environment, miloUnderTest } from './helpers';

const shots = process.env.MILO_SHOTS;
const VOICE = 'abcdefghij1234567890';

test('a voice of ElevenLabs is the user’s choice, says its cost first and is made once', async () => {
  test.skip(!findFfmpeg(), 'FFmpeg is not on this computer');
  test.setTimeout(240_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-eleven-'));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [], autoDelay: 100 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  const page: Page = await app.firstWindow();
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `eleven-${name}.png`) })));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 }));
    await standIn(app);
    await app.evaluate(({ net }, voice) => {
      const real = net.fetch;
      const at = globalThis as any;
      at.eleven = { spoken: [], used: 400, keys: new Set() };
      net.fetch = (async (url: string, init: RequestInit) => {
        const u = String(url);
        if (u.startsWith('https://en.wikipedia.org/')) return Response.json({ query: { pages: [{ title: 'Green tea', extract: `Green tea is a drink. ${'It has a long history in many places. '.repeat(12)}\n\nGREEN TEA FACT: steeping takes two minutes, and more makes it bitter. ${'So say many people who drink it. '.repeat(3)}` }] } });
        if (!u.startsWith('https://api.elevenlabs.io/')) return real(url, init);
        const key = (init.headers as Record<string, string>)['xi-api-key'];
        at.eleven.keys.add(key);
        if (key !== 'right-key-1234') return Response.json({ detail: { status: 'invalid_api_key' } }, { status: 401 });
        if (u.endsWith('/v1/voices')) return Response.json({ voices: [{ voice_id: voice, name: 'Ada', category: 'premade', labels: { gender: 'female', accent: 'british' } }] });
        if (u.endsWith('/subscription')) return Response.json({ tier: 'free', character_count: at.eleven.used, character_limit: 10000, next_character_count_reset_unix: 1_900_000_000 });
        const { text } = JSON.parse(String(init.body));
        at.eleven.spoken.push(text);
        at.eleven.used += text.length;
        const samples = new Int16Array(24_000 * 4).map((_, i) => Math.sin(i / 20) * 6000);
        return Response.json({ audio_base64: Buffer.from(samples.buffer).toString('base64'), alignment: { characters: [...text], character_start_times_seconds: [...text].map((_, i) => (i / text.length) * 4) } });
      }) as typeof net.fetch;
    }, VOICE);
    const state = () => app.evaluate(() => { const e = (globalThis as any).eleven; return { spoken: e.spoken as string[], used: e.used as number }; });

    await expect(page.getByRole('button', { name: 'Work', exact: true })).toBeVisible({ timeout: 20_000 });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('milo:shortcut', 'settings'));
    await page.getByLabel('Settings sections').getByRole('button', { name: 'AI & Agents' }).click();
    await openPage(page, 'Pictures, voice and video');
    const media = page.locator('#media');
    await media.getByRole('button', { name: 'Connect ElevenLabs' }).click();
    await media.getByLabel('Key', { exact: true }).fill('wrong-key-1234');
    await media.getByRole('button', { name: 'Connect', exact: true }).last().click();
    await expect(media.getByRole('alert')).toContainText('does not accept the key');
    await media.getByLabel('Key', { exact: true }).fill('right-key-1234');
    await media.getByRole('button', { name: 'Connect', exact: true }).last().click();
    await expect(media).toContainText('9,600 of 10,000 credits left');
    await media.getByRole('heading', { name: /^ElevenLabs/ }).scrollIntoViewIfNeeded();
    await shot('1-settings');
    expect(await readFile(path.join(root, 'data', 'milo.sqlite3'), 'latin1')).not.toContain('right-key-1234');

    const main = page.locator('.videos-page');
    await page.getByRole('button', { name: 'Videos', exact: true }).click();
    await main.getByLabel('What should the video be about?').fill('How long green tea needs, for people who always make it bitter');
    await main.getByRole('combobox', { name: 'Length' }).selectOption('20');
    await main.getByRole('combobox', { name: 'Pictures' }).selectOption('flat');
    await main.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await main.getByRole('button', { name: 'Write the script' }).click();
    await expect(main.getByRole('heading', { name: 'Tea in two scenes' })).toBeVisible({ timeout: 60_000 });
    // A free voice until the user picks another.
    const choice = main.getByRole('combobox', { name: 'Voice', exact: true });
    await expect(choice).toHaveValue('michael');
    await choice.selectOption(`eleven:${VOICE}`);
    await expect(main).toContainText(/The voice costs about \d+ of the 9,600 credits/);
    await expect(main).toContainText('you have to name elevenlabs.io');
    await shot('2-cost');
    expect((await state()).spoken).toEqual([]);
    await main.getByRole('button', { name: 'Draw the scenes' }).click();
    await expect(main.getByRole('button', { name: 'Film it' })).toBeVisible({ timeout: 90_000 });
    await expect(main).toContainText('costs no more credits');
    const { spoken } = await state();
    expect(spoken).toHaveLength(2);
    await shot('3-made');
    await main.getByRole('button', { name: 'Film it' }).click();
    await expect(main.locator('video')).toBeVisible({ timeout: 120_000 });
    expect((await state()).spoken).toHaveLength(2);
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true });
  }
});
