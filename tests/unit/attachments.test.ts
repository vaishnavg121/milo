import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, mkdir, symlink, readdir, copyFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { Repository } from '../../src/main/database';
import { AttachmentService, inspectZip } from '../../src/main/attachments';
import { zipFixture } from '../support/zipFixture';
const files = path.resolve('tests/fixtures/files');
async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-attach-')),
    repo = new Repository(path.join(root, 'db.sqlite3')),
    chat = repo.createChat(),
    service = new AttachmentService(repo, path.join(root, 'blobs'));
  return {
    root,
    repo,
    chat,
    service,
    close: async () => {
      repo.close();
      await rm(root, { recursive: true, force: true });
    },
  };
}
test('attachments snapshot explicit files, take every type, validate model capabilities and preserve references', async () => {
  const f = await fixture();
  try {
    const file = path.join(f.root, 'code.ts');
    await writeFile(file, 'export const answer=42;');
    const [a] = await f.service.importPaths(f.chat.id, [file]);
    assert.equal(a.kind, 'text');
    await writeFile(file, 'changed after selecting');
    assert.match((await f.service.preview(f.chat.id, a.id)).text!, /answer=42/);
    const ready = await f.service.promptFiles(f.chat.id, [a.id], ['text']);
    assert.match(ready.files[0].uri, /file:/);
    assert.equal(ready.refs[0].name, 'code.ts');
    assert.equal((await f.service.promptFiles(f.chat.id, [a.id], [])).files.length, 1, 'every model reads text');
    f.service.submitted(f.chat.id, 'remote-message', ready.refs);
    assert.equal(f.service.list(f.chat.id).length, 0);
    assert.equal(f.repo.setting<any[]>('attachments.message/remote-message', [])[0].id, a.id);
    const again = await f.service.importPaths(f.chat.id, [file]);
    f.service.remove(f.chat.id, again[0].id);
    assert.equal(f.service.list(f.chat.id).length, 0);
    const exe = path.join(f.root, 'unsafe.exe');
    await writeFile(exe, Buffer.from([1, 0, 2, 0, 3]));
    const [program] = await f.service.importPaths(f.chat.id, [exe]);
    assert.deepEqual([program.kind, program.about], ['file', 'Program']);
    f.service.remove(f.chat.id, program.id);
    const huge = path.join(f.root, 'large.txt');
    await writeFile(huge, Buffer.alloc(100 * 1024 * 1024 + 1));
    await assert.rejects(() => f.service.importPaths(f.chat.id, [huge]), /100 MiB/);
  } finally {
    await f.close();
  }
});
test('DOCX text and selected ZIP contents use bounded preprocessing without extracting filesystem paths', async () => {
  const f = await fixture();
  try {
    const file = path.join(f.root, 'doc.docx');
    await writeFile(
      file,
      zipFixture([
        {
          name: 'word/document.xml',
          data: Buffer.from('<w:document><w:body><w:p><w:r><w:t>Hello &amp; safe</w:t></w:r></w:p></w:body></w:document>'),
        },
      ]),
    );
    const [doc] = await f.service.importPaths(f.chat.id, [file]);
    assert.match((await f.service.preview(f.chat.id, doc.id)).text!, /Hello & safe/);
    const archive = path.join(f.root, 'selected.zip');
    await writeFile(
      archive,
      zipFixture([
        { name: 'folder/selected.md', data: Buffer.from('selected only') },
        { name: 'other.txt', data: Buffer.from('unselected') },
      ]),
    );
    const [zip] = await f.service.importPaths(f.chat.id, [archive]);
    const whole = await f.service.forAgent(f.chat.id, [zip.id]);
    assert.match(whole.block, /In it \(2 files\): folder\/selected\.md, other\.txt/);
    assert.match(whole.block, /Read-only copy: .*\.zip/);
    assert.doesNotMatch(whole.block, /selected only/);
    const selected = await f.service.extract(f.chat.id, zip.id, ['folder/selected.md']);
    assert.equal(selected.length, 1);
    assert.match((await f.service.preview(f.chat.id, selected[0].id)).text!, /selected only/);
    assert.ok(!(await readdir(f.root)).includes('folder'));
  } finally {
    await f.close();
  }
});
test('ZIP rejects traversal, absolute paths, symlinks, duplicate names, excessive expansion and malformed records', () => {
  for (const name of ['../secret.txt', '/absolute.txt', 'C:/secret.txt', 'folder/../secret.txt'])
    assert.throws(() => inspectZip(zipFixture([{ name, data: Buffer.from('x') }])), /Unsafe/);
  assert.throws(
    () =>
      inspectZip(
        zipFixture([{ name: 'link', data: Buffer.from('x'), attrs: (0xa000 << 16) >>> 0 }]),
      ),
    /symlink/,
  );
  assert.throws(
    () =>
      inspectZip(
        zipFixture([
          { name: 'same', data: Buffer.from('x') },
          { name: 'same', data: Buffer.from('y') },
        ]),
      ),
    /duplicate/,
  );
  assert.throws(
    () =>
      inspectZip(zipFixture([{ name: 'bomb.txt', data: Buffer.alloc(1000000), deflate: true }])),
    /oversized/,
  );
  assert.throws(() => inspectZip(Buffer.from('bad zip')), /Invalid/);
});
test('images and PDFs validate signatures, folder references disclose names only and links are rejected', async () => {
  const f = await fixture();
  try {
    const image = path.join(f.root, 'image.png');
    await writeFile(
      image,
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
    );
    const [a] = await f.service.importPaths(f.chat.id, [image]);
    assert.match((await f.service.preview(f.chat.id, a.id)).image!, /^data:image\/png/);
    await assert.rejects(() => f.service.promptFiles(f.chat.id, [a.id], ['text']), /cannot see pictures/);
    const pdf = path.join(f.root, 'document.pdf');
    await copyFile(path.join(files, 'timetable.pdf'), pdf);
    const [p] = await f.service.importPaths(f.chat.id, [pdf]);
    assert.equal(p.kind, 'pdf');
    assert.equal((await f.service.promptFiles(f.chat.id, [p.id], ['text'])).files.length, 1, 'its text goes to a model that cannot open PDF');
    const broken = path.join(f.root, 'broken.pdf');
    await writeFile(broken, '%PDF-1.7\n%%EOF');
    const [damaged] = await f.service.importPaths(f.chat.id, [broken]);
    assert.equal(damaged.kind, 'file');
    assert.match(damaged.about!, /could not read this PDF/);
    const folder = path.join(f.root, 'folder');
    await mkdir(folder);
    await writeFile(path.join(folder, 'safe.txt'), 'not disclosed until chosen');
    await writeFile(path.join(folder, '.env'), 'secret');
    const [ref] = await f.service.importPaths(f.chat.id, [folder]);
    const text = (await f.service.preview(f.chat.id, ref.id)).text!;
    assert.match(text, /safe.txt/);
    assert.doesNotMatch(text, /not disclosed|secret|\.env/);
    const link = path.join(f.root, 'link');
    await symlink(folder, link, 'junction');
    await assert.rejects(() => f.service.importPaths(f.chat.id, [link]), /links/);
  } finally {
    await f.close();
  }
});

test('PowerPoint slides are read in order with their notes, whatever else the file holds, and many files fit', async () => {
  const f = await fixture();
  try {
    const rel = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
    const shape = (text: string, ph = '') => `<p:sp><p:nvSpPr><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp>`;
    const file = path.join(f.root, 'slides.pptx');
    await writeFile(file, zipFixture([
      { name: 'ppt/presentation.xml', data: Buffer.from('<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId3"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst></p:presentation>') },
      { name: 'ppt/_rels/presentation.xml.rels', data: Buffer.from(`<Relationships>${rel('rId2', 'slide', 'slides/slide1.xml')}${rel('rId3', 'slide', '/ppt/slides/slide2.xml')}</Relationships>`) },
      { name: 'ppt/slides/slide1.xml', data: Buffer.from(`<p:sld>${shape('Second &amp; last &#8364;5')}<p:graphicFrame><a:tbl><a:tr><a:tc><a:txBody><a:p><a:t>a</a:t></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:t>b</a:t></a:p></a:txBody></a:tc></a:tr></a:tbl></p:graphicFrame></p:sld>`) },
      { name: 'ppt/slides/slide2.xml', data: Buffer.from(`<p:sld>${shape('First')}</p:sld>`) },
      { name: 'ppt/slides/_rels/slide2.xml.rels', data: Buffer.from(`<Relationships>${rel('rId1', 'notesSlide', '../notesSlides/notesSlide1.xml')}</Relationships>`) },
      { name: 'ppt/notesSlides/notesSlide1.xml', data: Buffer.from(`<p:notes>${shape('Say hello')}${shape('7', '<p:ph type="sldNum"/>')}</p:notes>`) },
      // Larger than a text part may be: pictures are never unpacked.
      { name: 'ppt/media/image1.png', data: Buffer.alloc(3 * 1024 * 1024) },
    ]));
    const [deck] = await f.service.importPaths(f.chat.id, [file]);
    const { text } = await f.service.preview(f.chat.id, deck.id);
    assert.equal(text, '## Slide 1\n\nFirst\n\nSpeaker notes:\nSay hello\n\n## Slide 2\n\nSecond & last €5\n\n| a | b |\n| --- | --- |');
    assert.equal(deck.about, '2 slides');
    const old = path.join(f.root, 'old.ppt');
    await writeFile(old, 'x');
    const [text2] = await f.service.importPaths(f.chat.id, [old]);
    assert.equal(text2.kind, 'text', 'it is what it is, whatever its name says');
    f.service.remove(f.chat.id, text2.id);
    const many: string[] = [];
    for (let i = 0; i < 49; i++) await writeFile((many[i] = path.join(f.root, `note-${i}.txt`)), `note ${i}`);
    await f.service.importPaths(f.chat.id, many);
    assert.equal(f.service.list(f.chat.id).length, 50);
    await assert.rejects(() => f.service.importPaths(f.chat.id, [many[0]]), /at most 50/);
    assert.equal((await f.service.forAgent(f.chat.id, f.service.list(f.chat.id).map((a) => a.id))).refs.length, 50);
  } finally {
    await f.close();
  }
});
test('text sent between Main Chat and Side Chat becomes an attachment with its source', async () => {
  const f = await fixture();
  try {
    const item = await f.service.excerpt(f.chat.id, 'side', 'Claude Code', '\n  Cap the retries at 3.\r\nLog the status code.\n');
    assert.equal(item.name, 'From Side Chat (Claude Code)');
    assert.equal(item.preview, 'Cap the retries at 3.\nLog the status code.');
    const main = await f.service.excerpt(f.chat.id, 'main', 'Codex', 'x'.repeat(9000));
    assert.equal(main.preview!.length, 4000);
    const ready = await f.service.forAgent(f.chat.id, [item.id, main.id]);
    assert.match(ready.block, /### From Side Chat \(Claude Code\)\n\n```\nCap the retries at 3\.\nLog the status code\.\n```/);
    assert.ok(ready.block.includes('x'.repeat(9000)));
  } finally {
    await f.close();
  }
});

test('what is dropped without a file on the computer comes with its content, and each refusal names its file', async () => {
  const f = await fixture();
  try {
    const picture = await readFile(path.resolve('tests/fixtures/files/scan.png'));
    await assert.rejects(
      () => f.service.take(f.chat.id, [
        { name: 'C:\\Windows\\win.ini', data: new Uint8Array(Buffer.from('mine')) },
        { name: 'photo.png', data: new Uint8Array(picture) },
        { name: 'letter.docx', why: 'The app it came from did not hand it over.' },
        { path: path.join(f.root, 'gone.pdf') },
      ]),
      { message: 'letter.docx: The app it came from did not hand it over.\ngone.pdf: Milo could not open this file.' },
    );
    const items = f.service.list(f.chat.id);
    assert.deepEqual(items.map((i) => [i.name, i.kind, i.size]), [['win.ini', 'text', 4], ['photo.png', 'image', picture.length]]);
  } finally {
    await f.close();
  }
});
