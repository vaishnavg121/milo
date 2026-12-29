import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { storageView } from '../../src/main/storage';
import { bytes } from '../../src/shared/storage';

test('the room that Milo takes is told by what it is, and OpenCode’s history apart', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'milo-room-'));
  try {
    const put = async (name: string, size: number) => {
      await mkdir(path.dirname(path.join(folder, name)), { recursive: true });
      await writeFile(path.join(folder, name), Buffer.alloc(size));
    };
    await put('milo/milo.sqlite3', 5000);
    await put('milo/milo.sqlite3-wal', 1000);
    await put('milo/conversation-records/a/memory.md', 500);
    await put('milo/attachments/a/b.png', 700);
    await put('milo/voice/model.onnx', 9000);
    await put('milo/Code Cache/js/x', 40);
    await put('open/opencode.db', 3000);
    const view = await storageView(path.join(folder, 'milo'), path.join(folder, 'open'));
    assert.deepEqual(view.parts, { conversations: 6500, files: 700, models: 9000, work: 0, added: 0, temporary: 40 });
    assert.equal(view.openCode, 3000);
    assert.ok(view.free! > 0);
    // Nothing there yet: nothing taken, no error.
    assert.equal((await storageView(path.join(folder, 'none'), path.join(folder, 'none'))).openCode, 0);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
test('sizes are said in short words', () => {
  assert.deepEqual([0, 300, 60_000, 25_400_000, 4_290_000_000].map(bytes), ['Nothing', '1 KB', '60 KB', '25 MB', '4.3 GB']);
});
