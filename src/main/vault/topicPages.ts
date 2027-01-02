import { cleanName, kit, longDay, type WebLink } from './notes.mjs';

/**
 * Changes inside pages of the topic layout: a subtopic, a topic's first page, a project, a month of the diary and
 * “Start here”. Every function takes the words that stand on the page and gives them back with the new ones added, so
 * what the import of old chats or the user wrote there is never made again from Milo's own data. Nothing here reads files.
 */
type Piece = { t: string; gap: string };
const nothing = () => {};
const FENCE = /^\s*(`{3,}|~{3,})/;

/** The page in pieces: headings, paragraphs, boxes, tables and whole blocks of code. Put together they are the same text. */
export function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  let now: string[] = [];
  let fence = '';
  let empty = 0;
  const end = () => {
    if (now.length) out.push({ t: now.join('\n'), gap: '' });
    now = [];
  };
  for (const line of text.split('\n')) {
    const mark = line.match(FENCE)?.[1];
    if (fence) {
      now.push(line);
      if (mark && mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) fence = '';
      continue;
    }
    if (!line.trim()) {
      end();
      empty++;
      continue;
    }
    const title = /^#{1,6} \S/.test(line);
    if (title) end();
    if (!now.length && out.length) out.at(-1)!.gap = '\n'.repeat(empty + 1);
    empty = 0;
    now.push(line);
    if (title) end();
    else if (mark) fence = mark;
  }
  end();
  return out;
}
export const together = (all: Piece[]) => all.map((p, i) => p.t + (i < all.length - 1 ? p.gap || '\n\n' : '')).join('');

const heading = (p?: Piece) => {
  const m = p?.t.match(/^(#{1,6}) (.+?)\s*$/);
  return m && !p!.t.includes('\n') ? { level: m[1].length, name: m[2] } : null;
};
export const same = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const put = (all: Piece[], at: number, texts: string[]) => {
  const fresh = texts.filter(Boolean).flatMap(pieces).map((p) => ({ t: p.t, gap: p.gap.length < 2 ? '\n\n' : p.gap }));
  if (!fresh.length) return;
  if (at > 0 && all[at - 1].gap.length < 2) all[at - 1].gap = '\n\n';
  all.splice(at, 0, ...fresh);
};
const isBox = (p: Piece | undefined, title: string) => Boolean(p?.t.match(/^> \[![a-z]+\][-+]? (.*)/)?.[1].trim() === title);
/** From a heading to the next one of the same or a higher level. */
function section(all: Piece[], level: number, name: string, from = 0, to = all.length): [number, number] | null {
  const at = all.findIndex((p, i) => i >= from && i < to && heading(p)?.level === level && same(heading(p)!.name) === same(name));
  if (at < 0) return null;
  const next = all.findIndex((p, i) => i > at && i < to && (heading(p)?.level ?? 9) <= level);
  return [at, next < 0 ? to : next];
}
/** Open points and links stand once at the end of a page, below its last section. */
function tail(all: Piece[], from = 0, to = all.length) {
  let at = to;
  while (at > from && (isBox(all[at - 1], 'Still open') || isBox(all[at - 1], 'Links'))) at--;
  return at;
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dated = (s: string) => {
  const m = s.match(/(\d{1,2}) ([A-Z][a-z]+) (\d{4})/);
  const month = m ? MONTHS.indexOf(m[2]) + 1 : 0;
  return m && month ? `${m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
};
export const headingsOf = (part: string) => pieces(part).flatMap((p) => heading(p)?.name || []);
/** A heading that is not on the page yet. Links go by heading, so none stands there twice. */
export function freeHeading(name: string, taken: Iterable<string>) {
  const all = new Set([...taken].map((t) => t.toLowerCase()));
  const first = cleanName(name) || 'More';
  let out = first;
  for (let n = 2; all.has(out.toLowerCase()); n++) out = `${first} ${n}`;
  return out;
}

// ---------- boxes ----------

/** Open points join the box that is there. A point that stands there stays as it is, also when it was ticked. */
function addOpen(all: Piece[], title: string, items: string[], at: number, from = 0, to = all.length) {
  const there = all.findIndex((p, i) => i >= from && i < to && isBox(p, title));
  const had = new Set(there < 0 ? [] : all[there].t.split('\n').map((l) => same(l.replace(/^>\s*- \[.\]/, ''))));
  const fresh = items.filter((t) => same(t) && !had.has(same(t)) && had.add(same(t)));
  if (!fresh.length) return;
  if (there < 0) put(all, at, [kit.open(title, fresh)]);
  else all[there].t += `\n${fresh.map((t) => `> - [ ] ${kit.line(t)}`).join('\n')}`;
}
const GROUPS = ['Pull requests and issues', 'Repos', 'Docs and tools', 'My pages'];
/** Web addresses and pages join the box “Links”, each in its group and once. A pull request that is there gets its newest state. */
function addLinks(all: Piece[], links: WebLink[], pages: string[], at: number, from = 0, to = all.length) {
  const fresh = kit.linkBox({ links }, pages, nothing);
  if (!fresh) return;
  const there = all.findIndex((p, i) => i >= from && i < to && isBox(p, 'Links'));
  if (there < 0) return put(all, at, [fresh]);
  const groups = (box: string) => {
    const out: { name: string; lines: string[] }[] = [];
    for (const line of box.split('\n').slice(1)) {
      const name = line.match(/^> \*\*(.+)\*\*$/)?.[1];
      if (name || !out.length) out.push({ name: name || '', lines: [] });
      if (!name && line !== '>') out.at(-1)!.lines.push(line);
    }
    return out;
  };
  const goal = (line: string) => line.match(/\]\((https:[^)]+)\)/)?.[1] || line.match(/\[\[([^\]|]+)/)?.[1] || line;
  const now = groups(all[there].t);
  let changed = false;
  for (const g of groups(fresh)) for (const line of g.lines) {
    const old = now.find((x) => x.lines.some((l) => goal(l) === goal(line)));
    if (old) {
      const i = old.lines.findIndex((l) => goal(l) === goal(line));
      const state = line.match(/\), (open|merged|closed)$/)?.[0];
      const next = state ? old.lines[i].replace(/\)(?:, (?:open|merged|closed))?$/, state) : old.lines[i];
      changed ||= next !== old.lines[i];
      old.lines[i] = next;
      continue;
    }
    changed = true;
    let home = now.find((x) => x.name === g.name);
    if (!home) {
      home = { name: g.name, lines: [] };
      const after = now.findIndex((x) => GROUPS.indexOf(x.name) > GROUPS.indexOf(g.name));
      now.splice(after < 0 ? now.length : after, 0, home);
    }
    home.lines.push(line);
  }
  if (changed) all[there].t = [all[there].t.split('\n')[0], now.map((g) => [...(g.name ? [`> **${g.name}**`] : []), ...g.lines].join('\n')).join('\n>\n')].join('\n');
}
const MOST_POINTS = 5;
/** Short points at the top, while there is room for them. */
function addPoints(all: Piece[], points: string[], at: number, from = 0, to = all.length, most = MOST_POINTS) {
  const there = all.findIndex((p, i) => i >= from && i < to && isBox(p, 'In short'));
  if (there < 0) return void (points.length && put(all, at, [kit.short(points.slice(0, 6), nothing)]));
  const lines = all[there].t.split('\n');
  const had = new Set(lines.map((l) => same(l.replace(/^>\s*-/, ''))));
  for (const p of points) if (lines.filter((l) => /^> - /.test(l)).length < most && !had.has(same(p))) lines.push(`> - ${kit.line(p)}`);
  all[there].t = lines.join('\n');
}

// ---------- a subtopic ----------

export type Passage = { heading: string; date: string; /** Link to the day, or its name. */ day: string; text: string; open: string[]; links: WebLink[]; points: string[] };
const passagesIn = (all: Piece[]) => all.flatMap((p, i) => {
  const h = heading(p);
  const next = all[i + 1]?.t;
  const date = h?.level === 2 && next && /^\*[^*\n]+\*$/.test(next) ? dated(next.replace(/\[\[[^\]|]*\|/, '')) : '';
  return date ? [{ at: i, name: h!.name, date }] : [];
});
export const passagesOf = (part: string) => passagesIn(pieces(part)).map(({ name, date }) => ({ name, date }));

const body = (p: Passage, name: string, taken: string[]) => {
  const own = [...taken, name];
  // A small heading never takes the name of a passage, or a link would lead to the wrong one.
  const words = pieces(p.text).map((x) => {
    const h = heading(x);
    if (!h) return x;
    const free = freeHeading(h.name, own);
    own.push(free);
    return { ...x, t: `${'#'.repeat(h.level)} ${free}` };
  });
  return `## ${name}\n\n*${p.day}*\n\n${together(words)}`;
};
/** Passages stand oldest first; on the same day a new one comes after those that are there. */
export function addPassage(part: string, p: Passage): { part: string; name: string; text: string } {
  const all = pieces(part);
  const taken = headingsOf(part);
  const name = freeHeading(p.heading, taken);
  const text = body(p, name, taken);
  const there = passagesIn(all);
  const before = there.findLastIndex((x) => x.date <= p.date);
  const end = tail(all);
  const at = before >= 0 ? section(all, 2, there[before].name, there[before].at, end)?.[1] ?? end : there[0]?.at ?? end;
  put(all, at, [text]);
  addOpen(all, 'Still open', p.open, all.length && isBox(all.at(-1), 'Links') ? all.length - 1 : all.length);
  addLinks(all, p.links, [], all.length);
  return { part: together(all), name, text };
}
/** The same passage with new words, under its heading. Null when somebody changed it or it is gone. */
export function renewPassage(part: string, name: string, was: string, p: Passage): { part: string; name: string; text: string } | null {
  const all = pieces(part);
  const found = section(all, 2, name, 0, tail(all));
  if (!found || together(all.slice(...found)) !== together(pieces(was))) return null;
  const others = [...all.slice(0, found[0]), ...all.slice(found[1])].flatMap((x) => heading(x)?.name || []);
  const text = body(p, name, others);
  all.splice(found[0], found[1] - found[0]);
  put(all, found[0], [text]);
  addOpen(all, 'Still open', p.open, isBox(all.at(-1), 'Links') ? all.length - 1 : all.length);
  addLinks(all, p.links, [], all.length);
  return { part: together(all), name, text };
}
export const newSubtopic = (hub: string, points: string[]) => `${hub}\n\n${kit.short(points.slice(0, MOST_POINTS), nothing)}`;
export const addTopicPoints = (part: string, points: string[]) => {
  const all = pieces(part);
  addPoints(all, points, Math.min(1, all.length), 0, all.findIndex((p) => heading(p)) < 0 ? all.length : all.findIndex((p) => heading(p)));
  return together(all);
};

const LEARNED = 'What I learned';
export const subjectsOf = (part: string) => {
  const all = pieces(part);
  const box = section(all, 2, LEARNED);
  return box ? all.slice(box[0], box[1]).flatMap((p) => (heading(p)?.level === 3 ? heading(p)!.name : [])) : [];
};
const COUNT = /^\d+ passages?: /;
export const hasSubject = (part: string, name: string) => {
  const all = pieces(part);
  const box = section(all, 2, LEARNED);
  const found = box && section(all, 3, name, box[0] + 1, box[1]);
  return found ? heading(all[found[0]])!.name : null;
};
/** A subject that came up. `text`: Milo's words about it; `was`: what Milo wrote there last. Words that are not Milo's stay, and only the day is added. */
export function addSubject(part: string, name: string, text: string | null, was: string | null, day: string): { part: string; name: string; text: string | null } {
  const all = pieces(part);
  if (!section(all, 2, LEARNED)) {
    if (!text) return { part, name, text: null };
    put(all, passagesIn(all)[0]?.at ?? tail(all), [`## ${LEARNED}`]);
  }
  const box = section(all, 2, LEARNED)!;
  const end = Math.min(box[1], Math.max(tail(all), box[0] + 1));
  const found = section(all, 3, name, box[0] + 1, end);
  if (!found) {
    if (!text) return { part, name, text: null };
    const taken = all.flatMap((p) => heading(p)?.name || []);
    const own = freeHeading(name, taken);
    const words = `### ${own}\n\n${text}`;
    put(all, end, [words, `1 passage: ${day}`]);
    return { part: together(all), name: own, text: words };
  }
  const own = heading(all[found[0]])!.name;
  const at = all.findIndex((p, i) => i > found[0] && i < found[1] && COUNT.test(p.t));
  const stop = at < 0 ? found[1] : at;
  if (at < 0) put(all, stop, [`1 passage: ${day}`]);
  else if (!all[at].t.includes(day.replace(/\|.*/, '|'))) {
    const days = [...all[at].t.replace(COUNT, '').split(' · '), day];
    const count = Number(all[at].t.match(/^\d+/)![0]) + 1;
    all[at].t = `${count} passages: ${days.join(' · ')}`;
  }
  let now: string | null = null;
  if (text && was && together(all.slice(found[0], stop)) === together(pieces(was))) {
    now = `### ${own}\n\n${text}`;
    all.splice(found[0], stop - found[0]);
    put(all, found[0], [now]);
  }
  return { part: together(all), name: own, text: now };
}

// ---------- a month of the diary ----------

export type DayPassage = { /** Where the whole passage stands. */ id: string; heading: string; /** Words with their links, and “More:” below. */ text: string };
/** What Milo wrote last for a day, so that it can tell its own words from others. */
export type DayText = { passages: DayPassage[]; points: string[]; open: string[]; mine: string[]; /** What could not be told yet. */ waits: string };
export const newMonth = (title: string) => `# ${title}`;
export const daysOf = (part: string) => pieces(part).flatMap((p) => (heading(p)?.level === 2 ? dated(heading(p)!.name) || [] : []));
const BY = 'Projects and subjects: ';
export function setDay(part: string, date: string, day: DayText, was: DayText | null): string {
  const all = pieces(part);
  const name = longDay(date);
  if (!section(all, 2, name)) {
    const at = all.findIndex((p) => heading(p)?.level === 2 && dated(heading(p)!.name) > date);
    put(all, at < 0 ? all.length : at, [`## ${name}`]);
  }
  const box = () => section(all, 2, name)!;
  const [from] = box();
  // Points that Milo itself wrote and that are no longer true go.
  const points = all.findIndex((p, i) => i > from && i < box()[1] && isBox(p, 'In short'));
  if (points >= 0 && was) {
    const gone = new Set(was.points.filter((p) => !day.points.includes(p)).map((p) => `> - ${kit.line(p)}`));
    if (gone.size) all[points].t = all[points].t.split('\n').filter((l) => !gone.has(l)).join('\n');
  }
  addPoints(all, day.points, from + 1, from, box()[1], 10);
  const end = () => {
    const [a, b] = box();
    const at = all.findIndex((p, i) => i > a && i < b && (isBox(p, 'Still open') || isBox(p, 'Not written yet') || isBox(p, 'Only in the chat') || p.t.startsWith(BY)));
    return at < 0 ? b : at;
  };
  for (const p of day.passages) {
    const old = was?.passages.find((q) => q.id === p.id);
    const words = `### ${p.heading}\n\n${p.text}`;
    const found = old && section(all, 3, old.heading, from + 1, end());
    if (found && together(all.slice(...found)) === together(pieces(`### ${old.heading}\n\n${old.text}`))) {
      all.splice(found[0], found[1] - found[0]);
      put(all, found[0], [words]);
    } else if (!old || !found) put(all, end(), [words]);
  }
  if (was?.waits && was.waits !== day.waits) {
    const [a, b] = box();
    const at = all.findIndex((p, i) => i > a && i < b && p.t === was.waits);
    if (at >= 0) all.splice(at, 1);
  }
  const line = () => {
    const [a, b] = box();
    const at = all.findIndex((p, i) => i > a && i < b && p.t.startsWith(BY));
    return at < 0 ? b : at;
  };
  if (day.waits && !all.some((p, i) => i > box()[0] && i < box()[1] && p.t === day.waits)) put(all, line(), [day.waits]);
  addOpen(all, 'Still open', day.open, line(), box()[0], box()[1]);
  if (day.mine.length) {
    const at = line();
    if (at < box()[1]) {
      const had = all[at].t.slice(BY.length).split(' · ');
      const goals = new Set(had.map((l) => l.replace(/\|.*/, '')));
      all[at].t = BY + [...had, ...day.mine.filter((l) => !goals.has(l.replace(/\|.*/, '')))].join(' · ');
    } else put(all, at, [BY + day.mine.join(' · ')]);
  }
  return together(all);
}
/** The links to the months before and after, above the title. */
export function setMonthLinks(part: string, before: string | null, after: string | null): string {
  const all = pieces(part);
  const text = [before && `← ${before}`, after && `${after} →`].filter(Boolean).join(' · ');
  const there = all[0] && !heading(all[0]) && /^(?:← )?\[\[.*\]\](?: →)?$/.test(all[0].t);
  if (there && text) all[0].t = text;
  else if (!there && text) put(all, 0, [text]);
  return together(all);
}

// ---------- a project, on its own page or as a small one on a topic's page ----------

export type ProjectDay = { date: string; text: string; more: string[]; whole: string };
export type ProjectText = { state: string; points: string[]; topics: string[]; todo: string[]; /** Drawn already, or empty. */ chart: string; day: ProjectDay; links: WebLink[]; pages: string[] };
export type ProjectWas = { short: string; todo: string[]; chart: string; days: Record<string, string> };
export const deeper = (text: string, by: number) => together(pieces(text).map((p) => {
  const h = heading(p);
  return h && by ? { ...p, t: `${'#'.repeat(Math.min(6, h.level + by))} ${h.name}` } : p;
}));
const TOPICS = 'Main topics: ';
const DAYLINK = 'The whole day: ';
/**
 * Adds one day to a project and says how it stands now. What the import wrote about its state is not thrown away: it
 * moves into the last day that was there. Gives back what Milo wrote, for the next time.
 */
export function setProject(part: string, name: string | null, p: ProjectText, was: ProjectWas | null): { part: string; was: ProjectWas } {
  const all = pieces(part);
  const level = name ? 4 : 2;
  const range = (): [number, number] => (name ? section(all, 3, name) || [all.length, all.length] : [-1, all.length]);
  const firstDay = () => {
    const [a, b] = range();
    const at = all.findIndex((x, i) => i > a && i < b && heading(x)?.level === level);
    return at < 0 ? Math.max(a + 1, tail(all, a + 1, b)) : at;
  };
  const find = (test: (x: Piece) => boolean, to = range()[1]) => all.findIndex((x, i) => i > range()[0] && i < to && test(x));
  const text = kit.short(p.points.slice(0, 6), nothing, p.state);
  const short = find((x) => isBox(x, 'In short'), firstDay());
  if (short < 0) put(all, range()[0] + 1, [text]);
  else {
    const old = all[short].t;
    all[short].t = text;
    if (old !== was?.short && old !== text) {
      // Somebody else's words about the state then: they stay, below the last day that was told.
      const [a, b] = range();
      const last = all.findLastIndex((x, i) => i > a && i < b && heading(x)?.level === level);
      const words = `How it stood then:\n\n${old.split('\n').slice(1).map((l) => l.replace(/^> ?/, '')).join('\n')}`;
      const stop = last < 0 ? firstDay() : section(all, level, heading(all[last])!.name, last, b)![1];
      const link = all.findIndex((x, i) => i > last && i < stop && (x.t.startsWith('More: ') || x.t.startsWith(DAYLINK)));
      put(all, last < 0 ? stop : link < 0 ? Math.min(stop, tail(all, last + 1, stop)) : link, [words]);
    }
  }
  const topics = find((x) => x.t.startsWith(TOPICS), firstDay());
  const line = TOPICS + p.topics.join(' · ');
  if (p.topics.length) {
    if (topics < 0) put(all, find((x) => isBox(x, 'In short')) + 1, [line]);
    else {
      const had = all[topics].t.slice(TOPICS.length).split(' · ');
      all[topics].t = TOPICS + [...had, ...p.topics.filter((t) => !had.some((h) => h.replace(/\|.*/, '') === t.replace(/\|.*/, '')))].slice(0, Math.max(3, had.length)).join(' · ');
    }
  }
  // Open points of Milo's own that are done by now go, unless the user ticked them.
  const todo = find((x) => isBox(x, 'Still to do'), firstDay());
  if (todo >= 0 && was) {
    const gone = new Set(was.todo.filter((t) => !p.todo.some((n) => same(n) === same(t))).map((t) => `> - [ ] ${kit.line(t)}`));
    const left = all[todo].t.split('\n').filter((l) => !gone.has(l));
    if (left.length > 1) all[todo].t = left.join('\n');
    else all.splice(todo, 1);
  }
  const under = () => Math.max(find((x) => x.t.startsWith(TOPICS), firstDay()), find((x) => isBox(x, 'In short'), firstDay())) + 1;
  addOpen(all, 'Still to do', p.todo, under(), Math.max(0, range()[0]), firstDay());
  let chart = was?.chart || '';
  if (p.chart) {
    const now = together(all.slice(Math.max(0, range()[0] + 1), firstDay()));
    const old = chart ? pieces(chart).map((x) => x.t) : [];
    const at = old.length ? find((x) => x.t === old[0], firstDay()) : -1;
    if (at >= 0 && old.every((t, i) => all[at + i]?.t === t)) {
      all.splice(at, old.length);
      put(all, at, [p.chart]);
      chart = p.chart;
    } else if (!now.includes('```mermaid')) {
      put(all, firstDay(), [p.chart]);
      chart = p.chart;
    }
  }
  const title = longDay(p.day.date);
  const words = `${'#'.repeat(level)} ${title}\n\n${[deeper(p.day.text, name ? 2 : 0), p.day.more.length && `More: ${p.day.more.join(' · ')}`, DAYLINK + p.day.whole].filter(Boolean).join('\n\n')}`;
  const there = section(all, level, title, range()[0] + 1, range()[1]);
  const days = { ...was?.days };
  if (!there) {
    const [a, b] = range();
    const at = all.findIndex((x, i) => i > a && i < b && heading(x)?.level === level && dated(heading(x)!.name) > p.day.date);
    put(all, at < 0 ? tail(all, a + 1, b) : at, [words]);
    days[p.day.date] = words;
  } else {
    const stop = Math.max(there[0] + 1, tail(all, there[0] + 1, there[1]));
    const old = days[p.day.date];
    if (old && together(all.slice(there[0], stop)) === together(pieces(old))) {
      all.splice(there[0], stop - there[0]);
      put(all, there[0], [words]);
      days[p.day.date] = words;
    } else if (!together(all.slice(there[0], stop)).includes(together(pieces(deeper(p.day.text, name ? 2 : 0))))) {
      const link = all.findIndex((x, i) => i > there[0] && i < stop && (x.t.startsWith('More: ') || x.t.startsWith(DAYLINK)));
      put(all, link < 0 ? stop : link, [deeper(p.day.text, name ? 2 : 0)]);
    }
  }
  const [a, b] = range();
  addLinks(all, p.links, p.pages, b, Math.max(0, a), b);
  return { part: together(all), was: { short: text, todo: p.todo, chart, days } };
}
/** How a project stood, for a model that writes the next day: from the page itself. */
export function projectNow(part: string, name: string | null): { state: string; todo: string[]; /** Passages that its days lead to. */ passages: number } | null {
  const all = pieces(part);
  const range = name ? section(all, 3, name) : ([-1, all.length] as [number, number]);
  if (!range) return null;
  const own = all.slice(range[0] + 1, range[1]);
  const plain = (s: string) => s.replace(/\s*\(\[\[[^\]]*\]\]\)/g, '').replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1');
  const short = own.find((x) => isBox(x, 'In short'));
  const todo = own.find((x) => isBox(x, 'Still to do'));
  return {
    state: plain(short ? short.t.split('\n').slice(1).map((l) => l.replace(/^> ?/, '')).join('\n').trim() : ''),
    todo: todo ? todo.t.split('\n').flatMap((l) => l.match(/^> - \[ \] (.*)$/)?.[1] || []).map(plain) : [],
    passages: own.filter((x) => x.t.startsWith('More: ')).reduce((n, x) => n + (x.t.match(/\[\[/g)?.length || 0), 0),
  };
}

// ---------- a topic's first page ----------

export type Span = { count: number; from: string; to: string };
const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;
const full = (d: string) => kit.day(d, { day: 'numeric', month: 'short', year: 'numeric' });
const span = (s: Span) => (s.from === s.to ? full(s.from) : `${full(s.from)} to ${full(s.to)}`);
export const newHub = (start: string, points: string[]) => `${start}\n\n${kit.short(['0 entries in 0 pages, now.', ...points.slice(0, 2)], nothing)}\n\n## Subtopics`;
const SUMMARY = /^> - \d+ entr(?:y|ies) in \d+ pages?, .*\.$/m;
/** A line of a list under a heading: renewed when it leads to the same page, added when it is new. */
function setLine(all: Piece[], level: number, title: string, line: string, before: string[]) {
  let box = section(all, level, title);
  if (!box) {
    const next = before.flatMap((n) => section(all, level, n)?.[0] ?? []);
    put(all, next.length ? Math.min(...next) : all.length, [`${'#'.repeat(level)} ${title}`]);
    box = section(all, level, title)!;
  }
  const goal = line.match(/\[\[([^\]|]+)/)?.[1];
  for (let i = box[0] + 1; i < box[1]; i++) {
    const lines = all[i].t.split('\n');
    const at = lines.findIndex((l) => l.startsWith('- ') && l.match(/\[\[([^\]|]+)/)?.[1] === goal);
    if (at < 0) continue;
    lines[at] = line;
    all[i].t = lines.join('\n');
    return;
  }
  const list = all.findLastIndex((p, i) => i > box![0] && i < box![1] && p.t.startsWith('- '));
  if (list >= 0) all[list].t += `\n${line}`;
  else put(all, box[0] + 1, [line]);
}
export function setHub(part: string, pages: { link: string; span: Span }[], projects: string[]): string {
  const all = pieces(part);
  const live = pages.filter((p) => p.span.count);
  for (const p of live) setLine(all, 2, 'Subtopics', `- ${p.link}: ${entries(p.span.count)}, ${span(p.span)}`, ['Projects', 'Smaller projects']);
  for (const p of projects) setLine(all, 2, 'Projects', `- ${p}`, ['Smaller projects']);
  const sum = { count: live.reduce((n, p) => n + p.span.count, 0), from: live.map((p) => p.span.from).sort()[0], to: live.map((p) => p.span.to).sort().at(-1)! };
  const text = live.length ? `> - ${entries(sum.count)} in ${live.length} ${live.length === 1 ? 'page' : 'pages'}, ${span(sum)}.` : '';
  const short = all.find((p) => isBox(p, 'In short'));
  if (short && text) short.t = SUMMARY.test(short.t) ? short.t.replace(SUMMARY, () => text) : short.t;
  return together(all);
}
const SMALL = 'Smaller projects';
export const smallProject = (part: string, name: string) => {
  const all = pieces(part);
  const box = section(all, 2, SMALL);
  const found = box && section(all, 3, name, box[0] + 1, box[1]);
  return found ? heading(all[found[0]])!.name : null;
};
export function addSmallProject(part: string, name: string): { part: string; name: string } {
  const all = pieces(part);
  const own = freeHeading(name, all.flatMap((p) => heading(p)?.name || []));
  if (!section(all, 2, SMALL)) put(all, all.length, [`## ${SMALL}`]);
  put(all, section(all, 2, SMALL)![1], [`### ${own}`]);
  return { part: together(all), name: own };
}
/** A small project that grew gets a page of its own. Its heading stays with a link, so no old link breaks. */
export function takeProject(part: string, name: string, page: string): { part: string; text: string } | null {
  const all = pieces(part);
  const found = section(all, 3, name);
  if (!found) return null;
  const text = together(all.slice(found[0] + 1, found[1]).map((p) => {
    const h = heading(p);
    return h ? { ...p, t: `${'#'.repeat(Math.max(2, h.level - 2))} ${h.name}` } : p;
  }));
  all.splice(found[0] + 1, found[1] - found[0] - 1);
  put(all, found[0] + 1, [`It has its own page now: ${page}`]);
  return { part: together(all), text };
}

// ---------- the first page ----------

export type StartNumbers = { topics: number; days: number; projects: number };
export const newStart = () => `${kit.short(['0 topics', '0 days'], nothing)}\n\n## Topics\n\n## Diary`;
export function setStart(part: string, n: StartNumbers, topic: { link: string; subtopics: string[] }[], months: { year: string; link: string; month: string }[], projects: { link: string; count: number; last: string }[]): string {
  const all = pieces(part);
  const days = `${n.days} ${n.days === 1 ? 'day' : 'days'}`;
  const counts: [RegExp, string][] = [
    [/^(?:\d+ topics|My notes are sorted into \d+ topics?\..*)$/, `My notes are sorted into ${n.topics} ${n.topics === 1 ? 'topic' : 'topics'}. Every passage stands there in full.`],
    [/^(?:\d+ days|My short diary has \d+ days?, .*)$/, `My short diary has ${days}, one page for each month.`],
    [/^\d+ larger projects? ha(?:s|ve) .*$/, n.projects === 1 ? '1 larger project has its own page.' : `${n.projects} larger projects have their own page.`],
  ];
  const short = all.find((p) => isBox(p, 'In short'));
  if (short) {
    const lines = short.t.split('\n');
    for (const [test, text] of counts) {
      const at = lines.findIndex((l) => test.test(l.replace(/^> - /, '')));
      if (at >= 0) lines[at] = `> - ${text}`;
      else if (text.includes('larger') && n.projects) lines.push(`> - ${text}`);
    }
    short.t = lines.join('\n');
  }
  for (const t of topic) setLine(all, 2, 'Topics', `- ${t.link}: ${t.subtopics.join(', ')}`, ['Diary', 'Projects']);
  for (const m of months) {
    if (!section(all, 2, 'Diary')) put(all, section(all, 2, 'Projects')?.[0] ?? all.length, ['## Diary']);
    const box = section(all, 2, 'Diary')!;
    const list = all.findIndex((p, i) => i > box[0] && i < box[1] && p.t.startsWith('- '));
    const lines = list < 0 ? [] : all[list].t.split('\n');
    const at = lines.findIndex((l) => l.startsWith(`- **${m.year}:**`));
    const goal = (l: string) => l.match(/\[\[([^\]|]+)/)?.[1] || '';
    if (at < 0) {
      const next = lines.findIndex((l) => (l.match(/^- \*\*(\d{4}):/)?.[1] || '') < m.year);
      lines.splice(next < 0 ? lines.length : next, 0, `- **${m.year}:** ${m.link}`);
    } else {
      const had = lines[at].replace(/^- \*\*\d{4}:\*\* /, '').split(' · ');
      if (had.some((l) => goal(l) === goal(m.link))) continue;
      const next = had.findIndex((l) => goal(l) > goal(m.link));
      had.splice(next < 0 ? had.length : next, 0, m.link);
      lines[at] = `- **${m.year}:** ${had.join(' · ')}`;
    }
    if (list < 0) put(all, box[0] + 1, [lines.join('\n')]);
    else all[list].t = lines.join('\n');
  }
  for (const p of projects) setLine(all, 2, 'Projects', `- ${p.link}: ${p.count} ${p.count === 1 ? 'passage' : 'passages'}, last on ${full(p.last)}`, []);
  return together(all);
}
/** What a list on “Start here” says about a project now: how many passages it had. */
export const startCount = (part: string, page: string) => Number(pieces(part).flatMap((p) => p.t.split('\n')).find((l) => l.startsWith('- ') && l.includes(`[[${page}|`))?.match(/: (\d+) passages?, last on/)?.[1] || 0);
