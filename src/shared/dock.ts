export type ToolKind = 'files' | 'editor' | 'terminal' | 'browser' | 'git' | 'github';
export type DockTab = {
  id: string;
  kind: ToolKind;
  path?: string;
  title?: string;
  /** Terminal tabs that run the official Antigravity CLI instead of PowerShell. */
  profile?: import('./antigravity').TerminalProfile;
};
export type DockPane = { id?: string; tabs: string[]; active: string | null };
export type DockNode =
  | { type: 'pane'; id: string }
  | {
      type: 'split';
      id: string;
      direction: 'horizontal' | 'vertical';
      ratio: number;
      first: DockNode;
      second: DockNode;
    };
export type DockLayout = {
  version: 1;
  direction: 'horizontal' | 'vertical';
  ratio: number;
  panes: DockPane[];
  tabs: DockTab[];
  closed: DockTab[];
  tree?: DockNode;
};
export type DockEdge = 'center' | 'left' | 'right' | 'top' | 'bottom';
export function resetDockLayout(layout: DockLayout): DockLayout {
  const ids = layout.panes.flatMap((p) => p.tabs);
  const active = layout.panes[0]?.active || ids[0] || null;
  return {
    ...layout,
    direction: 'horizontal',
    ratio: 50,
    tree: ids.length ? { type: 'pane', id: 'pane-main' } : undefined,
    panes: ids.length ? [{ id: 'pane-main', tabs: ids, active }] : [],
  };
}
export type DockRect = { id: string; x: number; y: number; width: number; height: number };
export type DockSplit = DockRect & { direction: 'horizontal' | 'vertical'; ratio: number };
export const initialDock = (): DockLayout => ({
  version: 1,
  direction: 'horizontal',
  ratio: 50,
  panes: [{ id: 'pane-main', tabs: ['files'], active: 'files' }],
  tabs: [{ id: 'files', kind: 'files' }],
  closed: [],
});
function unique(layout: DockLayout, prefix: string) {
  const ids: string[] = [];
  function visit(n: DockNode | undefined) {
    if (!n) return;
    ids.push(n.id);
    if (n.type === 'split') {
      visit(n.first);
      visit(n.second);
    }
  }
  visit(dockTree(layout));
  let id = prefix;
  while (ids.includes(id) || layout.panes.some((p) => p.id === id)) id += ':new';
  return id;
}
export function dockTree(layout: DockLayout): DockNode | undefined {
  if (layout.tree) return layout.tree;
  const panes = layout.panes.map((p) => ({
    type: 'pane' as const,
    id: p.id || `pane:${p.tabs[0] || 'main'}`,
  }));
  if (panes.length < 2) return panes[0];
  return {
    type: 'split',
    id: 'split-main',
    direction: layout.direction,
    ratio: layout.ratio,
    first: panes[0],
    second: panes[1],
  };
}
function prune(node: DockNode | undefined, ids: Set<string>): DockNode | undefined {
  if (!node) return;
  if (node.type === 'pane') return ids.has(node.id) ? node : undefined;
  const first = prune(node.first, ids),
    second = prune(node.second, ids);
  return first && second ? { ...node, first, second } : first || second;
}
function leafIds(node: DockNode | undefined): string[] {
  return !node
    ? []
    : node.type === 'pane'
      ? [node.id]
      : [...leafIds(node.first), ...leafIds(node.second)];
}
function finish(layout: DockLayout, panes: DockPane[], tree = dockTree(layout)): DockLayout {
  panes = panes
    .filter((p) => p.tabs.length)
    .map((p) => ({
      ...p,
      id: p.id || `pane:${p.tabs[0]}`,
      active: p.tabs.includes(p.active || '') ? p.active : p.tabs[0],
    }));
  tree = prune(tree, new Set(panes.map((p) => p.id!)));
  const order = leafIds(tree);
  panes.sort((a, b) => order.indexOf(a.id!) - order.indexOf(b.id!));
  return {
    ...layout,
    panes,
    tree,
    ...(tree?.type === 'split' ? { direction: tree.direction, ratio: tree.ratio } : {}),
  };
}
export function moveDockTab(
  layout: DockLayout,
  id: string,
  pane: number,
  index?: number,
): DockLayout {
  if (!layout.tabs.some((t) => t.id === id)) return layout;
  const panes = layout.panes.map((p) => ({
    ...p,
    id: p.id || `pane:${p.tabs[0]}`,
    tabs: p.tabs.filter((t) => t !== id),
  }));
  let tree = dockTree(layout);
  if (pane === panes.length && pane < 4) {
    const group = {
      id: unique(layout, `pane:${id}`),
      tabs: [] as string[],
      active: null as string | null,
    };
    panes.push(group);
    const leaf: DockNode = { type: 'pane', id: group.id };
    tree = tree
      ? {
          type: 'split',
          id: unique(layout, `split:${group.id}`),
          direction: layout.direction,
          ratio: 50,
          first: tree,
          second: leaf,
        }
      : leaf;
  }
  const target = panes[pane];
  if (!target) return layout;
  target.tabs.splice(
    index === undefined ? target.tabs.length : Math.max(0, Math.min(index, target.tabs.length)),
    0,
    id,
  );
  target.active = id;
  return finish(layout, panes, tree);
}
function replace(node: DockNode, target: string, withNode: DockNode): DockNode {
  return node.type === 'pane'
    ? node.id === target
      ? withNode
      : node
    : {
        ...node,
        first: replace(node.first, target, withNode),
        second: replace(node.second, target, withNode),
      };
}
export function dockTab(layout: DockLayout, id: string, pane: number, edge: DockEdge): DockLayout {
  if (edge === 'center') return moveDockTab(layout, id, pane);
  const target = layout.panes[pane],
    source = layout.panes.find((p) => p.tabs.includes(id));
  if (
    !target ||
    !source ||
    !layout.tabs.some((t) => t.id === id) ||
    (source === target && source.tabs.length === 1)
  )
    return layout;
  const targetId = target.id || `pane:${target.tabs[0]}`;
  const rest = finish(
    layout,
    layout.panes.map((p) => ({ ...p, tabs: p.tabs.filter((t) => t !== id) })),
  );
  if (!rest.tree || rest.panes.length >= 4) return layout;
  const leafId =
    source.tabs.length === 1 ? source.id || `pane:${id}` : unique(layout, `pane:${id}`);
  const leaf: DockNode = { type: 'pane', id: leafId },
    old: DockNode = { type: 'pane', id: targetId };
  const before = edge === 'left' || edge === 'top';
  const branch: DockNode = {
    type: 'split',
    id: unique(layout, `split:${leafId}`),
    direction: edge === 'left' || edge === 'right' ? 'horizontal' : 'vertical',
    ratio: 50,
    first: before ? leaf : old,
    second: before ? old : leaf,
  };
  return finish(
    { ...rest, tabs: layout.tabs },
    [...rest.panes, { id: leafId, tabs: [id], active: id }],
    replace(rest.tree, targetId, branch),
  );
}
export function closeDockTab(layout: DockLayout, id: string): DockLayout {
  const tab = layout.tabs.find((t) => t.id === id);
  if (!tab) return layout;
  return finish(
    {
      ...layout,
      tabs: layout.tabs.filter((t) => t.id !== id),
      closed: [tab, ...layout.closed.filter((t) => t.id !== id)].slice(0, 10),
    },
    layout.panes.map((p) => ({ ...p, tabs: p.tabs.filter((t) => t !== id) })),
  );
}
export function addDockTab(layout: DockLayout, tab: DockTab, pane = 0): DockLayout {
  if (layout.tabs.some((t) => t.id === tab.id))
    return {
      ...layout,
      panes: layout.panes.map((p) => (p.tabs.includes(tab.id) ? { ...p, active: tab.id } : p)),
    };
  const panes = layout.panes.length
    ? layout.panes.map((p) => ({ ...p, tabs: [...p.tabs] }))
    : [{ id: 'pane-main', tabs: [], active: null }];
  const target = panes[Math.min(pane, panes.length - 1)];
  target.tabs.push(tab.id);
  target.active = tab.id;
  return finish(
    {
      ...layout,
      tabs: [...layout.tabs, tab],
      closed: layout.closed.filter((t) => t.id !== tab.id),
    },
    panes,
    layout.tree || dockTree({ ...layout, panes }),
  );
}
export function dockGeometry(layout: DockLayout): { panes: DockRect[]; splits: DockSplit[] } {
  const panes: DockRect[] = [],
    splits: DockSplit[] = [];
  function visit(node: DockNode | undefined, rect: Omit<DockRect, 'id'>) {
    if (!node) return;
    if (node.type === 'pane') {
      panes.push({ ...rect, id: node.id });
      return;
    }
    splits.push({ ...rect, id: node.id, direction: node.direction, ratio: node.ratio });
    const r = node.ratio / 100;
    if (node.direction === 'horizontal') {
      visit(node.first, { ...rect, width: rect.width * r });
      visit(node.second, { ...rect, x: rect.x + rect.width * r, width: rect.width * (1 - r) });
    } else {
      visit(node.first, { ...rect, height: rect.height * r });
      visit(node.second, { ...rect, y: rect.y + rect.height * r, height: rect.height * (1 - r) });
    }
  }
  visit(dockTree(layout), { x: 0, y: 0, width: 100, height: 100 });
  return { panes, splits };
}
export function resizeDockSplit(layout: DockLayout, id: string, ratio: number): DockLayout {
  function change(node: DockNode): DockNode {
    return node.type === 'pane'
      ? node
      : {
          ...node,
          ratio: node.id === id ? ratio : node.ratio,
          first: change(node.first),
          second: change(node.second),
        };
  }
  const tree = dockTree(layout);
  return tree ? finish(layout, layout.panes, change(tree)) : layout;
}
