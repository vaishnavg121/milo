import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { WorkspaceService } from '../../src/main/workspace';
import { Repository } from '../../src/main/database';
import { schemas } from '../../src/shared/validation';

async function fixture() {
  const directory = await fs.mkdtemp(path.join(tmpdir(), 'milo-workspace-unit-'));
  const root = path.join(directory, 'source');
  await fs.mkdir(root);
  const repo = new Repository(path.join(directory, 'milo.sqlite3'));
  const service = new WorkspaceService(repo);
  const id = service.select(root).activeId!;
  return {
    directory,
    root,
    repo,
    service,
    id,
    async cleanup() {
      repo.close();
      await fs.rm(directory, { recursive: true, force: true });
    },
  };
}
test('workspace creates, lists lazily, renames and deletes only directed disposable files', async () => {
  const f = await fixture();
  try {
    await f.service.create(f.id, '', 'src', 'directory');
    await f.service.create(f.id, 'src', 'first.ts', 'file');
    await fs.mkdir(path.join(f.root, 'node_modules'));
    await fs.mkdir(path.join(f.root, '.git'));
    assert.deepEqual(
      (await f.service.list(f.id, '', false)).entries.map((e) => e.name),
      ['src'],
    );
    assert.equal((await f.service.list(f.id, '', true)).entries.length, 3);
    const renamed = await f.service.rename(f.id, 'src/first.ts', 'next.ts');
    assert.equal(renamed, 'src/next.ts');
    assert.equal((await f.service.list(f.id, 'src', false)).entries[0].name, 'next.ts');
    await assert.rejects(() => f.service.create(f.id, 'src', 'next.ts', 'file'));
    await f.service.delete(f.id, renamed, (p) => fs.unlink(p));
    assert.equal((await f.service.list(f.id, 'src', false)).entries.length, 0);
    await assert.rejects(() => f.service.delete(f.id, '', (p) => fs.unlink(p)));
    await assert.rejects(() => f.service.create(f.id, '.git', 'config', 'file'));
  } finally {
    await f.cleanup();
  }
});
test('workspace preserves encodings/EOL, detects conflicts and missing files, rejects binary/large/read-only files', async () => {
  const f = await fixture();
  try {
    for (const [name, bytes] of [
      ['utf8.txt', Buffer.from('hello\r\n')],
      ['bom.txt', Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('hello\r\n')])],
      [
        'utf16.txt',
        Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('hello\r\n', 'utf16le')]),
      ],
      [
        'be.txt',
        Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from('hello\r\n', 'utf16le').swap16()]),
      ],
    ] as const) {
      await fs.writeFile(path.join(f.root, name), bytes);
      const doc = await f.service.read(f.id, name);
      assert.equal(doc.content, 'hello\r\n');
      assert.equal(doc.eol, 'CRLF');
      const result = await f.service.write(f.id, name, 'edited\r\n', doc.revision);
      assert.equal(result.status, 'saved');
      assert.equal((await f.service.read(f.id, name)).encoding, doc.encoding);
    }
    const before = await f.service.read(f.id, 'utf8.txt');
    await fs.writeFile(path.join(f.root, 'utf8.txt'), 'external');
    const conflict = await f.service.write(f.id, 'utf8.txt', 'local', before.revision);
    assert.equal(conflict.status, 'conflict');
    assert.equal(await fs.readFile(path.join(f.root, 'utf8.txt'), 'utf8'), 'external');
    await fs.unlink(path.join(f.root, 'utf8.txt'));
    assert.deepEqual(await f.service.write(f.id, 'utf8.txt', 'local', before.revision), {
      status: 'conflict',
      document: null,
    });
    assert.equal((await f.service.inspect(f.id, ['utf8.txt']))[0].revision, null);
    const rescued = await f.service.saveAs(
      f.id,
      'utf8.txt',
      'rescued.txt',
      'Retained local buffer',
    );
    assert.equal(rescued.content, 'Retained local buffer');
    await fs.writeFile(path.join(f.root, 'binary'), Buffer.from([0, 1, 2, 255]));
    await assert.rejects(() => f.service.read(f.id, 'binary'), /Binary/);
    await fs.writeFile(path.join(f.root, 'large'), Buffer.alloc(2097153));
    await assert.rejects(() => f.service.read(f.id, 'large'), /2 MiB/);
    await fs.chmod(path.join(f.root, 'bom.txt'), 0o444);
    const readonly = await f.service.read(f.id, 'bom.txt');
    assert.equal(readonly.readOnly, true);
    await assert.rejects(
      () => f.service.write(f.id, 'bom.txt', 'no', readonly.revision),
      /read-only/,
    );
    await fs.chmod(path.join(f.root, 'bom.txt'), 0o666);
    assert.equal(
      (await fs.readdir(f.root)).some((p) => p.startsWith('.milo-save-')),
      false,
    );
  } finally {
    await fs.chmod(path.join(f.root, 'bom.txt'), 0o666).catch(() => {});
    await f.cleanup();
  }
});
test('workspace traversal, alternate streams, absolute paths, reserved names and junctions cannot escape', async () => {
  const f = await fixture();
  try {
    for (const p of [
      '../outside',
      'src/../../outside',
      'C:/outside',
      '/absolute',
      'src\\file',
      'file:stream',
      'con.txt',
      'folder./a',
      'a//b',
    ]) {
      assert.equal(
        schemas['workspace.read'].safeParse({ workspaceId: f.id, path: p }).success,
        false,
        p,
      );
      await assert.rejects(() => f.service.resolve(f.id, p));
    }
    const outside = path.join(f.directory, 'outside');
    await fs.mkdir(outside);
    await fs.writeFile(path.join(outside, 'preserved.txt'), 'untouched');
    await fs.symlink(
      outside,
      path.join(f.root, 'junction'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    for (const p of ['junction', 'junction/preserved.txt'])
      await assert.rejects(() => f.service.resolve(f.id, p), /Links and junctions/);
    await assert.rejects(() => f.service.resolve(f.id, 'junction/new/file.txt', 'folders'), /Links and junctions/);
    await assert.rejects(() => f.service.resolve(f.id, 'new/deep/file.txt', true));
    assert.equal(await f.service.resolve(f.id, 'new/deep/file.txt', 'folders'), path.join(f.root, 'new', 'deep', 'file.txt'));
    assert.equal(await fs.readFile(path.join(outside, 'preserved.txt'), 'utf8'), 'untouched');
    await assert.rejects(() => f.service.resolve('00000000-0000-4000-8000-000000000000', ''));
  } finally {
    await f.cleanup();
  }
});
test('workspace context and tab paths survive repository reopen without changing existing schema/data', async () => {
  const f = await fixture();
  try {
    const chat = f.repo.createChat('Keep this chat');
    f.service.tabs(f.id, ['saved.ts', 'missing.ts'], 'saved.ts');
    const restored = new WorkspaceService(f.repo).snapshot();
    assert.deepEqual(restored.tabs, ['saved.ts', 'missing.ts']);
    assert.equal(restored.activeFile, 'saved.ts');
    assert.equal(restored.activeId, f.id);
    assert.equal(f.repo.chat(chat.id).chat.title, 'Keep this chat');
    assert.equal(
      (f.repo.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version,
      9,
    );
  } finally {
    await f.cleanup();
  }
});
test('Git inspection supports new repositories, untracked files, detached HEAD and non-Git folders', async () => {
  const { execFileSync } = await import('node:child_process');
  const f = await fixture();
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', f.root, ...args], { windowsHide: true });
  try {
    assert.equal((await f.service.git(f.id)).repository, false);
    git('init', '-b', 'milo-test');
    await fs.writeFile(path.join(f.root, 'source.ts'), 'export const ready = true;');
    let info = await f.service.git(f.id);
    assert.equal(info.branch, 'milo-test');
    assert.equal(info.files[0].status, '??');
    assert.match(await f.service.gitDiff(f.id, 'source.ts'), /Untracked file/);
    git('add', 'source.ts');
    git(
      '-c',
      'user.name=Milo Test',
      '-c',
      'user.email=test@example.invalid',
      'commit',
      '-m',
      'Disposable fixture',
    );
    await fs.writeFile(path.join(f.root, 'source.ts'), 'export const ready = false;');
    assert.match(await f.service.gitDiff(f.id, 'source.ts'), /[-]export const ready = true/);
    await assert.rejects(() => f.service.gitDiff(f.id, '../outside'), /path|outside|traversal/i);
    await fs.writeFile(path.join(f.root, 'source.ts'), 'export const ready = true;');
    git('checkout', '--detach');
    info = await f.service.git(f.id);
    assert.match(info.branch, /^Detached /);
    assert.equal(info.files.length, 0);
    const oldPath = process.env.PATH;
    try {
      process.env.PATH = '';
      assert.equal((await f.service.git(f.id)).available, false);
    } finally {
      if (oldPath === undefined) delete process.env.PATH;
      else process.env.PATH = oldPath;
    }
  } finally {
    await f.cleanup();
  }
});
test('a save waits out a file another program holds for a moment, and never overwrites an outside change', async () => {
  const f = await fixture();
  try {
    const file = path.join(f.root, 'held.txt');
    await fs.writeFile(file, 'old');
    const busy = Object.assign(new Error('in use'), { code: 'EPERM' });
    let attempts = 0;
    const service = new WorkspaceService(f.repo, async (from, to) => {
      if (++attempts < 3) throw busy;
      await fs.rename(from, to);
    });
    const before = await service.read(f.id, 'held.txt');
    assert.equal((await service.write(f.id, 'held.txt', 'new', before.revision)).status, 'saved');
    assert.equal(attempts, 3);
    assert.equal(await fs.readFile(file, 'utf8'), 'new');

    const changed = new WorkspaceService(f.repo, async () => {
      await fs.writeFile(file, 'outside');
      throw busy;
    });
    const current = await changed.read(f.id, 'held.txt');
    assert.equal((await changed.write(f.id, 'held.txt', 'mine', current.revision)).status, 'conflict');
    assert.equal(await fs.readFile(file, 'utf8'), 'outside');

    const held = new WorkspaceService(f.repo, async () => { throw busy; });
    const latest = await held.read(f.id, 'held.txt');
    await assert.rejects(() => held.write(f.id, 'held.txt', 'mine', latest.revision), /in use/);
    assert.deepEqual((await fs.readdir(f.root)).filter((n) => n.includes('.milo-save-')), []);
  } finally {
    await f.cleanup();
  }
});

test('Milo’s own copy of a project is not remembered, and the tools go back to the folder from before', async () => {
  const f = await fixture();
  const copy = await fs.mkdtemp(path.join(path.dirname(f.root), 'copy-'));
  try {
    f.service.passing = (p) => path.basename(p).startsWith('copy-');
    f.service.select(copy);
    assert.equal(f.service.forget(copy), true);
    assert.equal(f.service.snapshot().activeId, f.id);
    f.service.select(copy);
    f.service.select(f.root);
    assert.deepEqual(f.service.snapshot().recent.map((w) => w.path), [f.service.root(f.id)]);
    assert.equal(f.service.forget(copy), false);
  } finally {
    await fs.rm(copy, { recursive: true, force: true });
    await f.cleanup();
  }
});
