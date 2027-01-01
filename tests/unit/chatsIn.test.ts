import test from 'node:test';
import assert from 'node:assert/strict';
import { Repository } from '../../src/main/database';

test('what a folder or project holds: no side chats, no helpers, nothing of others, and null when it is gone', () => {
  const repo = new Repository(':memory:');
  const project = repo.createProject('Bakery', '', null);
  const [a, b, side] = ['One', 'Two', 'Side'].map((t) => repo.createChat(t, project.id).id);
  const free = repo.createChat('Free').id;
  repo.saveSetting('sidechat.all', [side]);
  repo.saveSetting('ui.folders', [{ id: 'f', name: 'Ideas', pinned: false }]);
  repo.saveSetting('ui.folderOf', { [b]: 'f', [free]: 'f', [side]: 'f', gone: 'f' });
  assert.deepEqual(repo.chatsIn('project', project.id), { name: 'Bakery', chats: [a, b] });
  assert.deepEqual(repo.chatsIn('folder', 'f'), { name: 'Ideas', chats: [b, free] });
  assert.equal(repo.chatsIn('folder', 'x'), null);
  assert.equal(repo.chatsIn('project', 'x'), null);
  repo.close();
});
