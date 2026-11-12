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
