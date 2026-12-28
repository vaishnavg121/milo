import { callHost, type Keys, type Secure } from './phoneChannel';
import { fromBase64url, PHONE_VERSION, type FromHost, type FromPhone } from './phone';
import { addressBook } from './phoneFind';
import { patched } from './phonePatch';

/** The computer a phone was added to. */
export type KnownHost = { name: string; key: string; room: string; relay: string; near: string[] };
export type LinkState =
  | { at: 'connecting' }
  /** The user has to say yes on the computer, which shows the same number. */
  | { at: 'confirm'; check: string }
  | { at: 'ready'; way: 'near' | 'relay' }
  /** Not reachable now. `computer`: the relay is there, but the computer is not. */
  | { at: 'away'; computer: boolean }
  | { at: 'refused'; why: (FromHost & { t: 'refused' })['why'] };

type Watch = { op: string; input: unknown; value: unknown; change: (value: any) => void; failed: (error: Error) => void };
type Socket = Pick<WebSocket, 'send' | 'close' | 'readyState' | 'binaryType'> & EventTarget;
const TRY_MS = 10_000;
/** The home network goes first; the relay follows if that takes longer than this. */
const HEAD_START_MS = 350;
const BEAT_MS = 15_000;
const LIMIT = 64 * 1024 * 1024;

/** The phone's side of the connection. It comes back by itself, and so does everything that was being watched. */
export class PhoneLink {
  state: LinkState = { at: 'connecting' };
  private socket: Socket | null = null;
  private trying: Socket[] = [];
  private secure: Secure | null = null;
  private next = 1;
  private asks = new Map<number, { done: (value: unknown) => void; failed: (error: Error) => void }>();
  private watches = new Map<number, Watch>();
  private again: ReturnType<typeof setTimeout> | undefined;
  private beat: ReturnType<typeof setInterval> | undefined;
  private limit: ReturnType<typeof setTimeout> | undefined;
  private late: ReturnType<typeof setTimeout> | undefined;
  private tries = 0;
  private round = 0;
  private closed = false;
  constructor(
    private keys: Keys,
    private host: KnownHost,
    private options: {
      /** The phone's own name, as the computer lists it. */
      name: string;
      /** From the QR code, only the first time. */
      code?: string;
      changed: (state: LinkState) => void;
      /** The computer's addresses may have changed; the new ones are kept for the next time. */
      learned?: (host: KnownHost) => void;
      open?: (url: string) => Socket;
    },
  ) {
    this.connect();
  }

  ask(op: string, input?: unknown): Promise<any> {
    if (this.state.at !== 'ready') return Promise.reject(new Error('Milo on your computer cannot be reached right now.'));
    const id = this.next++;
    return new Promise((done, failed) => {
      this.asks.set(id, { done, failed });
      this.say({ t: 'ask', id, op, input });
    });
  }
  /** Calls `change` with the state now and after every change, also across lost connections. Returns how to end it. */
  watch(op: string, input: unknown, change: (value: any) => void, failed: (error: Error) => void = () => {}) {
    const id = this.next++;
    this.watches.set(id, { op, input, value: undefined, change, failed });
    if (this.state.at === 'ready') this.say({ t: 'watch', id, op, input });
    return () => {
      if (this.watches.delete(id) && this.state.at === 'ready') this.say({ t: 'drop', id });
    };
  }
  /** The app came back to the front, or the phone has another network. */
  retry() {
    if (this.closed || this.state.at === 'refused') return;
    if (this.state.at === 'ready' || this.state.at === 'confirm') {
      // It may only look alive after a sleep: an answer has to come soon.
      const socket = this.socket;
      this.ping(4000, socket);
      return;
    }
    this.tries = 0;
    this.connect();
  }
  /** A user-requested fresh handshake. Only the test attempt can skip the local network. */
  reconnect(throughRelay = false) {
    if (this.closed || this.state.at === 'confirm' || this.state.at === 'refused') return;
    this.tries = 0;
    if (this.state.at === 'away') this.set({ at: 'connecting' });
    this.connect(throughRelay && Boolean(this.host.relay));
  }
  /** The computer answered from another address: that one goes first from now on. */
  found(address: string) {
    if (this.closed || this.state.at === 'ready' || this.state.at === 'confirm' || this.state.at === 'refused' || this.host.near[0] === address) return;
    this.host = { ...this.host, near: addressBook([address], this.host.near) };
    this.retry();
  }
  get known() {
    return this.host;
  }
  close() {
    this.closed = true;
    this.leave();
  }

  private set(state: LinkState) {
    this.state = state;
    this.options.changed(state);
  }
  private leave() {
    this.round++;
    clearTimeout(this.again);
    clearTimeout(this.limit);
    clearTimeout(this.late);
    clearInterval(this.beat);
    for (const s of [...this.trying, ...(this.socket ? [this.socket] : [])]) s.close();
    this.trying = [];
    this.socket = null;
    this.secure = null;
    for (const { failed } of this.asks.values()) failed(new Error('The connection was lost. Look at the conversation before you send this again.'));
    this.asks.clear();
  }
  private connect(throughRelay = false) {
    this.leave();
    if (this.closed) return;
    const round = this.round;
    if (this.state.at !== 'connecting' && this.state.at !== 'away') this.set({ at: 'connecting' });
    let computer = true;
    const lost = () => {
      if (round !== this.round) return;
      this.leave();
      this.set({ at: 'away', computer });
      const pause = Math.min(15_000, 800 * 2 ** Math.min(this.tries++, 5));
      this.again = setTimeout(() => this.connect(), pause);
    };
    let open = 0;
    const call = (url: string, way: 'near' | 'relay') => {
      let socket: Socket;
      try {
        socket = (this.options.open || ((u) => new WebSocket(u)))(url);
      } catch {
        return;
      }
      open++;
      socket.binaryType = 'arraybuffer';
      this.trying.push(socket);
      const hand = callHost(this.keys, fromBase64url(this.host.key));
      socket.addEventListener('open', () => {
        if (round === this.round && !this.socket) socket.send(hand.first as Uint8Array<ArrayBuffer>);
      });
      let secure: Secure | null = null;
      socket.addEventListener('message', (event) => {
        if (round !== this.round) return;
        const data = (event as MessageEvent).data;
        this.heard = Date.now();
        if (typeof data === 'string') return;
        try {
          if (!secure) {
            // Whoever answers first and is the right computer gets the conversation.
            ({ secure } = hand.finish(new Uint8Array(data)));
            if (this.socket) return socket.close();
            clearTimeout(this.late);
            this.socket = socket;
            this.secure = secure;
            for (const other of this.trying) if (other !== socket) other.close();
            this.trying = [];
            return this.say({ t: 'hello', v: PHONE_VERSION, name: this.options.name, code: this.options.code });
          }
          if (this.socket !== socket) return;
          const whole = secure.open(new Uint8Array(data), LIMIT);
          if (whole) this.read(JSON.parse(new TextDecoder().decode(whole)), way, secure);
        } catch {
          socket.close();
          if (this.socket === socket) lost();
        }
      });
      socket.addEventListener('close', (event) => {
        if (round !== this.round) return;
        if ((event as CloseEvent).code === 4404) computer = false;
        this.trying = this.trying.filter((s) => s !== socket);
        open--;
        if (this.socket === socket || (!this.socket && !open && !waiting)) lost();
      });
      socket.addEventListener('error', () => {});
    };
    let waiting = Boolean(this.host.relay);
    if (!throughRelay) {
      for (const address of this.host.near) call(`ws://${address}/milo`, 'near');
    }
    const relay = () => {
      waiting = false;
      if (this.host.relay) call(`${this.host.relay}/phone/${this.host.room}`, 'relay');
      if (!open) lost();
    };
    if (!throughRelay && waiting && this.host.near.length) this.late = setTimeout(relay, HEAD_START_MS);
    else relay();
    this.limit = setTimeout(lost, TRY_MS);
  }
  private heard = 0;
  private ping(within: number, socket: Socket | null) {
    if (!socket) return;
    const asked = Date.now();
    try {
      socket.send('ping');
    } catch {
      /* The check below notices. */
    }
    setTimeout(() => {
      if (this.socket !== socket || this.heard >= asked) return;
      this.tries = 0;
      this.connect();
    }, within);
  }
  private say(message: FromPhone) {
    for (const piece of this.secure?.seal(new TextEncoder().encode(JSON.stringify(message))) || []) this.socket?.send(piece as Uint8Array<ArrayBuffer>);
  }
  private read(message: FromHost, way: 'near' | 'relay', secure: Secure) {
    switch (message.t) {
      case 'wait':
        clearTimeout(this.limit);
        this.alive();
        return this.set({ at: 'confirm', check: secure.check });
      case 'refused':
        this.closed = true;
        this.leave();
        return this.set({ at: 'refused', why: message.why });
      case 'welcome': {
        clearTimeout(this.limit);
        this.tries = 0;
        this.options.code = undefined;
        this.host = { ...this.host, name: message.host, relay: message.relay, near: addressBook(message.near, this.host.near) };
        this.options.learned?.(this.host);
        this.alive();
        // Whoever hears of it and starts to follow something says so itself. Told twice, the computer would refuse it.
        const before = [...this.watches];
        this.set({ at: 'ready', way });
        for (const [id, w] of before) if (this.watches.has(id)) this.say({ t: 'watch', id, op: w.op, input: w.input });
        return;
      }
      case 'answer': {
        const asked = this.asks.get(message.id);
        if (asked) {
          this.asks.delete(message.id);
          return message.ok ? asked.done(message.value) : asked.failed(new Error(message.error));
        }
        const watch = this.watches.get(message.id);
        if (!watch) return;
        if (!message.ok) {
          this.watches.delete(message.id);
          return watch.failed(new Error(message.error));
        }
        watch.value = message.value;
        return watch.change(watch.value);
      }
      case 'change': {
        const watch = this.watches.get(message.id);
        if (!watch) return;
        watch.value = patched(watch.value, message.patch);
        return watch.change(watch.value);
      }
    }
  }
  private alive() {
    clearInterval(this.beat);
    this.heard = Date.now();
    this.beat = setInterval(() => this.ping(BEAT_MS * 0.8, this.socket), BEAT_MS);
  }
}
