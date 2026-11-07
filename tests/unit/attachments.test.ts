import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, mkdir, symlink, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { Repository } from '../../src/main/database';
import { AttachmentService, inspectZip } from '../../src/main/attachments';
import { zipFixture } from '../support/zipFixture';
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
test('attachments snapshot explicit files, reject unsupported inputs, validate model capabilities and preserve references', async () => {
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
    await assert.rejects(() => f.service.promptFiles(f.chat.id, [a.id], []), /input support/);
    f.service.submitted(f.chat.id, 'remote-message', ready.refs);
    assert.equal(f.service.list(f.chat.id).length, 0);
    assert.equal(f.repo.setting<any[]>('attachments.message/remote-message', [])[0].id, a.id);
    const again = await f.service.importPaths(f.chat.id, [file]);
    f.service.remove(f.chat.id, again[0].id);
    assert.equal(f.service.list(f.chat.id).length, 0);
    const exe = path.join(f.root, 'unsafe.exe');
    await writeFile(exe, 'not an executable');
    await assert.rejects(() => f.service.importPaths(f.chat.id, [exe]), /Unsupported/);
    const huge = path.join(f.root, 'large.txt');
    await writeFile(huge, Buffer.alloc(10 * 1024 * 1024 + 1));
    await assert.rejects(() => f.service.importPaths(f.chat.id, [huge]), /10 MiB/);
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
          data: Buffer.from('<w:document><w:p>Hello &amp; safe</w:p></w:document>'),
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
    await assert.rejects(
      () => f.service.promptFiles(f.chat.id, [zip.id], ['text']),
      /ZIP contents/,
    );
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
    await assert.rejects(() => f.service.promptFiles(f.chat.id, [a.id], ['text']), /image input/);
    const pdf = path.join(f.root, 'document.pdf');
    await writeFile(pdf, '%PDF-1.7\n%%EOF');
    const [p] = await f.service.importPaths(f.chat.id, [pdf]);
    assert.equal(p.kind, 'pdf');
    await assert.rejects(() => f.service.promptFiles(f.chat.id, [p.id], ['text']), /pdf input/);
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
