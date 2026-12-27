import { createHash, randomUUID } from 'node:crypto';
import type { Repository } from './database';
import type { Message } from '../shared/contracts';
import { normalizeToolEvent, type SavedToolEvent } from '../shared/agentEvents';
import type { MemoryReport } from '../shared/projectMemory';
import type { Point, PointChange, PointKind, PointState, Unfinished } from '../shared/notebook';
import { sameMeaning } from './memoryMatch';
import { userCorrections } from './handoffService';

type Turn = { user: Message; n: number; answers: Message[] };
/** `now`: read from the newest turns each time, and gone when it no longer holds. */
type Source = 'user' | 'agent' | 'now' | 'you';
type Row = Omit<Point, 'state'> & { chatId: string; messageId: string; state: PointState | 'removed'; own: string | null; source: Source; changed: string };

const LONGEST = 240;
const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const cut = (s: string, most: number) => (s.length <= most ? s : `${s.slice(0, most - 1).replace(/\s+\S*$/, '')}…`);
const idOf = (...parts: string[]) => createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 16);
/** The user turns something down in passing. */
const REFUSED = /\b(?:don['’]?t|do not) (?:want|like|need)\b|\b(?:drop|skip|scrap|forget|ditch) (?:the|that|this|it|about)\b|\bno need (?:for|to)\b|\bnot a fan\b|\bi hate\b/i;
/** Commands whose failure means that work is open. A search that finds nothing also ends with a code. */
const COUNTS = /\b(?:test|tests|build|lint|check|typecheck|compile|tsc|start|serve|install|migrate|deploy|pytest|jest|vitest)\b/i;
/** The user comes back after so long. */
const AWAY = 2 * 60 * 60_000;

export class ChatRecord {
  private started = new Date().toISOString();
  constructor(private repo: Repository, private clean: (s: string) => string) {
    repo.db.exec(`
      CREATE TABLE IF NOT EXISTS notebook_points(id TEXT PRIMARY KEY, chatId TEXT NOT NULL, messageId TEXT NOT NULL, n INTEGER NOT NULL, at TEXT NOT NULL, by TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, own TEXT, state TEXT NOT NULL, source TEXT NOT NULL, changed TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS notebook_points_chat ON notebook_points(chatId, at);
    `);
  }
  private all = <T>(sql: string, ...values: (string | number | null)[]) => this.repo.db.prepare(sql).all(...values) as T[];
  private run = (sql: string, ...values: (string | number | null)[]) => this.repo.db.prepare(sql).run(...values);
  private rows = (chatId: string) => this.all<Row>('SELECT * FROM notebook_points WHERE chatId=? ORDER BY at, rowid', chatId);

  private put(chatId: string, m: { id: string; n: number; at: string }, by: string, kind: PointKind, source: Source, said: string, known: Row[]) {
    const text = cut(flat(this.clean(said)), LONGEST);
    if (text.length < 4) return;
    const id = source === 'now' ? idOf(chatId, kind, plain(text)) : idOf(m.id, kind, plain(text));
    if (known.some((r) => r.id === id || (r.kind === kind && r.source !== 'now' && (plain(r.text) === plain(text) || sameMeaning(r.text, text))))) return;
    this.run('INSERT OR IGNORE INTO notebook_points(id,chatId,messageId,n,at,by,kind,text,state,source,changed) VALUES(?,?,?,?,?,?,?,?,?,?,?)', id, chatId, m.id, m.n, m.at, by, kind, text, 'holds', source, new Date().toISOString());
    known.push({ id, chatId, messageId: m.id, n: m.n, at: m.at, by, kind, text, own: null, state: 'holds', source, changed: '' });
  }

  /** What the messages themselves show, without an agent. `fresh`: the turns that are new or changed. */
  read(chatId: string, turns: Turn[], fresh: Turn[]) {
    const known = this.rows(chatId);
    for (const t of fresh) {
      const m = { id: t.user.id, n: t.n, at: t.user.createdAt };
      // The first message has nothing to correct yet.
      const said = t.n === 1 ? [] : userCorrections(t.user.content);
      for (const c of said.slice(0, 3)) this.put(chatId, m, 'You', 'corrected', 'user', c, known);
      for (const s of t.user.content.split(/(?<=[.!?])\s+|\r?\n/).map(flat).filter((s) => s.length < 300 && REFUSED.test(s) && !said.includes(s)).slice(0, 3)) this.put(chatId, m, 'You', 'rejected', 'user', s, known);
      for (const e of t.answers.flatMap((a) => this.events(a))) if (e.kind === 'question' && /answer/i.test(e.text)) this.put(chatId, m, 'You', 'decided', 'user', e.text, known);
    }
    // Open work, as far as the last turns show it.
    const now: { t: Turn; text: string }[] = [];
    const recent = turns.slice(-4);
    const plan = recent.flatMap((t) => t.answers.flatMap((a) => this.events(a)).filter((e) => e.kind === 'plan' && e.steps?.length).map((e) => ({ t, steps: e.steps! }))).at(-1);
    for (const s of plan?.steps.filter((s) => s.status !== 'completed').slice(0, 8) || []) now.push({ t: plan!.t, text: s.text });
    const failed = new Map<string, Turn>();
    for (const t of recent)
      for (const e of t.answers.flatMap((a) => this.events(a))) {
        if (e.kind !== 'command' || typeof e.exitCode !== 'number') continue;
        const command = cut(flat(e.command || e.title), 100);
        if (e.exitCode === 0) failed.delete(command);
        else if (COUNTS.test(command)) failed.set(command, t);
      }
    for (const [command, t] of [...failed].slice(-3)) now.push({ t, text: `“${command}” still fails.` });
    const last = turns.at(-1);
    const end = last?.answers.at(-1);
    if (last && end && (end.state === 'error' || /_(?:Stopped by you|Interrupted)[^_]*_\s*$/.test(end.content))) now.push({ t: last, text: `The answer to “${cut(flat(last.user.content), 100)}” ended early.` });
    const holds = new Set(now.map((x) => idOf(chatId, 'open', plain(cut(flat(this.clean(x.text)), LONGEST)))));
    for (const r of known) if (r.source === 'now' && r.state === 'holds' && !r.own && !holds.has(r.id)) this.run('DELETE FROM notebook_points WHERE id=?', r.id);
    for (const x of now) this.put(chatId, { id: x.t.user.id, n: x.t.n, at: x.t.user.createdAt }, 'Milo', 'open', 'now', x.text, known);
  }
  private events = (m: Message) => (Array.isArray(m.toolEvents) ? (m.toolEvents as SavedToolEvent[]) : []).filter(Boolean).map((t) => normalizeToolEvent(t, m.agentId));

  /** What the agent reported at the end of its answer. */
  report(chatId: string, m: { id: string; n: number; at: string }, by: string, r: MemoryReport) {
    const known = this.rows(chatId);
    const close = (begins: string[], kinds: PointKind[], state: PointState) => {
      for (const begin of begins.map(plain).filter((b) => b.length > 3)) {
        const hits = known.filter((k) => k.state === 'holds' && kinds.includes(k.kind) && (plain(k.own || k.text).startsWith(begin) || begin.startsWith(plain(k.own || k.text)) || sameMeaning(k.own || k.text, begin)));
        // Two that begin the same could mean the wrong one. What the user wrote is theirs to close.
        if (hits.length === 1 && !hits[0].own && ['agent', 'now'].includes(hits[0].source)) this.mark(hits[0].id, (hits[0].state = state));
      }
    };
    close(r.done, ['open'], 'done');
    close(r.outdated, ['decided', 'rejected', 'open'], 'outdated');
    for (const [kind, lines] of [['decided', r.decided], ['rejected', r.rejected], ['rejected', r.failed], ['open', r.open]] as const) for (const text of lines.slice(0, 5)) this.put(chatId, m, by, kind, 'agent', text, known);
  }
  private mark = (id: string, state: PointState | 'removed') => this.run('UPDATE notebook_points SET state=?, changed=? WHERE id=?', state, new Date().toISOString(), id);

  forget(chatId: string) {
    this.run('DELETE FROM notebook_points WHERE chatId=?', chatId);
  }

  // ---------- for agents ----------

  /** The lines an agent has to know when it takes over. `of`: only these messages. `since`: only what changed after it. */
  lines(chatId: string, o: { most: number; of?: Set<string>; since?: string | null; without?: string[] }): string[] {
    const said = new Set((o.without || []).map(plain));
    const all = this.rows(chatId).filter((r) => r.state !== 'removed' && (!o.of || (r.source !== 'now' && o.of.has(r.messageId))) && (!o.since || r.changed > o.since) && !said.has(plain(r.own || r.text)));
    const holds = (kind: PointKind) => all.filter((r) => r.kind === kind && r.state === 'holds').reverse();
    const groups: [string, Row[]][] = [
      ['Still open', holds('open')],
      ['The user corrected (the newer one counts)', holds('corrected')],
      ['Turned down, or tried and failed: do not suggest it again without a new reason', holds('rejected')],
      ['Decided', holds('decided')],
      ['No longer true', all.filter((r) => r.state === 'outdated').reverse().slice(0, 6)],
    ];
    let left = o.most;
    const kept = groups.map(([title, rows]): [string, Row[]] => [title, []]);
    // The newest of each group in turn, so that a long list cannot push out the others.
    for (let i = 0; groups.some(([, rows]) => i < rows.length); i++)
      groups.forEach(([, rows], g) => {
        const size = rows[i] ? (rows[i].own || rows[i].text).length + 10 : 0;
        if (!size || size > left) return;
        left -= size;
        kept[g][1].push(rows[i]);
      });
    return kept.filter(([, rows]) => rows.length).flatMap(([title, rows]) => [`${title}:`, ...rows.reverse().map((r) => `- ${r.own || r.text}${r.n ? ` (#${r.n})` : ''}`)]);
  }
  /** What is open in other conversations, newest first, for an agent that is asked to go on. */
  openIn(chats: string[], most = 8) {
    return this.all<Row>("SELECT * FROM notebook_points WHERE kind='open' AND state='holds' AND chatId IN (SELECT value FROM json_each(?)) ORDER BY at DESC LIMIT ?", JSON.stringify(chats), most).map((r) => ({ chatId: r.chatId, n: r.n, at: r.at, text: r.own || r.text }));
  }
  /** Lines of these messages that are no longer true. */
  outdated(messageIds: string[]) {
    return new Map(this.all<Row>("SELECT * FROM notebook_points WHERE state='outdated' AND messageId IN (SELECT value FROM json_each(?))", JSON.stringify(messageIds)).map((r) => [r.messageId, r.own || r.text]));
  }

  // ---------- for the user ----------

  points(chatId: string): Point[] {
    return this.rows(chatId).flatMap((r) => (r.state === 'removed' ? [] : [{ id: r.id, kind: r.kind, text: r.own || r.text, state: r.state, n: r.n, at: r.at, by: r.by }])).reverse();
  }
  change(chatId: string, c: PointChange) {
    const now = new Date().toISOString();
    const text = 'text' in c ? flat(c.text).slice(0, 400) : '';
    if (c.action === 'add') this.run('INSERT INTO notebook_points(id,chatId,messageId,n,at,by,kind,text,state,source,changed) VALUES(?,?,?,?,?,?,?,?,?,?,?)', randomUUID(), chatId, '', 0, now, 'You', c.kind, text, 'holds', 'you', now);
    else {
      if (!this.all('SELECT id FROM notebook_points WHERE id=? AND chatId=?', c.id, chatId).length) return this.points(chatId);
      if (c.action === 'edit') this.run('UPDATE notebook_points SET own=?, changed=? WHERE id=?', text, now, c.id);
      else this.mark(c.id, c.action === 'remove' ? 'removed' : c.state);
    }
    return this.points(chatId);
  }
  /** What to remind the user of when they come back. Null while they are at it, and once they closed the note. */
  unfinished(chatId: string): Unfinished {
    const last = this.all<{ id: string; at: string }>("SELECT id, createdAt AS at FROM messages WHERE chatId=? AND role IN ('user','assistant') ORDER BY createdAt DESC, rowid DESC LIMIT 1", chatId)[0];
    if (!last || (Date.now() - Date.parse(last.at) < AWAY && last.at >= this.started) || this.repo.setting(`notebook.closed/${chatId}`, '') === last.id) return null;
    const points = this.points(chatId).filter((p) => p.kind === 'open' && p.state === 'holds').slice(0, 8);
    return points.length ? { points, last: last.id, at: last.at } : null;
  }
  close(chatId: string, last: string) {
    this.repo.saveSetting(`notebook.closed/${chatId}`, last);
    return true;
  }
}
