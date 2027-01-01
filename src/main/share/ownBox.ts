import { mkdir, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocketServer, type WebSocket } from 'ws';
import { Box, type BoxSocket, type BoxState } from '../../../relay/src/box';
import { LARGEST_ENTRY, SHARE_ROUTE } from '../../../relay/src/shareProtocol';
import { ownAddresses } from '../phone/pipes';

const PORT = 47822;
const MOST_LINES = 64;
const LIFE_MS = 40_000;
const nothing = () => {};

/** A box in a file of this computer: the same one that runs in Cloudflare, with SQLite instead of a Durable Object. */
class FileBox {
  readonly box: Box;
  private db: DatabaseSync;
  private sockets = new Set<BoxSocket>();
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode=WAL');
    const db = this.db;
    const exec = (sql: string, ...values: (string | number | Uint8Array)[]) => Object.assign(db.prepare(sql).all(...values) as unknown[], { toArray() { return [...(this as unknown as unknown[])]; } });
    const number = (pragma: string) => Number(Object.values(db.prepare(`PRAGMA ${pragma}`).get() as object)[0]);
    this.box = new Box({
      storage: {
        sql: { exec, get databaseSize() { return number('page_count') * number('page_size'); } },
        transactionSync(work) {
          db.exec('BEGIN');
          try {
            work();
            db.exec('COMMIT');
          } catch (e) {
            db.exec('ROLLBACK');
            throw e;
          }
        },
        async deleteAll() {
          for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]) db.exec(`DROP TABLE "${name}"`);
          db.exec('VACUUM');
        },
      },
      acceptWebSocket: (ws) => void this.sockets.add(ws),
      getWebSockets: () => [...this.sockets],
    } satisfies BoxState);
  }
  enter(ws: WebSocket, name: string) {
    let seat: unknown = null;
    const socket: BoxSocket = {
      get readyState() { return ws.readyState; },
      send: (text) => ws.send(text), close: (code, why) => ws.close(code, why),
      serializeAttachment: (s) => void (seat = structuredClone(s)), deserializeAttachment: () => seat,
    };
    ws.on('message', (data, binary) => {
      const text = binary ? null : String(data);
      if (text === 'ping') return ws.send('pong');
      void this.box.heard(socket, text).catch(() => ws.close(4400, 'Unreadable'));
    });
    ws.on('error', nothing);
    ws.on('close', () => {
      this.sockets.delete(socket);
      this.box.left(socket);
    });
    this.box.greet(socket, name);
  }
  close() {
    this.sockets.clear();
    this.db.close();
  }
}

/**
 * Shared chats that lie on this computer and nowhere else. Others reach them in the same network, or over a private one
 * such as Tailscale, as long as Milo runs here. This door knows only these boxes: it is not the one for phones, and
 * nobody who comes through it can ask Milo for anything.
 */
export class OwnBoxes {
  private server: Server | null = null;
  private sockets: WebSocketServer | null = null;
  private opening: Promise<void> | null = null;
  private boxes = new Map<string, FileBox>();
  private beat: NodeJS.Timeout | undefined;
  constructor(private folder: string, private port: { get(): number; set(port: number): void }) {}
  private file = (box: string) => path.join(this.folder, `${box}.sqlite3`);
  private get at() {
    return (this.server?.address() as AddressInfo | null | undefined)?.port;
  }
  /** How this Milo reaches its own box. */
  get here() {
    return `ws://127.0.0.1:${this.at}`;
  }
  /** How others reach it. */
  get near() {
    return this.at ? ownAddresses().map((a) => `ws://${a}:${this.at}`) : [];
  }
  async open(box: string) {
    await (this.opening ??= this.listen().catch((e) => {
      this.opening = null;
      throw e;
    }));
    if (this.boxes.has(box)) return;
    await mkdir(this.folder, { recursive: true });
    if (!this.boxes.has(box)) this.boxes.set(box, new FileBox(this.file(box)));
  }
  /** The chat is not shared any more. */
  async drop(box: string) {
    this.boxes.get(box)?.close();
    this.boxes.delete(box);
    for (const end of ['', '-wal', '-shm']) await rm(this.file(box) + end, { force: true, maxRetries: 5 });
  }
  private async listen() {
    const on = (port: number) => new Promise<Server>((done, failed) => {
      const server = createServer((_q, answer) => void answer.writeHead(404).end());
      server.once('error', failed);
      server.listen(port, '0.0.0.0', () => (server.off('error', failed), done(server)));
    });
    // The others know this port, so it stays the same when it can.
    const server = await on(this.port.get() || PORT).catch(() => on(0));
    server.on('error', nothing);
    this.server = server;
    this.port.set(this.at!);
    const sockets = new WebSocketServer({ noServer: true, maxPayload: LARGEST_ENTRY * 2, perMessageDeflate: false });
    this.sockets = sockets;
    server.on('upgrade', (request, socket, head) => {
      socket.on('error', nothing);
      const [, name] = SHARE_ROUTE.exec(request.url || '') || [];
      const box = name && this.boxes.get(name);
      // A web page has no business here.
      if (!box || request.headers.origin || sockets.clients.size >= MOST_LINES) return void socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      sockets.handleUpgrade(request, socket, head, (ws) => box.enter(ws, name));
    });
    const silent = new WeakSet<WebSocket>();
    this.beat = setInterval(() => {
      for (const ws of sockets.clients) {
        if (silent.has(ws)) ws.terminate();
        else {
          silent.add(ws);
          ws.once('pong', () => silent.delete(ws));
          ws.ping();
        }
      }
    }, LIFE_MS);
    this.beat.unref();
  }
  close() {
    clearInterval(this.beat);
    for (const ws of this.sockets?.clients || []) ws.terminate();
    this.sockets?.close();
    this.server?.close();
    for (const b of this.boxes.values()) b.close();
    this.boxes.clear();
    this.server = this.sockets = this.opening = null;
  }
}
