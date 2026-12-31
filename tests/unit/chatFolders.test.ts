import assert from 'node:assert/strict';
import test from 'node:test';
import { ChatFolders } from '../../src/main/chatFolders';
import { Repository } from '../../src/main/database';

test('folders sort conversations, can be pinned, and removing one keeps its conversations', () => {
  const repo = new Repository(':memory:');
  const folders = new ChatFolders(repo);
  const a = repo.createChat('Fourier'), b = repo.createChat('Lab report');
  const uni = folders.save({ name: 'University', chatId: a.id });
  folders.move(b.id, uni.id);
  const where = () => Object.fromEntries(repo.snapshot().chats.map((c) => [c.title, c.folder]));
  assert.deepEqual(where(), { Fourier: uni.id, 'Lab report': uni.id });
  assert.throws(() => folders.save({ name: 'university' }), /already/);
  assert.equal(folders.save({ id: uni.id, name: 'Uni' }).name, 'Uni');
  folders.pin(uni.id, true);
  assert.deepEqual(repo.snapshot().folders, [{ id: uni.id, name: 'Uni', pinned: true }]);
  folders.move(b.id, null);
  assert.equal(where()['Lab report'], null);
  assert.throws(() => folders.move(b.id, crypto.randomUUID()), /not exist/);
  folders.remove(uni.id);
  assert.deepEqual(where(), { Fourier: null, 'Lab report': null });
  assert.deepEqual(repo.snapshot().folders, []);
  repo.close();
});

test('pinning a conversation does not make it look newer', async () => {
  const repo = new Repository(':memory:');
  const chat = repo.createChat('Old one');
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(repo.updateChat({ id: chat.id, pinned: true }).updatedAt, chat.updatedAt);
  assert.notEqual(repo.updateChat({ id: chat.id, title: 'New name' }).updatedAt, chat.updatedAt);
  repo.close();
});
