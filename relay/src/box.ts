import { boxOf, bytesOf, entryText, FILE_PART, LARGEST_ENTRY, LARGEST_FILE, MOST_INVITES, MOST_MEMBERS, OWNER_ASKS, proofText, signedBy, textOf, tokenOf, type Entry, type Knock, type ToBox, type FromBox } from './shareProtocol';

/**
 * One shared chat: a locked box in the Cloudflare account of the person who shares. The box keeps what the members'
 * Milos put in, in one order, and tells the others at once. Everything in it was encrypted on a computer, so the box
 * sees sizes, times and public keys, never a name or a word.
 *
 * The box is named after the owner's public key. Only who holds the private key can open it, let people in, or delete it.
 */
/** What the box needs of the place it runs in: a Durable Object of Cloudflare, or the sharer's own Milo (ownBox.ts). */
export type BoxSocket = { readonly readyState: number; send(text: string): void; close(code: number, why: string): void; serializeAttachment(seat: unknown): void; deserializeAttachment(): unknown };
export type BoxState = {
  storage: {
    sql: { exec(sql: string, ...values: (string | number | Uint8Array)[]): Iterable<unknown> & { toArray(): unknown[] }; readonly databaseSize: number };
    transactionSync(work: () => void): void;
    deleteAll(): Promise<void>;
  };
  acceptWebSocket(ws: BoxSocket): void;
  getWebSockets(): BoxSocket[];
};
const OPEN = 1;
type Seat = { as: 'new'; nonce: string; box: string } | { as: 'owner' | 'member'; key: string } | { as: 'guest'; key: string; token: string };
/** One answer stays small enough for a slow line. */
const PAGE = 1_000_000;
/** What one connection may send in a minute. A person cannot reach it, a broken program can. */
const PACE = 600;
/** What one person who was let in may keep in the box. */
const MOST_OF_MEMBER = 200_000_000;

export class Box {
  private pace = new Map<BoxSocket, { minute: number; n: number }>();
  /** `mayMake`: whether this owner may begin a box here at all. */
  constructor(private state: BoxState, private mayMake: (owner: string) => Promise<boolean> = async () => true) {}
  private rows<T>(sql: string, ...values: (string | number)[]) {
    return this.state.storage.sql.exec(sql, ...values).toArray() as T[];
  }
  /** Nothing is written before an owner has proven the box is theirs, so a guess leaves no trace. */
  private there() {
    return this.rows("SELECT 1 FROM sqlite_master WHERE type='table' AND name='box'").length > 0;
  }
  private make(owner: string, name: string) {
    this.state.storage.transactionSync(() => {
      for (const table of [
        'box(owner TEXT NOT NULL, name TEXT NOT NULL)',
        'members(key TEXT PRIMARY KEY, since INTEGER NOT NULL)',
        'locks(epoch INTEGER NOT NULL, member TEXT NOT NULL, lock TEXT NOT NULL, PRIMARY KEY(epoch, member))',
        'entries(n INTEGER PRIMARY KEY AUTOINCREMENT, writer TEXT NOT NULL, seq INTEGER NOT NULL, epoch INTEGER NOT NULL, sealed TEXT NOT NULL, sig TEXT NOT NULL, UNIQUE(writer, seq))',
        'invites(token TEXT PRIMARY KEY, until INTEGER NOT NULL, guest TEXT, knock TEXT)',
      ]) this.state.storage.sql.exec(`CREATE TABLE IF NOT EXISTS ${table}`);
      this.state.storage.sql.exec('INSERT INTO box VALUES (?,?)', owner, name);
    });
  }
  private seats(as?: Seat['as']) {
    return this.state.getWebSockets().flatMap((ws) => {
      const seat = ws.readyState === OPEN ? (ws.deserializeAttachment() as Seat | null) : null;
      return seat && (!as || seat.as === as) ? [{ ws, seat }] : [];
    });
  }
  private say(ws: BoxSocket, said: FromBox) {
    try {
      ws.send(JSON.stringify(said));
    } catch {
      /* Already gone. */
    }
  }
  private close(ws: BoxSocket, code: number, why: string) {
    try {
      ws.close(code, why);
    } catch {
      /* Already gone. */
    }
  }

  /** Somebody connected. They prove who they are with the next message. */
  greet(ws: BoxSocket, box: string) {
    const strangers = this.seats('new');
    if (strangers.length > 7) this.close(strangers[0].ws, 4408, 'Took too long');
    const nonce = textOf(crypto.getRandomValues(new Uint8Array(32)));
    this.state.acceptWebSocket(ws);
    ws.serializeAttachment({ as: 'new', nonce, box } satisfies Seat);
    this.say(ws, { t: 'hello', nonce });
  }

  async heard(ws: BoxSocket, message: unknown) {
    const seat = ws.deserializeAttachment() as Seat | null;
    if (!seat || typeof message !== 'string') return;
    if (message.length > LARGEST_ENTRY * 1.5) return this.close(ws, 4413, 'Too large');
    const minute = Math.floor(Date.now() / 60_000);
    const pace = this.pace.get(ws);
    const n = pace?.minute === minute ? pace.n + 1 : 1;
    this.pace.set(ws, { minute, n });
    if (n > PACE) return this.close(ws, 4429, 'Too fast');
    let said: ToBox;
    try {
      said = JSON.parse(message) as ToBox;
    } catch {
      return this.close(ws, 4400, 'Unreadable');
    }
    try {
      if (seat.as === 'new') return await this.enter(ws, seat, said);
      const value = await this.answer(ws, seat, said);
      if ('id' in said) this.say(ws, { t: 'done', id: said.id, value });
    } catch (e) {
      // Cloudflare's own words, for example that the free day is used up, reach the owner's Milo.
      if ('id' in said) this.say(ws, { t: 'failed', id: said.id, error: e instanceof Error ? e.message : 'The box did not answer.' });
      else this.close(ws, 4400, 'Unreadable');
    }
  }

  private async enter(ws: BoxSocket, seat: Extract<Seat, { as: 'new' }>, said: ToBox) {
    if (said.t !== 'enter' || typeof said.key !== 'string' || typeof said.sig !== 'string') return this.close(ws, 4400, 'Unreadable');
    if (!(await signedBy(said.key, said.sig, proofText(seat.box, seat.nonce, said.as)))) return this.close(ws, 4403, 'Not yours');
    if (said.as === 'owner') {
      if ((await boxOf(said.key, String(said.salt))) !== seat.box) return this.close(ws, 4403, 'Not yours');
      if (!this.there()) {
        // A box that was emptied is not made again by a Milo that did not hear of it.
        if (!said.make) return this.close(ws, 4404, 'Not there');
        if (!(await this.mayMake(said.key))) return this.close(ws, 4403, 'Not yours');
        if (!this.there()) this.make(said.key, seat.box);
      }
      // The same Milo came back before its old connection was seen to be gone.
      for (const old of this.seats('owner')) if (old.ws !== ws) this.close(old.ws, 4409, 'Connected again');
      ws.serializeAttachment({ as: 'owner', key: said.key } satisfies Seat);
      return this.welcome(ws, 'owner', said.key);
    }
    if (!this.there()) return this.close(ws, 4404, 'Not there');
    if (said.as === 'member') {
      if (!this.rows('SELECT 1 FROM members WHERE key=?', said.key).length) return this.close(ws, 4401, 'Not a member');
      ws.serializeAttachment({ as: 'member', key: said.key } satisfies Seat);
      return this.welcome(ws, 'member', said.key);
    }
    const token = await tokenOf(String(said.token));
    const [invite] = this.rows<{ until: number; guest: string | null }>('SELECT until, guest FROM invites WHERE token=?', token);
    if (!invite || invite.until < Date.now()) return this.close(ws, 4410, 'Invitation is over');
    // The first who comes with the link is the only one it lets in.
    if (invite.guest && invite.guest !== said.key) return this.close(ws, 4411, 'Invitation was used');
    if (!invite.guest) this.state.storage.sql.exec('UPDATE invites SET guest=? WHERE token=?', said.key, token);
    ws.serializeAttachment({ as: 'guest', key: said.key, token } satisfies Seat);
    this.say(ws, { t: 'in', as: 'guest', last: 0, size: 0, locks: [], mine: 0 });
    this.tellKnock(token, ws);
  }
  private locksOf(key: string) {
    return this.rows<{ epoch: number; lock: string }>('SELECT epoch, lock FROM locks WHERE member=? ORDER BY epoch', key);
  }
  private last() {
    return this.rows<{ n: number | null }>('SELECT MAX(n) AS n FROM entries')[0].n || 0;
  }
  private welcome(ws: BoxSocket, as: 'owner' | 'member', key: string) {
    const mine = this.rows<{ n: number | null }>('SELECT MAX(seq) AS n FROM entries WHERE writer=?', key)[0].n || 0;
    this.say(ws, { t: 'in', as, last: this.last(), size: this.state.storage.sql.databaseSize, locks: this.locksOf(key), mine });
    if (as === 'owner') for (const { token } of this.rows<{ token: string }>('SELECT token FROM invites WHERE knock IS NOT NULL')) this.tellKnock(token, ws);
  }
  private tellKnock(token: string, only?: BoxSocket) {
    const [row] = this.rows<{ knock: string | null }>('SELECT knock FROM invites WHERE token=?', token);
    if (!row?.knock) return;
    for (const { ws, seat } of only ? [{ ws: only, seat: only.deserializeAttachment() as Seat }] : this.seats())
      if (seat.as === 'owner' || (seat.as === 'guest' && seat.token === token)) this.say(ws, { t: 'knock', token, knock: JSON.parse(row.knock) as Knock });
  }

  private heldBy(key: string) {
    return ['entries', 'files'].reduce((n, table) => n + (this.rows<{ n: number | null }>(`SELECT SUM(LENGTH(sealed)) AS n FROM ${table} WHERE writer=?`, key)[0].n || 0), 0);
  }
  /** Files lie apart from the list, in parts, and only who needs one fetches it. Everybody has only their own to change. */
  private files(seat: Extract<Seat, { as: 'owner' | 'member' }>, said: Extract<ToBox, { t: 'store' | 'load' | 'erase' }>) {
    const sql = this.state.storage.sql;
    if (typeof said.file !== 'string' || said.file.length > 80) throw Error('Unreadable.');
    if (said.t === 'erase') return void sql.exec('DELETE FROM files WHERE writer=? AND file=?', seat.key, said.file);
    if (!Number.isInteger(said.part) || said.part < 0 || said.part > LARGEST_FILE / FILE_PART) throw Error('Unreadable.');
    if (said.t === 'load') {
      const [row] = this.rows<{ sealed: ArrayBuffer | Uint8Array }>('SELECT sealed FROM files WHERE writer=? AND file=? AND part=?', String(said.writer), said.file, said.part);
      if (!row) throw Error('This file is not online any more.');
      return { sealed: textOf(new Uint8Array(row.sealed)) };
    }
    if (typeof said.sealed !== 'string') throw Error('Unreadable.');
    const bytes = bytesOf(said.sealed);
    if (bytes.length > FILE_PART + 100) throw Error('Unreadable.');
    if (seat.as !== 'owner' && this.heldBy(seat.key) + bytes.length > MOST_OF_MEMBER) throw Error('Your answers in this chat have reached their limit.');
    sql.exec('INSERT OR REPLACE INTO files VALUES (?,?,?,?)', seat.key, said.file, said.part, bytes);
    return { size: sql.databaseSize };
  }

  private async answer(ws: BoxSocket, seat: Exclude<Seat, { as: 'new' }>, said: ToBox): Promise<unknown> {
    const sql = this.state.storage.sql;
    // Emptied while this connection was still open.
    if (!this.there()) return this.close(ws, 4404, 'Not there');
    // A box from a.61 has no such table.
    sql.exec('CREATE TABLE IF NOT EXISTS files(writer TEXT NOT NULL, file TEXT NOT NULL, part INTEGER NOT NULL, sealed BLOB NOT NULL, PRIMARY KEY(writer, file, part))');
    if (said.t === 'knock') {
      if (typeof said.text !== 'string' || said.text.length > 4000) throw Error('Unreadable.');
      const token = seat.as === 'guest' ? seat.token : seat.as === 'owner' ? String(said.token) : '';
      const [row] = this.rows<{ knock: string | null }>('SELECT knock FROM invites WHERE token=?', token);
      if (!row) throw Error('That invitation is over.');
      const knock = (row.knock ? JSON.parse(row.knock) : {}) as Knock;
      // Each step once and in its order: nobody can answer again after they have seen the other side's number.
      const step = seat.as === 'owner' ? 'answer' : knock.answer ? 'reveal' : 'ask';
      if (knock[step] || (step === 'answer' && !knock.ask)) throw Error('That step was already made.');
      sql.exec('UPDATE invites SET knock=? WHERE token=?', JSON.stringify({ ...knock, [step]: said.text }), token);
      return this.tellKnock(token);
    }
    if (seat.as === 'guest') throw Error('Not allowed.');
    if (said.t === 'since') {
      const list: (Entry & { n: number })[] = [];
      let size = 0;
      for (const row of sql.exec('SELECT n, writer, seq, epoch, sealed, sig FROM entries WHERE n>? ORDER BY n', Number(said.n) || 0)) {
        const entry = row as unknown as Entry & { n: number };
        list.push(entry);
        size += entry.sealed.length;
        if (size > PAGE) break;
      }
      return { list, last: this.last() };
    }
    if (said.t === 'store' || said.t === 'load' || said.t === 'erase') return this.files(seat, said);
    if (said.t === 'put') {
      // Others write answers, but cannot fill the owner's storage.
      if (seat.as !== 'owner' && this.heldBy(seat.key) > MOST_OF_MEMBER) throw Error('Your answers in this chat have reached their limit.');
      const e = said.entry;
      if (e.writer !== seat.key || typeof e.sealed !== 'string' || !Number.isInteger(e.seq) || !Number.isInteger(e.epoch) || e.sealed.length > LARGEST_ENTRY * 1.4) throw Error('Unreadable.');
      const mine = this.rows<{ n: number | null }>('SELECT MAX(seq) AS n FROM entries WHERE writer=?', seat.key)[0].n || 0;
      // Sent twice, because the answer to the first time was lost.
      if (e.seq <= mine) return { n: this.rows<{ n: number }>('SELECT n FROM entries WHERE writer=? AND seq=?', seat.key, e.seq)[0]?.n };
      if (e.seq !== mine + 1) throw Error('One is missing before this.');
      const [{ name }] = this.rows<{ name: string }>('SELECT name FROM box');
      if (!(await signedBy(e.writer, e.sig, entryText(name, e)))) throw Error('Not signed.');
      const [{ n }] = sql.exec('INSERT INTO entries(writer, seq, epoch, sealed, sig) VALUES (?,?,?,?,?) RETURNING n', e.writer, e.seq, e.epoch, e.sealed, e.sig).toArray() as { n: number }[];
      for (const other of this.seats()) if (other.ws !== ws && (other.seat.as === 'owner' || other.seat.as === 'member')) this.say(other.ws, { t: 'new', entry: { ...e, n } });
      return { n, size: sql.databaseSize };
    }
    if (seat.as !== 'owner' || !OWNER_ASKS.includes(said.t as (typeof OWNER_ASKS)[number])) throw Error('Not allowed.');
    if (said.t === 'invite') {
      sql.exec('DELETE FROM invites WHERE until<?', Date.now());
      if (this.rows('SELECT 1 FROM invites').length >= MOST_INVITES) throw Error('Too many open invitations.');
      sql.exec('INSERT OR IGNORE INTO invites(token, until) VALUES (?,?)', String(said.token), Math.min(Number(said.until) || 0, Date.now() + 7 * 24 * 60 * 60_000));
      return;
    }
    if (said.t === 'uninvite') {
      sql.exec('DELETE FROM invites WHERE token=?', String(said.token));
      for (const other of this.seats('guest')) if ((other.seat as { token: string }).token === said.token) this.close(other.ws, 4410, 'Invitation is over');
      return;
    }
    if (said.t === 'members') {
      // The whole list at once, with the key of the current epoch locked for each: nobody is in without it.
      if (!Array.isArray(said.locks) || said.locks.length > MOST_MEMBERS || !Number.isInteger(said.epoch)) throw Error('Too many people.');
      this.state.storage.transactionSync(() => {
        const keep = new Set(said.locks.map((l) => l.member));
        for (const { key } of this.rows<{ key: string }>('SELECT key FROM members')) {
          if (keep.has(key)) continue;
          sql.exec('DELETE FROM members WHERE key=?', key);
          sql.exec('DELETE FROM locks WHERE member=?', key);
        }
        for (const { member, lock, before } of said.locks) {
          sql.exec('INSERT OR IGNORE INTO members VALUES (?,?)', member, Date.now());
          for (const l of [...(before || []), { epoch: said.epoch, lock }]) sql.exec('INSERT OR REPLACE INTO locks VALUES (?,?,?)', l.epoch, member, l.lock);
        }
      });
      const members = new Set(said.locks.map((l) => l.member));
      for (const other of this.seats('member')) {
        const key = (other.seat as { key: string }).key;
        if (members.has(key)) this.say(other.ws, { t: 'locks', locks: this.locksOf(key) });
        else this.close(other.ws, 4401, 'Not a member');
      }
      return;
    }
    if (said.t === 'end') {
      // Everything of this share leaves Cloudflare, the tables too.
      await this.state.storage.deleteAll();
      for (const other of this.seats()) if (other.ws !== ws) this.close(other.ws, 4404, 'Not there');
      return { gone: !this.there() };
    }
  }

  left(ws: BoxSocket) {
    this.pace.delete(ws);
  }
}
