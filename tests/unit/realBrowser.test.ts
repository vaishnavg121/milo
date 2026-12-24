import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { clearRealBrowser, findRealBrowser, realBrowserArguments, windowArea } from '../../src/main/realBrowser';
import { plainEnvironment } from '../../src/main/cliRuntimeEnv';
import { schemas } from '../../src/shared/validation';

const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Local' };
const chrome = 'C:\\Local\\Google\\Chrome\\Application\\chrome.exe';
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const installed = (...files: string[]) => (file: string) => files.includes(file);

test('the usual browser is used when it is Chrome or Edge, else the one that is installed', () => {
  assert.deepEqual(findRealBrowser('C:\\other\\firefox.exe', env, installed(chrome, edge)), { name: 'Chrome', path: chrome });
  assert.deepEqual(findRealBrowser(edge, env, installed(chrome, edge)), { name: 'Edge', path: edge });
  assert.deepEqual(findRealBrowser(chrome, env, installed(edge)), { name: 'Edge', path: edge });
  assert.equal(findRealBrowser('', env, installed()), null);
  assert.equal(findRealBrowser('', {}, () => true), null);
});

test('the browser opens as an ordinary window that Milo cannot control', () => {
  const args = realBrowserArguments('C:\\data\\real-browser\\chrome', 'https://example.com/a?b=1', { x: 10, y: 20, width: 900, height: 700 });
  assert.equal(args.at(-1), 'https://example.com/a?b=1');
  assert.ok(args.includes('--window-position=10,20') && args.includes('--window-size=900,700'));
  assert.equal(args.filter((a) => /remote|debug|automation|headless|user-agent|extension|disable-web-security|no-sandbox/i.test(a)).length, 0);
  for (const unsafe of ['--remote-debugging-port=1', 'file:///C:/x', 'javascript:alert(1)', 'https://example.com/ --headless']) assert.throws(() => realBrowserArguments('p', unsafe, { x: 0, y: 0, width: 1, height: 1 }));
});

test('the window covers the page, is large enough to use and stays on the screen', () => {
  const screen = { x: 0, y: 0, width: 1920, height: 1040 };
  assert.deepEqual(windowArea({ x: 800, y: 150, width: 1000, height: 800 }, screen), { x: 800, y: 150, width: 1000, height: 800 });
  assert.deepEqual(windowArea({ x: 1500, y: 700, width: 300, height: 200 }, screen), { x: 1200, y: 400, width: 720, height: 640 });
  assert.deepEqual(windowArea({ x: -2500, y: 0, width: 3000, height: 2000 }, { x: -1280, y: 0, width: 1280, height: 720 }), { x: -1280, y: 0, width: 1280, height: 720 });
});

test('the browser gets no key or token from Milo, and clearing removes its profile', async () => {
  assert.deepEqual(plainEnvironment({ PATH: 'p', OPENAI_API_KEY: 'x', ELECTRON_RUN_AS_NODE: '1', GOOGLE_API_KEY: 'y' }), { PATH: 'p' });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-real-')), folder = path.join(root, 'real-browser');
  try {
    await clearRealBrowser(folder);
    await mkdir(path.join(folder, 'chrome'), { recursive: true });
    await writeFile(path.join(folder, 'chrome', 'Cookies'), 'x');
    await clearRealBrowser(folder);
    assert.equal(existsSync(folder) || existsSync(`${folder}-old`), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('the page never tells Milo which address to open', () => {
  const id = 'browser:00000000-0000-4000-a000-000000000001';
  assert.equal(schemas['preview.outside'].safeParse({ id, where: 'window' }).success, true);
  assert.equal(schemas['preview.outside'].safeParse({ id, where: 'window', url: 'https://example.com' }).success, false);
  assert.equal(schemas['preview.outside'].safeParse({ id, where: 'debug' }).success, false);
});
