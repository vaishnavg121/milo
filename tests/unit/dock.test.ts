import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialDock, addDockTab, moveDockTab, closeDockTab } from '../../src/shared/dock';
import { schemas } from '../../src/shared/validation';
test('moving, reordering, splitting and closing dock tabs conserve unique identities', () => {
  let layout = addDockTab(initialDock(), { id: 'file:a.py', kind: 'editor', path: 'a.py' });
  for (let i = 0; i < 100; i++) {
    layout = moveDockTab(layout, 'file:a.py', i % 2, i % 3);
    assert.equal(layout.tabs.filter((t) => t.id === 'file:a.py').length, 1);
    assert.equal(layout.panes.flatMap((p) => p.tabs).filter((id) => id === 'file:a.py').length, 1);
    for (const p of layout.panes) assert(p.tabs.includes(p.active!));
  }
  layout = closeDockTab(layout, 'file:a.py');
  assert.equal(layout.closed[0].path, 'a.py');
  assert(!layout.panes.some((p) => p.tabs.includes('file:a.py')));
  layout = addDockTab(layout, layout.closed[0]);
  assert(!layout.closed.length);
  assert(layout.panes.some((p) => p.active === 'file:a.py'));
});
test('layout and typography preferences are bounded and cannot smuggle paths or CSS', () => {
  assert(
    schemas['preferences.update'].safeParse({
      dockLayouts: { fixture: initialDock() },
      zoomFactor: 1.25,
      fontFamily: 'segoe',
      sidebarWidth: 240,
      dockSize: 40,
    }).success,
  );
  for (const patch of [
    { zoomFactor: 10 },
    { fontFamily: 'url(secret)' },
    { sidebarWidth: 1 },
    { dockSize: 99 },
    {
      dockLayouts: {
        fixture: { ...initialDock(), tabs: [{ id: 'bad', kind: 'editor', path: '../secret' }] },
      },
    },
  ])
    assert(!schemas['preferences.update'].safeParse(patch).success);
});
