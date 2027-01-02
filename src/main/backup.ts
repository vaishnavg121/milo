import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync, type CipherGCM, type DecipherGCM, type Hash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir, open, readdir, rename, rm, stat, statfs, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import type { BackupAbout } from '../shared/backup';
import { NEWEST } from './database';

/**
 * One file with everything in Milo that cannot be made again: conversations and settings, facts, attached files, skills, fonts,
 * the icon and learned looks. Not in it: keys and sign-ins (Windows locks them to this computer), downloaded models, work copies.
 *
 * The file: a line that names it, a line about it (JSON), then the packed parts, then 16 or 32 bytes that prove it is whole.
 * With a password the parts are locked with AES-256-GCM, and the line about it is covered by the proof too.
 */
const NAME = 'MILO-BACKUP 1', DATABASES = ['milo.sqlite3', 'facts.sqlite3'], FOLDERS = ['attachments', 'material', 'skills', 'fonts', 'icon'];
const PARTS = [...DATABASES, ...FOLDERS];
const READY = 'restore-ready', BEFORE = 'before-restore', MARK = 'ready.json', LONGEST_HEAD = 16_384;
type Head = Omit<BackupAbout, 'locked'> & { salt?: string; iv?: string };
const BROKEN = 'This copy is damaged or not complete, so nothing was changed.';
const keyOf = (password: string, salt: Buffer) => scryptSync(password.normalize('NFC'), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 2 ** 20 });

async function filesIn(root: string, under: string): Promise<{ name: string; bytes: number }[]> {
  const found: { name: string; bytes: number }[] = [];
  for (const e of await readdir(path.join(root, under), { withFileTypes: true }).catch(() => [])) {
    const name = `${under}/${e.name}`;
    // A link leads to something that is not Milo's.
    if (e.isDirectory()) found.push(...(await filesIn(root, name)));
    else if (e.isFile()) found.push({ name, bytes: (await stat(path.join(root, name))).size });
  }
  return found;
}
/** Writes the copy. It lies under another name until it is whole, so a stop in the middle leaves no half file behind. */
export async function makeBackup(data: string, file: string, version: string, password = ''): Promise<BackupAbout> {
  const room = path.join(data, `backup-${randomBytes(6).toString('hex')}`), half = `${file}.part`;
  await mkdir(room, { recursive: true });
  try {
    let conversations = 0;
    const all: { from: string; name: string; bytes: number }[] = [];
    for (const name of DATABASES) {
      if (!existsSync(path.join(data, name))) continue;
      // SQLite itself writes a whole copy while Milo works on, without what was deleted before.
      const db = new DatabaseSync(path.join(data, name), { readOnly: true });
      try {
        db.exec(`VACUUM INTO '${path.join(room, name).replaceAll("'", "''")}'`);
        if (name === DATABASES[0]) conversations = Number(db.prepare('SELECT count(*) AS n FROM chats').get()!.n);
      } finally {
        db.close();
      }
      all.push({ from: path.join(room, name), name, bytes: (await stat(path.join(room, name))).size });
    }
    for (const folder of FOLDERS) for (const f of await filesIn(data, folder)) all.push({ ...f, from: path.join(data, f.name) });
    const head: Head = { at: new Date().toISOString(), version, conversations, files: all.length, bytes: all.reduce((n, f) => n + f.bytes, 0) };
    let cipher: CipherGCM | undefined;
    if (password) {
      const salt = randomBytes(16), iv = randomBytes(12);
      Object.assign(head, { salt: salt.toString('base64'), iv: iv.toString('base64') });
      cipher = createCipheriv('aes-256-gcm', keyOf(password, salt), iv);
    }
    const top = Buffer.from(`${NAME}\n${JSON.stringify(head)}\n`), sum = createHash('sha256').update(top);
    cipher?.setAAD(top);
    const entries = async function* () {
      for (const f of all) {
        const name = Buffer.from(f.name), size = Buffer.alloc(10);
        size.writeUInt16LE(name.length);
        size.writeBigUInt64LE(BigInt(f.bytes), 2);
        yield Buffer.concat([size, name]);
        let left = f.bytes;
        if (left) for await (const part of createReadStream(f.from, { end: f.bytes - 1 })) { left -= (part as Buffer).length; yield part as Buffer; }
        if (left) throw Error(`${path.basename(f.name)} changed while Milo copied it. Try again.`);
      }
    };
    await pipeline(entries, createGzip({ level: 4 }), async function* (packed: AsyncIterable<Buffer>) {
      yield top;
      for await (const part of packed) {
        if (!cipher) sum.update(part);
        yield cipher ? cipher.update(part) : part;
      }
      if (cipher) yield cipher.final();
      yield cipher ? cipher.getAuthTag() : sum.digest();
    }, createWriteStream(half));
    await rename(half, file);
    return { at: head.at, version, conversations, files: head.files, bytes: head.bytes, locked: Boolean(password) };
  } finally {
    await rm(half, { force: true }).catch(() => {});
    await rm(room, { recursive: true, force: true, maxRetries: 5 });
  }
}
async function headOf(file: string) {
  const handle = await open(file, 'r');
  try {
    const { bytesRead, buffer } = await handle.read(Buffer.alloc(LONGEST_HEAD), 0, LONGEST_HEAD, 0);
    const text = buffer.subarray(0, bytesRead), first = text.indexOf(10), second = text.indexOf(10, first + 1);
    if (first < 0 || second < 0 || text.subarray(0, first).toString() !== NAME) throw Error('This is not a copy that Milo made, or it comes from a newer Milo.');
    return { head: JSON.parse(text.subarray(first + 1, second).toString()) as Head, top: Buffer.from(text.subarray(0, second + 1)), size: (await handle.stat()).size };
  } finally {
    await handle.close();
  }
}
export async function aboutBackup(file: string): Promise<BackupAbout> {
  const { head } = await headOf(file);
  return { at: String(head.at), version: String(head.version), conversations: Number(head.conversations) || 0, files: Number(head.files) || 0, bytes: Number(head.bytes) || 0, locked: Boolean(head.salt) };
}
/** Only a plain path below one of the known parts. */
function placeOf(name: string) {
  const parts = name.split('/');
  if (DATABASES.includes(name)) return name;
  if (parts.length < 2 || !FOLDERS.includes(parts[0]) || parts.some((p) => !p || /^\.+$|[<>:"|?*\\\x00-\x1f]|[. ]$/.test(p))) throw Error(BROKEN);
  return parts.join(path.sep);
}
/** Unpacks a copy beside Milo's data and looks at it in full. Nothing of Milo changes before `finishRestore` at the next start. */
export async function prepareRestore(data: string, file: string, password = ''): Promise<BackupAbout> {
  const { head, top, size } = await headOf(file), about = await aboutBackup(file), ready = path.join(data, READY);
  if (head.salt && !password) throw Error('This copy has a password.');
  const disk = await statfs(data);
  if (about.bytes + 5e8 > disk.bavail * disk.bsize) throw Error('There is not enough room on the disk to unpack this copy.');
  const proof = head.salt ? 16 : 32, end = size - proof;
  if (end <= top.length) throw Error(BROKEN);
  const tail = Buffer.alloc(proof), handle = await open(file, 'r');
  await handle.read(tail, 0, proof, end).finally(() => handle.close());
  let decipher: DecipherGCM | undefined, sum: Hash | undefined;
  if (head.salt) {
    decipher = createDecipheriv('aes-256-gcm', keyOf(password, Buffer.from(head.salt, 'base64')), Buffer.from(head.iv || '', 'base64'), { authTagLength: 16 });
    decipher.setAAD(top);
    decipher.setAuthTag(tail);
  } else sum = createHash('sha256').update(top);
  await rm(ready, { recursive: true, force: true, maxRetries: 5 });
  await mkdir(ready, { recursive: true });
  let whole = false;
  try {
    await pipeline(
      createReadStream(file, { start: top.length, end: end - 1 }),
      async function* (sealed: AsyncIterable<Buffer>) {
        for await (const part of sealed) {
          sum?.update(part);
          yield decipher ? decipher.update(part) : part;
        }
        if (decipher) yield decipher.final();
        else if (!sum!.digest().equals(tail)) throw Error(BROKEN);
        whole = true;
      },
      createGunzip(),
      (plain: AsyncIterable<Buffer>) => unpack(plain, ready, about),
    ).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOSPC') throw Error('The disk is full. Nothing was changed.');
      // A wrong password and a damaged file look the same from here.
      throw Error(head.salt && !whole ? 'The password is not right, or the copy is damaged. Nothing was changed.' : BROKEN);
    });
    look(path.join(ready, DATABASES[0]));
    return about;
  } catch (e) {
    await rm(ready, { recursive: true, force: true, maxRetries: 5 });
    throw e;
  }
}
async function unpack(plain: AsyncIterable<Buffer>, ready: string, about: BackupAbout) {
  let held: Buffer = Buffer.alloc(0), left = 0, bytes = 0, files = 0, out: FileHandle | null = null;
  try {
    for await (const part of plain) {
      held = held.length ? Buffer.concat([held, part]) : part;
      for (;;) {
        if (left) {
          const now = held.subarray(0, left);
          await out!.writeFile(now);
          left -= now.length;
          held = held.subarray(now.length);
        }
        if (left || held.length < 10 || held.length < 10 + held.readUInt16LE(0)) break;
        const named = held.readUInt16LE(0), place = path.join(ready, placeOf(held.subarray(10, 10 + named).toString()));
        left = Number(held.readBigUInt64LE(2));
        held = held.subarray(10 + named);
        if ((bytes += left) > about.bytes || ++files > about.files) throw Error(BROKEN);
        await out?.close();
        out = null;
        await mkdir(path.dirname(place), { recursive: true });
        out = await open(place, 'wx');
      }
    }
  } finally {
    await out?.close();
  }
  if (left || held.length || bytes !== about.bytes || files !== about.files) throw Error(BROKEN);
}
function look(file: string) {
  if (!existsSync(file)) throw Error(BROKEN);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (Number(db.prepare('PRAGMA user_version').get()!.user_version) > NEWEST) throw Error('This copy comes from a newer Milo. Update Milo first.');
    if (db.prepare('PRAGMA quick_check(1)').get()!.quick_check !== 'ok') throw Error(BROKEN);
  } finally {
    db.close();
  }
}
/** From now on the next start puts the unpacked copy in place. */
export function approveRestore(data: string, at: string) {
  const ready = path.join(data, READY);
  if (!existsSync(path.join(ready, DATABASES[0]))) throw Error('There is no unpacked copy. Choose the file again.');
  rmSync(path.join(data, BEFORE), { recursive: true, force: true, maxRetries: 5 });
  writeFileSync(path.join(ready, MARK), JSON.stringify({ at }));
}
/** When what was here before the last restore was put aside. */
export function beforeRestore(data: string): string | null {
  try {
    return String(JSON.parse(readFileSync(path.join(data, BEFORE, MARK), 'utf8')).aside);
  } catch {
    return null;
  }
}
/** What was here before the last restore comes back at the next start, and today's state goes aside instead. */
export function undoRestore(data: string) {
  const before = path.join(data, BEFORE), ready = path.join(data, READY), at = beforeRestore(data);
  if (!at) throw Error('Nothing from before a restore is there any more.');
  rmSync(ready, { recursive: true, force: true, maxRetries: 5 });
  renameSync(before, ready);
  writeFileSync(path.join(ready, MARK), JSON.stringify({ at }));
}
/** What was unpacked and then not wanted goes away. */
export const dropRestore = (data: string) => { if (!existsSync(path.join(data, READY, MARK))) rmSync(path.join(data, READY), { recursive: true, force: true, maxRetries: 5 }); };
/**
 * At the start, before the database is opened. Only names change, part by part: what is here goes aside, the copy takes its place.
 * Ended in the middle, the next start goes on where it was. True when something came back.
 */
export function finishRestore(data: string): boolean {
  const ready = path.join(data, READY), before = path.join(data, BEFORE);
  if (!existsSync(path.join(ready, MARK))) return false;
  mkdirSync(before, { recursive: true });
  const names = PARTS.flatMap((p) => (DATABASES.includes(p) ? [p, `${p}-wal`, `${p}-shm`] : [p]));
  for (const name of names) {
    const here = path.join(data, name), aside = path.join(before, name), next = path.join(ready, name), moved = path.join(ready, `${name}.moved`);
    // The note says that what is here now came from the copy, or that there was nothing to put aside.
    if (!existsSync(moved)) {
      if (existsSync(here)) renameSync(here, aside);
      writeFileSync(moved, '');
    }
    if (existsSync(next)) renameSync(next, here);
  }
  writeFileSync(path.join(before, MARK), JSON.stringify({ aside: new Date().toISOString() }));
  rmSync(ready, { recursive: true, force: true, maxRetries: 5 });
  return true;
}
