import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { PART, PhoneFileDesk } from '../../src/main/phone/files';

let root = '', app = '', other = '';
let desk: PhoneFileDesk;
before(async () => {
  root = await realpath(await mkdtemp(path.join(tmpdir(), 'milo-phone-files-')));
  app = path.join(root, 'app');
  other = path.join(root, 'other');
  const put = async (file: string, text: string | Buffer, age: number) => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
    const at = new Date(Date.now() - age * 60_000);
    await utimes(file, at, at);
  };
  await put(path.join(app, 'index.html'), '<h1>Hi</h1>', 1);
  await put(path.join(app, 'docs', 'my report (2).pdf'), Buffer.alloc(PART + 10, 7), 2);
  await put(path.join(app, 'src', 'app.ts'), 'export {};\n', 3);
  await put(path.join(app, 'empty.txt'), '', 9);
  for (const hidden of ['.env', '.git/config', '.milo/notes.md', 'node_modules/x/index.js', 'keys/server.pem', 'credentials.json']) await put(path.join(app, hidden), 'secret', 0);
  await put(path.join(other, 'photo.png'), 'png', 0);
  await put(path.join(root, 'outside.txt'), 'outside', 0);
  desk = new PhoneFileDesk(async () => [
    { path: app, name: 'App', available: true },
    { path: other, name: 'Other', available: true },
    { path: path.join(root, 'gone'), name: 'Gone', available: false },
  ]);
});
after(() => rm(root, { recursive: true, force: true }));

test('the newest files of all projects or of one, without keys, hidden folders and packages', async () => {
  const all = await desk.newest();
  assert.deepEqual(all.files.map((f) => f.path), ['photo.png', 'index.html', 'docs/my report (2).pdf', 'src/app.ts', 'empty.txt']);
  assert.deepEqual(all.files.map((f) => f.kind), ['picture', 'page', 'document', 'code', 'document']);
  assert.equal(all.projects.length, 3);
  assert.deepEqual((await desk.newest(other)).files.map((f) => f.path), ['photo.png']);
  await assert.rejects(desk.newest(root), /does not know this folder/);
});
test('a folder lists what can be opened', async () => {
  const top = await desk.folder(app, '');
  assert.deepEqual(top.folders.map((f) => f.path), ['docs', 'keys', 'src']);
  assert.deepEqual(top.files.map((f) => f.path), ['empty.txt', 'index.html']);
  assert.deepEqual((await desk.folder(app, 'keys')).files, []);
  await assert.rejects(desk.folder(app, '.git'), /stays on your computer/);
});
test('a file comes in parts that fit together', async () => {
  const first = await desk.part(app, 'docs/my report (2).pdf', 0);
  assert.equal(first.next, PART);
  const second = await desk.part(app, 'docs/my report (2).pdf', first.next!, first.stamp);
  assert.equal(second.next, null);
  assert.equal(Buffer.from(first.data, 'base64').length + Buffer.from(second.data, 'base64').length, first.bytes);
  await assert.rejects(desk.part(app, 'docs/my report (2).pdf', PART, '1-1'), /changed while/);
  assert.deepEqual((({ data, next, bytes }) => ({ data, next, bytes }))(await desk.part(app, 'empty.txt', 0)), { data: '', next: null, bytes: 0 });
});
test('nothing outside the project and no key is read', async (t) => {
  for (const file of ['.env', 'keys/server.pem', 'credentials.json', 'node_modules/x/index.js', '.git/config']) await assert.rejects(desk.part(app, file, 0), /stays on your computer/, file);
  await assert.rejects(desk.part(app, '../outside.txt', 0), /outside the project/);
  await assert.rejects(desk.part(app, 'docs', 0), /not a file|no longer/);
  await assert.rejects(desk.part(root, 'outside.txt', 0), /does not know this folder/);
  try {
    await symlink(path.join(root, 'outside.txt'), path.join(app, 'link.txt'));
    await symlink(path.join(app, '.env'), path.join(app, 'env.txt'));
  } catch {
    return t.skip('Links are not allowed here.');
  }
  await assert.rejects(desk.part(app, 'link.txt', 0), /outside the project/);
  await assert.rejects(desk.part(app, 'env.txt', 0), /stays on your computer/);
});
test('a file that a message names is found', async () => {
  const report = path.join(app, 'docs', 'my report (2).pdf');
  assert.equal((await desk.find(report, null)).path, 'docs/my report (2).pdf');
  assert.equal((await desk.find(encodeURI(report), null)).path, 'docs/my report (2).pdf');
  assert.equal((await desk.find('src/app.ts:12', app)).path, 'src/app.ts');
  assert.equal((await desk.find('./src/app.ts#L3-L9', app)).path, 'src/app.ts');
  await assert.rejects(desk.find('src/app.ts', null), /not in a project/);
  await assert.rejects(desk.find('../outside.txt', app), /not in a project/);
  await assert.rejects(desk.find(path.join(app, '.env'), null), /stays on your computer/);
});
