import { BRAIN_FOLD, BRAIN_SUBJECTS, type BrainNote, type BrainView } from '../../shared/brain';

export type MapNote = { id: number; path: string; title: string; kind: number; day: string; open: boolean; tags: string[]; /** Where its links lead, in small letters and without “.md”. */ links: string[] };

const OTHER = 'Other';
const low = (s: string) => s.trim().toLowerCase();
/** “02 Coding-tools” is read as “Coding tools”. */
export const nice = (s: string) => {
  const t = s.replace(/^\d+[\s._-]+(?=\p{L})/u, '').replace(/[-_]+/g, ' ').trim() || s;
  return t[0].toUpperCase() + t.slice(1);
};
const most = <T>(votes: Map<T, number>): T | undefined => [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
const vote = <T>(votes: Map<T, number>, for_: T, by = 1) => votes.set(for_, (votes.get(for_) || 0) + by);

/** Which notes the links between them join, as places in the list. A link goes to a whole path, or to a name alone as in Obsidian. */
export function joined(notes: MapNote[]): [number, number][] {
  const paths = new Map<string, number>();
  const names = new Map<string, number>();
  notes.forEach((n, i) => {
    const at = low(n.path).replace(/\.md$/, '');
    paths.set(at, i);
    const name = at.split('/').at(-1)!;
    const was = names.get(name);
    if (was === undefined || notes[was].path.length > n.path.length) names.set(name, i);
  });
  const out = new Map<string, [number, number]>();
  notes.forEach((n, i) => {
    for (const to of n.links) {
      const j = paths.get(to) ?? names.get(to.split('/').at(-1)!);
      if (j !== undefined && j !== i) out.set(i < j ? `${i} ${j}` : `${j} ${i}`, i < j ? [i, j] : [j, i]);
    }
  });
  return [...out.values()];
}

/** Notes that hang together by their links, named after the one with the most links. */
function groups(notes: MapNote[], near: number[][]): (string | null)[] {
  const at = notes.map((_, i) => i);
  for (let round = 0; round < 12; round++) {
    let moved = false;
    for (let i = 0; i < notes.length; i++) {
      const votes = new Map<number, number>();
      for (const j of near[i]) vote(votes, at[j]);
      const to = [...votes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
      if (to !== undefined && to !== at[i] && (votes.get(to) || 0) > (votes.get(at[i]) || 0)) (at[i] = to), (moved = true);
    }
    if (!moved) break;
  }
  const sets = new Map<number, number[]>();
  at.forEach((g, i) => sets.set(g, [...(sets.get(g) || []), i]));
  const name = new Map([...sets].filter(([, l]) => l.length >= 3).map(([g, l]) => [g, notes[l.reduce((a, b) => (near[b].length > near[a].length ? b : a))].title]));
  return at.map((g) => name.get(g) ?? null);
}

/**
 * The subject of every note. A tree of topic pages counts first; without one the tags, then the folders, and at last
 * the groups that the links make. `kindFolder`: the name of a folder says only what kind of notes lie in it.
 */
export function subjectsOf(notes: MapNote[], near: number[][], kindFolder: (name: string) => boolean): (string | null)[] {
  const out: (string | null)[] = notes.map(() => null);
  const names = new Map<string, string>();
  const name = (raw: string) => {
    const shown = nice(raw);
    if (!names.has(low(shown))) names.set(low(shown), shown);
    return names.get(low(shown))!;
  };
  const folders = notes.map((n) => n.path.split('/').slice(0, -1).filter((f, i) => !kindFolder(f) && !(i === 0 && low(f) === 'milo')));
  const pages = notes.flatMap((n, i) => (n.kind === 0 ? [i] : []));
  if (pages.length) {
    // “Topics/Coding/Git” belongs to Coding, and “Topics/Coding” is its first page.
    for (const i of pages) {
      const parts = notes[i].path.split('/');
      const from = parts.findIndex((p, k) => k < parts.length - 1 && kindFolder(p) && !/^(?:archive|projects?)$/i.test(p));
      const below = from >= 0 ? parts.slice(from + 1, -1) : folders[i];
      out[i] = name(below[0] || notes[i].title);
    }
  } else {
    const often = new Map<string, number>();
    for (const n of notes) for (const t of new Set(n.tags.map((x) => x.split('/')[0]))) vote(often, t);
    const useful = (t: string) => (often.get(t) || 0) >= 2 && (often.get(t) || 0) < notes.length * 0.7 && !kindFolder(t);
    const tags = notes.map((n) => n.tags.map((t) => t.split('/')[0]).find(useful) ?? null);
    if (tags.filter(Boolean).length >= notes.length * 0.4 && new Set(tags.filter(Boolean)).size > 1) tags.forEach((t, i) => (out[i] = t && name(t)));
    else {
      // The first folder that is not the same for all.
      const deep = [0, 1, 2].find((d) => new Set(folders.map((f) => f[d]).filter(Boolean)).size > 1);
      if (deep !== undefined) folders.forEach((f, i) => (out[i] = f[deep] ? name(f[deep]) : null));
      else groups(notes, near).forEach((g, i) => (out[i] = g && name(g)));
    }
  }
  // A note without a subject of its own takes the one that most of its neighbours have, and then the one it is named for.
  for (let round = 0; round < 3; round++) {
    const now = [...out];
    out.forEach((s, i) => {
      if (s) return;
      const votes = new Map<string, number>();
      for (const j of near[i]) if (now[j]) vote(votes, now[j]!, notes[j].kind === 0 ? 3 : 1);
      out[i] = most(votes) ?? (round ? null : [...notes[i].tags, ...folders[i]].map((t) => names.get(low(nice(t)))).find(Boolean) ?? null);
    });
  }
  return out;
}

const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
const longDay = (n: number) => new Date(n * 86_400_000).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });

/** The whole picture out of the map: subjects with their pages, notes, links and days. */
export function pictureOf(all: MapNote[], kindFolder: (name: string) => boolean, clean: (s: string) => string = (s) => s, fold = BRAIN_FOLD): Omit<BrainView, 'state' | 'reading'> & { /** Where each note of the map stands in `notes`. */ places: Map<number, number> } {
  if (!all.length) return { subjects: [], notes: [], links: [], first: '', days: 1, places: new Map() };
  const ties = joined(all);
  const near: number[][] = all.map(() => []);
  for (const [a, b] of ties) (near[a].push(b), near[b].push(a));
  const named = subjectsOf(all, near, kindFolder);
  const sizes = new Map<string, number>();
  for (const s of named) if (s && s !== OTHER) vote(sizes, s);
  const ranked = [...sizes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s);
  const loose = named.some((s) => !s || s === OTHER);
  const own = ranked.slice(0, ranked.length + Number(loose) > BRAIN_SUBJECTS ? BRAIN_SUBJECTS - 1 : ranked.length);
  const small = ranked.slice(own.length);
  const subjects = [...own.map((name) => ({ name, topics: [] as string[] })), ...(small.length || loose ? [{ name: ranked.length ? OTHER : 'Notes', topics: [] as string[] }] : [])];
  const at = new Map(own.map((s, i) => [s, i]));
  const sub = named.map((s) => at.get(s ?? '') ?? subjects.length - 1);
  // The pages of a subject are its topics. Small subjects are the topics of the last one.
  const topic: number[] = all.map(() => -1);
  const places = new Map<string, number>();
  const topicAt = (s: number, title: string) => {
    const key = `${s} ${low(title)}`;
    if (!places.has(key)) places.set(key, subjects[s].topics.push(clean(title)) - 1);
    return places.get(key)!;
  };
  all.forEach((n, i) => {
    const s = named[i];
    if (s && !at.has(s) && s !== OTHER) topic[i] = topicAt(sub[i], s);
    else if (n.kind === 0) topic[i] = topicAt(sub[i], n.title);
  });
  all.forEach((n, i) => {
    if (topic[i] >= 0) return;
    const votes = new Map<number, number>();
    for (const j of near[i]) if (all[j].kind === 0 && sub[j] === sub[i]) vote(votes, topic[j]);
    // Without a link to a topic it stands near any of them, and says that it belongs to none.
    topic[i] = most(votes) ?? -1 - (n.id % Math.max(1, subjects[sub[i]].topics.length));
  });
  const numbers = all.map((n) => dayNumber(n.day));
  const start = numbers.reduce((a, b) => Math.min(a, b));
  const days = Math.max(1, numbers.reduce((a, b) => Math.max(a, b)) - start);
  const notes: BrainNote[] = [];
  const place: number[] = [];
  const piles = new Map<string, number[]>();
  all.forEach((n, i) => {
    if (all.length > fold && n.kind === 4) {
      const key = `${numbers[i]} ${sub[i]}`;
      const pile = piles.get(key);
      if (pile) return void (pile.push(i), (place[i] = place[pile[0]]));
      piles.set(key, [i]);
    }
    place[i] = notes.push([n.id, n.kind, sub[i], topic[i], numbers[i] - start, n.open ? 1 : 0, clean(n.title)]) - 1;
  });
  // Several chats in one dot cannot be opened: 0 is no note.
  for (const pile of piles.values())
    if (pile.length > 1) {
      const one = notes[place[pile[0]]];
      notes[place[pile[0]]] = [0, 4, one[2], one[3], one[4], pile.every((i) => all[i].open) ? 1 : 0, `${pile.length} chats on ${longDay(numbers[pile[0]])}`];
    }
  const seen = new Set<string>();
  const links: number[] = [];
  for (const [a, b] of ties) {
    const [x, y] = [place[a], place[b]].sort((p, q) => p - q);
    if (x === y || seen.has(`${x} ${y}`) || links.length >= 40_000) continue;
    seen.add(`${x} ${y}`);
    links.push(x, y);
  }
  return { subjects, notes, links, places: new Map(all.map((n, i) => [n.id, place[i]])), first: new Date(start * 86_400_000).toISOString().slice(0, 10), days };
}
