import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { boxOf, CLOSED, textOf, tokenOf, type Entry, type Knock, type Lock } from '../../../relay/src/shareProtocol';
import type { Message } from '../../shared/contracts';
import { relayAddress } from '../../shared/phone';
import { INVITE_MS, plainName, readShareLink, shareContent, shareLink, type ShareContent, type SharedMessage, type SharePerson, type SharePreview, type ShareView, type TheirShare } from '../../shared/share';
import { BoxLink } from './boxLink';
import { mark, pieceOf, withoutFolders, type PieceDeps } from './pieces';
import { answerText, digitsOf, doorOf, epochKey, identityOf, inviteCode, isSigned, lockFor, newNumber, openEntry, openKnock, promiseOf, sealEntry, sealKnock, sign, unlock, type Identity } from './seal';

type Guest = { name: string; sign: string; lock: string; promise: string; ask: string; number: string; digits: string | null };
type Invite = { n: number; token: string; until: number; sent: boolean; guest: Guest | null };
type Mine = {
  box: string; salt: string; chatId: string; title: string; address: string; made: boolean; epoch: number; seq: number;
  people: (SharePerson & { lock: string })[]; /** The list of people is newer here than online. */ dirty: boolean;
  invites: Invite[]; next: number; told: Record<string, string>; pending: { seq: number; id: string; mark: string | null } | null;
  size: number; ending: boolean; lost: boolean;
};
type Theirs = {
  box: string; address: string; owner: { sign: string; lock: string }; by: string; title: string; at: string;
  phase: TheirShare['phase']; code: string; number: string; ask: string; digits: string | null; why: string;
  last: number; seq: number; locks: Lock[]; news: boolean;
};
type Saved = { mine: Mine[]; theirs: Theirs[]; name: string; address: string };
type Deps = {
  store: { get<T>(key: string, fallback: T): T; set(key: string, value: unknown): void };
  /** The file with this Milo's identity for sharing, and how it is kept secret there. */
  file: string;
  protect: { seal(text: string): Promise<Buffer>; open(bytes: Buffer): Promise<string> };
  /** Where conversations of others are kept, apart from the user's own. */
  folder: string;
  /** Null: it is gone. */
  chat: (id: string) => { title: string; updatedAt: string; messages: Message[]; folder: string | null } | null;
  /** Why this conversation cannot be shared, or null. */
  refuse: (chatId: string) => string | null;
  clean: PieceDeps['clean'];
  label: PieceDeps['label'];
  /** The address that phones use, unless the user has one only for sharing. */
  relay: () => string;
  changed: () => void;
  asked?: (name: string, title: string) => void;
  lookMs?: number;
  firstPauseMs?: number;
};
const KEPT = 'share.state';
const MOST_SHARES = 20;
const MOST_PEOPLE = 19;
const ABOUT = 'about';

/**
 * Conversations that somebody else may read in their own Milo. The owner's Milo encrypts each finished message and puts
 * it into a box in the owner's own Cloudflare account; the others fetch it there. They only read: nothing of theirs
 * comes into the owner's conversation, and nobody reaches the other's computer. docs/architecture/SHARING.md
 */
export class ShareService {
  private me: Identity | null = null;
  private saved: Saved;
  private links = new Map<string, BoxLink>();
  private working = new Map<string, Promise<void>>();
  private seen = new Map<string, string>();
  private texts = new Map<string, SharedMessage[]>();
  private timer: NodeJS.Timeout | null = null;
  private closed = false;
  private starting: Promise<Identity> | null = null;
  constructor(private deps: Deps) {
    this.saved = { mine: [], theirs: [], name: '', address: '', ...deps.store.get<Partial<Saved>>(KEPT, {}) };
  }
  private keep(tell = true) {
    this.deps.store.set(KEPT, this.saved);
    if (tell) this.deps.changed();
  }
  /** Nothing goes online for somebody who shares nothing. */
  async start() {
    if (this.saved.mine.length || this.saved.theirs.some((t) => live(t))) await this.identity().catch((e: Error) => console.warn('Milo sharing:', e.message));
    if (!this.me || this.closed) return;
    for (const m of this.saved.mine) this.openMine(m);
    for (const t of this.saved.theirs) if (live(t)) this.openTheirs(t);
    this.watch();
  }
  private identity() {
    return (this.starting ??= (async () => {
      const kept = await readFile(this.deps.file).catch((e: NodeJS.ErrnoException) => {
        if (e.code === 'ENOENT') return null;
        throw e;
      });
      let secret: Uint8Array;
      if (kept) secret = new Uint8Array(Buffer.from(await this.deps.protect.open(kept), 'base64'));
      else {
        secret = new Uint8Array(randomBytes(32));
        const sealed = await this.deps.protect.seal(Buffer.from(secret).toString('base64'));
        await mkdir(path.dirname(this.deps.file), { recursive: true });
        await writeFile(`${this.deps.file}.new`, sealed, { mode: 0o600 });
        await rename(`${this.deps.file}.new`, this.deps.file);
      }
      if (secret.length !== 32) throw Error('The key for sharing cannot be read.');
      return (this.me = identityOf(secret));
    })().catch((e) => {
      this.starting = null;
      throw e;
    }));
  }
  private watch() {
    this.timer ??= setInterval(() => {
      for (const m of this.saved.mine) this.look(m);
      if (this.saved.mine.some((m) => m.invites.some((i) => i.until < Date.now()))) {
        for (const m of this.saved.mine) m.invites = m.invites.filter((i) => i.until >= Date.now());
        this.keep();
      }
    }, this.deps.lookMs ?? 4000);
    this.timer.unref();
  }

  // ---------- what the user sees ----------

  view(): ShareView {
    return {
      name: this.saved.name, address: this.address().replace(/^ws/, 'http'),
      mine: this.saved.mine.map((m) => {
        const link = this.links.get(m.box);
        return {
          box: m.box, chatId: m.chatId, title: m.title, address: m.address.replace(/^ws/, 'http'), ending: m.ending, size: m.size,
          people: m.people.map(({ key, name, at }) => ({ key, name, at })),
          invites: m.invites.map((i) => ({ token: i.token, until: i.until, link: i.guest ? null : this.linkOf(m, i), guest: i.guest && { name: i.guest.name, digits: i.guest.digits } })),
          state: m.lost ? 'wrong' : link?.state || 'away', error: m.lost ? 'The online copy is gone.' : link?.error || '',
          waiting: m.ending ? 0 : this.news(m).length,
        };
      }),
      theirs: this.saved.theirs.map((t) => this.shown(t)),
    };
  }
  private shown(t: Theirs): TheirShare {
    const link = this.links.get(t.box);
    return { box: t.box, title: t.title, by: t.by, at: t.at, phase: t.phase, digits: t.digits, news: t.news, state: link?.state || 'away', error: t.why || link?.error || '' };
  }
  private address = () => this.saved.address || this.deps.relay();
  set({ name, address }: { name?: string; address?: string }) {
    if (name !== undefined) this.saved.name = plainName(name);
    if (address !== undefined) {
      const url = address.trim() ? relayAddress(address) : '';
      if (url === null) throw Error('That is not the address of a relay. It starts with https://.');
      this.saved.address = url;
    }
    this.keep();
    return this.view();
  }
  private pieces(chatId: string) {
    const chat = this.deps.chat(chatId);
    if (!chat) return null;
    const deps = { clean: this.deps.clean, label: this.deps.label, folder: chat.folder };
    return { chat, title: pieceTitle(chat.title, deps), list: chat.messages.flatMap((m) => pieceOf(m, deps) || []) };
  }
  preview(chatId: string): SharePreview {
    const why = this.deps.refuse(chatId);
    if (why) throw Error(why);
    const { chat, list } = this.pieces(chatId)!;
    return {
      messages: list.length, size: list.reduce((n, p) => n + Buffer.byteLength(JSON.stringify(p)), 0), files: list.reduce((n, p) => n + (p.kept || 0), 0),
      hidden: chat.messages.reduce((n, m) => n + (this.deps.clean(m.content) === m.content ? 0 : 1), 0),
    };
  }

  // ---------- the user's own conversations ----------

  private need(box: string) {
    const m = this.saved.mine.find((x) => x.box === box);
    if (!m) throw Error('This is not shared any more.');
    return m;
  }
  async share(chatId: string) {
    const why = this.deps.refuse(chatId);
    if (why) throw Error(why);
    if (!this.saved.name) throw Error('Write the name that the others should see first.');
    if (this.saved.mine.some((m) => m.chatId === chatId && !m.ending)) return this.view();
    if (this.saved.mine.length >= MOST_SHARES) throw Error(`Milo shares up to ${MOST_SHARES} chats at once.`);
    const address = this.address();
    if (!address) throw Error('Set up your Cloudflare address first.');
    const me = await this.identity();
    const salt = textOf(new Uint8Array(randomBytes(16)));
    const m: Mine = {
      box: await boxOf(me.sign, salt), salt, chatId, title: this.deps.chat(chatId)!.title, address, made: false, epoch: 1, seq: 0, people: [], dirty: false,
      invites: [], next: 1, told: {}, pending: null, size: 0, ending: false, lost: false,
    };
    this.saved.mine.push(m);
    await this.newInvite(m);
    this.openMine(m);
    this.watch();
    this.keep();
    return this.view();
  }
  private async newInvite(m: Mine) {
    if (m.people.length + m.invites.length >= MOST_PEOPLE) throw Error(`A chat can be shared with up to ${MOST_PEOPLE} people.`);
    const n = m.next++;
    m.invites.push({ n, token: await tokenOf(doorOf(inviteCode(this.me!, m.box, n))), until: Date.now() + INVITE_MS, sent: false, guest: null });
  }
  private linkOf(m: Mine, i: Invite) {
    return this.me && shareLink({ name: this.saved.name, address: m.address, box: m.box, sign: this.me.sign, lock: this.me.lock, code: inviteCode(this.me, m.box, i.n) });
  }
  async invite(box: string) {
    const m = this.need(box);
    if (m.ending) throw Error('This chat is not shared any more.');
    await this.identity();
    await this.newInvite(m);
    this.keep();
    this.work(m);
    return this.view();
  }
  async uninvite(box: string, token: string) {
    const m = this.need(box);
    m.invites = m.invites.filter((i) => i.token !== token);
    this.keep();
    await this.links.get(box)?.ask({ t: 'uninvite', token }).catch(() => {});
    return this.view();
  }
  /** The user compared the digits. Only now does the other get a key. */
  async decide(box: string, token: string, yes: boolean) {
    const m = this.need(box);
    const invite = m.invites.find((i) => i.token === token);
    if (!invite?.guest?.digits) throw Error('That invitation is over.');
    const { name, sign: key, lock } = invite.guest;
    if (yes) {
      if (this.links.get(box)?.state !== 'ready') throw Error('Milo is not connected now. Try again in a moment.');
      m.people = [...m.people.filter((p) => p.key !== key), { key, lock, name, at: new Date().toISOString() }];
      m.dirty = true;
      this.keep();
      this.work(m);
      await this.working.get(box);
      if (m.dirty) throw Error('The online copy did not answer. Milo tries again by itself.');
    }
    return this.uninvite(box, token);
  }
  /** They get nothing new from now on. What they have, they have. */
  async remove(box: string, key: string) {
    const m = this.need(box);
    if (!m.people.some((p) => p.key === key)) return this.view();
    m.people = m.people.filter((p) => p.key !== key);
    m.epoch++;
    m.dirty = true;
    this.keep();
    this.work(m);
    await this.working.get(box);
    return this.view();
  }
  /** Deletes the online copy. Without a connection it stays on the list until that is done. */
  async stop(box: string, anyway = false) {
    const m = this.need(box);
    if (anyway && m.ending) {
      this.dropMine(m);
      return this.view();
    }
    m.ending = true;
    m.invites = [];
    this.keep();
    if (m.lost) this.dropMine(m);
    else {
      this.links.get(box)?.retry();
      this.work(m);
      await this.working.get(box);
    }
    return this.view();
  }
  /** The user deleted the conversation. */
  async forget(chatId: string) {
    for (const m of this.saved.mine.filter((x) => x.chatId === chatId)) if (!m.ending) await this.stop(m.box);
  }
  private dropMine(m: Mine) {
    this.links.get(m.box)?.close();
    this.links.delete(m.box);
    this.saved.mine = this.saved.mine.filter((x) => x !== m);
    this.keep();
  }
  private openMine(m: Mine) {
    if (this.closed || this.links.has(m.box)) return;
    this.links.set(m.box, new BoxLink({
      address: m.address, box: m.box, me: this.me!, firstPauseMs: this.deps.firstPauseMs, changed: this.deps.changed,
      as: () => ({ as: 'owner', salt: m.salt, make: !m.made && !m.ending }),
      entered: (said) => {
        m.made = true;
        m.lost = false;
        m.size = said.size;
        // The last piece arrived although its answer did not.
        if (m.pending && said.mine >= m.pending.seq) this.told(m);
        // Milo's own data here are older than the box, for example after a copy of the computer was put back.
        if (said.mine > m.seq) [m.seq, m.told, m.pending] = [said.mine, {}, null];
        this.keep();
        this.work(m);
      },
      said: (said) => {
        if (said.t === 'knock') void this.knocked(m, said.token, said.knock).catch((e: Error) => console.warn('Milo sharing:', e.message));
      },
      closed: (code) => {
        if (code !== CLOSED.gone) return false;
        if (m.ending) this.dropMine(m);
        else {
          m.lost = true;
          this.keep();
        }
        return true;
      },
    }));
  }
  private told(m: Mine) {
    const { seq, id, mark } = m.pending!;
    if (mark === null) for (const one of id.split(' ')) delete m.told[one];
    else m.told[id] = mark;
    m.seq = seq;
    m.pending = null;
  }
  /** What the others do not have yet. */
  private news(m: Mine): { id: string; mark: string | null; content: ShareContent }[] {
    const now = this.pieces(m.chatId);
    if (!now) return [];
    m.title = now.chat.title;
    const about: ShareContent = { t: 'about', title: now.title, by: this.saved.name || 'Someone' };
    const there = new Set(now.list.map((p) => p.id));
    // A message that the user took out, or wrote anew, leaves the copy of the others too.
    const gone = Object.keys(m.told).filter((id) => id !== ABOUT && !there.has(id)).slice(0, 500);
    return [
      ...[{ id: ABOUT, mark: mark(about), content: about }, ...now.list.map((p) => ({ id: p.id, mark: mark(p), content: p }))].filter((p) => m.told[p.id] !== p.mark),
      ...(gone.length ? [{ id: gone.join(' '), mark: null, content: { t: 'gone' as const, ids: gone } }] : []),
    ];
  }
  /** A cheap look whether the conversation changed. */
  private look(m: Mine) {
    if (this.links.get(m.box)?.state !== 'ready') return;
    const chat = this.deps.chat(m.chatId);
    const now = `${chat?.updatedAt} ${chat?.title} ${chat?.messages.length} ${chat?.messages.at(-1)?.state} ${this.saved.name}`;
    if (this.seen.get(m.box) === now && !m.dirty && !m.pending && !m.ending) return;
    this.seen.set(m.box, now);
    this.work(m);
  }
  /** One after another, and always with what holds at that moment. */
  private work(m: Mine) {
    const next = (this.working.get(m.box) || Promise.resolve()).then(() => this.bring(m)).catch((e: Error) => {
      this.seen.delete(m.box);
      const link = this.links.get(m.box);
      if (link?.state === 'ready') link.error = e.message;
      this.deps.changed();
    });
    this.working.set(m.box, next);
  }
  private async bring(m: Mine) {
    const link = this.links.get(m.box);
    if (link?.state !== 'ready') return;
    if (m.ending) {
      const { gone } = await link.ask<{ gone: boolean }>({ t: 'end' });
      if (!gone) throw Error('The online copy is still there. Milo tries again.');
      return this.dropMine(m);
    }
    if (m.dirty) {
      const epoch = m.epoch;
      const people = [...m.people];
      const one = (lock: string, n: number) => lockFor(this.me!, lock, m.box, n, epochKey(this.me!, m.box, n));
      await link.ask({ t: 'members', epoch, locks: people.map((p) => ({ member: p.key, lock: one(p.lock, epoch).lock, before: Array.from({ length: epoch - 1 }, (_, i) => one(p.lock, i + 1)) })) });
      if (m.epoch === epoch && m.people.length === people.length) m.dirty = false;
    }
    for (const i of m.invites) {
      if (i.sent) continue;
      await link.ask({ t: 'invite', token: i.token, until: i.until });
      i.sent = true;
    }
    for (const p of this.news(m)) {
      if (m.ending || m.dirty) break;
      // Written down first: after a crash Milo can tell from the number whether it arrived.
      m.pending = { seq: m.seq + 1, id: p.id, mark: p.mark };
      this.keep(false);
      const { size } = await link.ask<{ size?: number }>({ t: 'put', entry: sealEntry(this.me!, m.box, m.seq + 1, m.epoch, epochKey(this.me!, m.box, m.epoch), p.content) });
      this.told(m);
      if (size) m.size = size;
    }
    link.error = '';
    this.keep();
  }
  private async knocked(m: Mine, token: string, knock: Knock) {
    const invite = m.invites.find((i) => i.token === token);
    if (!invite || !knock.ask) return;
    const code = inviteCode(this.me!, m.box, invite.n);
    if (!invite.guest) {
      const ask = openKnock(code, m.box, 'ask', knock.ask) as { name?: unknown; sign?: unknown; lock?: unknown; promise?: unknown };
      const key = (v: unknown) => {
        if (typeof v !== 'string' || !/^[\w-]{43}$/.test(v)) throw Error('Unreadable guest.');
        return v;
      };
      invite.guest = { name: plainName(String(ask.name)) || 'Someone', sign: key(ask.sign), lock: key(ask.lock), promise: key(ask.promise), ask: knock.ask, number: newNumber(), digits: null };
      this.keep();
    }
    const g = invite.guest;
    // Somebody changed the first step afterwards.
    if (g.ask !== knock.ask) return;
    if (!knock.answer) {
      const said = { number: g.number, sig: sign(this.me!, answerText(m.box, g.ask, g.number)) };
      await this.links.get(m.box)?.ask({ t: 'knock', token, text: sealKnock(code, m.box, 'answer', said) });
    }
    if (knock.reveal && !g.digits) {
      const { number } = openKnock(code, m.box, 'reveal', knock.reveal) as { number: string };
      if (promiseOf(String(number)) !== g.promise) return;
      g.digits = digitsOf(m.box, this.me!, g, g.number, String(number));
      this.keep();
      this.deps.asked?.(g.name, m.title);
    }
  }

  // ---------- conversations of others ----------

  private their(box: string) {
    const t = this.saved.theirs.find((x) => x.box === box);
    if (!t) throw Error('This chat is not on your list any more.');
    return t;
  }
  async join(said: string) {
    const link = readShareLink(said);
    if (!link) throw Error('That is not an invitation of Milo. It starts with milo://share.');
    if (!this.saved.name) throw Error('Write the name that the others should see first.');
    const me = await this.identity();
    if (link.sign === me.sign) throw Error('That is your own invitation. Send it to somebody else.');
    const known = this.saved.theirs.find((t) => t.box === link.box);
    if (known && live(known) && (known.phase === 'reading' || known.code === link.code)) return { box: link.box };
    if (this.saved.theirs.length >= 100) throw Error('Remove a chat that you do not read any more first.');
    if (known) this.dropTheirs(known);
    const number = newNumber();
    const t: Theirs = {
      box: link.box, address: link.address, owner: { sign: link.sign, lock: link.lock }, by: link.name, title: `A chat of ${link.name}`, at: new Date().toISOString(),
      phase: 'asking', code: link.code, number, ask: sealKnock(link.code, link.box, 'ask', { name: this.saved.name, sign: me.sign, lock: me.lock, promise: promiseOf(number) }), digits: null, why: '',
      last: 0, seq: 0, locks: [], news: false,
    };
    this.saved.theirs.unshift(t);
    this.keep();
    this.openTheirs(t);
    return { box: t.box };
  }
  async read(box: string) {
    const t = this.their(box);
    if (t.news) {
      t.news = false;
      this.keep();
    }
    return { share: this.shown(t), messages: await this.messages(box) };
  }
  /** Takes it off this computer. */
  async leave(box: string) {
    const t = this.their(box);
    this.dropTheirs(t);
    await rm(this.place(box), { force: true });
    return this.view();
  }
  private dropTheirs(t: Theirs) {
    this.links.get(t.box)?.close();
    this.links.delete(t.box);
    this.texts.delete(t.box);
    this.saved.theirs = this.saved.theirs.filter((x) => x !== t);
    this.keep();
  }
  private place = (box: string) => path.join(this.deps.folder, `${box}.json`);
  private async messages(box: string) {
    const known = this.texts.get(box);
    if (known) return known;
    // How far it was read stands in the same file, so that the two can never disagree after a crash.
    const kept = await readFile(this.place(box), 'utf8').then((s) => JSON.parse(s) as { last: number; seq: number; list: SharedMessage[] }).catch(() => ({ last: 0, seq: 0, list: [] }));
    if (!this.texts.has(box)) {
      this.texts.set(box, kept.list);
      const t = this.saved.theirs.find((x) => x.box === box);
      if (t) [t.last, t.seq] = [kept.last, kept.seq];
    }
    return this.texts.get(box)!;
  }
  private openTheirs(t: Theirs) {
    if (this.closed || this.links.has(t.box)) return;
    let member = t.phase === 'reading';
    const over = (phase: Theirs['phase'], why: string) => {
      Object.assign(t, { phase, why, code: '', number: '', ask: '' });
      this.keep();
      return true;
    };
    this.links.set(t.box, new BoxLink({
      address: t.address, box: t.box, me: this.me!, firstPauseMs: this.deps.firstPauseMs, changed: this.deps.changed,
      as: () => (member ? { as: 'member' } : { as: 'guest', token: doorOf(t.code) }),
      entered: (said) => {
        if (said.as === 'guest') return void this.links.get(t.box)?.ask({ t: 'knock', text: t.ask }).catch(() => {});
        t.locks = said.locks;
        if (t.phase !== 'reading') Object.assign(t, { phase: 'reading', code: '', number: '', ask: '', why: '' });
        this.keep();
        this.fetch(t);
      },
      said: (said) => {
        if (said.t === 'knock') return void this.answered(t, said.knock).catch((e: Error) => console.warn('Milo sharing:', e.message));
        if (said.t === 'locks') t.locks = said.locks;
        this.fetch(t);
      },
      closed: (code) => {
        if (code === CLOSED.gone) return over('ended', `${t.by} stopped sharing.`);
        if (code === CLOSED.used) return over('declined', 'Somebody else used this invitation already. Ask for a new one.');
        if (code === CLOSED.over) {
          if (!t.digits) return over('declined', 'This invitation is over. Ask for a new one.');
          // Either let in or turned away: the door for members knows.
          member = true;
          return false;
        }
        if (code === CLOSED.removed) return t.phase === 'reading' ? over('removed', `${t.by} does not share this with you any more.`) : over('declined', `${t.by} did not let you in.`);
        return false;
      },
    }));
  }
  private async answered(t: Theirs, knock: Knock) {
    if (!knock.answer || t.phase !== 'asking') return;
    const { number, sig } = openKnock(t.code, t.box, 'answer', knock.answer) as { number: string; sig: string };
    // Only who made the link can have written this, and only as an answer to this Milo.
    if (!isSigned(t.owner.sign, sig, answerText(t.box, t.ask, number))) return;
    if (!knock.reveal) await this.links.get(t.box)?.ask({ t: 'knock', text: sealKnock(t.code, t.box, 'reveal', { number: t.number }) });
    t.digits = digitsOf(t.box, t.owner, this.me!, number, t.number);
    this.keep();
  }
  private fetch(t: Theirs) {
    const next = (this.working.get(t.box) || Promise.resolve()).then(() => this.catchUp(t)).catch((e: Error) => console.warn('Milo sharing:', e.message));
    this.working.set(t.box, next);
  }
  private async catchUp(t: Theirs) {
    const list = await this.messages(t.box);
    const before = t.last;
    for (;;) {
      const link = this.links.get(t.box);
      if (link?.state !== 'ready') break;
      const got = await link.ask<{ list: (Entry & { n: number })[]; last: number }>({ t: 'since', n: t.last });
      let waits = false;
      for (const e of got.list) {
        if (e.n <= t.last) continue;
        // Only the owner writes here. Anything else is passed over.
        if (e.writer === t.owner.sign) {
          const lock = t.locks.find((l) => l.epoch === e.epoch);
          if (!lock) {
            waits = true;
            break;
          }
          if (e.seq > t.seq) {
            if (e.seq !== t.seq + 1) t.why = 'A part of this chat did not arrive.';
            t.seq = e.seq;
            try {
              this.take(t, list, shareContent.parse(openEntry(t.box, e, unlock(this.me!, t.owner.lock, t.box, lock))));
            } catch {
              t.why = 'A part of this chat could not be read.';
            }
          }
        }
        t.last = e.n;
      }
      if (waits || !got.list.length || t.last >= got.last) break;
    }
    // Taken off the list while it was being read.
    if (t.last === before || !this.saved.theirs.includes(t)) return;
    t.news = true;
    await mkdir(this.deps.folder, { recursive: true });
    await writeFile(`${this.place(t.box)}.new`, JSON.stringify({ last: t.last, seq: t.seq, list }));
    await rename(`${this.place(t.box)}.new`, this.place(t.box));
    this.keep();
  }
  private take(t: Theirs, list: SharedMessage[], c: ShareContent) {
    if (c.t === 'about') {
      t.title = c.title.replace(/[\p{C}\p{Z}]+/gu, ' ').trim() || t.title;
      t.by = plainName(c.by) || t.by;
      return;
    }
    if (c.t === 'gone') {
      const ids = new Set(c.ids);
      return void list.splice(0, list.length, ...list.filter((m) => !ids.has(m.id)));
    }
    const { t: _kind, ...message } = c;
    const at = list.findIndex((m) => m.id === message.id);
    if (at < 0) list.push(message);
    else list[at] = message;
  }

  /** The computer woke up, or the user asks for it. */
  retry() {
    for (const link of this.links.values()) link.retry();
  }
  close() {
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    for (const link of this.links.values()) link.close();
    this.links.clear();
  }
}
const live = (t: Theirs) => t.phase === 'asking' || t.phase === 'reading';
const pieceTitle = (title: string, deps: PieceDeps) => withoutFolders(deps.clean(title), deps.folder).slice(0, 300);
