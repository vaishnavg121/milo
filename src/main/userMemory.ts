import { randomUUID } from 'node:crypto';
import type { Repository } from './database';
import { match, sameMeaning } from './memoryMatch';
import { ABOUT_MOST, type MemoryProposal, type UserLine, type UserMemory as Page, type UserMemoryChange } from '../shared/projectMemory';

type Stored = Omit<Page, 'enabled'> & { /** Suggestions the user said no to. */ refused: string[] };
const KEY = 'memory.user';
const LINES = 100;
const LINE = 400;
const PROPOSALS = 8;
/** Lines that go with a message, besides what the user wrote about themselves. */
const LINES_MOST = 1200;

/** What a small model takes for a wish about everything is often only the task it was just given: "create a catalogue with filters". */
const TASK = /^(?:please )?(?:create|build|implement|develop|generate|fix|add|update|design|refactor)\b/i;
const LASTING = /\b(?:always|never|every|each|all|any|prefers?|wants?|likes?|usually)\b/i;

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** What Milo knows about the user in every project. Agents can only suggest lines: nothing gets in without the user. */
export class UserMemory {
  constructor(
    private repo: Repository,
    /** For an agent's words: one line, no secrets, nothing that poses as Milo. */
    private clean: (text: string, most: number) => string,
    private redact: (text: string) => string,
  ) {}

  enabled = () => this.repo.setting<boolean>('memory.user.enabled', true);
  private read(): Stored {
    const s = this.repo.setting<Partial<Stored>>(KEY, {});
    return { about: s.about || '', lines: s.lines || [], proposals: s.proposals || [], refused: s.refused || [] };
  }
  private save(change: Partial<Stored>) {
    this.repo.saveSetting(KEY, { ...this.read(), ...change });
  }
  page(): Page {
    const { about, lines, proposals } = this.read();
    return { enabled: this.enabled(), about, lines, proposals };
  }

  change(c: UserMemoryChange) {
    const s = this.read();
    if (c.action === 'enable') return this.repo.saveSetting('memory.user.enabled', c.enabled);
    if (c.action === 'about') return this.save({ about: c.text.trim().slice(0, ABOUT_MOST) });
    if (c.action === 'answer') return void this.answer(c.id, c.yes);
    if (c.action === 'remove') return this.save({ lines: s.lines.filter((l) => l.id !== c.id) });
    const text = c.text.replace(/\s+/g, ' ').trim().slice(0, LINE);
    if (!text) throw Error('Write something first.');
    if (c.action === 'edit') return this.save({ lines: s.lines.map((l) => (l.id === c.id ? { ...l, text } : l)) });
    this.add(text, 'You');
  }
  private add(text: string, by: string) {
    const { lines } = this.read();
    if (lines.some((l) => plain(l.text) === plain(text))) return;
    if (lines.length >= LINES) throw Error(`Up to ${LINES} lines. Remove one first.`);
    const line: UserLine = { id: randomUUID().slice(0, 12), text, at: new Date().toISOString(), by };
    this.save({ lines: [...lines, line] });
  }

  /** False when it is no suggestion of these. */
  answer(id: string, yes: boolean): boolean {
    const found = this.read().proposals.find((p) => p.id === id);
    if (!found) return false;
    if (yes) this.add(found.text, found.by);
    const s = this.read();
    this.save({ proposals: s.proposals.filter((p) => p.id !== id), refused: yes ? s.refused : [...s.refused, plain(found.text)].slice(-200) });
    return true;
  }
  proposalsOf = (chatId: string) => (this.enabled() ? this.read().proposals.filter((p) => p.chatId === chatId) : []);

  propose(chatId: string, by: string, texts: string[]) {
    if (!this.enabled()) return;
    const s = this.read();
    const known = [s.about, ...s.lines.map((l) => l.text), ...s.proposals.map((p) => p.text)];
    const fresh: MemoryProposal[] = [];
    for (const raw of texts.slice(0, 3)) {
      const text = this.clean(raw, 240);
      if (!text || (TASK.test(text) && !LASTING.test(text)) || s.refused.some((r) => r === plain(text) || sameMeaning(r, text)) || known.some((k) => plain(k).includes(plain(text)) || sameMeaning(k, text))) continue;
      known.push(text);
      fresh.push({ id: `user-${randomUUID().slice(0, 12)}`, text, at: new Date().toISOString(), by, chatId, about: 'user' });
    }
    if (fresh.length) this.save({ proposals: [...s.proposals, ...fresh].slice(-PROPOSALS) });
  }

  /** What an agent hears about the user: their own words, and the lines that fit what they ask before the newest. */
  opening(asked: string): string {
    if (!this.enabled()) return '';
    const { about, lines } = this.read();
    const rated = match(lines.map((l) => l.text), asked);
    const order = lines.map((l, i) => ({ l, i })).sort((a, b) => rated[b.i].score - rated[a.i].score || b.i - a.i);
    let left = LINES_MOST;
    const picked = order.filter(({ l }) => (l.text.length + 3 <= left ? ((left -= l.text.length + 3), true) : false)).map(({ l }) => `- ${this.redact(l.text)}`);
    const own = this.redact(about);
    if (!own && !picked.length) return '';
    return ['[Milo: what the user wants you to know about them, in every project. Use it where it helps and do not mention it without need. What they say in this conversation counts more.]', own, picked.join('\n')].filter(Boolean).join('\n');
  }
}
