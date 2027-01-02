import { VAULT_OWN } from '../../shared/vault';
import { cleanName, kit, longDay, type WebLink } from './notes.mjs';
import * as pages from './topicPages';
import type { VaultWriter } from './vaultWriter';

/** Where a passage belongs. Names, not numbers, because the pages themselves are the list. */
export type Spot = { topic: string; subtopic: string };
/** Where a passage stands now, and the words that Milo wrote there. */
export type Entered = { page: string; name: string; text: string };
export type Topic = { name: string; subtopics: { name: string; pages: string[] }[] };
type ProjectSpot = { page: string; /** Its heading on a topic's page. Null: it has its own page. */ name: string | null };
type ProjectKept = ProjectSpot & { was: pages.ProjectWas };

/** Obsidian gets slow with longer pages, and the import divides at the same size. */
const MOST = 190_000;
/** From so many passages on, a project has its own page. */
const LARGE = 8;
const SHORT = 44;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** “Hull and varnish 2031 Mar” is a part of “Hull and varnish”. */
const PERIOD = / \d{4}(?: to \d{4}| [A-Z][a-z]{2}(?: to [A-Z][a-z]{2})?)?(?: \d{1,2})?$/;
const full = (d: string) => kit.day(d, { day: 'numeric', month: 'short', year: 'numeric' });
const bytes = (s: string) => Buffer.byteLength(s);
const same = pages.same;
/** A page of the same name that is not one of these. Milo leaves it alone, and the passage waits. */
export class Taken extends Error {
  constructor(public page: string) {
    super(`The page “${page}” in your vault is not one that Milo can go on in.`);
  }
}

/**
 * The notes sorted by topic: a page for each subtopic with every passage in full, a first page for each topic, pages
 * for projects, one page for each month with the short diary, and “Start here”. What stands on a page is always read
 * from the page itself. Milo keeps only what it wrote last, so that it can tell its own words from others.
 */
export class Topics {
  private read = new Map<string, { type: string; part: string } | null>();
  constructor(
    private store: { get: <T>(key: string, fallback: T) => T; set: (key: string, value: unknown) => void },
    private writer: VaultWriter,
    private root: string,
    private base: '' | typeof VAULT_OWN,
  ) {}
  private path = (page: string) => (this.base ? `${this.base}/${page}` : page);
  link = (page: string, name: string, spot = '') => kit.link(this.path(page) + (spot ? `#${spot}` : ''), name);
  private key = (kind: string, id: string) => `topics.${kind}/${this.base || 'top'}/${id}`;
  private async page(page: string) {
    if (!this.read.has(page)) this.read.set(page, await this.writer.part(this.root, this.base, `${page}.md`));
    return this.read.get(page)!;
  }
  private async change(page: string, front: Record<string, string>, edit: (part: string | null) => string | null) {
    const done = await this.writer.change(this.root, this.base, `${page}.md`, front, edit);
    this.read.delete(page);
    if (done === 'taken') throw new Taken(page);
  }
  private names = (folder: string) => this.writer.names(this.root, this.base, folder);

  // ---------- what there is ----------

  async all(): Promise<Topic[]> {
    const out: Topic[] = [];
    for (const name of (await this.names('Topics')).folders) {
      const subtopics = new Map<string, string[]>();
      for (const note of (await this.names(`Topics/${name}`)).notes) {
        if (note === name || (await this.page(`Topics/${name}/${note}`))?.type !== 'topic') continue;
        const short = note.replace(PERIOD, '') || note;
        subtopics.set(short, [...(subtopics.get(short) || []), `Topics/${name}/${note}`]);
      }
      if (subtopics.size) out.push({ name, subtopics: [...subtopics].map(([n, p]) => ({ name: n, pages: p })) });
    }
    return out;
  }
  private async subtopicPages(topic: string) {
    return (await this.all()).find((t) => t.name === topic)?.subtopics.flatMap((s) => s.pages) || [];
  }
  private async span(page: string): Promise<pages.Span> {
    const days = pages.passagesOf((await this.page(page))?.part || '').map((p) => p.date).sort();
    return { count: days.length, from: days[0] || '', to: days.at(-1) || '' };
  }
  async subjects() {
    const out: string[] = [];
    for (const t of await this.all()) for (const s of t.subtopics) for (const page of s.pages) out.push(...pages.subjectsOf((await this.page(page))!.part));
    return out;
  }
  /** Where a subject stands under “What I learned”. */
  async subject(name: string): Promise<{ page: string; name: string } | null> {
    for (const t of await this.all()) for (const s of t.subtopics) for (const page of s.pages) {
      const found = pages.hasSubject((await this.page(page))!.part, name);
      if (found) return { page, name: found };
    }
    return null;
  }

  // ---------- the month ----------

  /** The page for a day: the one that has it, or the newest of its month that still has room. */
  async month(date: string): Promise<string> {
    const month = date.slice(0, 7);
    const all = (await this.names('Diary')).notes.filter((n) => n === month || n.startsWith(`${month} part `)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    for (const n of all) if (pages.daysOf((await this.page(`Diary/${n}`))?.part || '').includes(date)) return `Diary/${n}`;
    const last = all.at(-1);
    if (!last) return `Diary/${month}`;
    return bytes((await this.page(`Diary/${last}`))?.part || '') < MOST ? `Diary/${last}` : `Diary/${month} part ${Number(last.match(/part (\d+)$/)?.[1] || 1) + 1}`;
  }
  private monthTitle = (page: string) => {
    const m = page.match(/^Diary\/(\d{4}-\d\d)(?: part (\d+))?$/)!;
    return kit.day(`${m[1]}-01`, { month: 'long', year: 'numeric' }) + (m[2] ? `, part ${m[2]}` : '');
  };
  async day(date: string, text: pages.DayText, was: pages.DayText | null) {
    const page = await this.month(date);
    const fresh = !(await this.page(page));
    const title = this.monthTitle(page);
    await this.change(page, { title, type: 'diary', date: `${date.slice(0, 7)}-01` }, (part) => pages.setDay(part ?? pages.newMonth(title), date, text, was));
    if (!fresh) return;
    const all = (await this.names('Diary')).notes.filter((n) => /^\d{4}-\d\d(?: part \d+)?$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((n) => `Diary/${n}`);
    const at = all.indexOf(page);
    for (const i of [at - 1, at, at + 1]) {
      const own = all[i];
      if (!own || !(await this.page(own))) continue;
      const to = (x?: string) => (x ? this.link(x, this.monthTitle(x)) : null);
      await this.change(own, {}, (part) => part && pages.setMonthLinks(part, to(all[i - 1]), to(all[i + 1])));
    }
  }
  dayLink = async (date: string, name: string) => this.link(await this.month(date), name, longDay(date));

  // ---------- a passage ----------

  /** Writes a passage where it belongs. `old`: where the same conversation's passage stands already. */
  async enter(spot: Spot, p: Omit<pages.Passage, 'day'>, old: Entered | null): Promise<Entered> {
    const passage: pages.Passage = { ...p, day: await this.dayLink(p.date, longDay(p.date)) };
    if (old && (await this.page(old.page))) {
      let done: ReturnType<typeof pages.renewPassage> = null;
      await this.change(old.page, {}, (part) => ((done = part === null ? null : pages.renewPassage(part, old.name, old.text, passage)), done && (done as { part: string }).part));
      if (done) return { page: old.page, name: (done as Entered).name, text: (done as Entered).text };
    }
    const there = await this.all();
    const known = there.find((t) => same(t.name) === same(spot.topic));
    const topic = known?.name || cleanName(spot.topic) || 'Other';
    const sub = known?.subtopics.find((s) => same(s.name) === same(spot.subtopic));
    let page = '';
    for (const x of sub?.pages || []) {
      const [a, b] = [page && (await this.span(page)), await this.span(x)];
      if (!a || (b.from <= p.date && b.to >= a.to)) page = x;
    }
    const size = page ? bytes((await this.page(page))!.part) + bytes(p.text) : 0;
    let name = page.split('/').at(-1)!;
    if (!page || size > MOST) {
      const first = cleanName(spot.subtopic).slice(0, SHORT).trim() || 'In general';
      name = (sub?.name || (same(first) === same(topic) ? `${first} in general` : first)) + (page ? ` ${p.date.slice(0, 4)} ${MON[Number(p.date.slice(5, 7)) - 1]}` : '');
      const usual = name;
      for (let n = 2; page && (await this.page(`Topics/${topic}/${name}`)); n++) name = `${usual} ${n}`;
      page = `Topics/${topic}/${name}`;
    }
    let done: { name: string; text: string } | null = null;
    await this.change(page, { title: name, type: 'topic' }, (part) => {
      const now = pages.addPassage(part === null ? pages.newSubtopic(this.link(`Topics/${topic}/${topic}`, topic), p.points) : pages.addTopicPoints(part, p.points), passage);
      done = now;
      return now.part;
    });
    return { page, name: done!.name, text: done!.text };
  }
  toPassage = (e: Entered) => this.link(e.page, e.page.split('/').slice(1).join(', '), e.name);

  /** A subject on the page of the passage that it came up in, or where it stands already. */
  async learned(name: string, page: string, text: string | null, date: string): Promise<{ page: string; name: string } | null> {
    const there = await this.subject(name);
    const at = there?.page || page;
    const key = this.key('subject', same(name));
    const day = await this.dayLink(date, full(date));
    let done: ReturnType<typeof pages.addSubject> | null = null;
    await this.change(at, {}, (part) => (part === null ? null : (done = pages.addSubject(part, name, text, this.store.get<string | null>(key, null), day)).part));
    const now = done as ReturnType<typeof pages.addSubject> | null;
    if (!now) return null;
    if (now.text) this.store.set(key, now.text);
    return { page: at, name: now.name };
  }
  toSubject = (s: { page: string; name: string }) => this.link(s.page, s.name, s.name);

  // ---------- projects ----------

  private async projectSpot(id: string, name: string): Promise<ProjectSpot | null> {
    const kept = this.store.get<ProjectKept | null>(this.key('project', id), null);
    const there = kept && (await this.page(kept.page));
    if (kept && there && (!kept.name || pages.smallProject(there.part, kept.name))) return { page: kept.page, name: kept.name };
    for (const own of [`Projects/${cleanName(name)}`, `Projects/${cleanName(name)} story`]) if ((await this.page(own))?.type === 'project' && !(await this.isMemory(own))) return { page: own, name: null };
    for (const t of await this.all()) {
      const hub = `Topics/${t.name}/${t.name}`;
      const found = pages.smallProject((await this.page(hub))?.part || '', name);
      if (found) return { page: hub, name: found };
    }
    return null;
  }
  /** In “Milo” the notes for agents stand in the same folder. They are another page. */
  private isMemory = async (page: string) => Boolean(this.base) && this.writer.isOwn(this.root, `${page}.md`);
  async projectNow(id: string, name: string) {
    const at = await this.projectSpot(id, name);
    return at && pages.projectNow((await this.page(at.page))!.part, at.name);
  }
  async project(id: string, name: string, topic: string, text: pages.ProjectText) {
    let at = await this.projectSpot(id, name);
    const key = this.key('project', id);
    const kept = this.store.get<ProjectKept | null>(key, null);
    let was = kept && at && kept.page === at.page ? kept.was : null;
    if (!at) {
      const hub = `Topics/${topic}/${topic}`;
      await this.hub(topic, text.points);
      let own = '';
      await this.change(hub, {}, (part) => { const now = pages.addSmallProject(part!, name); own = now.name; return now.part; });
      at = { page: hub, name: own };
    }
    const spot = at;
    await this.change(spot.page, {}, (part) => { const now = pages.setProject(part!, spot.name, text, was); was = now.was; return now.part; });
    this.store.set(key, { ...spot, was: was! } satisfies ProjectKept);
    if (!spot.name || (pages.projectNow((await this.page(spot.page))!.part, spot.name)?.passages || 0) < LARGE) return;
    // It grew: its own page first, then the line on the topic's page, so that nothing is lost in between.
    const own = `Projects/${cleanName(name)}${(await this.isMemory(`Projects/${cleanName(name)}`)) ? ' story' : ''}`;
    const taken = pages.takeProject((await this.page(spot.page))!.part, spot.name, this.link(own, cleanName(name)));
    if (!taken) return;
    await this.change(own, { title: cleanName(name), type: 'project' }, () => taken.text);
    await this.change(spot.page, {}, (part) => pages.takeProject(part!, spot.name!, this.link(own, cleanName(name)))?.part ?? null);
    this.store.set(key, { page: own, name: null, was: { ...was!, days: Object.fromEntries(Object.entries(was!.days).map(([d, t]) => [d, pages.deeper(t, -2)])) } } satisfies ProjectKept);
  }
  async toProject(id: string, name: string): Promise<string | null> {
    const at = await this.projectSpot(id, name);
    return at && this.link(at.page, cleanName(name), at.name || '');
  }

  // ---------- the first pages ----------

  async hub(topic: string, points: string[] = []) {
    const rows: { link: string; span: pages.Span }[] = [];
    for (const p of await this.subtopicPages(topic)) rows.push({ link: this.link(p, p.split('/').at(-1)!), span: await this.span(p) });
    const own: string[] = [];
    for (const { link } of await this.large()) if ((await this.topicOf(link.page)) === topic) own.push(this.link(link.page, link.name));
    await this.change(`Topics/${topic}/${topic}`, { title: topic, type: 'topic-hub' }, (part) => pages.setHub(part ?? pages.newHub(this.link('Start here', 'Start here'), points), rows, own));
  }
  private async large() {
    const out: { link: { page: string; name: string } }[] = [];
    for (const n of (await this.names('Projects')).notes) if ((await this.page(`Projects/${n}`))?.type === 'project' && !(await this.isMemory(`Projects/${n}`))) out.push({ link: { page: `Projects/${n}`, name: n.replace(/ story$/, this.base ? '' : '$&') } });
    return out;
  }
  /** The topic that a project's page names first. */
  private topicOf = async (page: string) => (await this.page(page))!.part.match(/^Main topics: \[\[(?:Milo\/)?Topics\/([^/\]]+)\//m)?.[1] || '';
  async start(projects: { id: string; name: string; /** New passages since the last time. */ more: number; date: string }[]) {
    const topics = await this.all();
    const months = (await this.names('Diary')).notes.filter((n) => /^\d{4}-\d\d(?: part \d+)?$/.test(n));
    let days = 0;
    for (const m of months) days += pages.daysOf((await this.page(`Diary/${m}`))?.part || '').length;
    const before = (await this.page('Start here'))?.part || '';
    const rows: { link: string; count: number; last: string }[] = [];
    for (const p of projects) {
      const at = await this.projectSpot(p.id, p.name);
      if (!at || at.name) continue;
      const had = pages.startCount(before, this.path(at.page));
      rows.push({ link: this.link(at.page, cleanName(p.name)), count: had ? had + p.more : pages.projectNow((await this.page(at.page))!.part, null)!.passages, last: p.date });
    }
    const large = (await this.large()).length;
    await this.change('Start here', { title: 'Start here', type: 'start' }, (part) => pages.setStart(part ?? pages.newStart(), { topics: topics.length, days, projects: large },
      topics.map((t) => ({ link: this.link(`Topics/${t.name}/${t.name}`, t.name), subtopics: t.subtopics.map((s) => s.name) })),
      months.map((m) => ({ year: m.slice(0, 4), link: this.link(`Diary/${m}`, this.monthTitle(`Diary/${m}`).replace(` ${m.slice(0, 4)}`, '')), month: m })), rows));
  }
}
export type { WebLink };
