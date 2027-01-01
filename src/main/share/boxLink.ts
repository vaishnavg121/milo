import WebSocket from 'ws';
import { CLOSED, LARGEST_ENTRY, type Entry, type FromBox, type ToBox } from '../../../relay/src/shareProtocol';
import type { ShareState } from '../../shared/share';
import { proof, type Identity } from './seal';

type In = Extract<FromBox, { t: 'in' }>;
/** `more`: pieces that go together with this one, where the line takes several at once. */
export type Ask = (ToBox extends infer M ? (M extends { id: number; t: infer T } ? (T extends 'put' ? never : Omit<M, 'id'>) : never) : never) | { t: 'put'; entry: Entry; more?: Entry[] };
/** What a shared chat needs of the place where its box lies. */
export interface Line {
  readonly state: ShareState;
  error: string;
  /** How many pieces go at once. None: one. */
  readonly batch?: number;
  ask<T = unknown>(said: Ask): Promise<T>;
  retry(): void;
  restart(): void;
  close(): void;
}
export type BoxDeps = {
  /** Where the box may be. They are tried in turn. */
  addresses: () => string[]; box: string; me: Identity;
  /** Asked at every start, because a guest becomes a member. */
  as: () => { as: 'owner'; salt: string; make: boolean } | { as: 'member' } | { as: 'guest'; token: string };
  entered: (said: In) => void;
  said: (said: Exclude<FromBox, { t: 'hello' | 'in' | 'done' | 'failed' | 'new' }> | { t: 'new' }) => void;
  /** The box closed the door for a reason that does not pass by itself. True: do not come again. */
  closed: (code: number) => boolean;
  changed: () => void;
  firstPauseMs?: number;
};
const LIFE_MS = 40_000;
const ANSWER_MS = 30_000;

/** The line to one box. It comes back by itself when the connection is lost. */
export class BoxLink implements Line {
  state: ShareState = 'connecting';
  error = '';
  private ws: WebSocket | null = null;
  private asked = new Map<number, { done: (value: unknown) => void; failed: (e: Error) => void }>();
  private next = 1;
  private tries = 0;
  private over = false;
  private again: NodeJS.Timeout | undefined;
  private beat: NodeJS.Timeout | undefined;
  constructor(private deps: BoxDeps) {
    this.connect();
  }
  private to(state: ShareState, error = '') {
    if (this.state === state && this.error === error) return;
    this.state = state;
    this.error = error;
    this.deps.changed();
  }
  private connect() {
    clearTimeout(this.again);
    clearInterval(this.beat);
    if (this.over) return;
    const { box, me } = this.deps;
    const all = this.deps.addresses();
    const address = all[this.tries % all.length];
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${address}/share/${box}`, { maxPayload: LARGEST_ENTRY * 4, perMessageDeflate: false, handshakeTimeout: all.length > 1 ? 5000 : 15_000, followRedirects: false });
    } catch {
      return this.to('wrong', 'That address cannot be used.');
    }
    this.ws = ws;
    let heard = Date.now();
    let old = false;
    ws.on('unexpected-response', (_q, answer) => {
      // A relay from before sharing knows no such place.
      old = answer.statusCode === 404;
      this.error = answer.statusCode === 429 ? 'Too many connections at once.' : `The address answered with ${answer.statusCode}.`;
      ws.terminate();
    });
    ws.on('message', (data, binary) => {
      if (this.ws !== ws || this.over || binary) return;
      heard = Date.now();
      const text = String(data);
      if (text === 'pong') return;
      let said: FromBox;
      try {
        said = JSON.parse(text) as FromBox;
      } catch {
        return ws.terminate();
      }
      if (said.t === 'hello') {
        const role = this.deps.as();
        return ws.send(JSON.stringify({ t: 'enter', ...role, key: me.sign, sig: proof(me, box, said.nonce, role.as) } satisfies ToBox));
      }
      if (said.t === 'in') {
        this.tries = 0;
        this.to('ready');
        return this.deps.entered(said);
      }
      if (said.t === 'done' || said.t === 'failed') {
        const asked = this.asked.get(said.id);
        this.asked.delete(said.id);
        return said.t === 'done' ? asked?.done(said.value) : asked?.failed(Error(said.error));
      }
      if (this.state === 'ready') this.deps.said(said);
    });
    ws.on('error', (e) => {
      if (this.ws === ws && !this.over) this.error = e.message;
    });
    ws.on('close', (code) => {
      if (this.ws !== ws) return;
      clearInterval(this.beat);
      this.fail();
      if (this.over) return;
      if (code >= 4400 && code !== CLOSED.again && this.deps.closed(code)) return this.close();
      this.to(old ? 'old' : 'away', this.error);
      const pause = Math.min(5 * 60_000, (this.deps.firstPauseMs ?? 1000) * 2 ** Math.min(Math.floor(this.tries++ / all.length), 9));
      this.again = setTimeout(() => this.connect(), pause * (0.75 + Math.random() / 2));
      this.again.unref();
    });
    this.beat = setInterval(() => {
      // After sleep the socket can look open although nobody is there any more.
      if (Date.now() - heard > LIFE_MS * 2.5) return ws.terminate();
      if (ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, LIFE_MS);
    this.beat.unref();
  }
  private fail() {
    for (const { failed } of this.asked.values()) failed(Error('The connection was lost.'));
    this.asked.clear();
  }
  ask<T = unknown>(said: Ask): Promise<T> {
    const ws = this.ws;
    if (this.state !== 'ready' || !ws) return Promise.reject(Error('Not connected now.'));
    const id = this.next++;
    return new Promise<T>((done, failed) => {
      const late = setTimeout(() => {
        this.asked.delete(id);
        failed(Error('No answer from the online copy.'));
      }, ANSWER_MS);
      this.asked.set(id, { done: (v) => (clearTimeout(late), done(v as T)), failed: (e) => (clearTimeout(late), failed(e)) });
      ws.send(JSON.stringify({ ...said, id }));
    });
  }
  /** The computer woke up, or the user pressed "Try again". */
  retry() {
    if (this.over || this.state === 'ready') return;
    this.tries = 0;
    this.restart();
  }
  /** Comes in again, for example as a member after having been a guest. */
  restart() {
    if (this.over) return;
    const old = this.ws;
    this.ws = null;
    old?.terminate();
    this.fail();
    this.state = 'connecting';
    this.connect();
  }
  close() {
    this.over = true;
    clearTimeout(this.again);
    clearInterval(this.beat);
    this.ws?.close();
    this.fail();
  }
}
