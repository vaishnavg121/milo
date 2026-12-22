import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initialDock,
  addDockTab,
  moveDockTab,
  closeDockTab,
  dockTab,
  dockGeometry,
} from '../../src/shared/dock';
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
test('all docking edges conserve identities, collapse empty groups and bound nested groups', () => {
  const base = addDockTab(initialDock(), { id: 'terminal:1', kind: 'terminal' });
  for (const edge of ['left', 'right', 'top', 'bottom'] as const) {
    const split = dockTab(base, 'terminal:1', 0, edge);
    assert.equal(split.panes.length, 2);
    assert.equal(split.direction, edge === 'top' || edge === 'bottom' ? 'vertical' : 'horizontal');
    assert.equal(split.panes[edge === 'left' || edge === 'top' ? 0 : 1].active, 'terminal:1');
    assert.deepEqual(split.tabs, base.tabs);
    const merged = dockTab(
      split,
      'terminal:1',
      split.panes.findIndex((p) => p.tabs.includes('files')),
      'center',
    );
    assert.equal(merged.panes.length, 1);
    assert.equal(new Set(merged.panes[0].tabs).size, 2);
    assert.equal(dockTab(initialDock(), 'files', 0, edge).panes.length, 1);
    const third = addDockTab(
      split,
      { id: 'browser', kind: 'browser' },
      split.panes.findIndex((p) => p.tabs.includes('terminal:1')),
    );
    assert(dockTab(third, 'browser', 0, edge).panes.length <= 3);
  }
});

test('Terminal right and Browser below Editor form the same persistent nested arrangement', () => {
  let l = addDockTab(
    addDockTab(addDockTab(initialDock(), { id: 'editor', kind: 'editor' }), {
      id: 'terminal',
      kind: 'terminal',
    }),
    { id: 'browser', kind: 'browser' },
  );
  l = dockTab(l, 'terminal', 0, 'right');
  l = dockTab(l, 'browser', 0, 'bottom');
  assert.equal(l.panes.length, 3);
  const g = dockGeometry(l);
  assert.equal(g.splits.length, 2);
  const r = (id: string) =>
    g.panes.find((r) => r.id === l.panes.find((p) => p.tabs.includes(id))!.id)!;
  assert(r('terminal').x > r('editor').x);
  assert(r('browser').y > r('editor').y);
  assert.equal(r('browser').x, r('editor').x);
  assert(schemas['preferences.update'].safeParse({ dockLayouts: { fixture: l } }).success);
  const remaining = closeDockTab(l, 'browser');
  assert.equal(remaining.panes.length, 2);
  assert.equal(dockGeometry(remaining).splits.length, 1);
});
test('dock trees reject orphan and duplicate groups and refuse a fifth pane', () => {
  let l = initialDock();
  for (const id of ['a', 'b', 'c', 'd']) l = addDockTab(l, { id, kind: 'editor' });
  l = dockTab(l, 'a', 0, 'right');
  l = dockTab(l, 'b', 0, 'bottom');
  l = dockTab(l, 'c', 0, 'left');
  assert.equal(l.panes.length, 4);
  assert.equal(dockTab(l, 'd', 0, 'bottom'), l);
  assert(
    !schemas['preferences.update'].safeParse({
      dockLayouts: { fixture: { ...l, tree: { type: 'pane', id: 'orphan' } } },
    }).success,
  );
  assert(
    !schemas['preferences.update'].safeParse({
      dockLayouts: { fixture: { ...l, panes: l.panes.map((p) => ({ ...p, id: l.panes[0].id })) } },
    }).success,
  );
});
