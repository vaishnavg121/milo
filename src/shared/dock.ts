export type ToolKind = 'files' | 'editor' | 'terminal' | 'browser' | 'git';
export type DockTab = { id: string; kind: ToolKind; path?: string };
export type DockPane = { id?: string; tabs: string[]; active: string | null };
export type DockLayout = {
  version: 1;
  direction: 'horizontal' | 'vertical';
  ratio: number;
  panes: DockPane[];
  tabs: DockTab[];
  closed: DockTab[];
};
export const initialDock = (): DockLayout => ({
  version: 1,
  direction: 'horizontal',
  ratio: 50,
  panes: [{ id: 'pane-main', tabs: ['files'], active: 'files' }],
  tabs: [{ id: 'files', kind: 'files' }],
  closed: [],
});
export function moveDockTab(
  layout: DockLayout,
  id: string,
  pane: number,
  index?: number,
): DockLayout {
  if (!layout.tabs.some((t) => t.id === id)) return layout;
  const panes = layout.panes.map((p) => ({ ...p, tabs: p.tabs.filter((t) => t !== id) }));
  if (pane === 1 && !panes[1]) panes.push({ id: uniquePaneId(layout, id), tabs: [], active: null });
  const target = panes[pane];
  if (!target) return layout;
  target.tabs.splice(
    index === undefined ? target.tabs.length : Math.max(0, Math.min(index, target.tabs.length)),
    0,
    id,
  );
  target.active = id;
  for (const p of panes) if (!p.tabs.includes(p.active || '')) p.active = p.tabs[0] || null;
  return { ...layout, panes: panes.filter((p) => p.tabs.length) };
}
export type DockEdge = 'center' | 'left' | 'right' | 'top' | 'bottom';
function uniquePaneId(layout: DockLayout, tab: string) {
  let id = `pane:${tab}`;
  while (layout.panes.some((p) => p.id === id)) id += ':new';
  return id;
}
// A bounded split tree: one root split and up to two persistent leaf groups.
// Reject a third leaf instead of moving unrelated tabs or discarding a group.
export function dockTab(layout: DockLayout, id: string, pane: number, edge: DockEdge): DockLayout {
  if (edge === 'center') return moveDockTab(layout, id, pane);
  const target = layout.panes[pane];
  const source = layout.panes.find((p) => p.tabs.includes(id));
  if (!target || !source || !layout.tabs.some((t) => t.id === id)) return layout;
  const rest = layout.panes
    .map((p) => ({ ...p, tabs: p.tabs.filter((t) => t !== id) }))
    .filter((p) => p.tabs.length);
  if (rest.length !== 1) return layout;
  const other = rest[0];
  if (!other.tabs.includes(other.active || '')) other.active = other.tabs[0];
  const leaf = {
    id: source.tabs.length === 1 ? source.id : uniquePaneId(layout, id),
    tabs: [id],
    active: id,
  };
  const before = edge === 'left' || edge === 'top';
  return {
    ...layout,
    ratio: 50,
    direction: edge === 'left' || edge === 'right' ? 'horizontal' : 'vertical',
    panes: before ? [leaf, other] : [other, leaf],
  };
}
export function closeDockTab(layout: DockLayout, id: string): DockLayout {
  const tab = layout.tabs.find((t) => t.id === id);
  if (!tab) return layout;
  return {
    ...layout,
    tabs: layout.tabs.filter((t) => t.id !== id),
    closed: [tab, ...layout.closed.filter((t) => t.id !== id)].slice(0, 10),
    panes: layout.panes
      .map((p) => ({
        ...p,
        tabs: p.tabs.filter((t) => t !== id),
        active: p.active === id ? p.tabs.find((t) => t !== id) || null : p.active,
      }))
      .filter((p) => p.tabs.length),
  };
}
export function addDockTab(layout: DockLayout, tab: DockTab, pane = 0): DockLayout {
  const current = layout.tabs.find((t) => t.id === tab.id);
  if (current)
    return {
      ...layout,
      panes: layout.panes.map((p) => (p.tabs.includes(tab.id) ? { ...p, active: tab.id } : p)),
    };
  const panes = layout.panes.length
    ? layout.panes.map((p) => ({ ...p, tabs: [...p.tabs] }))
    : [{ tabs: [], active: null }];
  const target = panes[Math.min(pane, panes.length - 1)];
  target.tabs.push(tab.id);
  target.active = tab.id;
  return {
    ...layout,
    tabs: [...layout.tabs, tab],
    closed: layout.closed.filter((t) => t.id !== tab.id),
    panes,
  };
}
