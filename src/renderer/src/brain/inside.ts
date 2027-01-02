import type { BrainData, Dot, P3 } from './form';

/** Where the user is: the whole picture (-1, -1), a subject, or one of its groups. `part`: which two dozen groups are shown. */
export type Place = { sub: number; group: number; part: number };
export const ALL: Place = { sub: -1, group: -1, part: 0 };
/** What a subject opens into: a topic with its notes, the notes without one, or a month where a vault has no topics. */
export type Group = { key: number; name: string; hub: Dot | null; its: Dot[] };
export type Name = { text: string; pos: (now: (i: number) => P3) => P3; go: Place | number; big: boolean };
/** One level of the way in: the same calm map under every design. */
export type Room = { pos: Map<number, P3>; box: [number, number]; names: Name[]; /** What the notes link to elsewhere, on a ring outside. */ out: Set<number> };
export const GROUPS = 24;
export const NOTES = 60;
const RING = 24;
const GOLD = 2.399963;
const LOOSE = 'Other notes';

export function makeInside(data: Omit<BrainData, 'inside'>) {
  const { dots, near, subjects } = data;
  // Pages and projects before days and chats, and the newer before the older.
  const weight = (n: Dot) => [9, 5, 6, 1, 2][n.kind] + n.day / data.days;
  const first = Date.parse(`${data.first}T12:00:00Z`);
  const month = (n: Dot) => { const d = new Date(first + n.day * 86_400_000); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
  const keyOf = (n: Dot) => { const many = subjects[n.sub].topics.length; return !many ? 1 + month(n) : n.loose ? many : n.topic; };
  const nameOf = (sub: number, key: number) => {
    const { topics } = subjects[sub];
    return topics.length ? (topics[key] ?? LOOSE) : new Date(Date.UTC(Math.floor((key - 1) / 12), (key - 1) % 12, 15)).toLocaleDateString([], { timeZone: 'UTC', month: 'long', year: 'numeric' });
  };
  const made = new Map<number, Group[]>();
  /** The groups of a subject, the largest first; months stand in their order, the newest first. */
  function groups(sub: number): Group[] {
    const known = made.get(sub);
    if (known) return known;
    const by = new Map<number, Dot[]>();
    for (const n of dots) {
      if (n.sub !== sub) continue;
      const key = keyOf(n), list = by.get(key);
      if (list) list.push(n);
      else by.set(key, [n]);
    }
    const out = [...by].map(([key, all]): Group => {
      const name = nameOf(sub, key), pages = all.filter((n) => n.kind === 0);
      const hub = pages.find((n) => n.title.toLowerCase() === name.toLowerCase()) || (pages.length === 1 && !pages[0].loose ? pages[0] : null);
      return { key, name, hub, its: all.filter((n) => n !== hub).sort((a, b) => weight(b) - weight(a)) };
    });
    const loose = (g: Group) => Number(g.key === subjects[sub].topics.length && g.name === LOOSE);
    out.sort((a, b) => loose(a) - loose(b) || (subjects[sub].topics.length ? b.its.length - a.its.length : b.key - a.key));
    made.set(sub, out);
    return out;
  }
  const groupAt = (place: Place) => (place.sub < 0 || place.group < 0 ? undefined : groups(place.sub).find((g) => g.key === place.group));
  /** A subject with one group only opens at once into that. */
  const into = (sub: number): Place => { const g = groups(sub); return { sub, group: g.length === 1 ? g[0].key : -1, part: 0 }; };
  /** The step before this one. */
  const back = (p: Place): Place => (p.group >= 0 && groups(p.sub).length > 1 ? { sub: p.sub, group: -1, part: Math.max(0, Math.floor(groups(p.sub).findIndex((g) => g.key === p.group) / GROUPS)) } : ALL);

  /** One small cluster for every group, in rows that are shifted a little so that it does not look like a table. */
  function subject(place: Place, tall: boolean): Room {
    const list = groups(place.sub).slice(place.part * GROUPS, (place.part + 1) * GROUPS);
    const cols = Math.max(1, tall ? Math.min(3, Math.ceil(Math.sqrt(list.length * 0.7))) : Math.ceil(Math.sqrt(list.length * 1.7))), rows = Math.ceil(list.length / cols), w = tall ? 0.92 : 1.05, h = tall ? 1.02 : 0.92;
    const pos = new Map<number, P3>(), names: Name[] = [];
    list.forEach((g, k) => {
      const row = Math.floor(k / cols), inRow = Math.min(cols, list.length - row * cols), x = ((k % cols) - (inRow - 1) / 2) * w, y = ((rows - 1) / 2 - row) * h + (k % cols % 2 ? -0.1 : 0.1) + 0.08;
      if (g.hub) pos.set(g.hub.i, [x, y, 0]);
      g.its.forEach((n, j) => { const r = 0.13 + 0.27 * Math.sqrt((j + 0.5) / Math.max(10, g.its.length)), a = j * GOLD + k; pos.set(n.i, [x + Math.cos(a) * r, y + Math.sin(a) * r, (n.seed - 0.5) * 0.35]); });
      names.push({ text: g.name, pos: () => [x, y, 0], go: { sub: place.sub, group: g.key, part: 0 }, big: true });
    });
    return { pos, box: [(cols * w) / 2, (rows * h) / 2 + 0.06], names, out: new Set() };
  }
  /** A group stands in the middle with its notes around it, the most useful ones closest. */
  function group(g: Group, tall: boolean): Room {
    const sx = tall ? 0.82 : 1.35, sy = tall ? 1.05 : 0.8, its = g.its.slice(0, NOTES), pos = new Map<number, P3>();
    if (g.hub) pos.set(g.hub.i, [0, 0, 0]);
    its.forEach((n, j) => { const r = 0.3 + 0.62 * Math.sqrt((j + 0.3) / Math.max(8, its.length)), a = j * GOLD + 0.6; pos.set(n.i, [Math.cos(a) * r * sx, Math.sin(a) * r * sy, (n.seed - 0.5) * 0.3]); });
    const all = new Set([...(g.hub ? [g.hub.i] : []), ...g.its.map((n) => n.i)]);
    const out = [...new Set([...pos.keys()].flatMap((i) => near[i]))].filter((i) => !all.has(i)).sort((a, b) => weight(dots[b]) - weight(dots[a])).slice(0, RING);
    out.forEach((i, j) => { const a = ((j + 0.5) / out.length) * Math.PI * 2; pos.set(i, [Math.cos(a) * 1.16 * sx, Math.sin(a) * 1.16 * sy, 0]); });
    return {
      pos, box: [1.24 * sx, 1.24 * sy], out: new Set(out),
      names: [{ text: g.name, pos: (now) => (g.hub ? now(g.hub.i) : [0, 0, 0]), go: g.hub?.i ?? -1, big: true }, ...its.slice(0, 5).map((n): Name => ({ text: n.title, pos: (now) => now(n.i), go: n.i, big: false }))],
    };
  }
  const room = (place: Place, tall: boolean): Room | null => {
    if (place.sub < 0) return null;
    const g = groupAt(place);
    return g ? group(g, tall) : subject(place, tall);
  };
  /** Titles, groups and subjects that have all the words. The texts are searched on the computer. */
  function search(text: string): number[] {
    const wanted = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
    if (!wanted.length) return [];
    const hits: [Dot, number][] = [];
    for (const n of dots) {
      const title = n.title.toLowerCase(), all = `${title} ${nameOf(n.sub, keyOf(n))} ${subjects[n.sub].name}`.toLowerCase();
      if (wanted.every((w) => all.includes(w))) hits.push([n, (wanted.every((w) => title.includes(w)) ? 10 : 0) + weight(n)]);
    }
    return hits.sort((a, b) => b[1] - a[1]).map(([n]) => n.i);
  }
  /** Where these notes lie, the place with the most of them first. `best`: the first of them there. */
  function places(hits: number[]) {
    const out = new Map<string, { place: Place; name: string; n: number; best: Dot }>();
    for (const i of hits) {
      const n = dots[i], key = keyOf(n), id = `${n.sub} ${key}`, was = out.get(id);
      if (was) was.n++;
      else out.set(id, { place: { sub: n.sub, group: key, part: 0 }, name: nameOf(n.sub, key), n: 1, best: n });
    }
    return [...out.values()].sort((a, b) => b.n - a.n);
  }
  return { groups, groupAt, into, back, room, search, places, placeOf: (n: Dot): Place => ({ sub: n.sub, group: keyOf(n), part: 0 }) };
}
export type Inside = ReturnType<typeof makeInside>;
