import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { compareVersions, newestRelease, Updater } from '../../src/main/updater';

const body = Buffer.from('the new Milo'.repeat(5000));
const sha = createHash('sha256').update(body).digest('hex');
const release = (version: string, change: object = {}, file: object = {}) => ({
  tag_name: `v${version}`, draft: false, prerelease: true,
  assets: [{ name: `Milo-Setup-${version}-x64.exe`, size: body.length, digest: `sha256:${sha}`, ...file }], ...change,
});
const NOW = '0.11.0-stage-a.23';
const NEXT = '0.11.0-stage-a.24';

test('versions are ordered by their numbers, and a finished one comes after its previews', () => {
  const order = ['0.10.9', '0.11.0-stage-a.8', '0.11.0-stage-a.19', '0.11.0-stage-a.100', '0.11.0-stage-b.1', '0.11.0', '0.11.1-stage-a.1', '1.0.0'];
  for (let i = 0; i < order.length; i++) for (let j = 0; j < order.length; j++) assert.equal(compareVersions(order[i], order[j]), Math.sign(i - j), `${order[i]} ${order[j]}`);
});

test('only a newer release with an installer and a checksum counts', () => {
  assert.equal(newestRelease([release('0.11.0-stage-a.9'), release('0.11.0-stage-a.25'), release(NEXT)], NOW)?.version, '0.11.0-stage-a.25');
  assert.equal(newestRelease([release(NOW), release('0.11.0-stage-a.19')], NOW), null, 'never an older one');
  assert.equal(newestRelease([release(NEXT, { draft: true })], NOW), null);
  assert.equal(newestRelease([release(NEXT, {}, { digest: null })], NOW), null);
  assert.equal(newestRelease([release(NEXT, {}, { name: 'Other.exe' })], NOW), null);
  assert.equal(newestRelease([release('../../x-1'), { }, null], NOW), null);
  assert.equal(newestRelease({ message: 'rate limit' }, NOW), null);
  assert.equal(newestRelease([release('0.12.0-stage-a.1')], '0.11.0'), null, 'a finished version is not offered previews');
});

async function setUp(t: TestContext, answer: (url: string, headers: Record<string, string>) => Response, settings = new Map<string, unknown>(), version = NOW) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-update-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const urls: string[] = [];
  let news = 0;
  const updater = new Updater({
    version, folder: path.join(root, 'updates'), installs: true, changed: () => void news++,
    fetch: async (url, init) => (urls.push(url), answer(url, init.headers)),
    setting: { get: (k, or) => (settings.has(k) ? settings.get(k) : or) as never, save: (k, v) => void settings.set(k, v) },
  });
  return { updater, root, urls, settings, news: () => news };
}
const page = (list: unknown, file: () => Response = () => new Response(body)) => (url: string) => (url.includes('api.github.com') ? Response.json(list) : file());
async function until(done: () => boolean) {
  // A busy computer may take seconds for a file.
  for (let i = 0; i < 1500 && !done(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(done());
}

test('nothing is downloaded before the click, and the installer is handed over once its checksum is right', async (t) => {
  const { updater, urls, settings, news } = await setUp(t, page([release(NEXT)]));
  await updater.look();
  assert.equal(updater.view().state, 'found');
  assert.equal(news(), 1);
  assert.equal(urls.length, 1);
  assert.equal(updater.view().asks, true);
  updater.later();
  assert.equal(updater.view().asks, false, 'put away for this version');
  await assert.rejects(updater.installer(), /not downloaded yet/);
  updater.download();
  await until(() => updater.view().state === 'ready');
  assert.equal(urls[1], `https://github.com/vaishnavg121/milo/releases/download/v${NEXT}/Milo-Setup-${NEXT}-x64.exe`);
  assert.equal(updater.view().asks, true, 'once more when it is ready');
  updater.back();
  assert.equal(urls.length, 2, 'the last answer is still fresh');
  const file = await updater.installer();
  assert.deepEqual(await readFile(file), body);
  updater.leaving(true);
  assert.equal(updater.view().state, 'closing');
  assert.equal(settings.get('update.tried'), NEXT);
  updater.leaving(false);
  assert.equal(updater.view().state, 'ready');
  assert.equal(settings.get('update.tried'), null);
});

test('a wrong download, and a file that was changed later, never run', async (t) => {
  let sent = Buffer.from('something else'.padEnd(body.length));
  const { updater } = await setUp(t, page([release(NEXT)], () => new Response(sent)));
  await updater.look();
  updater.download();
  await until(() => Boolean(updater.view().error));
  assert.match(updater.view().error!, /not the expected one/);
  assert.equal(updater.view().state, 'found');
  sent = body;
  updater.download();
  await until(() => updater.view().state === 'ready');
  const file = await updater.installer();
  await writeFile(file, Buffer.alloc(body.length, 1));
  await assert.rejects(updater.installer(), /was changed since/);
  assert.equal(existsSync(file), false);
  assert.equal(updater.view().state, 'found');
});

test('being offline is only told to a user who asked', async (t) => {
  const { updater } = await setUp(t, () => { throw new TypeError('offline'); });
  await updater.look(true);
  assert.equal(updater.view().error, null);
  await updater.look();
  assert.match(updater.view().error!, /could not reach/);
});

test('an installer that did not work is told once at the next start, and old installers are removed', async (t) => {
  const settings = new Map<string, unknown>([['update.tried', NEXT]]);
  const { updater, root } = await setUp(t, page([]), settings);
  assert.match(updater.view().error!, /was not installed/);
  assert.equal(settings.get('update.tried'), null);
  for (const v of [NOW, '0.11.0-stage-a.20', NEXT]) await mkdir(path.join(root, 'updates', v), { recursive: true });
  updater.begin(1e6);
  await until(() => !existsSync(path.join(root, 'updates', NOW)) && !existsSync(path.join(root, 'updates', '0.11.0-stage-a.20')));
  assert.ok(existsSync(path.join(root, 'updates', NEXT)), 'a download that may go on stays');
  updater.close();
  const after = await setUp(t, page([]), new Map([['update.tried', NOW]]));
  assert.equal(after.updater.view().error, null, 'the update worked');
});
