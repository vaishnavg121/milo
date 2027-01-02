// A painted film through Milo's real main process and window: the model for pictures is downloaded after its licence was
// shown, each shot is painted and looked at, and Milo moves the pictures. The agents and the painter are stand-ins.
import { expect, test, _electron as electron } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findFfmpeg } from '../../src/main/media/ffmpeg';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { standIn } from '../support/skillSites';
import { closeMilo, environment, miloUnderTest } from './helpers';

const shots = process.env.MILO_SHOTS;

test('a painted film: the model and its licence, pictures that are looked at, movement, and a scene that is painted anew', async () => {
  test.skip(!findFfmpeg(), 'FFmpeg is not on this computer');
  test.setTimeout(420_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-painted-'));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [], autoDelay: 100 }));
  const model = Buffer.alloc(200_000, 1);
  const server = createServer((_q, r) => void r.end(model));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const media = { services: at, sources: { anime: { base: `${at}/anime/`, files: [{ name: 'model.gguf', bytes: model.length, sha256: createHash('sha256').update(model).digest('hex') }] } }, card: { name: 'Stand-in card', memory: 8188 * 1024 ** 2 }, free: 50e9, painter: path.resolve('tests/fixtures/fake-painter.mjs') };
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1', MILO_TEST_MEDIA: JSON.stringify(media) };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  const page = await app.firstWindow();
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `painted-${name}.png`) })));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await app.evaluate(({ BrowserWindow, shell }) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 });
      (globalThis as any).opened = [];
      shell.openExternal = async (url: string) => void (globalThis as any).opened.push(url);
    });
    const main = page.locator('.videos-page');
    const videos = () => page.getByRole('button', { name: 'Videos', exact: true }).click();
    await videos();
    // Without a model for pictures the style says what is missing.
    const style = main.getByRole('combobox', { name: 'Pictures' });
    await expect(style.locator('option[value="painted"]')).toBeDisabled();
    await expect(style.locator('option[value="painted"]')).toHaveText(/needs a model for pictures/);

    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.getByLabel('Settings sections').getByRole('button', { name: 'AI & Agents' }).click();
    await page.getByRole('button', { name: /^Pictures, voice and video/ }).click();
    const part = page.locator('.free-source', { hasText: 'Pictures like an anime film' });
    await part.scrollIntoViewIfNeeded();
    await expect(part).toContainText('only for uses that earn no money');
    await expect(part).toContainText('CircleStone Labs LLC');
    await part.getByRole('button', { name: 'licence' }).click();
    expect(await app.evaluate(() => (globalThis as any).opened)).toEqual(['https://huggingface.co/circlestone-labs/Anima/blob/main/LICENSE.md']);
    await shot('0-licence');
    await part.getByRole('button', { name: 'Download pictures like an anime film' }).click();
    await expect(part.getByText('Ready', { exact: true })).toBeVisible({ timeout: 30_000 });

    await standIn(app);
    await app.evaluate(({ net }) => {
      const real = net.fetch;
      net.fetch = (async (url: string, init: RequestInit) => String(url).startsWith('https://en.wikipedia.org/') ? Response.json({ query: { pages: [{ title: 'Green tea', extract: `Green tea is a drink. ${'It has a long history. '.repeat(20)}GREEN TEA FACT: steep it for two minutes at 80 degrees.` }] } }) : real(url, init)) as typeof net.fetch;
    });
    await videos();
    await main.getByLabel('What should the video be about?').fill('A girl by the sea learns how long green tea needs');
    await main.getByRole('combobox', { name: 'Length' }).selectOption('20');
    await style.selectOption('painted');
    await main.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await main.getByRole('button', { name: 'Write the script' }).click();
    await main.getByRole('button', { name: 'Draw the scenes' }).click({ timeout: 60_000 });
    await expect(main.getByRole('button', { name: 'Film it' })).toBeVisible({ timeout: 120_000 });
    await expect(main).toContainText('Painted anime');
    const scenes = main.getByRole('list', { name: 'Scenes' });
    await expect(scenes.locator('img')).toHaveCount(2);
    await expect(scenes).not.toContainText('Milo is not sure');
    const folder = path.join(root, 'data', 'Documents', 'Milo Videos');
    const own = path.join(folder, readdirSync(folder)[0]), parts = path.join(own, 'parts');
    const pictures = () => readdirSync(path.join(parts, 'painted')).filter((f) => f.endsWith('.png')).sort();
    const pages = () => readdirSync(parts).filter((f) => /^[\w-]{36}\.html$/.test(f)).map((f) => readFileSync(path.join(parts, f), 'utf8'));
    // Both scenes have the same shots here, so each picture was painted once, and the faulty one again.
    expect(pictures()).toHaveLength(3);
    expect(pages().every((p) => p.includes('id="painted"') && p.includes('"sway":[{"box"'))).toBe(true);
    await shot('1-pictures');
    await main.getByRole('button', { name: 'Film it' }).click();
    await expect(main.getByRole('region', { name: 'The film' })).toBeVisible({ timeout: 240_000 });
    expect(execFileSync(findFfmpeg()!.replace(/ffmpeg\.exe$/i, 'ffprobe.exe'), ['-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'csv=p=0', path.join(own, 'Tea in two scenes.mp4')], { encoding: 'utf8' })).toContain('h264,1080,1920');

    // What is asked to be different is painted, the rest stays as it is.
    const before = pictures();
    await scenes.getByLabel('What should be different in scene 2?').fill('Show the steam of a real cup');
    await scenes.getByRole('listitem', { name: 'Scene 2' }).getByRole('button', { name: 'Change', exact: true }).click();
    await expect(main.getByRole('button', { name: 'Make the film again' })).toBeVisible({ timeout: 120_000 });
    expect(pictures()).toHaveLength(4);
    expect(before.every((p) => pictures().includes(p))).toBe(true);

    // Another style lets go of the painted pictures.
    await main.getByRole('combobox', { name: 'Pictures', exact: true }).selectOption('flat');
    await expect.poll(() => pages().filter((p) => p.includes('id="painted"')).length, { timeout: 120_000 }).toBe(0);
    await expect(main.getByRole('button', { name: 'Make the film again' })).toBeVisible({ timeout: 120_000 });
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app);
    server.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }
});
