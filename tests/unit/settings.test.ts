import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  findSettings,
  settingsSections,
  settingsRegistry,
} from '../../src/renderer/src/settingsRegistry';
import { Repository } from '../../src/main/database';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
test('registered Settings search maps real sections and rejects unknown preference sections', () => {
  assert.equal(settingsSections.length, 6);
  assert.equal(new Set(settingsRegistry.map((s) => s.label)).size, settingsRegistry.length);
  assert.equal(findSettings('accent')[0].section, 'appearance');
  assert.equal(findSettings('no-such-setting').length, 0);
});
test('Settings navigation merges into legacy data without resetting saved preferences', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'milo063-pref-'));
  let repo = new Repository(path.join(dir, 'test.db'));
  try {
    const chat = repo.createChat('Keep history', null);
    repo.updatePreferences({ fontFamily: 'arial', sendWithEnter: false });
    repo.updatePreferences({ settingsSection: 'workspace' });
    repo.close();
    repo = new Repository(path.join(dir, 'test.db'));
    assert.equal(repo.preferences().fontFamily, 'arial');
    assert.equal(repo.preferences().sendWithEnter, false);
    assert.equal(repo.preferences().settingsSection, 'workspace');
    assert.equal(repo.chat(chat.id)?.chat.title, 'Keep history');
  } finally {
    repo.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

import { safeDetail } from '../../src/shared/diagnostics';
test('public diagnostics redact tokens, secret assignments and account email', () => {
  const publicText = safeDetail(
    'Bearer abc.def.secret api_key=secret-value password=hunter2 user@example.com sk-abcdefghijk',
  );
  for (const secret of [
    'abc.def.secret',
    'secret-value',
    'hunter2',
    'user@example.com',
    'sk-abcdefghijk',
  ])
    assert(!publicText.includes(secret));
  assert(publicText.includes('[redacted]'));
});
