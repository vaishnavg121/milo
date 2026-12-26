import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Repository } from '../../src/main/database';
import { schemas } from '../../src/shared/validation';
test('sidebar mode merges additively and legacy collapse updates the same state', () => {
  const r = new Repository(':memory:');
  try {
    r.updatePreferences({ fontFamily: 'arial' });
    r.updatePreferences({ sidebarMode: 'hover' });
    assert.equal(r.preferences().sidebarCollapsed, true);
    r.updatePreferences({ sidebarCollapsed: false });
    assert.equal(r.preferences().sidebarMode, 'expanded');
    assert.equal(r.preferences().fontFamily, 'arial');
    assert.throws(() => schemas['preferences.update'].parse({ sidebarMode: 'floating' }));
  } finally {
    r.close();
  }
});
test('every listed conversation says what it is: Chat, Work or a Milo project', () => {
  const r = new Repository(':memory:');
  try {
    const add = (title: string) => {
      const chat = r.createChat(title, null);
      return chat.id;
    };
    const [plain, asked, work, open, project, back] = ['plain', 'asked', 'work', 'open', 'project', 'back'].map(add);
    r.saveSetting(`chat.mode/${asked}`, 'chat');
    r.saveSetting(`chat.mode/${work}`, 'work');
    r.saveSetting(`auto.open/${open}`, true);
    // A Milo project stays one while it is looked at in Work mode; Milo mode that was only opened and left does not count.
    r.saveSetting('auto.runs', [project]);
    r.saveSetting(`chat.mode/${project}`, 'work');
    r.saveSetting(`auto.open/${project}`, false);
    r.saveSetting(`auto.open/${back}`, false);
    const kinds = Object.fromEntries(r.snapshot().chats.map((c) => [c.id, c.kind]));
    assert.deepEqual(kinds, { [plain]: 'chat', [asked]: 'chat', [work]: 'work', [open]: 'milo', [project]: 'milo', [back]: 'chat' });
  } finally {
    r.close();
  }
});
