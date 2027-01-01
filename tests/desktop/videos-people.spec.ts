// A video in the style of anime through Milo's real main process and window: a person who speaks, the person's own photo,
// and a clip by an AI model. The agents and the model that films are stand-ins; everything is really drawn and filmed.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { createCanvas } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
/** The real model for depth, when somebody has it: then the photo is not flat. */
const depth = process.env.MILO_REAL_DEPTH;

test('people speak in a video, the photo of the person fills the screen, and a clip by AI comes only after a yes', async () => {
  test.skip(!findFfmpeg(), 'FFmpeg is not on this computer');
  test.setTimeout(420_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-people-'));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [], autoDelay: 100 }));
  const picture = path.join(root, 'My cup.png');
  const canvas = createCanvas(900, 600), pen = canvas.getContext('2d');
  for (let y = 0; y < 12; y++) for (let x = 0; x < 18; x++) (pen.fillStyle = (x + y) % 2 ? '#3a1140' : '#6a3170'), pen.fillRect(x * 50, y * 50, 50, 50);
  pen.fillStyle = '#b6e024';
  pen.fillRect(330, 180, 240, 240);
  writeFileSync(picture, canvas.toBuffer('image/png'));
  const model = Buffer.alloc(200_000, 1);
  const near = depth ? readFileSync(depth) : model;
  const server = createServer((q, r) => void r.end(q.url!.includes('depth') ? near : model));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const file = (name: string, data: Buffer) => ({ name, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') });
  const media = { services: at, sources: { video: { base: `${at}/video/`, files: [file('model.gguf', model)] }, depth: { base: `${at}/depth/`, files: [file('model.onnx', near)] } }, card: { name: 'Stand-in card', memory: 8188 * 1024 ** 2 }, free: 50e9, painter: path.resolve('tests/fixtures/fake-painter.mjs') };
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1', MILO_TEST_MEDIA: JSON.stringify(media) };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  const page: Page = await app.firstWindow();
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `people-${name}.png`) })));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await app.evaluate(({ BrowserWindow, dialog }, f) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] });
    }, picture);
    // Before the internet is replaced.
    const invoke = (op: string, input?: object) => page.evaluate(async ([o, i]) => (window as any).milo.invoke(o, i), [op, input] as const);
    for (const part of depth ? ['video', 'depth'] : ['video']) {
      await invoke('media.download', { part, action: 'start' });
      await expect.poll(async () => (await invoke('media.view')).value.parts[part].state, { timeout: 30_000 }).toBe('ready');
    }
    await standIn(app);
    await app.evaluate(({ net }) => {
      const real = net.fetch;
      net.fetch = (async (url: string, init: RequestInit) => String(url).startsWith('https://en.wikipedia.org/') ? Response.json({ query: { pages: [{ title: 'Green tea', extract: `Green tea is a drink. ${'It has a long history. '.repeat(20)}GREEN TEA FACT: steep it for two minutes at 80 degrees.` }] } }) : real(url, init)) as typeof net.fetch;
    });
    const main = page.locator('.videos-page');
    await page.getByRole('button', { name: 'Videos', exact: true }).click();
    await main.getByLabel('What should the video be about?').fill('How long green tea needs, for people who always make it bitter');
    await main.getByRole('combobox', { name: 'Length' }).selectOption('20');
    await main.getByRole('combobox', { name: 'Pictures' }).selectOption('anime');
    await main.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await main.getByRole('button', { name: 'Write the script' }).click();
    await expect(main.getByRole('heading', { name: 'Tea in two scenes' })).toBeVisible({ timeout: 60_000 });
    await main.getByRole('button', { name: 'Add pictures' }).click();
    await expect(main.getByRole('region', { name: 'Your pictures' })).toContainText('My-cup.png');
    await main.getByRole('button', { name: 'Draw the scenes' }).click();
    await expect(main.getByRole('button', { name: 'Film it' })).toBeVisible({ timeout: 120_000 });
    await expect(main).toContainText('Anime');
    const scenes = main.getByRole('list', { name: 'Scenes' });
    await expect(scenes.locator('img')).toHaveCount(2);
    await expect(scenes).not.toContainText('Milo is not sure');
    const folder = path.join(root, 'data', 'Documents', 'Milo Videos');
    const own = path.join(folder, readdirSync(folder)[0]), parts = path.join(own, 'parts');
    const pages = () => readdirSync(parts).filter((f) => /^[\w-]{36}\.html$/.test(f)).map((f) => readFileSync(path.join(parts, f), 'utf8'));
    expect(pages().filter((p) => p.includes('people-vivi.js'))).toHaveLength(1);
    expect(pages().filter((p) => p.includes('id="photo"'))).toHaveLength(1);
    expect(pages().some((p) => p.includes('"near":"data:image/png'))).toBe(Boolean(depth));
    await shot('1-pictures');
    await main.getByRole('button', { name: 'Film it' }).click();
    const film = main.getByRole('region', { name: 'The film' });
    await expect(film).toBeVisible({ timeout: 240_000 });
    const made = path.join(own, 'Tea in two scenes.mp4');
    expect(execFileSync(findFfmpeg()!.replace(/ffmpeg\.exe$/i, 'ffprobe.exe'), ['-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'csv=p=0', made], { encoding: 'utf8' })).toContain('h264,1080,1920');
    await shot('2-film');

    // No AI films anything before the person chose one for this video.
    expect(readdirSync(parts).some((f) => f.startsWith('clip-'))).toBe(false);
    const clips = main.getByRole('combobox', { name: 'Short clips by AI, at most two' });
    await expect(clips).toHaveValue('none');
    await expect(clips.locator('option')).toHaveText(['None', 'By this computer (takes long)']);
    await clips.selectOption('here');
    await expect(clips).toHaveValue('here');
    await shot('3-choice');
    await scenes.getByLabel('What should be different in scene 2?').fill('Show the steam of a real cup');
    await scenes.getByRole('listitem', { name: 'Scene 2' }).getByRole('button', { name: 'Change', exact: true }).click();
    await expect(main.getByRole('button', { name: 'Make the film again' })).toBeVisible({ timeout: 120_000 });
    const clip = readdirSync(parts).find((f) => f.startsWith('clip-'));
    expect(clip && existsSync(path.join(parts, clip, 'f00059.jpg'))).toBe(true);
    expect(pages().filter((p) => p.includes('id="clip"'))).toHaveLength(1);
    await shot('4-clip');

    // Flat again: people are only in anime, so their scene is arranged anew, and the clip stays.
    await main.getByRole('combobox', { name: 'Pictures', exact: true }).selectOption('solid');
    await expect.poll(() => pages().filter((p) => p.includes('people-')).length, { timeout: 120_000 }).toBe(0);
    await expect(main.getByRole('button', { name: 'Make the film again' })).toBeVisible({ timeout: 120_000 });
    expect(pages().filter((p) => p.includes('id="clip"'))).toHaveLength(1);
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app);
    server.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }
});
