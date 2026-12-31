import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import type { ZodType } from 'zod';
import type { AutoOptions } from '../../shared/auto';
import { VAULT_OWN, type DiaryDay, type DiaryView, type DiaryWriter } from '../../shared/vault';
import type { AutoService } from '../autoService';
import { Wait } from '../autoService';
import { conversation, messageMark, type ChatPage, type VaultWriter } from './vaultWriter';
import { dayRequest, daySchema, joined, learnedRequest, learnedSchema, named, partsOf, projectRequest, projectSchema, wordsOf, type DayAnswer, type DiaryMessage, type DiaryPart } from './diaryAsk';
import { checkFacts, cleanName, longDay, renderDay, renderLearned, renderProject, type Context, type LearnedJson, type ProjectJson, type Source } from './notes.mjs';

type Settings = { on: boolean; time: string; writer: DiaryWriter; /** The first day that is written, in local time. */ since: string };
type Spoken = DiaryMessage & { chatId: string };
type Piece = { answer: DayAnswer; project: { id: string; name: string } | null; chatId: string };
type Day = { digest: string; pieces: Record<string, Piece>; /** Learned and project pages that this day already went into. */ done: string[]; /** Tries that gave nothing usable. */ tries: Record<string, number>; waits: { chatId: string; title: string }[]; until: string | null; why: string; finished: boolean; at: string };
type Learned = { name: string; json: LearnedJson; sources: Spoken[] };
type Project = { id: string; name: string; json: ProjectJson; /** Which conversation a message belongs to, for the links. */ chats: Record<string, string> };

/** Less than this was no conversation worth a passage. */
const SMALL = 200;
/** How far back a night looks for days that changed or were missed. */
const BACK = 31;
const TRIES = 3;
/** What a page about a subject is written from, at most. */
const MATERIAL = 12_000;
const TICK_MS = 60_000;
const LATER_MS = 2 * 3_600_000;

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 20);
const two = (n: number) => String(n).padStart(2, '0');
export const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const plus = (day: string, n: number) => { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d + n)); };
const start = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
const first = (e: unknown) => String((e as Error)?.message || e).split('\n')[0].slice(0, 300);
const DAYS = 'diary.days';
const DAY = (d: string) => `diary.day/${d}`;
const SUBJECTS = 'diary.learned';
const SUBJECT = (k: string) => `diary.learned/${k}`;
const PROJECTS = 'diary.projects';
const PROJECT = (id: string) => `diary.project/${id}`;

type Vault = {
  place: () => string | null;
  /** Writes in the folder "Milo", one after another. */
  work: <T>(job: (writer: VaultWriter, root: string) => Promise<T>) => Promise<T>;
  writeNow: () => Promise<void>;
};

/**
 * The diary: every night Milo saves a plain copy of each conversation, which needs no model, and then has free models
 * tell the day. They only fill in parts, and Milo draws the page. What finds no model waits and is written later.
 */
export class Diary {
  private timer: NodeJS.Timeout | null = null;
  private running: { text: string; stop: AbortController; over: Promise<void> } | null = null;
  private closed = false;
  constructor(
    private repo: { setting: <T>(key: string, fallback: T) => T; saveSetting: (key: string, value: unknown) => void; createChat: (title: string) => { id: string }; db: { prepare: (sql: string) => { run: (...v: string[]) => unknown } } },
    private deps: {
      vault: Vault;
      chats: (since: string, until: string) => ChatPage[];
      clean: (text: string) => string;
      label: (runtime: string | null) => string;
      think: AutoService['think'];
      /** An empty folder of Milo's own, where the models work. */
      room: string;
      projects: { set: (chatId: string, project: { kind: 'path'; path: string }) => unknown };
      forget: (chatId: string) => void;
      changed: () => void;
      now?: () => Date;
    },
  ) {}

  private now = () => this.deps.now?.() ?? new Date();
  private saved = () => this.repo.setting<Settings | null>('vault.diary', null);
  private day = (date: string) => this.repo.setting<Day | null>(DAY(date), null);
  private keep(date: string, day: Day) {
    this.repo.saveSetting(DAY(date), { ...day, at: this.now().toISOString() });
    const all = this.repo.setting<string[]>(DAYS, []);
    if (!all.includes(date)) this.repo.saveSetting(DAYS, [...all, date].sort());
  }

  // ---------- settings ----------

  view(): DiaryView {
    const s = this.saved();
    const days = this.repo.setting<string[]>(DAYS, []).slice(-7).reverse().flatMap((date): DiaryDay[] => {
      const d = this.day(date);
      return d ? [{ date, state: d.finished ? 'written' : Object.keys(d.pieces).length ? 'part' : 'waiting', why: d.finished ? '' : d.why, until: d.finished ? null : d.until }] : [];
    });
    return { on: Boolean(s?.on), time: s?.time || '23:30', writer: s?.writer || 'free', running: this.running?.text || null, days };
  }
  set(change: { on?: boolean; time?: string; writer?: DiaryWriter }) {
    if (!this.deps.vault.place()) throw Error('Choose your vault first.');
    const s = this.saved() || { on: false, time: '23:30', writer: 'free' as const, since: '' };
    const next = { ...s, ...change };
    if (change.on && !s.on) next.since = dayOf(this.now());
    this.repo.saveSetting('vault.diary', next);
    if (!next.on) this.running?.stop.abort();
    this.deps.changed();
  }
  /** Another vault, or none: nothing of the old one goes on there. */
  reset() {
    this.running?.stop.abort();
    for (const d of this.repo.setting<string[]>(DAYS, [])) this.repo.saveSetting(DAY(d), null);
    for (const k of this.repo.setting<string[]>(SUBJECTS, [])) this.repo.saveSetting(SUBJECT(k), null);
    for (const id of this.repo.setting<string[]>(PROJECTS, [])) this.repo.saveSetting(PROJECT(id), null);
    for (const k of [DAYS, SUBJECTS, PROJECTS]) this.repo.saveSetting(k, []);
    for (const k of ['vault.diary', 'diary.looked']) this.repo.saveSetting(k, null);
  }
  /** The pages of projects that the diary tells about, for the notes that Milo keeps on them. */
  stories = () => this.repo.setting<string[]>(PROJECTS, []).flatMap((id) => {
    const p = this.repo.setting<Project | null>(PROJECT(id), null);
    return p ? [p] : [];
  });

  // ---------- when ----------

  begin() {
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref?.();
    setTimeout(() => void this.tick(), 20_000).unref?.();
  }
  async close() {
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    this.running?.stop.abort();
    await this.running?.over;
  }
  /** The last time that has come: tonight's, or yesterday's while it is not that late yet. */
  private slot(time: string) {
    const [h, m] = time.split(':').map(Number);
    const now = this.now();
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
    return at <= now ? at : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, h, m);
  }
  /** Milo was off at that time: it is made up for as soon as it runs again. */
  async tick() {
    const s = this.saved();
    if (!s?.on || this.running || this.closed || !this.deps.vault.place()) return;
    const slot = this.slot(s.time);
    const looked = this.repo.setting<string | null>('diary.looked', null);
    const night = dayOf(slot) >= s.since && (!looked || looked < slot.toISOString());
    const now = this.now().toISOString();
    const waiting = this.repo.setting<string[]>(DAYS, []).filter((d) => { const x = this.day(d); return x && !x.finished && x.until && x.until <= now; });
    if (night) await this.go(this.span(s, dayOf(slot)), slot.toISOString());
    else if (waiting.length) await this.go(waiting);
  }
  private span(s: Settings, last: string) {
    const from = [s.since, plus(last, -BACK)].sort().at(-1)!;
    const out: string[] = [];
    for (let d = from; d <= last; d = plus(d, 1)) out.push(d);
    return out;
  }
  /** “Write today now”: what is there until now. The night adds the rest. */
  writeNow() {
    const s = this.saved();
    if (!s?.on) throw Error('Switch the diary on first.');
    if (this.running) throw Error('Milo is writing already.');
    void this.go(this.span(s, dayOf(this.now())));
  }
  private go(dates: string[], looked?: string): Promise<void> {
    const stop = new AbortController();
    const over = (async () => {
      let chat: string | null = null;
      try {
        await this.copies(dates[0]);
        if (looked) this.repo.saveSetting('diary.looked', looked);
        for (const date of dates) {
          if (stop.signal.aborted) return;
          const ask = async <T>(title: string, text: string, schema: ZodType<T>, wrong: (a: T) => string) => {
            chat ??= await this.room();
            return this.deps.think(chat, this.options(), title, text, schema, wrong, stop.signal);
          };
          // While one service rests, another day would only meet the same rest.
          if (!(await this.write(date, ask, stop.signal))) break;
        }
      } catch (e) {
        if (!stop.signal.aborted) console.warn('Milo: the diary was not written:', first(e));
      } finally {
        if (chat) this.deps.forget(chat);
        this.running = null;
        this.deps.changed();
      }
    })();
    this.running = { text: 'Saves a copy of your conversations', stop, over };
    this.deps.changed();
    return over;
  }
  private doing(text: string) {
    if (this.running) this.running.text = text;
    this.deps.changed();
  }
  private options = (): AutoOptions => ({ installs: false, free: true, openCode: true, share: false, reads: this.saved()?.writer === 'here' ? 'here' : 'strict', picker: 'milo', agents: 1 });
  private async room() {
    await mkdir(this.deps.room, { recursive: true });
    const { id } = this.repo.createChat('Diary');
    // It is no conversation of the user's.
    this.repo.db.prepare('DELETE FROM activity WHERE itemId=?').run(id);
    this.repo.saveSetting('auto.all', [...this.repo.setting<string[]>('auto.all', []), id]);
    this.repo.saveSetting(`chat.autoTitle/${id}`, false);
    this.deps.projects.set(id, { kind: 'path', path: this.deps.room });
    return id;
  }

  // ---------- the plain copy ----------

  /** Every conversation with a message since then, word for word. No model takes part, so no limit can stop it. */
  private copies(since: string) {
    return this.deps.vault.work(async (writer, root) => {
      for (const c of this.deps.chats(new Date(start(since).getTime() - 1).toISOString(), this.now().toISOString())) await writer.chat(root, c);
    });
  }

  // ---------- one day ----------

  private said(c: ChatPage, date: string): Spoken[] {
    return conversation(c, this.deps.clean, this.deps.label).filter((m) => dayOf(new Date(m.at)) === date).map((m) => ({ id: messageMark(m.id), you: m.you, who: m.who, text: m.text, at: `${two(new Date(m.at).getHours())}:${two(new Date(m.at).getMinutes())}`, chatId: c.id }));
  }
  /** False when it has to wait for a model. */
  private async write(date: string, ask: <T>(title: string, text: string, schema: ZodType<T>, wrong: (a: T) => string) => Promise<T>, signal: AbortSignal): Promise<boolean> {
    const chats = this.deps.chats(new Date(start(date).getTime() - 1).toISOString(), '9999').map((page) => ({ page, said: this.said(page, date) })).filter((c) => c.said.reduce((n, m) => n + m.text.length, 0) >= SMALL).sort((a, b) => a.said[0].at.localeCompare(b.said[0].at));
    const digest = hash(JSON.stringify(chats.map((c) => c.said.map((m) => [m.id, m.text.length]))));
    const old = this.day(date);
    if (!chats.length || (old?.finished && old.digest === digest)) return true;
    const day: Day = old ? { ...old, digest, finished: false, until: null, why: '', ...(old.digest === digest ? {} : { tries: {} }) } : { digest, pieces: {}, done: [], tries: {}, waits: [], until: null, why: '', finished: false, at: '' };
    const known = this.repo.setting<string[]>(SUBJECTS, []).flatMap((k) => this.subject(k)?.name || []);
    const parts = chats.flatMap(({ page, said }) => partsOf(page, said).map((part) => ({ part, page, key: hash(JSON.stringify([page.id, part.messages.map((m) => [m.id, m.text])])) })));
    const keys = new Set(parts.map((p) => p.key));
    const pieces: Record<string, Piece> = {};
    for (const { key } of parts) if (day.pieces[key]) pieces[key] = day.pieces[key];
    day.pieces = pieces;
    let rest: Wait | null = null;
    const attempt = async (key: string, work: () => Promise<void>) => {
      if (rest || (day.tries[key] || 0) >= TRIES) return;
      try {
        await work();
      } catch (e) {
        signal.throwIfAborted();
        if (e instanceof Wait) rest = e;
        else {
          console.warn('Milo: a part of the diary was not good enough yet.');
          day.tries[key] = (day.tries[key] || 0) + 1;
        }
      }
      this.keep(date, day);
    };
    for (const [n, { part, page, key }] of parts.entries()) {
      if (day.pieces[key]) continue;
      this.doing(`Writes about “${part.title}”, ${n + 1} of ${parts.length}`);
      await attempt(key, async () => {
        const before = parts.slice(0, n).filter((p) => p.page === page).flatMap((p) => day.pieces[p.key]?.answer.inShort || []).map((t) => `- ${t}`).join('\n');
        const answer = await ask('Writes the diary', dayRequest(part, date, before, known, mark()), daySchema, (a) => this.wrongDay(a, part, date));
        day.pieces[key] = { answer: named(answer, part.messages), project: page.project && page.projectId ? { id: page.projectId, name: page.project } : null, chatId: page.id };
      });
    }
    // The day itself does not wait for the pages about its subjects.
    if (Object.keys(day.pieces).length) await this.draw(date);
    await this.deeper(date, day, parts.filter((p) => day.pieces[p.key]).map((p) => ({ key: p.key, part: p.part, piece: day.pieces[p.key] })), attempt, ask);
    day.waits = [...new Map(parts.filter((p) => !day.pieces[p.key]).map((p) => [p.page.id, { chatId: p.page.id, title: p.part.title }])).values()];
    const wait = rest as Wait | null;
    // What three tries could not tell stays in the plain copy. It holds up nothing else.
    const open = [...keys].filter((k) => !day.pieces[k] && (day.tries[k] || 0) < TRIES);
    day.finished = !wait && !open.length;
    if (!day.finished) {
      day.until = new Date(wait ? Math.max(this.now().getTime() + 5 * 60_000, Date.parse(wait.until) || 0) : this.now().getTime() + LATER_MS).toISOString();
      day.why = wait ? 'No free model has room right now.' : 'No answer was good enough yet.';
    }
    this.keep(date, day);
    if (Object.keys(day.pieces).length) await this.draw(date);
    return !wait;
  }
  private wrongDay(answer: DayAnswer, part: DiaryPart, date: string) {
    const real = named(answer, part.messages);
    const notes = new Map(part.messages.map((m) => [m.id, 'x']));
    return problems(() => renderDay(joined(date, [{ answer: real, project: null }], () => null), { root: VAULT_OWN, by: 'Milo', notes }).problems, { ...real, date }, part.messages, `${part.title}\n${part.project || ''}\n${longDay(date)}\n${part.messages.map((m) => m.at).join(' ')}`, 'day');
  }

  // ---------- subjects and projects ----------

  private subject = (key: string) => this.repo.setting<Learned | null>(SUBJECT(key), null);
  private async deeper(date: string, day: Day, told: { key: string; part: DiaryPart; piece: Piece }[], attempt: (key: string, work: () => Promise<void>) => Promise<void>, ask: <T>(title: string, text: string, schema: ZodType<T>, wrong: (a: T) => string) => Promise<T>) {
    const names = new Map<string, { name: string; from: Spoken[]; keys: string[]; projects: string[] }>();
    for (const { key, part, piece } of told) for (const p of piece.answer.parts) for (const name of p.learned) {
      const k = cleanName(name).toLowerCase();
      if (!k || k === cleanName(piece.project?.name || '').toLowerCase()) continue;
      const cited = new Set(wordsOf(p.blocks).flatMap((w) => w.from));
      // With what was said right before and after: an answer explains what its question only names.
      const from = part.messages.filter((_, i, all) => [i - 1, i, i + 1].some((x) => cited.has(all[x]?.id))).map((m) => ({ ...m, chatId: part.chatId }));
      const now = names.get(k) || { name: cleanName(name), from: [], keys: [], projects: [] };
      names.set(k, { name: now.name, from: [...now.from, ...from], keys: [...now.keys, key], projects: [...now.projects, ...(piece.project ? [piece.project.name] : [])] });
    }
    for (const [k, n] of names) {
      const job = `learned/${k}/${hash(n.keys.join())}`;
      if (day.done.includes(job) || !n.from.length) continue;
      this.doing(`Writes the page “${n.name}”`);
      await attempt(job, async () => {
        const old = this.subject(k);
        const sources: Spoken[] = [];
        let size = 0;
        // The newest first, until there is enough.
        for (const m of [...(old?.sources || []).filter((o) => !n.from.some((f) => f.id === o.id)), ...n.from].reverse()) if ((size += m.text.length) <= MATERIAL || !sources.length) sources.unshift({ ...m, text: m.text.slice(0, MATERIAL) });
        const name = old?.name || n.name;
        const about = { name, days: [...new Set([...(old?.json.days || []), date])].sort(), projects: [...new Set([...(old?.json.projects || []), ...n.projects])] };
        const notes = new Map(sources.map((m) => [m.id, 'x']));
        const answer = await ask('Writes the diary', learnedRequest(name, sources, mark()), learnedSchema, (a) => {
          const json = { ...named(a, sources), ...about };
          return problems(() => renderLearned(json, { root: VAULT_OWN, by: 'Milo', notes }).problems, named(a, sources), sources, name, 'learned');
        });
        this.repo.saveSetting(SUBJECT(k), { name, json: { ...named(answer, sources), ...about }, sources } satisfies Learned);
        const all = this.repo.setting<string[]>(SUBJECTS, []);
        if (!all.includes(k)) this.repo.saveSetting(SUBJECTS, [...all, k]);
        day.done.push(job);
      });
    }
    const projects = new Map<string, { name: string; told: typeof told }>();
    for (const t of told) if (t.piece.project) projects.set(t.piece.project.id, { name: t.piece.project.name, told: [...(projects.get(t.piece.project.id)?.told || []), t] });
    for (const [id, p] of projects) {
      const job = `project/${id}/${hash(p.told.map((t) => t.key).join())}`;
      if (day.done.includes(job)) continue;
      this.doing(`Writes the page of “${p.name}”`);
      await attempt(job, async () => {
        const old = this.repo.setting<Project | null>(PROJECT(id), null);
        const before = old && { ...old.json, story: old.json.story.filter((s) => s.date !== date) };
        // The diary itself is the material: it is short, and it was checked against the chats.
        const today = p.told.flatMap(({ part, piece }) => piece.answer.parts.flatMap((x) => wordsOf(x.blocks).filter((w) => w.from.length).map((w): DiaryMessage => {
          const m = part.messages.find((y) => y.id === w.from.find((f) => part.messages.some((z) => z.id === f && z.you))) || part.messages.find((y) => w.from.includes(y.id)) || part.messages[0];
          return { ...m, text: w.text };
        })));
        const chats = { ...old?.chats, ...Object.fromEntries(p.told.flatMap(({ part }) => part.messages.map((m) => [m.id, part.chatId]))) };
        const whole = (a: ReturnType<typeof projectSchema.parse>): ProjectJson => {
          const { blocks, ...rest } = named(a, today);
          return { ...rest, name: p.name, story: [...(before?.story || []), { date, blocks }].sort((x, y) => x.date.localeCompare(y.date)), learned: [...new Set([...(before?.learned || []), ...p.told.flatMap((t) => t.piece.answer.parts.flatMap((x) => x.learned))])], links: [...new Map([...(before?.links || []), ...p.told.flatMap((t) => t.piece.answer.links)].map((l) => [l.url, l])).values()].slice(-20) };
        };
        const notes = new Map(Object.keys(chats).map((m) => [m, 'x']));
        const answer = await ask('Writes the diary', projectRequest(p.name, date, before && { state: before.state, todo: before.todo || [] }, today, mark()), projectSchema, (a) =>
          problems(() => renderProject({ ...whole(a), learned: [], links: [] }, { root: VAULT_OWN, by: 'Milo', notes }).problems, named(a, today), today, `${p.name}\n${longDay(date)}\n${before ? JSON.stringify(before) : ''}`, 'project'));
        this.repo.saveSetting(PROJECT(id), { id, name: p.name, json: whole(answer), chats } satisfies Project);
        const all = this.repo.setting<string[]>(PROJECTS, []);
        if (!all.includes(id)) this.repo.saveSetting(PROJECTS, [...all, id]);
        day.done.push(job);
      });
    }
  }

  // ---------- drawing the pages ----------

  /** Draws the day again, with its projects and subjects and the days beside it. No model takes part. */
  private async draw(date: string) {
    const written = this.repo.setting<string[]>(DAYS, []).filter((d) => Object.keys(this.day(d)?.pieces || {}).length);
    const at = written.indexOf(date);
    const day = this.day(date)!;
    // The pages of projects first, so that the others know where they are.
    await this.deps.vault.writeNow();
    await this.deps.vault.work(async (writer, root) => {
      const subjects = new Set(Object.values(day.pieces).flatMap((p) => p.answer.parts.flatMap((x) => x.learned)).map((n) => cleanName(n).toLowerCase()));
      for (const k of subjects) {
        const s = this.subject(k);
        if (s) await writer.page(root, 'Things I learned', `learned/${k}`, cleanName(s.name), this.linked(writer, renderLearned(s.json, this.context(writer, s.sources.map((m) => [m.id, m.chatId]))).text));
      }
      for (const d of [date, written[at - 1], written[at + 1]]) if (d) await this.drawDay(writer, root, d, written);
    });
  }
  private async drawDay(writer: VaultWriter, root: string, date: string, written: string[]) {
    const day = this.day(date)!;
    const at = written.indexOf(date);
    const from = Object.values(day.pieces).flatMap((p) => p.answer.parts.flatMap((x) => wordsOf(x.blocks).flatMap((w) => w.from)).map((id): [string, string] => [id, p.chatId]));
    const pieces = Object.values(day.pieces).map((p) => ({ answer: p.answer, project: p.project && this.repo.setting(PROJECT(p.project.id), null) ? p.project.name : null }));
    const page = renderDay(joined(date, pieces, (n) => this.subject(cleanName(n).toLowerCase())?.name || null), { ...this.context(writer, from), before: written[at - 1], after: written[at + 1] }).text;
    const waits = day.waits.map((w) => (writer.at(w.chatId) ? `[[${writer.at(w.chatId)}|${w.title.replace(/[[\]|\n]/g, ' ')}]]` : w.title));
    const more = waits.length ? `\n> [!quote] ${day.finished ? 'Only in the chat' : 'Not written yet'}\n> ${day.finished ? 'No model could tell this well enough' : 'Milo writes about this as soon as a model has room'}: ${waits.join(', ')}\n` : '';
    await writer.page(root, 'Diary', `day/${date}`, `${date.slice(0, 4)}/${date}`, this.linked(writer, page) + more);
  }
  private context(writer: VaultWriter, from: [string, string][]): Context {
    return {
      root: VAULT_OWN, by: 'Milo',
      notes: new Map(from.flatMap(([id, chat]) => (writer.at(chat) ? [[id, writer.at(chat)!] as const] : []))),
      projects: this.stories().map((p) => p.name), learned: this.repo.setting<string[]>(SUBJECTS, []).flatMap((k) => this.subject(k)?.name || []),
    };
  }
  /** The page of a project, for the note that Milo keeps on it. */
  story(writer: VaultWriter, p: Project) {
    const text = renderProject({ ...p.json, learned: (p.json.learned || []).flatMap((n) => this.subject(cleanName(n).toLowerCase())?.name || []) }, this.context(writer, Object.entries(p.chats))).text;
    return this.linked(writer, text.slice(text.indexOf('\n---\n', 4) + 5));
  }
  /** Links to where the notes are now: the user may have renamed or moved them inside "Milo". */
  private linked(writer: VaultWriter, text: string) {
    const real = new Map<string, string>();
    const put = (usual: string, id: string) => { const now = writer.at(id); if (now && now !== usual) real.set(usual, now); };
    for (const p of this.stories()) put(`${VAULT_OWN}/Projects/${cleanName(p.name)}`, p.id);
    for (const k of this.repo.setting<string[]>(SUBJECTS, [])) put(`${VAULT_OWN}/Things I learned/${cleanName(this.subject(k)?.name || k)}`, `learned/${k}`);
    for (const d of this.repo.setting<string[]>(DAYS, [])) put(`${VAULT_OWN}/Diary/${d.slice(0, 4)}/${d}`, `day/${d}`);
    return real.size ? text.replace(/\[\[([^\]|#]+)(?=[|#])/g, (all, to: string) => (real.has(to) ? `[[${real.get(to)}` : all)) : text;
  }
}
const mark = () => `~~~ ${randomBytes(6).toString('hex')} ~~~`;
/** Everything that is wrong with an answer, in words for the model. `around`: what Milo itself told it beside the chat. */
/** The short summary calls something finished that no message speaks of: a promise is easily told as done. */
export function tooEarly(json: unknown, source: string): string[] {
  const { state, inShort } = (json || {}) as { state?: unknown; inShort?: unknown };
  const said = [state, ...(Array.isArray(inShort) ? inShort : [])].filter((x) => typeof x === 'string').join('\n');
  const done = [...said.matchAll(/\b(?:deliver|releas|shipp|publish|launch|deploy|complet)ed\b|\bmeeting (?:the|my) (?:\w+ )?deadline\b/gi)].map((m) => m[0]);
  return [...new Set(done)].filter((w) => !source.toLowerCase().includes(w.toLowerCase().replace(/ed$/, ''))).map((w) => `Nothing in the text says “${w}”. What was only promised or planned is still open.`);
}
function problems(shape: () => string[], json: unknown, messages: Source[], around: string, kind: 'day' | 'project' | 'learned') {
  try {
    const numbers = (p: string) => p.startsWith('These numbers do not stand');
    const facts = checkFacts(json, messages, kind).problems.filter((p) => !numbers(p));
    const wide = checkFacts(json, [...messages, { id: randomUUID(), you: false, text: around }], kind).problems.filter(numbers);
    return [...new Set([...shape(), ...facts, ...wide, ...tooEarly(json, `${messages.map((m) => m.text).join('\n')}\n${around}`)])].slice(0, 12).join('\n');
  } catch (e) {
    return `The answer has a wrong shape: ${first(e)}`;
  }
}
