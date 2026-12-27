// Where the agents of one conversation stand, like windows on a desk. Only places and sizes: nothing here knows React.
export type Shape = 'columns' | 'grid' | 'rows' | 'main';
export type Desk = {
  /** First to last. Whoever is missing comes at the end. */
  order: string[];
  /** Put away for now, still one click away. */
  aside: string[];
  /** The one that fills the desk. */
  zoom: string | null;
  /** Null until the user chooses one. */
  shape: Shape | null;
  /** How the room is shared, for each shape and number of agents. */
  shares: Record<string, number[]>;
};
export type Axis = 'columns' | 'rows';
export type Cell = { column: string; row: string };

export const EMPTY_DESK: Desk = { order: [], aside: [], zoom: null, shape: null, shares: {} };
export const GAP = 14;
/** Below this a pane cannot be read. */
export const LEAST = { columns: 270, rows: 230 } as const;

/** What was kept, or an empty desk where it makes no sense. */
export function readDesk(kept: string | null): Desk {
  try {
    const d = JSON.parse(kept || '');
    const words = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    const shares = Object.entries(d.shares || {}).filter((e): e is [string, number[]] => Array.isArray(e[1]) && e[1].every((n) => Number.isFinite(n) && n > 0));
    return {
      order: words(d.order),
      aside: words(d.aside),
      zoom: typeof d.zoom === 'string' ? d.zoom : null,
      shape: ['columns', 'grid', 'rows', 'main'].includes(d.shape) ? d.shape : null,
      shares: Object.fromEntries(shares),
    };
  } catch {
    return EMPTY_DESK;
  }
}

/** Who stands where, who is put away and who fills the desk, for the agents there are now. */
export function onDesk(desk: Desk, ids: string[]) {
  const all = [...desk.order.filter((id) => ids.includes(id)), ...ids.filter((id) => !desk.order.includes(id))];
  const zoom = desk.zoom && ids.includes(desk.zoom) ? desk.zoom : null;
  const open = all.filter((id) => !desk.aside.includes(id));
  // The desk is never empty.
  const shown = open.length ? open : all;
  return { all, shown, zoom, aside: all.filter((id) => !shown.includes(id)) };
}

export function swap(desk: Desk, ids: string[], a: string, b: string): Desk {
  return { ...desk, order: onDesk(desk, ids).all.map((id) => (id === a ? b : id === b ? a : id)) };
}
export function putAside(desk: Desk, ids: string[], id: string): Desk {
  const { all, shown, aside } = onDesk(desk, ids);
  if (shown.length < 2 || !shown.includes(id)) return desk;
  return { ...desk, order: all, aside: [...aside, id], zoom: desk.zoom === id ? null : desk.zoom };
}
export function bringBack(desk: Desk, ids: string[], id: string): Desk {
  return { ...desk, aside: onDesk(desk, ids).aside.filter((x) => x !== id) };
}

/** Which shapes make a difference for so many agents. */
export const shapesFor = (count: number): Shape[] => (count > 2 ? ['columns', 'grid', 'main', 'rows'] : ['columns', 'rows']);
const across = (shape: Shape, count: number) => (shape === 'rows' ? 1 : shape === 'columns' ? count : 2);
export const hasRoom = (shape: Shape, count: number, width: number) => across(shape, count) * (LEAST.columns + GAP) - GAP <= width;

/** The shape wanted, or the nearest one that fits this width. */
export function shapeOf(desk: Desk, count: number, width: number): Shape {
  if (count < 2) return 'rows';
  const fits = shapesFor(count);
  const wanted = desk.shape && fits.includes(desk.shape) ? desk.shape : count > 3 ? 'grid' : 'columns';
  return ([wanted, 'grid', 'rows'] as Shape[]).find((s) => fits.includes(s) && hasRoom(s, count, width)) || 'rows';
}

/** The tracks of the grid, the place of every pane, and the dividers between them. */
export function arrange(shape: Shape, count: number) {
  const columns = across(shape, count);
  const rows = shape === 'columns' ? 1 : shape === 'rows' ? count : shape === 'main' ? count - 1 : Math.ceil(count / 2);
  const cells: Cell[] = Array.from({ length: count }, (_, i) => {
    if (shape === 'main') return i ? { column: '2', row: String(i) } : { column: '1', row: `1 / span ${rows}` };
    // The last of an odd number takes its whole row.
    if (shape === 'grid') return { column: i === count - 1 && !(i % 2) ? '1 / span 2' : String((i % 2) + 1), row: String(Math.floor(i / 2) + 1) };
    return shape === 'rows' ? { column: '1', row: String(i + 1) } : { column: String(i + 1), row: '1' };
  });
  const dividers = [
    ...Array.from({ length: columns - 1 }, (_, i) => ({ axis: 'columns' as Axis, at: i, column: String(i + 1), row: `1 / span ${shape === 'grid' ? Math.floor(count / 2) : rows}` })),
    ...Array.from({ length: rows - 1 }, (_, i) => ({ axis: 'rows' as Axis, at: i, column: shape === 'main' ? '2' : `1 / span ${columns}`, row: String(i + 1) })),
  ];
  return { columns, rows, cells, dividers };
}

export const shareKey = (shape: Shape, count: number, axis: Axis) => `${shape}/${count}/${axis}`;
export function sharesOf(desk: Desk, shape: Shape, count: number, axis: Axis): number[] {
  const tracks = arrange(shape, count)[axis];
  const kept = desk.shares[shareKey(shape, count, axis)];
  if (kept?.length === tracks) return kept;
  return shape === 'main' && axis === 'columns' ? [1.6, 1] : Array.from({ length: tracks }, () => 1);
}
/** Moves the divider after track `at`, so that this track has `percent` of the two beside it. Sizes in pixels, shares back. */
export function moveDivider(sizes: number[], at: number, percent: number, least: number): number[] {
  const both = sizes[at] + sizes[at + 1];
  const first = both < least * 2 ? both / 2 : Math.max(least, Math.min(both - least, (both * percent) / 100));
  const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  return sizes.map((s, i) => Number(((i === at ? first : i === at + 1 ? both - first : s) / mean).toFixed(4)));
}
