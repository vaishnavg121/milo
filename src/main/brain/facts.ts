import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { areaFit, wantedIn, type Area } from './factAreas';
import { match, sameMeaning } from '../memoryMatch';
import { held, type Held } from './factFilter';

/** `waits`: the user has not answered. `open`: agents may have it. `no`: refused or taken back, and never offered again. */
export type FactState = 'waits' | 'open' | 'no';
export type Fact = {
  id: string;
  text: string;
  subject: string;
  day: string;
  /** The note it comes from. Only the user sees it. */
  note: string;
  state: FactState;
  /** What kept it back. Null: nothing did, and it waits only because Milo is still new to this user. */
  held: Held | null;
  /** The user said yes to exactly this sentence. */
  yes: boolean;
};
/** What an agent gets of a fact: not its note, and not its subject either, which is a name out of the user's own notes. */
export type OpenFact = Pick<Fact, 'text' | 'day'>;

/** So many facts wait for an answer of the user each, whatever the filter says. */
export const FIRST_ONES = 50;
/** With a message. */
export const WITH_MESSAGE = 5;
const MOST = 2000;

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Facts about how the user works, for agents. Notes are never in here, only sentences made from them. Its own file:
 * the map of the vault (`map.ts`) knows the titles of private notes, and nothing for agents may come near that.
 */
export class Facts {
  private db: DatabaseSync;
  constructor(
    file: string,
    private secrets: (text: string) => boolean,
  ) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS facts(id TEXT PRIMARY KEY, text TEXT NOT NULL, same TEXT NOT NULL UNIQUE, subject TEXT NOT NULL, day TEXT NOT NULL, note TEXT NOT NULL, state TEXT NOT NULL, held TEXT, yes INTEGER NOT NULL DEFAULT 0, answered INTEGER NOT NULL DEFAULT 0);
    `);
  }
  close() {
    this.db.close();
  }

  private all = (where: string, ...v: string[]) =>
    (this.db.prepare(`SELECT id, text, subject, day, note, state, held, yes FROM facts WHERE ${where} ORDER BY day DESC, rowid DESC`).all(...v) as (Omit<Fact, 'yes'> & { yes: number })[]).map((f) => ({ ...f, yes: Boolean(f.yes) }));
  private one = (id: string) => this.all('id = ?', id)[0];
  /** How many answers the user has given so far. */
  answers = () => (this.db.prepare('SELECT count(*) n FROM facts WHERE answered = 1').get() as { n: number }).n;
  view = () => ({ waits: this.all("state = 'waits'"), open: this.all("state = 'open'"), first: Math.max(0, FIRST_ONES - this.answers()) });

  /** New sentences of the fact maker. Returns how many were kept. A key, a password or a number of an ID is not even written down. */
  offer(found: { text: string; subject: string; day: string; note: string }[]): number {
    let kept = 0;
    const known = this.all('1 = 1');
    for (const f of found) {
      const text = f.text.normalize('NFKC').replace(/\s+/g, ' ').trim();
      const why = held(text, this.secrets);
      if (!text || why === 'secret' || why === 'form' || known.length >= MOST) continue;
      if (known.some((k) => plain(k.text) === plain(text) || sameMeaning(k.text, text))) continue;
      const fact: Fact = { ...f, text, id: randomUUID().slice(0, 12), state: why || this.answers() < FIRST_ONES ? 'waits' : 'open', held: why, yes: false };
      this.db.prepare('INSERT INTO facts(id, text, same, subject, day, note, state, held) VALUES(?,?,?,?,?,?,?,?)').run(fact.id, text, plain(text), f.subject, f.day, f.note, fact.state, why);
      known.push(fact);
      kept++;
    }
    return kept;
  }
  /** The user's yes or no to one sentence. A yes can be taken back with a no at any time. There is no answer for several at once. */
  answer(id: string, yes: boolean) {
    const f = this.one(id);
    if (!f) throw Error('This fact is not there any more.');
    this.db.prepare('UPDATE facts SET state = ?, yes = ?, answered = 1 WHERE id = ?').run(yes ? 'open' : 'no', yes ? 1 : 0, id);
  }

  /** What agents may have. The filter looks again each time, so that a stricter one also counts for what is open already. */
  private free = (): Fact[] => this.all("state = 'open'").filter((f) => f.yes || !held(f.text, this.secrets));
  /** The facts that fit some words. Empty when nothing fits; an agent is never told that something was held back. */
  find(words: string, most = WITH_MESSAGE, without: string[] = []): OpenFact[] {
    const there = this.free().filter((f) => !without.includes(f.text));
    const rated = match(there.map((f) => f.text), words), wanted = wantedIn(words);
    // Each next one of the same kind counts less, so that five facts about code do not push out the one about colours.
    const seen = new Map<Area, number>();
    return there
      .map((f, i) => {
        const fit = areaFit(f.text, wanted), nth = fit ? seen.get(fit.area) || 0 : 0;
        if (fit) seen.set(fit.area, nth + 1);
        return { f, score: rated[i].score + (fit ? fit.weight / (1 + nth) : 0) };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, most)
      .map(({ f }) => ({ text: f.text, day: f.day }));
  }
}
