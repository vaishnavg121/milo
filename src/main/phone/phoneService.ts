import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ed25519 } from '@noble/curves/ed25519.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { answerPhone, newKeys, roomOf, signingSecret, type Keys, type Secure } from '../../shared/phoneChannel';
import { base64url, FORGET_MS, fromPhone, inviteLink, PAIR_MS, PHONE_VERSION, relayAddress, type FromHost, type PhoneView } from '../../shared/phone';
import { diff } from '../../shared/phonePatch';
import { NearDoor, RelayLink, type Pipe } from './pipes';
import { reachOf, type WindowsNetwork } from './network';

/** What a phone may ask for. Anything else does not exist for it. */
export type Desk = {
  answer(op: string, input: unknown): Promise<unknown>;
  /** How often a watched state is looked at, or null when it cannot be watched. */
  every(op: string): number | null;
};
type Phone = { id: string; name: string; addedAt: string; seenAt: string };
type Deps = {
  desk: Desk;
  store: { get<T>(key: string, fallback: T): T; set(key: string, value: unknown): void };
  /** The file with this computer's identity, and how it is kept secret there. */
  file: string;
  protect: { seal(text: string): Promise<Buffer>; open(bytes: Buffer): Promise<string> };
  host: string;
  version: string;
  /** Milo's relay, unless the user has one of their own. */
  relay: string;
  port?: number;
  now?: () => number;
  /** Someone wants to add a phone: the user should see it. */
  asked?: (name: string) => void;
  /** What Windows says about the networks and its firewall. */
  windows?: () => Promise<WindowsNetwork | null>;
  /** A phone came or went. */
  moved?: () => void;
};

/** Where Milo's own relay (relay/) runs. Empty until it has a home: then phones reach the computer on the same network only. */
export const MILO_RELAY = '';

const HELLO_MS = 15_000;
const CONFIRM_MS = 2 * 60_000;
const MOST_WATCHES = 16;
const MOST_ASKS = 24;
/** A stranger may only say hello. A phone may send pictures. */
const LIMIT = { stranger: 4096, phone: 32 * 1024 * 1024 };
/** While this much still waits to be sent, changes are not looked at: the next one then holds them all. */
const BEHIND = 512 * 1024;
const PHONES = 'phone.devices';
const PORT_KEPT = 'phone.port';
/** Windows is asked again this often while the user looks at the settings, who may be changing it there. */
const LOOK_MS = 10_000;

/**
 * Milo on the phone, seen from the computer. Off unless the user turns it on; then only phones the user confirmed here
 * get in, and they reach only what `Desk` offers. docs/architecture/PHONE.md has the whole picture.
 */
export class PhoneService {
  private keys: Keys | null = null;
  private near = new NearDoor((pipe) => this.call(pipe), () => this.keys?.public);
  private relay: RelayLink | null = null;
  private relayUrl = '';
  private code: { bytes: Buffer; until: number; link: string } | null = null;
  /** The code that one phone has shown, and which one. Until the user decides, only that phone may come again with it: its connection can break while it waits. */
  private spent: { id: string; bytes: Buffer; until: number } | null = null;
  private asking = new Map<string, { name: string; check: string; decide: (yes: boolean) => void }>();
  private sessions = new Set<Session>();
  private error = '';
  /** The last look at Windows. `busy` while a new one is under way. */
  private look = { at: 0, busy: false, windows: undefined as WindowsNetwork | null | undefined };
  /** A phone came in this way. That holds until the network or what Windows says about it changes. */
  private came: { addresses: string; windows?: string } | null = null;
  private starting: Promise<void> | null = null;
  readonly now: () => number;
  constructor(readonly deps: Deps) {
    this.now = deps.now || Date.now;
  }

  /** When Milo starts. */
  async start() {
    if (this.on) await this.open();
  }
  private get on() {
    return this.deps.store.get('phone.on', false);
  }
  private get phones() {
    return this.deps.store.get<Phone[]>(PHONES, []).filter((p) => this.now() - Date.parse(p.seenAt) < FORGET_MS);
  }

  view(): PhoneView {
    if (this.code && this.code.until <= this.now()) this.code = null;
    return {
      on: this.on,
      error: this.error,
      relay: { url: this.relayUrl, state: this.relay?.state || 'none', error: this.relay?.error || '' },
      near: { addresses: this.near.addresses, error: this.near.error, ...this.reach() },
      invite: this.code && { link: this.code.link, until: this.code.until },
      manages: this.deps.store.get('phone.manages', true),
      asking: [...this.asking].map(([id, { name, check }]) => ({ id, name, check })),
      phones: this.phones.map((p) => {
        const live = [...this.sessions].find((s) => s.phone === p.id);
        return { ...p, connected: live?.pipe.way || null, mobileChecked: Boolean(live?.mobileChecked) };
      }),
    };
  }
  private reach(): Pick<PhoneView['near'], 'reach' | 'network' | 'kind'> {
    const { addresses, port } = this.near;
    if (!addresses.length || !port) return { reach: 'unknown', network: '', kind: 'private' };
    if ([...this.sessions].some((s) => s.phone && s.pipe.way === 'near')) return { reach: 'open', network: '', kind: 'private' };
    if (this.deps.windows && !this.look.busy && this.now() - this.look.at > LOOK_MS) {
      this.look.busy = true;
      void this.deps.windows().catch(() => null).then((windows) => (this.look = { at: this.now(), busy: false, windows }));
    }
    const { windows } = this.look;
    if (this.came?.addresses === addresses.join()) {
      if (windows) this.came.windows ??= JSON.stringify(windows);
      if (!windows || this.came.windows === JSON.stringify(windows)) return { reach: 'open', network: '', kind: 'private' };
    }
    const found = windows && reachOf(windows, addresses.map((a) => a.replace(/:\d+$/, '')), port);
    if (found) return found;
    return { reach: this.deps.windows && windows === undefined ? 'checking' : 'unknown', network: '', kind: 'private' };
  }
  async configure(input: { on?: boolean; manages?: boolean; relay?: string; reconnect?: true }) {
    const before = this.relayUrl;
    if (input.relay !== undefined) {
      const url = input.relay.trim() ? relayAddress(input.relay) : '';
      if (url === null) throw new Error('That is not the address of a relay. It starts with https://.');
      this.deps.store.set('phone.relay', url);
    }
    if (input.manages !== undefined) this.deps.store.set('phone.manages', input.manages);
    if (input.on !== undefined) this.deps.store.set('phone.on', input.on);
    if (this.on && input.reconnect) {
      // A half-open socket can still look healthy after sleep. Reopen the relay and let
      // authenticated phones dial back. Leave pending confirmations and the pairing list alone.
      this.relay?.close();
      this.relay = null;
      this.came = null;
      this.look.at = Number.NEGATIVE_INFINITY;
      for (const connection of [...this.sessions]) if (connection.phone) connection.end();
    }
    if (!this.on) this.shut();
    else await this.open();
    // Phones hear the relay's address as they come in, so those that are here come in again. That takes them a second.
    if (this.relayUrl !== before) {
      this.code = null;
      for (const s of [...this.sessions]) if (s.phone) s.end();
    }
    return this.view();
  }
  /** A new QR code. The one before it stops working. */
  async invite(cancel = false) {
    this.code = null;
    this.spent = null;
    if (cancel) return this.view();
    if (!this.on) throw new Error('Turn on phone access first.');
    await this.open();
    if (!this.keys) throw new Error(this.error || 'Phone access could not start.');
    const bytes = randomBytes(16);
    const link = inviteLink({ host: this.deps.host, key: base64url(this.keys.public), code: base64url(bytes), room: this.room, relay: this.relayUrl, near: this.near.addresses });
    this.code = { bytes, until: this.now() + PAIR_MS, link };
    return this.view();
  }
  confirm(id: string, yes: boolean) {
    if (!yes) this.spent = null;
    this.asking.get(id)?.decide(yes);
    return this.view();
  }
  remove(id: string) {
    this.deps.store.set(PHONES, this.phones.filter((p) => p.id !== id));
    for (const s of this.sessions) if (s.phone === id) s.end();
    return this.view();
  }
  /** The computer woke up. */
  awake() {
    this.relay?.retry();
  }
  close() {
    this.shut();
  }

  private get room() {
    return roomOf(ed25519.getPublicKey(signingSecret(this.keys!.secret)));
  }
  private shut() {
    this.code = null;
    this.spent = null;
    this.relay?.close();
    this.relay = null;
    this.relayUrl = '';
    this.near.close();
    for (const s of [...this.sessions]) s.end();
  }
  private open() {
    return (this.starting ??= this.begin().finally(() => (this.starting = null)));
  }
  private async begin() {
    this.error = '';
    try {
      this.keys ??= await this.identity();
    } catch (e) {
      this.error = (e as Error).message;
      return;
    }
    if (!this.on) return;
    // Phones keep this computer's address, so it stays on the port it had.
    await this.near.open(this.deps.store.get<number | undefined>(PORT_KEPT, undefined) || this.deps.port);
    if (this.near.port) this.deps.store.set(PORT_KEPT, this.near.port);
    // Turned off again meanwhile.
    if (!this.on) return this.shut();
    const url = this.deps.store.get('phone.relay', '') || this.deps.relay;
    if (url === this.relayUrl && (this.relay || !url)) return;
    this.relay?.close();
    this.relayUrl = url;
    this.relay = url ? new RelayLink(url, signingSecret(this.keys.secret), (pipe) => this.call(pipe)) : null;
  }
  private async identity(): Promise<Keys> {
    const saved = await readFile(this.deps.file).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return null;
      throw new Error('This computer’s key for phones could not be read.');
    });
    if (saved) {
      const secret = Buffer.from(await this.deps.protect.open(saved), 'base64');
      if (secret.length !== 32) throw new Error('This computer’s key for phones is damaged.');
      return newKeys(new Uint8Array(secret));
    }
    const keys = newKeys();
    await mkdir(path.dirname(this.deps.file), { recursive: true });
    const temporary = `${this.deps.file}.tmp`;
    await writeFile(temporary, await this.deps.protect.seal(Buffer.from(keys.secret).toString('base64')), { mode: 0o600 });
    await rename(temporary, this.deps.file);
    // Phones that knew an earlier key cannot come back.
    this.deps.store.set(PHONES, []);
    return keys;
  }

  private call(pipe: Pipe) {
    if (!this.keys || !this.on) return pipe.close();
    const session = new Session(pipe, this.keys, this);
    this.sessions.add(session);
  }
  /** Whether a phone uses this computer right now. */
  get inUse() {
    return [...this.sessions].some((s) => s.phone);
  }
  /** @internal */
  entered(way: Pipe['way']) {
    if (way === 'near') this.came = { addresses: this.near.addresses.join() };
    this.deps.moved?.();
  }
  /** @internal */
  left(session: Session) {
    this.sessions.delete(session);
    this.deps.moved?.();
  }
  /** @internal Lets a phone in, or says why not. */
  async admit(id: string, name: string, code: string | undefined, check: string, wait: () => void, gone: AbortSignal): Promise<FromHost & { t: 'welcome' | 'refused' }> {
    const known = this.phones.find((p) => p.id === id);
    if (!known) {
      if (code === undefined) return { t: 'refused', why: 'unknown' };
      const given = Buffer.from(code, 'base64url');
      const fits = (one: { bytes: Buffer; until: number } | null) => Boolean(one && one.until > this.now() && given.length === one.bytes.length && timingSafeEqual(given, one.bytes));
      const again = this.spent?.id === id && fits(this.spent);
      if (!again && !fits(this.code)) return { t: 'refused', why: 'code' };
      // Spent for every other phone, whatever the user says next.
      if (!again) this.spent = { id, bytes: this.code!.bytes, until: this.code!.until };
      if (!again) this.code = null;
      // Its connection from before shows another number and is no longer asked about.
      this.asking.get(id)?.decide(false);
      wait();
      const mine = { name, check, decide: (_: boolean) => {} };
      const yes = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => mine.decide(false), CONFIRM_MS);
        timer.unref();
        mine.decide = (value: boolean) => {
          clearTimeout(timer);
          if (this.asking.get(id) === mine) this.asking.delete(id);
          resolve(value);
        };
        gone.addEventListener('abort', () => mine.decide(false), { once: true });
        this.asking.set(id, mine);
        this.deps.asked?.(name);
      });
      if (!yes || !this.on) return { t: 'refused', why: 'declined' };
      this.spent = null;
    }
    const at = new Date(this.now()).toISOString();
    this.deps.store.set(PHONES, [...this.phones.filter((p) => p.id !== id), { id, name, addedAt: known?.addedAt || at, seenAt: at }]);
    return { t: 'welcome', host: this.deps.host, version: this.deps.version, relay: this.relayUrl, near: this.near.addresses };
  }
  /** @internal */
  seen(id: string) {
    this.deps.store.set(PHONES, this.phones.map((p) => (p.id === id ? { ...p, seenAt: new Date(this.now()).toISOString() } : p)));
  }
}

const words = (text: string) => text.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 60) || 'Phone';

/** One connection of one phone. */
class Session {
  /** Set once the phone is let in. */
  phone: string | null = null;
  /** Cleared by a new session. The transport itself, not the caller, establishes the route. */
  mobileChecked = false;
  private secure: Secure | null = null;
  private caller = '';
  private greeted = false;
  private watches = new Map<number, { op: string; input: unknown; last: unknown; timer?: ReturnType<typeof setTimeout> }>();
  private asks = 0;
  private over = new AbortController();
  private hello: ReturnType<typeof setTimeout>;
  constructor(readonly pipe: Pipe, private keys: Keys, private service: PhoneService) {
    this.hello = setTimeout(() => this.end(), HELLO_MS);
    this.hello.unref();
    pipe.onData = (bytes) => {
      try {
        this.read(bytes);
      } catch {
        // Something unreadable ends the connection; the phone calls again.
        this.end();
      }
    };
    pipe.onClose = () => this.finish();
  }
  end() {
    this.pipe.close();
    this.finish();
  }
  private finish() {
    if (this.over.signal.aborted) return;
    this.over.abort();
    clearTimeout(this.hello);
    for (const w of this.watches.values()) clearTimeout(w.timer);
    this.watches.clear();
    if (this.phone) this.service.seen(this.phone);
    this.service.left(this);
  }
  private say(message: FromHost) {
    if (this.over.signal.aborted) return;
    for (const piece of this.secure!.seal(new TextEncoder().encode(JSON.stringify(message)))) this.pipe.send(piece);
  }
  private read(bytes: Uint8Array) {
    if (!this.secure) {
      const { answer, phone, secure } = answerPhone(this.keys, bytes);
      this.secure = secure;
      this.caller = bytesToHex(phone);
      return this.pipe.send(answer);
    }
    const whole = this.secure.open(bytes, this.phone ? LIMIT.phone : LIMIT.stranger);
    if (!whole) return;
    const message = fromPhone.parse(JSON.parse(new TextDecoder().decode(whole)));
    if (message.t === 'hello') {
      if (this.greeted) throw new Error('Said hello twice.');
      this.greeted = true;
      clearTimeout(this.hello);
      return void this.greet(message);
    }
    if (!this.phone) throw new Error('Not let in yet.');
    if (message.t === 'ask') return void this.ask(message.id, message.op, message.input);
    if (message.t === 'drop') {
      clearTimeout(this.watches.get(message.id)?.timer);
      this.watches.delete(message.id);
      return;
    }
    if (this.service.deps.desk.every(message.op) === null || this.watches.size >= MOST_WATCHES || this.watches.has(message.id)) return this.say({ t: 'answer', id: message.id, ok: false, error: 'This cannot be followed.' });
    this.watches.set(message.id, { op: message.op, input: message.input, last: undefined });
    void this.look(message.id, true);
  }
  private async greet({ v, name, code }: { v: number; name: string; code?: string }) {
    if (v !== PHONE_VERSION) this.say({ t: 'refused', why: 'version' });
    else {
      const answer = await this.service.admit(this.caller, words(name), code, this.secure!.check, () => this.say({ t: 'wait' }), this.over.signal);
      if (this.over.signal.aborted) return;
      if (answer.t === 'welcome') {
        this.phone = this.caller;
        this.service.entered(this.pipe.way);
      }
      this.say(answer);
      if (this.phone) return;
    }
    // The answer leaves before the door closes.
    setTimeout(() => this.end(), 300).unref();
  }
  private async ask(id: number, op: string, input: unknown) {
    if (this.asks >= MOST_ASKS) return this.say({ t: 'answer', id, ok: false, error: 'Too many things at once. Try again.' });
    this.asks++;
    try {
      const value = await this.service.deps.desk.answer(op, input);
      if (op === 'phone.check') {
        const mobile = typeof input === 'object' && input !== null && 'mobile' in input && input.mobile === true;
        this.mobileChecked = value === true && this.pipe.way === 'relay' && mobile;
      }
      this.say({ t: 'answer', id, ok: true, value: value ?? null });
    } catch (e) {
      this.say({ t: 'answer', id, ok: false, error: (e as Error).message });
    } finally {
      this.asks--;
    }
  }
  private async look(id: number, first = false) {
    const watch = this.watches.get(id);
    if (!watch) return;
    if (first || this.pipe.waiting() < BEHIND)
      try {
        // Exactly what travels: no undefined, no shared objects that change afterwards.
        const value = JSON.parse(JSON.stringify((await this.service.deps.desk.answer(watch.op, watch.input)) ?? null));
        if (!this.watches.has(id)) return;
        if (watch.last === undefined) this.say({ t: 'answer', id, ok: true, value });
        else {
          const patch = diff(watch.last, value);
          if (patch) this.say({ t: 'change', id, patch });
        }
        watch.last = value;
      } catch (e) {
        if (!this.watches.has(id)) return;
        this.watches.delete(id);
        return this.say({ t: 'answer', id, ok: false, error: (e as Error).message });
      }
    watch.timer = setTimeout(() => void this.look(id), this.service.deps.desk.every(watch.op)!);
    watch.timer.unref();
  }
}
