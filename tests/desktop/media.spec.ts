// Milo media on the screen: a key and a download only after a click, a plan that says what is missing, a project that
// gets its own picture, and the next service once the free pictures of the day are used up. The services, the CLIs and
// the voices are stand-ins; MILO_KOKORO (a folder with the real speech model) makes the voices real.
import { expect, test, _electron as electron } from '@playwright/test';
import { createCanvas } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { KOKORO } from '../../src/main/media/speech';
import { closeMilo, environment, miloUnderTest } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { setUpMilo } from '../support/choices';
import { tinyMusic } from '../support/tinyMusic';
import { openPage } from '../support/ui';

const shots = process.env.MILO_SHOTS;
const real = process.env.MILO_KOKORO;
const ACCOUNT = '0123456789abcdef0123456789abcdef';

async function setup(name = 'tip calculator with pictures') {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-media-'));
  const project = path.join(root, name);
  await mkdir(project, { recursive: true });
  const picture = createCanvas(1024, 768);
  const paint = picture.getContext('2d');
  paint.fillStyle = '#c2512e';
  paint.fillRect(0, 0, 1024, 768);
  const image = picture.toBuffer('image/png').toString('base64');
  const said = { asked: [] as string[], used: false, slow: true, held: [] as (() => void)[] };
  const song = tinyMusic();
  // The model for sound effects shares every file with the music but this one.
  const effects = { ...song, 'tokenizer.json': Buffer.from(`${song['tokenizer.json']} `) };
  const voices = ['tokens.txt', 'model.onnx'];
  const body = (name: string) => Buffer.alloc(name.startsWith('model') ? 3_000_000 : 1000, name);
  const server = createServer((q, r) => {
    const url = q.url!;
    q.resume();
    const answer = (status: number, value: object) => r.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    if (real && url.startsWith('/voice/')) return void createReadStream(path.join(real, url.slice(7))).pipe(r);
    if (url.startsWith('/voice/')) {
      const data = body(url.slice(7));
      r.writeHead(200, { 'content-length': data.length });
      return said.slow && url.includes('model') ? void r.write(data.subarray(0, 1_000_000)) : void r.end(data);
    }
    if (url.startsWith('/music/')) {
      const data = song[url.slice(7)];
      r.writeHead(200, { 'content-length': data.length });
      return void (said.slow && url.includes('decoder') ? said.held.push(() => r.end(data)) : r.end(data));
    }
    if (url.startsWith('/effects/')) return void r.end(effects[url.slice(9) as keyof typeof effects]);
    if (url.startsWith('/video/')) return void r.end(Buffer.alloc(2_000_000, 1));
    said.asked.push(url);
    const wrong = q.headers.authorization !== 'Bearer good-key-1234';
    if (wrong) return void answer(403, { success: false, errors: [{ code: 9106, message: 'Authentication failed' }] });
    if (url.includes('/ai/models/')) return void answer(200, { success: true, result: [] });
    if (url.includes('/ai/run/')) return void (said.used ? answer(429, { success: false, errors: [{ code: 3036, message: 'daily free allocation' }] }) : answer(200, { success: true, result: { image } }));
    return void (Number(q.headers['content-length']) < 5 ? answer(422, {}) : answer(200, { artifacts: [{ base64: image, finishReason: 'SUCCESS' }] }));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const services = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const sum = (data: Buffer) => createHash('sha256').update(data).digest('hex');
  const speech = { base: `${services}/voice/`, files: real ? KOKORO.files : voices.map((name) => ({ name, bytes: body(name).length, sha256: createHash('sha256').update(body(name)).digest('hex') })) };
  const sources = {
    speech,
    music: { base: `${services}/music/`, files: Object.entries(song).map(([file, data]) => ({ name: file, bytes: data.length, sha256: sum(data) })) },
    voices: { base: `${services}/video/`, files: [{ name: 'model.onnx', bytes: 2_000_000, sha256: sum(Buffer.alloc(2_000_000, 1)) }] },
    effects: { base: `${services}/effects/`, files: Object.entries(effects).map(([file, data]) => ({ name: file, bytes: data.length, sha256: sum(data) })) },
    drawing: { base: `${services}/video/`, files: [{ name: 'model.gguf', bytes: 3_000_000, sha256: '0'.repeat(64) }] },
    video: { base: `${services}/video/`, files: [{ name: 'model.gguf', bytes: 2_000_000, sha256: sum(Buffer.alloc(2_000_000, 1)) }] },
  };
  const card = { name: 'Stand-in card', memory: 8188 * 1024 ** 2 };
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 200 }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true, autoDelay: 200 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1', MILO_TEST_MEDIA: JSON.stringify({ services, sources, spoken: !real, editor: null, card, free: 50e9, painter: path.resolve('tests/fixtures/fake-painter.mjs') }) };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow, dialog }, f) => {
    BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 });
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] });
  }, project);
  const shoot = async (name: string) => void (shots && (await page.waitForTimeout(500), await page.screenshot({ path: path.join(shots, `${name}.png`) })));
  const invoke = (op: string, input?: object) => page.evaluate(async ([o, i]) => {
    const r = await (window as any).milo.invoke(o, i);
    if (!r.ok) throw Error(r.error?.message || JSON.stringify(r));
    return r.value;
  }, [op, input] as const);
  const settings = async () => {
    await expect(page.getByRole('button', { name: 'Work', exact: true })).toBeVisible({ timeout: 20_000 });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('milo:shortcut', 'settings'));
    await page.getByLabel('Settings sections').getByRole('button', { name: 'AI & Agents' }).click();
    await openPage(page, 'Pictures, voice and video');
  };
  return { root, project, page, app, said, shoot, invoke, settings, end: async () => (await closeMilo(app).catch(() => {}), server.closeAllConnections(), server.close(), await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {})) };
}

test('pictures: a plan says what is missing, the key is connected, the project gets its picture, and another service takes over', async () => {
  test.skip(Boolean(real), 'The stand-in journey.');
  test.setTimeout(120_000);
  const { page, project, said, shoot, invoke, end } = await setup();
  try {
    await invoke('workspace.open', {});
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await setUpMilo(page, 'Discuss first', async () => {});
    await page.getByLabel('Project statement').fill('A tip calculator for a table of friends, with pictures.');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page.getByRole('button', { name: 'Show me the plan' }).click({ timeout: 30_000 });
    const media = page.getByRole('region', { name: 'The plan' }).getByRole('group', { name: 'Plugins' }).getByRole('listitem').filter({ hasText: 'A picture of the receipt' });
    await expect(media).toContainText('This project wants pictures', { timeout: 30_000 });
    await expect(media.getByRole('button', { name: 'Connect a free service' })).toBeVisible();
    await media.getByText('2 of 12 tools').click();
    await expect(media.getByRole('checkbox', { name: 'make_picture' })).toBeDisabled();
    await media.scrollIntoViewIfNeeded();
    await shoot('media-plan');
    await media.getByRole('button', { name: 'Set up make_picture' }).click();

    // The link leads straight to the page.
    const connect = page.getByRole('button', { name: 'Connect Cloudflare' });
    await expect(connect).toBeVisible();
    await connect.click();
    await page.getByLabel('Account ID').fill(ACCOUNT);
    await page.getByLabel('API token').fill('wrong-key-1234');
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Cloudflare does not accept this' })).toBeVisible();
    await shoot('media-key');
    await page.getByLabel('API token').fill('good-key-1234');
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByText(/About 94 left today/)).toBeVisible();
    await shoot('media-settings');

    await page.getByRole('button', { name: /tip calculator/i }).first().click();
    await media.getByText('3 of 12 tools').click();
    await expect(media.getByRole('checkbox', { name: 'make_picture' })).toBeChecked();
    await page.getByRole('button', { name: 'Approve and build' }).click();
    await expect(page.locator('.auto-status')).toContainText('Ready to try', { timeout: 60_000 });
    const file = path.join(project, 'assets', 'receipt.jpg');
    expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
    expect(said.asked.filter((u) => u.includes('/ai/run/'))).toHaveLength(1);

    // The free pictures are used up: the next service goes on, but only where the project may be shared.
    await invoke('media.connect', { service: 'nvidia', key: 'good-key-1234' });
    said.used = true;
    const call = (name: string) => invoke('plugins.call', { id: 'media', tool: 'make_picture', args: { prompt: 'A paper receipt', file: name }, confirmWrite: true }) as Promise<{ isError: boolean; content: { text: string }[] }>;
    // The user is there, so Milo asks whether the model for this computer may take over.
    const refused = call('assets/second.jpg');
    const card = page.getByRole('region', { name: 'An agent asks for a download' });
    await expect(card).toContainText('An agent wants to make pictures');
    await card.getByRole('button', { name: 'Not now' }).click();
    const alone = await refused;
    expect(alone.isError).toBe(true);
    expect(alone.content[0].text).toMatch(/used up for|used up/);
    expect(alone.content[0].text).toMatch(/private/);
    expect(existsSync(path.join(project, 'assets', 'second.jpg'))).toBe(false);
  } finally {
    await end();
  }
});

test('voices: downloaded once after a click, heard in the settings, and used for a project', async () => {
  test.setTimeout(180_000);
  const { page, project, said, shoot, invoke, settings, end } = await setup();
  try {
    await invoke('workspace.open', {});
    await settings();
    await expect(page.getByRole('button', { name: 'Install FFmpeg (120 MB)…' })).toBeVisible();
    await page.getByRole('button', { name: 'Download spoken texts' }).click();
    if (!real) {
      await expect(page.getByText('1 MB of 3 MB')).toBeVisible();
      // "1 MB" is also what it says before the first bytes are there.
      await expect.poll(() => page.getByRole('progressbar', { name: 'Download of spoken texts' }).evaluate((el: HTMLProgressElement) => el.value)).toBeGreaterThan(1_000_000);
      await shoot('media-download');
      await page.getByRole('button', { name: 'Pause' }).click();
      said.slow = false;
      await page.getByRole('button', { name: 'Download spoken texts' }).filter({ hasText: 'Continue (2 MB left)' }).click();
    }
    await expect(page.getByRole('button', { name: 'Remove spoken texts' })).toBeVisible({ timeout: 60_000 });
    await page.getByLabel('Voice to hear').selectOption('emma');
    await page.getByRole('button', { name: 'Listen' }).click();
    await expect(page.getByRole('button', { name: 'Listen' })).toBeEnabled({ timeout: 60_000 });
    await expect(page.locator('#media').getByRole('alert')).toHaveCount(0);
    await shoot('media-voices');
    const call = (args: object) => invoke('plugins.call', { id: 'media', tool: 'speak', args, confirmWrite: true }) as Promise<{ isError: boolean; content: { text: string }[] }>;
    const spoken = await call({ text: 'The bakery opened at 9:30 am on the 3rd, and Zyntrixa paid $5.99.', file: 'assets/hello.wav' });
    expect(spoken.isError, spoken.content[0].text).toBe(false);
    if (real) expect(spoken.content[0].text).toContain('guessed how they sound: Zyntrixa.');
    const wav = readFileSync(path.join(project, 'assets', 'hello.wav'));
    expect(wav.length).toBeGreaterThan(real ? 150_000 : 1000);
    if (real && shots) writeFileSync(path.join(shots, 'hello.wav'), wav);
    // Without FFmpeg only WAV files can be made, and the agent hears why.
    expect((await call({ text: 'Hello.', file: 'assets/hello.mp3' })).content[0].text).toContain('only .wav');
    await page.getByRole('button', { name: 'Remove spoken texts' }).click();
    await expect(page.getByRole('button', { name: 'Download spoken texts' })).toBeVisible();
  } finally {
    await end();
  }
});

test('other languages and sound effects: each its own download, heard in the settings, and made for a project', async () => {
  test.skip(Boolean(real), 'The stand-in journey.');
  test.setTimeout(120_000);
  const { page, project, shoot, invoke, settings, end } = await setup();
  try {
    await invoke('workspace.open', {});
    await settings();
    await page.getByRole('button', { name: 'Download other languages' }).click();
    await expect(page.getByRole('button', { name: 'Remove other languages' })).toBeVisible();
    await page.getByLabel('Language to hear').selectOption({ label: 'Japanese' });
    await page.getByLabel('Voice to hear').selectOption({ label: 'A man, lower' });
    await page.getByRole('button', { name: 'Listen to this language' }).click();
    await expect(page.getByRole('button', { name: 'Listen to this language' })).toBeEnabled({ timeout: 30_000 });
    await expect(page.locator('#media').getByRole('alert')).toHaveCount(0);
    await page.getByRole('button', { name: 'Remove other languages' }).scrollIntoViewIfNeeded();
    await shoot('media-languages');
    const call = (tool: string, args: object) => invoke('plugins.call', { id: 'media', tool, args, confirmWrite: true }) as Promise<{ isError: boolean; content: { text: string }[] }>;
    const hindi = await call('speak_language', { text: 'आपका ऑर्डर मंगलवार को पहुँचेगा।', language: 'hi', file: 'assets/hindi.wav' });
    expect(hindi.content[0].text).toMatch(/^Saved assets\/hindi\.wav \(.* seconds, Hindi, a woman\)/);
    const door = call('make_effect', { prompt: 'a wooden door creaks', file: 'assets/door.wav', seconds: 0.5 });
    const card = page.getByRole('region', { name: 'An agent asks for a download' });
    await expect(card).toContainText('An agent wants to make sound effects');
    await expect(card).toContainText('Powered by Stability AI');
    await card.getByRole('button', { name: 'Download' }).click();
    const made = await door;
    expect(made.isError, made.content[0].text).toBe(false);
    // The real runtime plays the tiny models here: half a second out of two whole ones.
    const wav = readFileSync(path.join(project, 'assets', 'door.wav'));
    expect([wav.readUInt16LE(22), wav.readUInt32LE(24), wav.length]).toEqual([2, 44_100, 44 + 0.5 * 44_100 * 4]);
    // The music model is there but for one file.
    await expect.poll(async () => ((await invoke('media.view')) as { parts: { music: { total: number } } }).parts.music.total).toBeLessThan(200);
  } finally {
    await end();
  }
});

test('a project that wants music asks for the download in its plan, builds on, waits for it, and gets its song', async () => {
  test.skip(Boolean(real), 'The stand-in journey.');
  test.setTimeout(150_000);
  const { page, project, said, shoot, invoke, end } = await setup('tip calculator with a song');
  try {
    await invoke('workspace.open', {});
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await setUpMilo(page, 'Discuss first', async () => {});
    await page.getByLabel('Project statement').fill('A tip calculator for a table of friends, with a song.');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page.getByRole('button', { name: 'Show me the plan' }).click({ timeout: 30_000 });
    const media = page.getByRole('region', { name: 'The plan' }).getByRole('list', { name: 'Needed for this project' });
    await expect(media).toContainText('This project wants music', { timeout: 30_000 });
    await expect(media).toContainText('It needs Stable Audio 3 Small on this computer: one download of 1 MB.');
    await media.scrollIntoViewIfNeeded();
    await shoot('media-asks');
    await media.getByRole('button', { name: 'Download (1 MB)' }).click();
    await expect(media).toContainText('The model for music is being downloaded');
    await page.getByRole('button', { name: 'Approve and build' }).click();
    await expect(page.locator('.auto-status')).toContainText('for the download that you allowed', { timeout: 60_000 });
    await shoot('media-waits');
    expect(existsSync(path.join(project, 'assets', 'theme.wav'))).toBe(false);
    said.slow = false;
    said.held.splice(0).forEach((go) => go());
    // The real runtime plays the tiny models here.
    await expect(page.locator('.auto-status')).toContainText('Ready to try', { timeout: 90_000 });
    const song = readFileSync(path.join(project, 'assets', 'theme.wav'));
    expect([song.readUInt16LE(22), song.readUInt32LE(24), song.length]).toEqual([2, 44_100, 44 + 5 * 44_100 * 4]);
  } finally {
    await end();
  }
});

test('a quick project goes on without the download, and gets the song when the user allows it afterwards', async () => {
  test.skip(Boolean(real), 'The stand-in journey.');
  test.setTimeout(150_000);
  const { page, project, said, shoot, invoke, end } = await setup('tip calculator with a song');
  try {
    said.slow = false;
    await invoke('workspace.open', {});
    await invoke('plugins.quick', { id: 'media', on: true });
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await setUpMilo(page, 'Quick', async () => {});
    await page.getByLabel('Project statement').fill('A tip calculator for a table of friends, with a song.');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.locator('.auto-status')).toContainText('Ready to try', { timeout: 90_000 });
    expect(existsSync(path.join(project, 'assets', 'theme.wav'))).toBe(false);
    const asks = page.getByRole('list', { name: 'Needed for this project' });
    await expect(asks).toContainText('This project wants music');
    await shoot('media-afterwards');
    await asks.getByRole('button', { name: 'Download (1 MB)' }).click();
    await expect.poll(() => existsSync(path.join(project, 'assets', 'theme.wav')), { timeout: 90_000 }).toBe(true);
    await expect(page.locator('.auto-status')).toContainText('Ready to try', { timeout: 60_000 });
    await expect(asks).toHaveCount(0);
  } finally {
    await end();
  }
});

test('in Work, an agent asks for the model it needs: no is respected, and after a yes the video is made', async () => {
  test.skip(Boolean(real), 'The stand-in journey.');
  test.setTimeout(120_000);
  const { page, project, shoot, invoke, settings, end } = await setup();
  try {
    await invoke('workspace.open', {});
    const call = () => invoke('plugins.call', { id: 'media', tool: 'make_video', args: { prompt: 'slow waves', file: 'assets/sea.webm', seconds: 1 }, confirmWrite: true }) as Promise<{ isError: boolean; content: { text: string }[] }>;
    const card = page.getByRole('region', { name: 'An agent asks for a download' });
    const first = call();
    await expect(card).toContainText('An agent wants to make a video');
    await expect(card).toContainText('FastWan 2.2, 2 MB, once.');
    await page.waitForTimeout(400);
    await shoot('media-card');
    await card.getByRole('button', { name: 'Not now' }).click();
    expect((await first).content[0].text).toContain('the user did not download it now');
    await expect(card).toHaveCount(0);
    const second = call();
    await card.getByRole('button', { name: 'Download' }).click();
    const made = await second;
    expect(made.isError, made.content[0].text).toBe(false);
    expect(made.content[0].text).toContain('Saved assets/sea.webm');
    expect(existsSync(path.join(project, 'assets', 'sea.webm'))).toBe(true);
    await settings();
    await expect(page.getByText('Your graphics card: Stand-in card, 8 GB')).toBeVisible();
    await page.getByRole('button', { name: 'Remove videos' }).scrollIntoViewIfNeeded();
    await shoot('media-models');
  } finally {
    await end();
  }
});
