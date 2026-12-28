import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { AttachmentService } from '../../src/main/attachments';
import { isOwnCopy, readsOnly } from '../../src/main/approvalPolicy';
import { readFileContent } from '../../src/main/files/read';
import { zipFixture } from '../support/zipFixture';

const files = path.resolve('tests/fixtures/files');
const at = (name: string) => path.join(files, name);
const read = async (name: string) => (await readFileContent(name, await readFile(at(name))))!;

test('Word, LibreOffice, RTF and e-books: headings, lists, tables and pictures', async () => {
  const docx = await read('report.docx');
  assert.equal(docx.text, '# Lab report\n\nHello & welcome to the lab.\n\n## Method\n\n- First step\n- Second step\n\n| Name | Marks |\n| --- | --- |\n| Asha | 91 |\n\n[Picture: picture-01.png]');
  assert.deepEqual(docx.pictures.map((p) => p.name), ['picture-01.png']);
  assert.equal((await read('report.odt')).text, docx.text);
  for (const name of ['report.doc', 'report.rtf', 'report.epub']) {
    const { text } = await read(name);
    for (const words of ['Lab report', 'Hello & welcome to the lab.', 'Second step', 'Asha']) assert.ok(text.includes(words), `${name}: ${words}`);
    assert.doesNotMatch(text, /\\|HYPERLINK|fonttbl/, name);
  }
});

test('PowerPoint, new and old, and LibreOffice: slides in order, notes, charts and pictures', async () => {
  const pptx = await read('slides.pptx');
  assert.match(pptx.text, /^## Slide 1\n\n### Photosynthesis\n\nLight reactions\nCalvin cycle\n\nSpeaker notes:\nSay hello first\n\n## Slide 2\n\n### Results/);
  assert.match(pptx.text, /\| Q1 \| 19\.2 \|\n\| Q2 \| 21\.4 \|/, 'the numbers of its chart');
  assert.equal(pptx.pictures.length, 1);
  assert.match((await read('slides.ppt')).text, /## Slide 1\n\nPhotosynthesis\n\nLight reactions\nCalvin cycle\n\n## Slide 2\n\nResults\n\n## Speaker notes\n\nSay hello first/);
  assert.match((await read('slides.odp')).text, /## Slide 1\n\nPhotosynthesis\n\n- Light reactions\n- Calvin cycle/);
});

test('Excel, new and old, and LibreOffice: values with their rows, formulas and every sheet', async () => {
  for (const name of ['marks.xlsx', 'marks.xls', 'marks.ods']) {
    const { text, about } = await read(name);
    assert.equal(about, '2 sheets', name);
    assert.match(text, /## Sheet: Marks[\s\S]*1: Student,Quiz,Midsem,Total\n2: Asha,18,41,59\n3: Ravi,15,38,53\n9: Mean,,,56/, name);
    assert.match(text, /D9 = AVERAGE\(D2:D3\)/, name);
    assert.match(text, /## Sheet: Empty/, name);
  }
});

test('PDF: a drawn table stays a table, cell by cell, on every page; a scan becomes pictures', async () => {
  const pdf = await read('timetable.pdf');
  assert.equal(pdf.about, '14 pages');
  const rows = pdf.text.split('\n').filter((l) => /^\| \d{4} \|/.test(l));
  assert.equal(rows.length, 300, 'no course is lost');
  assert.equal(rows[299], '| 1299 | CS F270 | Data Structures and Algorithms for Course 299 | 3 1 4 | L4 | Instructor Name 299 | F102 | M W F 2 | 14/03 AN1 | 05/05 FN |');
  assert.equal(pdf.pictures.length, 14);
  const scan = await read('scan.pdf');
  assert.equal(scan.scanned, true);
  assert.equal(scan.about, '1 page, scanned');
  assert.deepEqual(scan.pictures.map((p) => p.name), ['page-001.jpg']);
});

test('pictures that agents cannot open are turned into ones they can, whatever their name says', async () => {
  for (const name of ['scan.tif', 'photo.avif', 'photo.heic']) assert.match((await read(name)).image!.mime, /^image\/(png|jpeg)$/, name);
  assert.equal((await read('scan.png')).image, undefined, 'a plain one stays as it is');
  assert.equal((await readFileContent('wrong.jpg', await readFile(at('scan.png'))))!.image, undefined);
  assert.equal(await readFileContent('a.ts', Buffer.from('export {}')), null);
});

/** The smallest thing that Windows would call a program, with a version block and a word in it. */
function program(name: string, version: string) {
  const head = Buffer.alloc(0x200);
  head.write('MZ', 0, 'latin1');
  head.writeUInt32LE(0x80, 0x3c);
  head.write('PE\0\0', 0x80, 'latin1');
  head.writeUInt16LE(0x8664, 0x84);
  head.writeUInt16LE(0x20b, 0x98);
  const fact = (key: string, value: string) => Buffer.from(`${key}\0${key.length % 2 ? '' : '\0'}${value}\0`, 'utf16le');
  return Buffer.concat([head, Buffer.from('\0Hello from inside\0\x01\x02', 'latin1'), fact('CompanyName', 'Someone'), fact('ProductName', name), fact('ProductVersion', version)]);
}

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-files-'));
  const repo = new Repository(path.join(root, 'db.sqlite3'));
  const service = new AttachmentService(repo, path.join(root, 'blobs'));
  return { root, repo, service, chat: repo.createChat('Files'), close: async () => (repo.close(), await rm(root, { recursive: true, force: true })) };
}

test('a long document costs little: the agent gets its beginning and may open Milo’s copy', async () => {
  const f = await fixture();
  try {
    const [pdf, book, scan, picture] = await f.service.importPaths(f.chat.id, ['timetable.pdf', 'marks.xlsx', 'scan.pdf', 'scan.png'].map(at));
    assert.deepEqual([pdf.kind, book.kind, scan.kind, picture.kind], ['pdf', 'document', 'pdf', 'image']);
    const codex = await f.service.forAgent(f.chat.id, [pdf.id, book.id, picture.id], { reads: true, sees: true, shows: true });
    assert.ok(codex.block.length < 6000, `${codex.block.length} characters for a timetable of 300 courses`);
    assert.match(codex.block, /2: Asha,18,41,59/, 'a short one goes along whole');
    assert.equal(codex.images.length, 1);
    const allowed = new Set(codex.files.map((x) => path.resolve(x).toLowerCase()));
    const copy = codex.files.find((x) => x.endsWith('text.md'))!;
    assert.match(await readFile(copy, 'utf8'), /Course 299/);
    assert.ok(readsOnly(allowed, `rg "CS F270" "${copy}"`, 'bash'));
    assert.ok(isOwnCopy(allowed, path.join(path.dirname(copy), 'page-014.jpg')));
    assert.ok(!isOwnCopy(allowed, path.join(f.root, 'db.sqlite3')));
    assert.ok(!readsOnly(allowed, `cat "${path.dirname(copy)}/../../db.sqlite3"`, 'bash'));
    // A model that sees nothing gets the words in a picture and in a scan.
    const blind = await f.service.promptFiles(f.chat.id, [scan.id, picture.id], ['text']);
    for (const file of blind.files) assert.match(await readFile(new URL(file.uri), 'utf8'), /14 March 2027/);
    // One that opens PDF gets a scan as it is, and one that sees pictures the picture.
    const able = await f.service.promptFiles(f.chat.id, [scan.id, picture.id], ['text', 'image', 'pdf']);
    assert.ok(able.files[0].uri.endsWith('.pdf') && able.files[1].uri.endsWith('.png'));
    assert.match((await f.service.preview(f.chat.id, pdf.id)).text!, /DAYS & HOURS/);
  } finally {
    await f.close();
  }
});

test('every type of file is taken: odd text is read, programs are looked at, and keys wait for a yes', async () => {
  const f = await fixture();
  try {
    const put = async (name: string, data: Buffer | string) => (await writeFile(path.join(f.root, name), data), path.join(f.root, name));
    const paths = [
      await put('Dockerfile', 'FROM node'),
      await put('marks.csv', Buffer.from('\ufeffName,Marks', 'utf16le')),
      await put('old.txt', Buffer.from('caf\xe9', 'latin1')),
      await put('server.txt', '-----BEGIN RSA PRIVATE KEY-----\nabc'),
      await put('song.mp3', Buffer.from([0xff, 0xfb, 0, 0, 0, 1, 2, 3])),
      await put('x.exe', program('Milo Tool', '2.5.1')),
      await put('pack.7z', Buffer.from('377abcaf271c0004', 'hex')),
      await put('locked.pdf', '%PDF-1.7\n%%EOF'),
      await put('empty.weird', ''),
      await put('strange.qqq', Buffer.from([0, 1, 2, 3])),
      await put('page.html', '<h1>Hi</h1>'),
      await put('.env', 'TOKEN=abc123'),
      await put('.env.example', 'TOKEN='),
      await put('broken.zip', Buffer.from('504b0304000000000000', 'hex')),
      await put('locked.docx', Buffer.from('not a document')),
    ];
    await f.service.importPaths(f.chat.id, paths);
    const list = f.service.list(f.chat.id);
    const named = (name: string) => list.find((a) => a.name === name)!;
    assert.deepEqual(list.map((a) => [a.name, a.kind]), [
      ['Dockerfile', 'text'], ['marks.csv', 'text'], ['old.txt', 'text'], ['server.txt', 'text'], ['song.mp3', 'file'], ['x.exe', 'file'], ['pack.7z', 'file'], ['locked.pdf', 'file'],
      ['empty.weird', 'text'], ['strange.qqq', 'file'], ['page.html', 'text'], ['.env', 'text'], ['.env.example', 'text'], ['broken.zip', 'file'], ['locked.docx', 'text'],
    ]);
    assert.deepEqual(list.filter((a) => a.secret).map((a) => a.name), ['server.txt', '.env']);
    const ids = list.map((a) => a.id);
    // Nothing goes anywhere before the user said so, and what is taken out is gone from Milo's folder too.
    await assert.rejects(f.service.forAgent(f.chat.id, ids), /server\.txt usually holds passwords or keys/);
    await assert.rejects(f.service.promptFiles(f.chat.id, [named('.env').id], ['text']), /\.env usually holds/);
    await assert.rejects(f.service.copyInto(f.chat.id, [named('.env').id], f.root), /\.env usually holds/);
    f.service.allow(f.chat.id, named('.env').id);
    assert.match((await f.service.forAgent(f.chat.id, [named('.env').id])).block, /TOKEN=abc123/);
    const before = (await readdir(path.join(f.root, 'blobs'))).length;
    f.service.remove(f.chat.id, named('server.txt').id);
    await new Promise((r) => setTimeout(r, 100));
    assert.equal((await readdir(path.join(f.root, 'blobs'))).length, before - 1);
    const { block, files: given } = await f.service.forAgent(f.chat.id, ids.filter((id) => id !== named('server.txt').id));
    assert.match(block, /### x\.exe \(file, Milo Tool 2\.5\.1, program for Windows, 64-bit\)/);
    assert.match(block, /- CompanyName: Someone[\s\S]*carries no digital signature[\s\S]*Hello from inside/);
    assert.match(block, /Do not start, install or unpack it unless the user asks/);
    assert.ok(given.every((g) => !/\.(exe|dll)$/.test(g)), 'nothing starts Milo’s copy by accident');
    assert.match(block, /### pack\.7z \(file, Archive\)/);
    assert.match(block, /### locked\.pdf \(file, .*could not read this PDF/);
    assert.match(block, /### empty\.weird\n\n?\(This file is empty\.\)/);
    assert.match(block, /<h1>Hi<\/h1>/);
    assert.match((await f.service.forAgent(f.chat.id, [named('song.mp3').id], { reads: false, sees: false })).block, /You cannot open it here/);
    assert.match(block, /Name,Marks/);
    assert.match(block, /café/);
    assert.match(block, /song\.mp3 \(file, Sound\)/);
    assert.match((await f.service.preview(f.chat.id, named('x.exe').id)).text!, /did not start it/);
  } finally {
    await f.close();
  }
});

test('Milo mode: documents stand in the project with their text and pictures beside them', async () => {
  const f = await fixture();
  try {
    const project = path.join(f.root, 'project');
    const { mkdir } = await import('node:fs/promises');
    await mkdir(project);
    const zip = path.join(f.root, 'pack.zip');
    await writeFile(zip, zipFixture([{ name: 'in/marks.xlsx', data: await readFile(at('marks.xlsx')) }]));
    const [pack, pdf, picture] = await f.service.importPaths(f.chat.id, [zip, at('timetable.pdf'), at('scan.png')]);
    const [marks] = await f.service.extract(f.chat.id, pack.id, ['in/marks.xlsx']);
    const ids = [pdf.id, picture.id, marks.id];
    const { files: given } = await f.service.copyInto(f.chat.id, ids, project);
    assert.deepEqual(given.map((g) => [g.path, g.text]), [['references/timetable.pdf', 'references/timetable.pdf.md'], ['references/scan.png', 'references/scan.png.md'], ['references/marks.xlsx', 'references/marks.xlsx.md']]);
    assert.match(await readFile(path.join(project, given[0].text!), 'utf8'), /Course 299/);
    assert.match(await readFile(path.join(project, given[1].text!), 'utf8'), /Room F-105/);
    assert.equal(given[0].pictures!.length, 14);
    assert.ok((await stat(path.join(project, given[0].pictures![13]))).size > 1000);
    assert.deepEqual((await f.service.copyInto(f.chat.id, ids, project)).files, given, 'given twice, there once');
    assert.equal((await readdir(path.join(project, 'references'))).length, 7);
  } finally {
    await f.close();
  }
});
