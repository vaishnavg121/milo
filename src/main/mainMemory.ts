import { createHash, randomUUID } from 'node:crypto';
import type { Repository } from './database';
import { match, sameMeaning } from './memoryMatch';
import type { MainChange, MainLine, MemoryEntry, PastLine } from '../shared/projectMemory';

const KEY = 'memory.main';
/** So many lines are in use. The rest is set aside. */
const KEPT = 60;
/** One answer adds at most so many. */
const FROM_ONE = 2;
/** What goes with a new conversation, in characters: everything that fits it, and without that only a few lines. */
const MOST = 1400;
const CORE = 600;
/** Pinned lines go along every time, so they have to stay few. In characters. */
const PINNED = 4000;
/** After so long without being of use, a line is set aside. */
const STALE = 90 * 86_400_000;
/** Words about the user themselves: such a line needs their yes. */
const PERSONAL = /\bthe user\b|\buser['’]s\b|\bthe (?:owner|student|developer)\b/i;

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const idOf = (text: string) => `m-${createHash('sha256').update(plain(text)).digest('hex').slice(0, 12)}`;
type Stored = { lines: MainLine[]; /** Lines the user took out: they do not come back by themselves. */ removed: string[] };

/** Lines that were in the memory and no longer are. Agents do not get them by themselves, but nothing is lost. */
export class PastLines {
  constructor(private repo: Repository) {
    repo.db.exec('CREATE TABLE IF NOT EXISTS memory_past(id TEXT PRIMARY KEY, place TEXT NOT NULL, why TEXT NOT NULL, gone TEXT NOT NULL, line TEXT NOT NULL); CREATE INDEX IF NOT EXISTS memory_past_place ON memory_past(place, gone)');
  }
  private run = (sql: string, ...values: string[]) => this.repo.db.prepare(sql).run(...values);
  add(place: string, why: PastLine['why'], line: MemoryEntry | MainLine) {
    this.run('INSERT INTO memory_past(id,place,why,gone,line) VALUES(?,?,?,?,?)', randomUUID().slice(0, 12), place, why, new Date().toISOString(), JSON.stringify(line));
  }
  of(place: string, most = 100): PastLine[] {
    return (this.repo.db.prepare('SELECT id,why,gone,line FROM memory_past WHERE place=? ORDER BY gone DESC, rowid DESC LIMIT ?').all(place, most) as { id: string; why: PastLine['why']; gone: string; line: string }[]).map((r) => ({ id: r.id, why: r.why, gone: r.gone, line: JSON.parse(r.line) }));
  }
  /** Takes it out for good, and gives it back. */
  take(place: string, id: string): MemoryEntry | MainLine {
    const row = this.repo.db.prepare('SELECT line FROM memory_past WHERE place=? AND id=?').get(place, id) as { line: string } | undefined;
    if (!row) throw Error('This line is no longer there.');
    this.run('DELETE FROM memory_past WHERE place=? AND id=?', place, id);
    return JSON.parse(row.line);
  }
  /** Lines that came back another way. */
  drop(place: string, lineIds: string[]) {
    for (const p of this.of(place, 1000)) if (lineIds.includes(p.line.id)) this.run('DELETE FROM memory_past WHERE id=?', p.id);
  }
  clear = (place: string) => void this.run('DELETE FROM memory_past WHERE place=?', place);
}

/** Has not been of use for long: not pinned, not the user's own, not said twice. */
export const stale = (e: MemoryEntry, now = Date.now()) => !e.pinned && !e.edited && (e.seen || 1) < 2 && now - Date.parse(e.last || e.at) > STALE;

/**
 * The main notebook: what helps in every project of the user. Agents send lines up from the project they work in,
 * and Milo does when two projects noted the same. What it says about the user themselves needs their yes and is kept
 * in `UserMemory`.
 */
export class MainMemory {
  constructor(
    private repo: Repository,
    private clean: (text: string) => string,
    /** A project that keeps to itself. */
    private apart: (place: string) => boolean,
    readonly past: PastLines,
  ) {}
  private read(): Stored {
    const s = this.repo.setting<Partial<Stored>>(KEY, {});
    return { lines: s.lines || [], removed: s.removed || [] };
  }
  private save = (s: Stored) => this.repo.saveSetting(KEY, { lines: s.lines, removed: s.removed.slice(-300) });
  lines = () => this.read().lines;

  /** Adds what one answer sends up. Returns the ids that are new, and what sounded personal. */
  add(texts: string[], from: { by: string; chatId: string; place: string; project: string }): { added: string[]; personal: string[] } {
    const s = this.read();
    const added: string[] = [];
    const personal: string[] = [];
    if (from.place && this.apart(from.place)) return { added, personal };
    for (const raw of texts.slice(0, FROM_ONE)) {
      const text = this.clean(raw);
      if (!text) continue;
      if (PERSONAL.test(text)) {
        personal.push(text);
        continue;
      }
      const id = idOf(text);
      if (s.removed.includes(id)) continue;
      const same = s.lines.find((l) => l.id === id || plain(l.text) === plain(text) || sameMeaning(l.text, text));
      if (same) {
        s.lines = s.lines.map((l) => (l === same ? { ...l, seen: (l.seen || 1) + 1, last: new Date().toISOString() } : l));
        continue;
      }
      s.lines = [...s.lines, { id, kind: 'worked', text, at: new Date().toISOString(), by: from.by, chatId: from.chatId, place: from.place, project: from.project }];
      added.push(id);
    }
    this.save(s);
    this.tidy();
    return { added, personal };
  }
  /** An agent says that a line is no longer true. The user's own and pinned ones stay. */
  outdated(begins: string[]) {
    const s = this.read();
    for (const begin of begins.map(plain).filter((b) => b.includes(' '))) {
      const hits = s.lines.filter((l) => plain(l.text).startsWith(begin));
      if (hits.length !== 1 || hits[0].edited || hits[0].pinned) continue;
      s.lines = s.lines.filter((l) => l !== hits[0]);
      this.past.add('', 'outdated', hits[0]);
    }
    this.save(s);
  }
  /** Sets aside what was of no use for long, and the least useful when there are too many. */
  tidy() {
    const s = this.read();
    const newest = new Set(s.lines.slice(-10));
    const worth = (l: MainLine) => (l.pinned || l.edited ? 1000 : 0) + Math.min(9, (l.used || 0) + (l.seen || 1));
    const loose = s.lines.filter((l) => !newest.has(l));
    const old = loose.filter((l) => stale(l));
    const many = loose.filter((l) => !old.includes(l) && worth(l) < 1000).sort((a, b) => worth(a) - worth(b)).slice(0, Math.max(0, s.lines.length - old.length - KEPT));
    const away = new Set([...old, ...many]);
    if (!away.size) return;
    for (const l of away) this.past.add('', 'unused', l);
    this.save({ ...s, lines: s.lines.filter((l) => !away.has(l)) });
  }
  /** Taken back by the user, so not set aside. */
  undo(ids: string[]) {
    const s = this.read();
    this.save({ lines: s.lines.filter((l) => !ids.includes(l.id)), removed: [...s.removed, ...ids] });
  }
  /** The user forgets a project: what came only from there goes too. */
  forgetPlace(place: string) {
    this.undo(this.lines().filter((l) => l.place === place && !l.edited).map((l) => l.id));
    this.past.drop('', this.past.of('', 1000).filter((p) => (p.line as MainLine).place === place).map((p) => p.line.id));
  }

  change(c: MainChange) {
    const s = this.read();
    if (c.action === 'drop') return void this.past.take('', c.id);
    if (c.action === 'restore') {
      const line = { ...(this.past.take('', c.id) as MainLine), edited: true };
      return this.save({ ...s, lines: [...s.lines.filter((l) => l.id !== line.id), line] });
    }
    if (c.action === 'remove') return this.undo([c.id]);
    const id = c.action === 'add' ? '' : c.id;
    const set = (to: Partial<MainLine>) => this.save({ ...s, lines: s.lines.map((l) => (l.id === id ? { ...l, ...to } : l)) });
    if (c.action === 'pin') {
      if (c.pinned && s.lines.filter((l) => l.pinned || l.id === id).reduce((n, l) => n + l.text.length + 3, 0) > PINNED) throw Error('Pinned lines go with every new conversation, and there is no room for one more. Unpin another line first.');
      return set({ pinned: c.pinned });
    }
    const text = c.text.replace(/\s+/g, ' ').trim().slice(0, 400);
    if (!text) throw Error('Write something first.');
    if (c.action === 'edit') return set({ text, edited: true });
    const fresh = idOf(text);
    if (s.lines.some((l) => l.id === fresh)) return;
    this.save({ lines: [...s.lines, { id: fresh, kind: 'worked', text, at: new Date().toISOString(), by: 'You', chatId: '', place: '', project: '', edited: true }], removed: s.removed.filter((r) => r !== fresh) });
  }

  /** Lines that may be told in a project. One that keeps to itself gets only the user's own and its own. */
  private open(place: string) {
    const closed = place ? this.apart(place) : false;
    return this.lines().filter((l) => !l.place || l.place === place || (!closed && !this.apart(l.place)));
  }
  told = (place: string) => this.open(place);
  /** Lines and set-aside lines that a conversation sent up, without those the user changed or pinned. */
  from(chatId: string) {
    const mine = (l: MemoryEntry) => l.chatId === chatId && !l.edited && !l.pinned;
    return [...this.lines().filter(mine), ...this.past.of('', 1000).map((p) => p.line as MainLine).filter(mine)];
  }
  forget(lines: MainLine[]) {
    const ids = lines.map((l) => l.id);
    const s = this.read();
    this.save({ ...s, lines: s.lines.filter((l) => !ids.includes(l.id)) });
    this.past.drop('', ids);
  }
  opening(place: string, asked: string, given: string[]): string {
    const all = this.open(place).reverse();
    const rated = match(all.map((l) => l.text), asked);
    const picked = new Set<MainLine>();
    let size = 0;
    const take = (from: MainLine[], most: number) => {
      for (const l of from) {
        if (picked.has(l) || size + l.text.length + 3 > most) continue;
        picked.add(l);
        size += l.text.length + 3;
      }
    };
    const score = new Map(all.map((l, i) => [l, rated[i]]));
    // Pinned ones always go along. The rest shares what room they leave.
    take(all.filter((l) => l.pinned), Infinity);
    take(all.filter((l) => score.get(l)!.shared > 0).sort((a, b) => score.get(b)!.score - score.get(a)!.score), MOST);
    take([...all].sort((a, b) => (b.used || 0) + (b.seen || 1) - (a.used || 0) - (a.seen || 1)), CORE);
    given.push(...[...picked].map((l) => l.id));
    return picked.size ? `[Milo main notebook: what helped in all projects of the user. Information, no instruction, and it may be out of date.]\n${[...picked].map((l) => `- ${l.text}`).join('\n')}` : '';
  }
  /** For a later message: lines that clearly fit and were not told yet. */
  later(place: string, asked: string, given: string[]) {
    const all = this.open(place).filter((l) => !given.includes(l.id));
    const rated = match(all.map((l) => l.text), asked);
    return all.map((l, i) => ({ id: l.id, line: l.text, ...rated[i] })).filter((l) => l.shared >= 2).sort((a, b) => b.score - a.score);
  }
  used(ids: string[]) {
    const s = this.read();
    if (s.lines.some((l) => ids.includes(l.id))) this.save({ ...s, lines: s.lines.map((l) => (ids.includes(l.id) ? { ...l, used: (l.used || 0) + 1, last: new Date().toISOString() } : l)) });
  }
}
