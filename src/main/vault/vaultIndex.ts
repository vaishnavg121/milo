import { DatabaseSync } from 'node:sqlite';
import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { rate, words } from '../memoryMatch';
import { passages } from '../notebook';
import { VAULT_OWN, type VaultFolder } from '../../shared/vault';
import { readNote, type Note, type NoteMessage } from './noteFormat';

/** What was said next goes along only in its beginning. */
const short = (s: string) => (s.length <= 420 ? s : `${s.slice(0, 419).replace(/\s+\S*$/, '')}…`);
export const NOTE_MOST = 30 * 1024 * 1024;
export type VaultHit = { key: string; id: string; path: string; title: string; service: string; date: string; message: string; who: string; mine: boolean; at: string; text: string; /** Its place in the note. */ n: number };
type Row = { path: string; id: string; title: string; service: string; date: string; message: string; who: string; mine: number; at: string; part: number; text: string };

/** A folder of the vault that may be offered: nothing hidden, nothing of Milo's own, no links to other places. */
const offered = (name: string) => !name.startsWith('.') && name.toLowerCase() !== 'node_modules';
const slashed = (p: string) => p.split(path.sep).join('/');
const own = (rel: string) => rel.split('/')[0].toLowerCase() === VAULT_OWN.toLowerCase();
export const within = (folder: string, chosen: string[]) => chosen.some((c) => folder === c || folder.startsWith(`${c}/`));

/** Every note in these folders. Links and junctions could lead out of the vault, so they are not followed. */
export async function* notesIn(root: string, folders: string[], signal: AbortSignal): AsyncGenerator<{ at: string; size: number; mtime: number }> {
  const real = await realpath(root);
  /** `deep` off: only the notes that lie right there. */
  async function* walk(rel: string, deep = true): AsyncGenerator<{ at: string; size: number; mtime: number }> {
    signal.throwIfAborted();
    for (const e of await readdir(path.join(root, rel), { withFileTypes: true })) {
      const at = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink() || !offered(e.name)) continue;
      if (e.isDirectory()) { if (deep) yield* walk(at); }
      else if (e.isFile() && /\.md$/i.test(e.name)) {
        signal.throwIfAborted();
        const info = await stat(path.join(root, at)).catch(() => null);
        if (info) yield { at, size: info.size, mtime: info.mtimeMs };
      }
    }
  }
  for (const folder of folders) {
    const place = await realpath(path.join(root, folder)).catch(() => null);
    // A chosen folder that became a link to somewhere else is not read. One that is gone is empty.
    if (place && slashed(path.relative(real, place)).toLowerCase() === folder.toLowerCase()) yield* walk(folder, folder !== '');
  }
  signal.throwIfAborted();
}
/** The text of a note, when it truly lies in the vault. */
export async function textOf(root: string, rel: string): Promise<string> {
  const file = path.join(root, rel);
  if ((await lstat(file)).isSymbolicLink() || slashed(path.relative(await realpath(root), await realpath(file))).toLowerCase() !== rel.toLowerCase()) throw Error('This note lies outside of the vault.');
  return readFile(file, 'utf8');
}

/** What stands in the chosen folders, to search. It can be made again from the vault at any time. */
export class VaultIndex {
  private db: DatabaseSync;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS notes(path TEXT PRIMARY KEY, size INTEGER NOT NULL, mtime REAL NOT NULL, state TEXT NOT NULL, id TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', service TEXT NOT NULL DEFAULT '', date TEXT NOT NULL DEFAULT '');
      CREATE TABLE IF NOT EXISTS parts(rowid INTEGER PRIMARY KEY, path TEXT NOT NULL, message TEXT NOT NULL, who TEXT NOT NULL, mine INTEGER NOT NULL, at TEXT NOT NULL, part INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS parts_path ON parts(path);
      CREATE VIRTUAL TABLE IF NOT EXISTS text USING fts5(title, body, tokenize='porter unicode61 remove_diacritics 2');
      INSERT INTO text(text, rank) VALUES('secure-delete', 1);
    `);
  }
  close() {
    this.db.close();
  }
  private all = <T>(sql: string, ...values: (string | number)[]) => this.db.prepare(sql).all(...values) as T[];
  private run = (sql: string, ...values: (string | number)[]) => this.db.prepare(sql).run(...values);

  /** Folders to choose from. The archive is large, so its services and accounts can be chosen one by one. */
  static async folders(root: string, chosen: string[]): Promise<VaultFolder[]> {
    const out: VaultFolder[] = [];
    const look = async (rel: string, depth: number) => {
      const entries = await readdir(path.join(root, rel), { withFileTypes: true }).catch(() => []);
      for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        const at = rel ? `${rel}/${e.name}` : e.name;
        if (!e.isDirectory() || !offered(e.name) || own(at) || out.length >= 200) continue;
        out.push({ path: at, depth, on: chosen.includes(at), within: chosen.some((c) => at.startsWith(`${c}/`)) });
        if (at.split('/')[0] === 'Archive' && depth < 2) await look(at, depth + 1);
      }
    };
    await look('', 0);
    return out;
  }

  /** Reads what is new or changed, and forgets what is gone, closed or no longer in a chosen folder. */
  async refresh(root: string, chosen: string[], signal: AbortSignal): Promise<void> {
    const seen = new Set<string>();
    const known = new Map(this.all<{ path: string; size: number; mtime: number }>('SELECT path,size,mtime FROM notes').map((n) => [n.path, n]));
    for await (const { at, size, mtime } of notesIn(root, chosen.filter((f) => !own(f)), signal)) {
      seen.add(at);
      const was = known.get(at);
      if (was && was.size === size && was.mtime === mtime) continue;
      const note = size > NOTE_MOST ? ({ state: 'unreadable' } as const) : await this.read(root, at, chosen).catch(() => ({ state: 'unreadable' }) as const);
      signal.throwIfAborted();
      this.save(at, size, mtime, note);
      await new Promise((r) => setImmediate(r));
    }
    const gone = [...known.keys()].filter((at) => !seen.has(at));
    for (const at of gone) this.drop(at);
    // What was taken away is not left in the journal beside the file either.
    if (gone.length) this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  }

  /** One note, read from the disk now. Throws when it lies outside of the chosen folders. */
  async read(root: string, rel: string, chosen: string[]): Promise<Note> {
    if (own(rel) || !within(rel, chosen) || rel.split('/').some((p) => p === '..' || !offered(p))) throw Error('This note is not in a folder that Milo may read.');
    return readNote(await textOf(root, rel));
  }
  private save(at: string, size: number, mtime: number, note: Note) {
    this.db.exec('BEGIN');
    try {
      this.drop(at);
      const n = note.state === 'ready' ? note : null;
      // Of a closed note only the place is kept, so that it is not read again each time.
      this.run('INSERT INTO notes VALUES(?,?,?,?,?,?,?,?)', at, size, mtime, note.state, n?.id || '', n?.title || '', n?.service || '', n?.date || '');
      for (const m of n?.messages || [])
        for (const [part, text] of passages(m.text).entries()) {
          const row = Number(this.run('INSERT INTO text(title,body) VALUES(?,?)', n!.title, text).lastInsertRowid);
          this.run('INSERT INTO parts VALUES(?,?,?,?,?,?,?)', row, at, m.id, m.who, Number(m.mine), m.at || n!.date, part);
        }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  private drop(at: string) {
    this.run('DELETE FROM text WHERE rowid IN (SELECT rowid FROM parts WHERE path=?)', at);
    this.run('DELETE FROM parts WHERE path=?', at);
    this.run('DELETE FROM notes WHERE path=?', at);
  }
  clear() {
    this.db.exec('DELETE FROM text; DELETE FROM parts; DELETE FROM notes; VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
  }
  counts() {
    const n = new Map(this.all<{ state: string; n: number }>('SELECT state, count(*) AS n FROM notes GROUP BY state').map((r) => [r.state, r.n]));
    return { ready: n.get('ready') || 0, private: n.get('private') || 0, other: n.get('other') || 0, unreadable: n.get('unreadable') || 0 };
  }
  at(id: string) {
    return this.all<{ path: string }>("SELECT path FROM notes WHERE id=? AND state='ready'", id)[0]?.path || null;
  }

  /**
   * The passages that fit best, of at most `notes` notes, and what was said right after each: a question that fits
   * needs its answer, and a proposal the user's word on it. Each note is read from the disk once more: what was closed,
   * changed or moved out since then does not go along.
   */
  async find(root: string, chosen: string[], asked: string, o: { most: number; notes: number; sure: number; known: string[] }): Promise<VaultHit[]> {
    const wanted = [...words(asked)].slice(0, 40);
    if (!wanted.length || !chosen.length) return [];
    const total = Math.max(1, this.all<{ n: number }>('SELECT count(*) AS n FROM parts')[0].n);
    const rows = this.all<Row>(
      `SELECT n.path, n.id, n.title, n.service, n.date, p.message, p.who, p.mine, p.at, p.part, text.body AS text
       FROM text JOIN parts p ON p.rowid=text.rowid JOIN notes n ON n.path=p.path WHERE text MATCH ? ORDER BY bm25(text, 2.0, 1.0) LIMIT 400`,
      wanted.map((w) => `"${w}"*`).join(' OR '),
    ).filter((r) => within(r.path, chosen));
    // A long message has many words that no note has. A name in it still says what it is about.
    const names = words((asked.match(/(?<=[\p{Ll}\p{N},;:“"'] ?)(?<![.!?] )\p{Lu}\p{Ll}[\p{L}\p{N}-]{2,}/gu) || []).join(' '));
    const rates = rate(rows.map((r) => words(`${r.title}\n${r.text}`)), wanted, total);
    const rated = rows.map((r, i) => ({ r, ...rates[i], rank: rates[i].score * (r.mine ? 1.15 : 1) })).filter((x) => x.clear && (x.score >= o.sure || (x.hits.length >= 2 && x.rare.some((w) => names.has(w))) || (x.score >= 0.3 && x.hits.length >= 3 && x.rare.length >= 2))).sort((a, b) => b.rank - a.rank || b.r.at.localeCompare(a.r.at));
    const out: VaultHit[] = [];
    const fresh = new Map<string, Extract<Note, { state: 'ready' }> | null>();
    const said = new Set(o.known);
    let left = o.most;
    const add = (r: Row, note: Extract<Note, { state: 'ready' }>, m: NoteMessage, part: number, words: string) => {
      const key = `${note.id}:${m.id}:${part}`;
      const text = words.trim();
      if (!text || said.has(key) || text.length + 80 > left || out.some((f) => f.text === text)) return false;
      said.add(key);
      left -= text.length + 80;
      out.push({ key, id: note.id, path: r.path, title: note.title, service: note.service, date: note.date, message: m.id, who: m.who, mine: m.mine, at: m.at || note.date, text, n: note.messages.indexOf(m) * 1000 + part });
      return true;
    };
    const taken: { r: Row; note: Extract<Note, { state: 'ready' }>; at: number }[] = [];
    const more: { r: Row; note: Extract<Note, { state: 'ready' }>; at: number }[] = [];
    for (const { r } of rated) {
      if (taken.length >= o.notes && !taken.some((t) => t.r.path === r.path)) continue;
      if (!fresh.has(r.path)) fresh.set(r.path, await this.read(root, r.path, chosen).then((n) => (n.state === 'ready' ? n : null), () => null));
      const note = fresh.get(r.path);
      const at = note && note.id === r.id ? note.messages.findIndex((m) => m.id === r.message && m.mine === Boolean(r.mine) && passages(m.text)[r.part] === r.text) : -1;
      if (!note || at < 0) continue;
      if (taken.some((t) => t.note.id === note.id)) more.push({ r, note, at });
      else if (add(r, note, note.messages[at], r.part, r.text)) taken.push({ r, note, at });
    }
    for (const { r, note, at } of taken)
      for (const m of note.messages.slice(at + 1, at + 3)) if (m.id) add(r, note, m, 0, short(passages(m.text)[0] || ''));
    for (const { r, note, at } of more) if (out.filter((f) => f.id === note.id).length < 4) add(r, note, note.messages[at], r.part, r.text);
    return out;
  }
}
