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
  for (const section of ['accounts', 'usage', 'about']) {
    assert(settingsSections.some(([id]) => id === section));
    assert(schemas['preferences.update'].safeParse({settingsSection: section}).success);
  }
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
    repo.updatePreferences({defaultChatMode: 'work', automaticChatNames: false});
    const draft = repo.beginChat();
    assert.equal(repo.chat(draft.id).interfaceMode, 'work');
    repo.submitDraft(draft.id, 'This text must stay out of the title');
    assert.equal(repo.chat(draft.id).chat.title, 'Untitled chat');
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

import { ApplicationLogs } from '../../src/main/applicationLogs';
import { readFileSync, writeFileSync } from 'node:fs';
import { schemas } from '../../src/shared/validation';
import { initialDock, addDockTab, dockTab, resetDockLayout } from '../../src/shared/dock';
test('structured application logs persist only whitelisted event fields with bounded retention', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'milo063-logs-'));
  try {
    const log = new ApplicationLogs(dir, new Set(['app.info']));
    log.record('operation-failed', 'Bearer should-not-be-recorded');
    for (let i = 0; i < 150; i++) log.record('operation-failed', 'app.info');
    assert.equal(log.snapshot().length, 100);
    const raw = readFileSync(path.join(log.directory, 'application-events.json'), 'utf8');
    assert(!raw.includes('Bearer'));
    assert(log.snapshot().every((e) => Object.keys(e).sort().join(',') === 'at,code,operation'));
    const reopened = new ApplicationLogs(dir, new Set(['app.info']));
    assert.equal(reopened.snapshot().length, 100);
    assert(!schemas['app.openFolder'].safeParse({ target: 'C:/secret' }).success);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('layout reset conserves every open tab while removing splits', () => {
  let layout = addDockTab(initialDock(), { id: 'terminal', kind: 'terminal' });
  layout = dockTab(layout, 'terminal', 0, 'right');
  const reset = resetDockLayout(layout);
  assert.equal(reset.panes.length, 1);
  assert.deepEqual(reset.tabs, layout.tabs);
  assert.deepEqual(reset.closed, layout.closed);
  assert(reset.panes[0].tabs.includes('terminal'));
  assert(
    schemas['preferences.update'].safeParse({
      dockLayouts: { test: reset },
      layoutResetRevision: 1,
    }).success,
  );
});
