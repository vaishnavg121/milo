// A copy of everything in Milo and its way back: whole, damaged, locked, from elsewhere, and ended in the middle.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { aboutBackup, approveRestore, beforeRestore, dropRestore, finishRestore, makeBackup, prepareRestore, undoRestore } from '../../src/main/backup';
import { Repository } from '../../src/main/database';

const long = Buffer.from(Array.from({ length: 700_000 }, (_, i) => (i * i) % 251));
function room(t: TestContext) {
  const root = mkdtempSync(path.join(tmpdir(), 'milo-backup-')), data = path.join(root, 'data');
  mkdirSync(path.join(data, 'attachments', 'abc.v1'), { recursive: true });
  mkdirSync(path.join(data, 'credentials'));
  mkdirSync(path.join(data, 'media'));
  for (const [f, text] of [['attachments/abc', long], ['attachments/abc.v1/text.md', 'words'], ['attachments/empty', ''], ['credentials/phone.key', 'SECRET'], ['media/model.bin', 'huge']] as const) writeFileSync(path.join(data, f), text);
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const title = (...now: string[]) => { for (const n of now) repo.createChat(n); };
  title('First talk', 'Second talk');
  const open = () => { const r = new Repository(path.join(data, 'milo.sqlite3')); try { return r.snapshot().chats.map((c) => c.title).sort(); } finally { r.close(); } };
  t.after(() => { try { repo.close(); } catch {} rmSync(root, { recursive: true, force: true }); });
  return { root, data, repo, title, open, file: path.join(root, 'my.milo-backup') };
}
test('a copy is made while Milo is open, comes back at the next start, and the restore can be undone', async (t) => {
  const r = room(t);
  const made = await makeBackup(r.data, r.file, '1.2.3');
  assert.deepEqual([made.conversations, made.files, made.locked], [2, 4, false]);
  assert.deepEqual(await aboutBackup(r.file), made);
  assert.deepEqual(readdirSync(r.root).sort(), ['data', 'my.milo-backup'], 'nothing half made is left');
  const inside = readFileSync(r.file);
  for (const no of ['SECRET', 'phone.key', 'model.bin']) assert.ok(!inside.includes(no), no);
  r.title('Later talk');
  writeFileSync(path.join(r.data, 'attachments', 'later'), 'x');
  await prepareRestore(r.data, r.file);
  assert.equal(finishRestore(r.data), false, 'nothing happens before the yes');
  approveRestore(r.data, made.at);
  r.repo.close();
  assert.equal(finishRestore(r.data), true);
  assert.deepEqual(r.open(), ['First talk', 'Second talk']);
  assert.ok(readFileSync(path.join(r.data, 'attachments', 'abc')).equals(long));
  assert.equal(readFileSync(path.join(r.data, 'attachments', 'empty'), 'utf8'), '');
  assert.ok(!existsSync(path.join(r.data, 'attachments', 'later')));
  assert.equal(readFileSync(path.join(r.data, 'credentials', 'phone.key'), 'utf8'), 'SECRET', 'sign-ins stay as they are');
  assert.equal(finishRestore(r.data), false);
  assert.ok(beforeRestore(r.data));
  undoRestore(r.data);
  assert.equal(finishRestore(r.data), true);
  assert.deepEqual(r.open(), ['First talk', 'Later talk', 'Second talk']);
  assert.ok(existsSync(path.join(r.data, 'attachments', 'later')));
});
test('a locked copy shows nothing without its password', async (t) => {
  const r = room(t);
  await makeBackup(r.data, r.file, '1', 'correct horse');
  assert.equal((await aboutBackup(r.file)).locked, true);
  assert.ok(!readFileSync(r.file).includes('attachments'));
  await assert.rejects(prepareRestore(r.data, r.file), /has a password/);
  await assert.rejects(prepareRestore(r.data, r.file, 'wrong horse'), /password is not right/);
  assert.ok(!existsSync(path.join(r.data, 'restore-ready')));
  await prepareRestore(r.data, r.file, 'correct horse');
  assert.ok(existsSync(path.join(r.data, 'restore-ready', 'attachments', 'abc')));
  dropRestore(r.data);
  assert.ok(!existsSync(path.join(r.data, 'restore-ready')));
});
test('a damaged, cut or foreign file changes nothing', async (t) => {
  const r = room(t);
  for (const password of ['', 'correct horse']) {
    await makeBackup(r.data, r.file, '1', password);
    const good = readFileSync(r.file), top = good.indexOf(10, good.indexOf(10) + 1);
    const cases: [string, Buffer][] = [['cut', good.subarray(0, good.length - 900)], ['short', good.subarray(0, top + 8)]];
    for (const at of [top + 400, good.length - 60, good.length - 3]) { const bad = Buffer.from(good); bad[at] ^= 1; cases.push([`byte ${at}`, bad]); }
    // The line about the copy is covered too.
    cases.push(['line', Buffer.from(good.toString('latin1').replace('"conversations":2', '"conversations":3'), 'latin1')]);
    for (const [name, bytes] of cases) {
      writeFileSync(r.file, bytes);
      await assert.rejects(prepareRestore(r.data, r.file, password), /Nothing was changed|nothing was changed/, `${name} ${password}`);
      assert.ok(!existsSync(path.join(r.data, 'restore-ready')), name);
    }
  }
  writeFileSync(r.file, 'hello\nthere\n');
  await assert.rejects(prepareRestore(r.data, r.file), /not a copy that Milo made/);
});
test('a copy of a newer Milo waits for the update', async (t) => {
  const r = room(t), other = path.join(r.root, 'other');
  mkdirSync(other);
  const db = new DatabaseSync(path.join(other, 'milo.sqlite3'));
  db.exec('CREATE TABLE chats(id TEXT); PRAGMA user_version=99');
  db.close();
  await makeBackup(other, r.file, '9');
  await assert.rejects(prepareRestore(r.data, r.file), /Update Milo first/);
});
test('ended in the middle, the next start goes on', async (t) => {
  const r = room(t);
  await makeBackup(r.data, r.file, '1');
  r.title('Later talk');
  await prepareRestore(r.data, r.file);
  approveRestore(r.data, '');
  r.repo.close();
  const start = path.join(r.root, 'start');
  cpSync(r.data, start, { recursive: true });
  const fs = (await import('node:fs')).default, real = fs.renameSync;
  for (let stop = 0; stop < 12; stop++) {
    rmSync(r.data, { recursive: true, force: true });
    cpSync(start, r.data, { recursive: true });
    let n = 0;
    const { syncBuiltinESMExports } = await import('node:module');
    fs.renameSync = (...a: Parameters<typeof real>) => { if (n++ === stop) throw Error('power cut'); real(...a); };
    syncBuiltinESMExports();
    try { finishRestore(r.data); } catch (e) { assert.match((e as Error).message, /power cut/); } finally { fs.renameSync = real; syncBuiltinESMExports(); }
    finishRestore(r.data);
    assert.deepEqual(r.open(), ['First talk', 'Second talk'], `stopped at ${stop}`);
    const old = new Repository(path.join(r.data, 'before-restore', 'milo.sqlite3'));
    assert.equal(old.snapshot().chats.length, 3, `stopped at ${stop}`);
    old.close();
  }
});
