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
import { openPage } from '../support/ui';

const shots = process.env.MILO_SHOTS;
const real = process.env.MILO_KOKORO;
const ACCOUNT = '0123456789abcdef0123456789abcdef';

async function setup() {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-media-'));
  const project = path.join(root, 'tip calculator with pictures');
  await mkdir(project, { recursive: true });
  const picture = createCanvas(1024, 768);
  const paint = picture.getContext('2d');
  paint.fillStyle = '#c2512e';
  paint.fillRect(0, 0, 1024, 768);
  const image = picture.toBuffer('image/png').toString('base64');
  const said = { asked: [] as string[], used: false, slow: true };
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
    said.asked.push(url);
    const wrong = q.headers.authorization !== 'Bearer good-key-1234';
    if (wrong) return void answer(403, { success: false, errors: [{ code: 9106, message: 'Authentication failed' }] });
    if (url.includes('/ai/models/')) return void answer(200, { success: true, result: [] });
    if (url.includes('/ai/run/')) return void (said.used ? answer(429, { success: false, errors: [{ code: 3036, message: 'daily free allocation' }] }) : answer(200, { success: true, result: { image } }));
    return void (Number(q.headers['content-length']) < 5 ? answer(422, {}) : answer(200, { artifacts: [{ base64: image, finishReason: 'SUCCESS' }] }));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const services = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const source = { base: `${services}/voice/`, files: real ? KOKORO.files : voices.map((name) => ({ name, bytes: body(name).length, sha256: createHash('sha256').update(body(name)).digest('hex') })) };
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 200 }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true, autoDelay: 200 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1', MILO_TEST_MEDIA: JSON.stringify({ services, source, spoken: !real, editor: null }) };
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
    await openPage(page, 'Pictures, voice and sound');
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
    await expect(media).toContainText('Some of its tools need to be set up first', { timeout: 30_000 });
    await media.getByText('1 of 4 tools').click();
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
    await media.getByText('2 of 4 tools').click();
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
    const alone = await call('assets/second.jpg');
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
    await page.getByRole('button', { name: real ? 'Download (155 MB)' : 'Download (3 MB)' }).click();
    if (!real) {
      await expect(page.getByText('1 of 3 MB')).toBeVisible();
      await shoot('media-download');
      await page.getByRole('button', { name: 'Pause' }).click();
      said.slow = false;
      await page.getByRole('button', { name: /^Continue \(2 MB left\)/ }).click();
    }
    await expect(page.getByRole('button', { name: /^Remove \(/ })).toBeVisible({ timeout: 60_000 });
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
    await page.getByRole('button', { name: /^Remove \(/ }).click();
    await expect(page.getByRole('button', { name: /^Download \(/ })).toBeVisible();
  } finally {
    await end();
  }
});
