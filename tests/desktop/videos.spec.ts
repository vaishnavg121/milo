// A video through Milo's real main process and window: the idea, the words, the drawn scenes, the film, and a change to
// one scene. The agents and the voice are stand-ins; the scenes are really drawn and FFmpeg really makes the file.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { createCanvas } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findFfmpeg } from '../../src/main/media/ffmpeg';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { standIn } from '../support/skillSites';
import { closeMilo, environment, miloUnderTest } from './helpers';

const shots = process.env.MILO_SHOTS;

test('a video is written, drawn, filmed and changed, each part after a yes', async () => {
  test.skip(!findFfmpeg(), 'FFmpeg is not on this computer');
  test.setTimeout(420_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-videos-'));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [], autoDelay: 100 }));
  const picture = path.join(root, 'My cup.png');
  const canvas = createCanvas(400, 300);
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#3a1140';
  pen.fillRect(0, 0, 400, 300);
  pen.fillStyle = '#b6e024';
  pen.fillRect(120, 90, 140, 120);
  writeFileSync(picture, canvas.toBuffer('image/png'));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  const page: Page = await app.firstWindow();
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `video-${name}.png`) })));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await app.evaluate(({ BrowserWindow, dialog }, file) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, picture);
    await standIn(app);
    await app.evaluate(({ net }) => {
      const real = net.fetch;
      net.fetch = (async (url: string, init: RequestInit) => String(url).startsWith('https://en.wikipedia.org/') ? Response.json({ query: { pages: [{ title: 'Green tea', extract: `Green tea is a drink. ${'It has a long history in many places. '.repeat(12)}\n\nGREEN TEA FACT: steeping takes two minutes, and more makes it bitter. ${'So say many people who drink it. '.repeat(3)}` }] } }) : real(url, init)) as typeof net.fetch;
    });
    const main = page.locator('.videos-page');
    await page.getByRole('button', { name: 'Videos', exact: true }).click();
    await expect(main.getByRole('heading', { name: 'Videos' })).toBeVisible();
    await shot('1-start');
    // A look is learned from a picture: its colours are measured, a model says the rest.
    await main.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await main.getByRole('button', { name: 'Learn a look' }).click();
    await main.getByRole('button', { name: 'Choose a video or a picture' }).click();
    const look = main.getByRole('region', { name: 'The look “Plum and lime”' });
    await expect(look).toContainText('One strong colour on a dark ground.', { timeout: 60_000 });
    await expect(look).toContainText('A picture has no movement and no sound');
    await look.scrollIntoViewIfNeeded();
    await shot('1-look');
    expect(readdirSync(path.join(root, 'data', 'Documents', 'Milo Videos'))).toEqual([]);
    await main.getByRole('combobox', { name: 'Look' }).selectOption('');
    await main.getByLabel('What should the video be about?').fill('How long green tea needs, for people who always make it bitter');
    await main.getByRole('combobox', { name: 'Length' }).selectOption('20');
    await main.getByRole('combobox', { name: 'Pictures' }).selectOption('flat');
    await main.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await main.getByRole('button', { name: 'Write the script' }).click();

    // The words first. Nothing is drawn before the yes.
    await expect(main.getByRole('heading', { name: 'Tea in two scenes' })).toBeVisible({ timeout: 60_000 });
    await expect(main).toContainText('Explains something');
    await expect(main).toContainText('Milo looked facts up before it wrote this: Green tea, all in Wikipedia.');
    // A guide that was found online is read here, and used only after the yes to the words.
    const skills = main.getByRole('region', { name: 'Skills' });
    await expect(skills).toContainText('The numbers line up.');
    await expect(skills.getByRole('switch', { name: 'Use receipt-look' })).toBeChecked();
    await skills.getByRole('button', { name: 'Read receipt-look' }).click();
    await expect(page.getByRole('dialog')).toContainText('RECEIPT GUIDE');
    await page.getByRole('dialog').getByRole('button', { name: 'Close dialog' }).click();
    const scenes = main.getByRole('list', { name: 'Scenes' });
    await expect(scenes.getByRole('listitem', { name: /^Scene/ })).toHaveCount(2);
    await expect(scenes.locator('img')).toHaveCount(0);
    const words = scenes.getByLabel('The voice says').first();
    await words.fill('How long does green tea need? Less than you think, and this is why it matters.');
    await main.getByRole('button', { name: 'Keep my words' }).click();
    await expect(main.getByRole('button', { name: 'Keep my words' })).toHaveCount(0);
    await main.getByRole('button', { name: 'Add pictures' }).click();
    await expect(main.getByRole('region', { name: 'Your pictures' })).toContainText('My-cup.png');
    await shot('2-words');
    await main.getByRole('button', { name: 'Draw the scenes' }).click();

    // Each scene is drawn, measured, and repaired where Milo found something.
    await expect(main.getByRole('button', { name: 'Film it' })).toBeVisible({ timeout: 60_000 });
    await expect(scenes.locator('img')).toHaveCount(2);
    await expect.poll(() => scenes.locator('img').first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(540);
    await expect(scenes).not.toContainText('Milo is not sure');
    // The second one was weak when it was looked at, so it was drawn again.
    await expect(main.getByRole('region', { name: 'What was said' })).toContainText('drew “The answer” again');
    await shot('3-pictures');
    await main.getByRole('button', { name: 'Film it' }).click();
    const film = main.getByRole('region', { name: 'The film' });
    await expect(film).toBeVisible({ timeout: 90_000 });
    const seconds = () => film.locator('video').evaluate((v: HTMLVideoElement) => v.duration);
    await expect.poll(seconds).toBeGreaterThan(10);
    // One can jump in it.
    await film.locator('video').evaluate((v: HTMLVideoElement) => new Promise((r) => (v.addEventListener('seeked', r, { once: true }), (v.currentTime = 8))));
    await shot('4-film');
    const folder = path.join(root, 'data', 'Documents', 'Milo Videos');
    const own = path.join(folder, readdirSync(folder)[0]);
    const file = path.join(own, 'Tea in two scenes.mp4');
    for (const f of [file, path.join(own, 'Tea in two scenes.srt'), path.join(own, 'cover.jpg'), path.join(own, 'description.txt')]) expect(existsSync(f), f).toBe(true);
    const about = execFileSync(findFfmpeg()!.replace(/ffmpeg\.exe$/i, 'ffprobe.exe'), ['-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
    expect(about).toContain('h264,1080,1920');
    expect(about).toContain('aac');

    // A change to one scene films only that one again.
    const films = () => readdirSync(path.join(own, 'parts')).filter((f) => /^[\w-]{36}\.mp4$/.test(f)).map((f) => statSync(path.join(own, 'parts', f)).mtimeMs).sort();
    const before = films();
    await scenes.getByLabel('What should be different in scene 2?').fill('Make the number orange');
    await scenes.getByRole('listitem', { name: 'Scene 2' }).getByRole('button', { name: 'Change', exact: true }).click();
    await expect(main.getByRole('button', { name: 'Make the film again' })).toBeVisible({ timeout: 60_000 });
    await main.getByRole('button', { name: 'Make the film again' }).click();
    await expect(film).toBeVisible({ timeout: 90_000 });
    const after = films();
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBeGreaterThan(before[1]);

    // Another sound needs no new pictures and no look at them, and it can be taken back.
    const wish = async (text: string) => {
      await main.getByLabel('What should be different?').fill(text);
      await main.getByRole('button', { name: 'Change it' }).click();
    };
    const size = () => statSync(file).mtimeMs;
    const loud = size();
    await wish('Make the music quieter');
    await expect(main.getByRole('region', { name: 'What was said' })).toContainText('The music is quieter.');
    await expect.poll(size, { timeout: 60_000 }).toBeGreaterThan(loud);
    await expect(film).toBeVisible({ timeout: 30_000 });
    expect(films()).toEqual(after);
    await main.getByRole('button', { name: 'Take back “Make the music quieter”' }).click();
    await expect(main.getByRole('region', { name: 'What was said' })).toContainText('as it was before');
    await expect(main.getByRole('combobox', { name: 'Loudness of the music' })).toHaveValue('0');

    // The same video in real 3D: the scenes are arranged anew, and light changes without asking anybody.
    await wish('In 3D');
    await expect(main.getByRole('button', { name: 'Make the film again' })).toBeVisible({ timeout: 120_000 });
    await expect(main).toContainText('In 3D');
    const pages = () => readdirSync(path.join(own, 'parts')).filter((f) => /^[\w-]{36}\.html$/.test(f)).map((f) => readFileSync(path.join(own, 'parts', f), 'utf8'));
    expect(pages().every((p) => p.includes('solid.js'))).toBe(true);
    await expect(scenes).not.toContainText('Milo is not sure');
    await shot('5-solid');
    await wish('scene 2 darker');
    await expect(main.getByRole('region', { name: 'What was said' })).toContainText('Scene 2 is darker.', { timeout: 60_000 });
    await expect(main.getByRole('button', { name: 'Make the film again' })).toBeVisible({ timeout: 60_000 });
    expect(pages().filter((p) => p.includes('"light":0.847')).length).toBe(1);
    await main.getByRole('combobox', { name: 'Look' }).selectOption({ label: 'Plum and lime' });
    const css = () => readFileSync(path.join(own, 'parts', 'look.css'), 'utf8');
    await expect.poll(css, { timeout: 60_000 }).toContain("Milo's palette: own, Fredoka");
    await expect(main.getByRole('button', { name: 'Make the film again' })).toBeVisible({ timeout: 60_000 });
    expect(css()).toMatch(/--sky:#3[0-9a-f]1[0-9a-f]4[0-9a-f]/);
    await expect(scenes).not.toContainText('Milo is not sure');
    await main.getByRole('button', { name: 'Make the film again' }).click();
    await expect(film).toBeVisible({ timeout: 180_000 });
    await shot('6-solid-film');

    // Removed from the list, its folder stays.
    await main.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.getByRole('button', { name: 'Remove it' }).click();
    await expect(main.getByLabel('What should the video be about?')).toBeVisible();
    await expect(main.getByRole('list', { name: 'Your videos' })).toHaveCount(0);
    expect(existsSync(file)).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }
});
