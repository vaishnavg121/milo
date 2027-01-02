import { createSocket, type Socket as UdpSocket } from 'node:dgram';
import { createServer, type Server } from 'node:http';
import { networkInterfaces } from 'node:os';
import type { AddressInfo } from 'node:net';
import WebSocket, { WebSocketServer } from 'ws';
import { ed25519 } from '@noble/curves/ed25519.js';
import { concatBytes } from '@noble/hashes/utils.js';
import { roomOf } from '../../shared/phoneChannel';
import { answerTo } from '../../shared/phoneFind';
import { claim, FRAME, LARGEST_FRAME } from '../../../relay/src/protocol';

/** A way to one phone, whichever road the bytes take. */
export type Pipe = {
  way: 'near' | 'relay';
  send(bytes: Uint8Array): void;
  /** Bytes that still wait to be sent. */
  waiting(): number;
  close(): void;
  onData: (bytes: Uint8Array) => void;
  onClose: () => void;
};
const nothing = () => {};
const PORT = 47821;
const MOST_NEAR = 16;
const LIFE_MS = 30_000;

/** Where this computer can be reached without the relay: the home network, and a private network such as Tailscale. */
export function ownAddresses() {
  const found = Object.values(networkInterfaces())
    .flatMap((list) => list || [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address)
    // A phone's usual home network first; virtual adapters of this computer are often 172.x.
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 6);
  // Tests bring their phone along on the same computer.
  return !found.length && process.env.MILO_TEST_DATA ? ['127.0.0.1'] : found;
}
const rank = (a: string) => (a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : a.startsWith('100.') ? 2 : 3);

const listen = (port: number) =>
  new Promise<Server>((resolve, reject) => {
    const server = createServer((_request, response) => void response.writeHead(404).end());
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      server.off('error', reject);
      resolve(server);
    });
  });
/** Hears phones that look for this computer, on the port they know. null when Windows does not give that port. */
const listenForSearch = (port: number) =>
  new Promise<UdpSocket | null>((resolve) => {
    const socket = createSocket('udp4');
    socket.on('error', () => {
      resolve(null);
      try {
        socket.close();
      } catch {} // It never opened.
    });
    socket.bind(port, () => resolve(socket));
    socket.unref();
  });

/** Listens on the home network. */
export class NearDoor {
  private server: Server | null = null;
  private sockets: WebSocketServer | null = null;
  private beat: ReturnType<typeof setInterval> | undefined;
  private finder: UdpSocket | null = null;
  error = '';
  /** `key`: this computer's public key, by which its phones ask for it. */
  constructor(private call: (pipe: Pipe) => void, private key: () => Uint8Array | undefined = () => undefined) {}
  get addresses() {
    const at = this.server?.address() as AddressInfo | null | undefined;
    return at ? ownAddresses().map((a) => `${a}:${at.port}`) : [];
  }
  get port() {
    return (this.server?.address() as AddressInfo | null | undefined)?.port ?? null;
  }
  async open(port = PORT) {
    if (this.server) return;
    let server: Server;
    let finder: UdpSocket | null;
    try {
      server = await listen(port).catch(() => listen(0));
      finder = await listenForSearch((server.address() as AddressInfo).port);
      // Windows keeps some ports for itself, for UDP only. Any other port does as well, unless phones know this one.
      for (let i = 0; i < 10 && !finder && (server.address() as AddressInfo).port !== port; i++) {
        // Not simply the next free one: Windows hands them out in a row, and it keeps hundreds in a row too.
        const next = await listen(20_000 + Math.floor(Math.random() * 28_000)).catch(() => listen(0));
        server.close();
        server = next;
        finder = await listenForSearch((server.address() as AddressInfo).port);
      }
    } catch (e) {
      this.error = (e as Error).message;
      return;
    }
    this.error = '';
    this.server = server;
    server.on('error', nothing);
    const sockets = new WebSocketServer({ server, path: '/milo', maxPayload: LARGEST_FRAME, perMessageDeflate: false });
    this.sockets = sockets;
    const alive = new WeakSet<WebSocket>();
    sockets.on('connection', (ws) => {
      if (sockets.clients.size > MOST_NEAR) return ws.close(4429, 'Too many connections');
      alive.add(ws);
      ws.on('pong', () => alive.add(ws));
      const pipe: Pipe = { way: 'near', send: (b) => ws.readyState === WebSocket.OPEN && ws.send(b), waiting: () => ws.bufferedAmount, close: () => ws.close(), onData: nothing, onClose: nothing };
      ws.on('message', (data, binary) => {
        // The phone's page cannot see WebSocket pings, so it has its own sign of life.
        if (!binary) return String(data) === 'ping' ? ws.send('pong') : undefined;
        pipe.onData(new Uint8Array(data as Buffer));
      });
      ws.on('error', nothing);
      ws.on('close', () => pipe.onClose());
      this.call(pipe);
    });
    this.beat = setInterval(() => {
      for (const ws of sockets.clients) {
        if (!alive.has(ws)) ws.terminate();
        else {
          alive.delete(ws);
          ws.ping();
        }
      }
    }, LIFE_MS);
    this.beat.unref();
    // Without it phones still come by the addresses they have.
    const search = finder;
    if (!search) return;
    this.finder = search;
    search.on('close', () => this.finder === search && (this.finder = null));
    search.on('message', (question, from) => {
      const key = this.key();
      const answer = key && answerTo(new Uint8Array(question), key);
      if (answer) search.send(answer, from.port, from.address, nothing);
    });
  }
  close() {
    this.finder?.close();
    clearInterval(this.beat);
    for (const ws of this.sockets?.clients || []) ws.terminate();
    this.sockets?.close();
    this.server?.close();
    this.sockets = this.server = null;
  }
}

/** Waits in this computer's room on the relay, and comes back when the connection is lost. */
export class RelayLink {
  state: 'connecting' | 'ready' | 'away' = 'connecting';
  error = '';
  private ws: WebSocket | null = null;
  private phones = new Map<number, Pipe>();
  private again: ReturnType<typeof setTimeout> | undefined;
  private beat: ReturnType<typeof setInterval> | undefined;
  private tries = 0;
  private closed = false;
  constructor(private url: string, private signing: Uint8Array, private call: (pipe: Pipe) => void, private firstPauseMs = 1000) {
    this.connect();
  }
  private connect() {
    clearTimeout(this.again);
    clearInterval(this.beat);
    if (this.closed) return;
    this.state = this.tries ? 'away' : 'connecting';
    const key = ed25519.getPublicKey(this.signing);
    const room = roomOf(key);
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${this.url}/host/${room}`, { maxPayload: LARGEST_FRAME + 1024, perMessageDeflate: false, handshakeTimeout: 15_000 });
    } catch {
      this.error = 'That address cannot open a secure WebSocket.';
      this.state = 'away';
      return;
    }
    this.ws = ws;
    let challenged = false;
    const began = Date.now();
    let heard = began;
    ws.on('message', (data, binary) => {
      if (this.ws !== ws || this.closed) return;
      heard = Date.now();
      if (!binary) {
        const said = String(data);
        if (said === 'pong') return;
        if (said === 'ready' && challenged && this.state !== 'ready') {
          this.state = 'ready';
          this.error = '';
          this.tries = 0;
          return;
        }
        if (/^[0-9a-f]{64}$/.test(said) && !challenged) {
          challenged = true;
          ws.send(concatBytes(key, ed25519.sign(claim(room, said), this.signing)));
        }
        return;
      }
      const bytes = new Uint8Array(data as Buffer);
      if (this.state !== 'ready' || bytes.length < 5) return;
      const id = new DataView(bytes.buffer, bytes.byteOffset).getUint32(1);
      if (bytes[0] === FRAME.open) this.open(ws, id);
      else if (bytes[0] === FRAME.data) this.phones.get(id)?.onData(bytes.subarray(5));
      else if (bytes[0] === FRAME.close) this.gone(id);
    });
    ws.on('error', (e) => {
      if (this.ws === ws && !this.closed) this.error = e.message;
    });
    ws.on('close', (code) => {
      if (this.ws !== ws) return;
      clearInterval(this.beat);
      for (const id of [...this.phones.keys()]) this.gone(id);
      if (this.closed) return;
      this.state = 'away';
      if (code === 4409) this.error = 'Another Milo with the same identity took this place.';
      const pause = Math.min(60_000, this.firstPauseMs * 2 ** Math.min(this.tries++, 6));
      this.again = setTimeout(() => this.connect(), pause * (0.75 + Math.random() / 2));
      this.again.unref();
    });
    clearInterval(this.beat);
    this.beat = setInterval(() => {
      // After sleep the socket can look open although nobody is there any more.
      if (this.state !== 'ready' && Date.now() - began > 15_000) {
        this.error = 'The relay did not finish connecting.';
        return ws.terminate();
      }
      if (Date.now() - heard > LIFE_MS * 2.5) return ws.terminate();
      if (ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, LIFE_MS);
    this.beat.unref();
  }
  private open(ws: WebSocket, id: number) {
    const frame = (kind: number, data: Uint8Array = new Uint8Array(0)) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const head = new Uint8Array(5);
      head[0] = kind;
      new DataView(head.buffer).setUint32(1, id);
      ws.send(concatBytes(head, data));
    };
    const pipe: Pipe = {
      way: 'relay',
      send: (b) => frame(FRAME.data, b),
      waiting: () => ws.bufferedAmount,
      close: () => {
        frame(FRAME.close);
        this.gone(id);
      },
      onData: nothing,
      onClose: nothing,
    };
    this.phones.set(id, pipe);
    this.call(pipe);
  }
  private gone(id: number) {
    const pipe = this.phones.get(id);
    this.phones.delete(id);
    pipe?.onClose();
  }
  /** The computer woke up or got another network. */
  retry() {
    if (this.state === 'ready' || this.closed) return;
    this.tries = 0;
    const old = this.ws;
    this.ws = null;
    old?.terminate();
    for (const id of [...this.phones.keys()]) this.gone(id);
    this.connect();
  }
  close() {
    this.closed = true;
    clearTimeout(this.again);
    clearInterval(this.beat);
    this.ws?.close();
    for (const id of [...this.phones.keys()]) this.gone(id);
  }
}
