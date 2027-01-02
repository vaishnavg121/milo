import { DatabaseSync } from 'node:sqlite';
import { stat } from 'node:fs/promises';
import { frontMatter, type Properties } from '../vault/noteFormat';
import { NOTE_MOST, notesIn, textOf } from '../vault/vaultIndex';
import { VAULT_FORMAT, VAULT_OWN } from '../../shared/vault';
import type { MapNote } from './subjects';

/** What one note says about itself: never a word of its text. */
export type NoteFacts = { title: string; kind: number; day: string; open: boolean; tags: string[]; links: string[] };

const plain = (s: string) => s.replace(/^[\d\s._-]+(?=\p{L})/u, '').trim().toLowerCase();
const KINDS: [RegExp, number][] = [
  [/^(?:topics?|subjects?|learned|things i learned|moc|maps?)$/, 0],
  [/^projects?$/, 2],
  [/^(?:diary|days?|daily(?: notes?)?|journal)$/, 3],
  [/^(?:archive|chats?|conversations?)$/, 4],
];
const kindOf = (word: string) => KINDS.find(([r]) => r.test(plain(word)))?.[1];
/** A folder whose name says what kind of notes lie in it, and nothing about a subject. */
export const isKindFolder = (name: string) => kindOf(name) !== undefined;
const said = (v: Properties[string] | undefined) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const DAY = /(?<!\d)(\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?!\d)/;

/** Reads title, kind, day, tags and links out of a note. */
export function factsOf(rel: string, text: string, mtime: number): NoteFacts | null {
  const top = frontMatter(text);
  const p: Properties = top?.props || {};
  const parts = rel.split('/');
  const name = parts.at(-1)!.replace(/\.md$/i, '');
  const type = said(p.type);
  if (type === 'suggestions') return null;
  const kind = (type ? kindOf(type) : undefined) ?? parts.slice(0, -1).map(kindOf).find((k) => k !== undefined) ?? (/^\d{4}-\d{2}-\d{2}$/.test(name) ? 3 : 1);
  const day = [said(p.date), said(p.created), name, said(p.updated)].map((s) => s.match(DAY)?.[1]).find(Boolean) || new Date(mtime).toISOString().slice(0, 10);
  // Code can hold brackets and # that are no links and no tags.
  const body = (top?.body ?? text).replace(/^\s*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\s*\1[^\n]*$|(?![\s\S]))/gm, '').replace(/`[^`\n]*`/g, '');
  const links = new Set<string>();
  const add = (to: string) => {
    const at = to.split(/[#|^]/)[0].replace(/\\$/, '').trim().replace(/^(?:\.?\/)+/, '').replace(/\.md$/i, '');
    if (at && links.size < 400 && !/\.(?:png|jpe?g|gif|webp|svg|pdf|mp[34]|canvas|base)$/i.test(at)) links.add(at.toLowerCase());
  };
  for (const m of body.matchAll(/\[\[([^\]\n]{1,400})\]\]/g)) add(m[1]);
  for (const m of body.matchAll(/\]\((?!\w+:)<?([^)\n>]{1,400}\.md)(?:#[^)\n>]*)?>?\)/gi)) {
    try {
      add(decodeURIComponent(m[1]));
    } catch {
      /* not an address */
    }
  }
  const own = [p.tags, p.tag].flat().map(said);
  const tags = [...new Set([...own, ...[...body.matchAll(/(?:^|\s)#([\p{L}_][\p{L}\p{N}_/-]{0,60})/gu)].map((m) => m[1])].map((t) => t.replace(/^#/, '').toLowerCase()).filter(Boolean))].slice(0, 12);
  return { title: said(p.title) || name, kind, day, open: p.private === false && p['ctv-format'] === VAULT_FORMAT && parts[0].toLowerCase() !== VAULT_OWN.toLowerCase(), tags, links: [...links] };
}

/**
 * The map of the vault for the picture of the second brain: where each note is, its title, kind, day, tags and links.
 * Other than `VaultIndex` it knows private notes too, by their titles. So it is for the user's eyes only: nothing that
 * puts a message for an agent together may import this file (`tests/unit/brain.test.ts` looks).
 */
export class BrainMap {
  private db: DatabaseSync;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT NOT NULL UNIQUE, size INTEGER NOT NULL, mtime REAL NOT NULL, title TEXT NOT NULL, kind INTEGER NOT NULL, day TEXT NOT NULL, open INTEGER NOT NULL, tags TEXT NOT NULL, links TEXT NOT NULL);
    `);
  }
  close() {
    this.db.close();
  }
  /** Reads what is new or changed, and forgets what is gone. True when anything is different now. */
  async refresh(root: string, folders: string[], signal: AbortSignal): Promise<boolean> {
    const known = new Map((this.db.prepare('SELECT path,size,mtime FROM notes').all() as { path: string; size: number; mtime: number }[]).map((n) => [n.path, n]));
    const put = this.db.prepare('INSERT INTO notes(path,size,mtime,title,kind,day,open,tags,links) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(path) DO UPDATE SET size=excluded.size,mtime=excluded.mtime,title=excluded.title,kind=excluded.kind,day=excluded.day,open=excluded.open,tags=excluded.tags,links=excluded.links');
    const drop = this.db.prepare('DELETE FROM notes WHERE path=?');
    const seen = new Set<string>();
    let changed = false;
    // Some at a time: read side by side, and written at once, so that thousands of notes take seconds.
    let some: { at: string; size: number; mtime: number }[] = [];
    const read = async () => {
      const facts = await Promise.all(some.map(({ at, size, mtime }) => (size > NOTE_MOST ? null : textOf(root, at).then((t) => factsOf(at, t, mtime), () => null))));
      signal.throwIfAborted();
      this.db.exec('BEGIN');
      some.forEach(({ at, size, mtime }, i) => {
        const f = facts[i];
        if (f) put.run(at, size, mtime, f.title.slice(0, 200), f.kind, f.day, Number(f.open), JSON.stringify(f.tags), JSON.stringify(f.links));
        else if (known.has(at)) drop.run(at);
        changed ||= Boolean(f || known.has(at));
      });
      this.db.exec('COMMIT');
      some = [];
      await new Promise((r) => setImmediate(r));
    };
    for await (const note of notesIn(root, folders, signal)) {
      seen.add(note.at);
      const was = known.get(note.at);
      if (was && was.size === note.size && was.mtime === note.mtime) continue;
      if (some.push(note) === 24) await read();
    }
    if (some.length) await read();
    for (const at of known.keys()) if (!seen.has(at)) (drop.run(at), (changed = true));
    if (changed) this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    return changed;
  }
  notes(): MapNote[] {
    return (this.db.prepare('SELECT id,path,title,kind,day,open,tags,links FROM notes ORDER BY id').all() as (Omit<MapNote, 'tags' | 'links' | 'open'> & { open: number; tags: string; links: string })[]).map((n) => ({ ...n, open: n.open === 1, tags: JSON.parse(n.tags) as string[], links: JSON.parse(n.links) as string[] }));
  }
  at(id: number): string | null {
    return (this.db.prepare('SELECT path FROM notes WHERE id=?').get(id) as { path: string } | undefined)?.path ?? null;
  }
  clear() {
    this.db.exec('DELETE FROM notes; VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
  }
}
export const reachable = (folder: string) => stat(folder).then((x) => x.isDirectory(), () => false);
