import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, rm, rmdir, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { ObsidianView } from '../../shared/brain';

/** The same name as in the plugin (resources/obsidian/main.js). A named pipe: no website and no other computer's browser can reach it. */
export const pipeOf = (home: string) => {
  const name = `milo-obsidian-${createHash('sha256').update(home.toLowerCase()).digest('hex').slice(0, 16)}`;
  return process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : path.join(os.tmpdir(), `${name}.sock`);
};
const FILES = ['manifest.json', 'main.js'] as const;
const ID = 'milo';
/** So long the user has to go to Obsidian and switch the plugin on. */
const PAIR_MS = 10 * 60_000;
const LINE = 16_000;
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const real = (p: string) => realpath(p).then((r) => (process.platform === 'win32' ? r.toLowerCase() : r), () => null);

/** `token` is only kept as a hash: the key itself is in Obsidian. */
type Kept = { of: string; token: string };
type Heard = { hello?: unknown; vault?: unknown; token?: unknown; yes?: unknown; no?: unknown; changed?: unknown; show?: unknown; ask?: unknown };

/**
 * Milo's plugin in the user's Obsidian: puts its two files into the vault when the user says so, and listens to it. The
 * plugin can say that something changed, and ask Milo to show a note or to begin a conversation about it. Nothing else.
 */
export class ObsidianLink {
  private server: net.Server | null = null;
  private sockets = new Set<net.Socket>();
  private joined = new Set<net.Socket>();
  private pairing: { until: number; code: string; socket: net.Socket | null } | null = null;
  constructor(
    private repo: { setting: <T>(key: string, fallback: T) => T; saveSetting: (key: string, value: unknown) => void },
    private deps: {
      pipe: string;
      /** resources/obsidian */
      source: string;
      vault: () => string | null;
      touched: () => void;
      /** Both answer with a line for the user when it does not work. */
      show: (rel: string) => Promise<string | void>;
      ask: (rel: string) => Promise<string | void>;
      changed: () => void;
    },
  ) {}
  private kept() {
    const k = this.repo.setting<Kept | null>('brain.plugin', null);
    return k && k.of === this.deps.vault() ? k : null;
  }
  private folder() {
    const vault = this.deps.vault();
    if (!vault) throw Error('Choose your vault first.');
    return path.join(vault, '.obsidian', 'plugins', ID);
  }

  async view(): Promise<ObsidianView> {
    const newest = (JSON.parse(await readFile(path.join(this.deps.source, 'manifest.json'), 'utf8')) as { version: string }).version;
    const added = this.deps.vault() ? await this.mine().catch(() => null) : null;
    const waits = this.pairing && this.pairing.until > Date.now() ? this.pairing : null;
    return { added, newest, connected: this.joined.size > 0, waiting: Boolean(waits), code: waits?.socket ? waits.code : null };
  }
  /** The version of Milo's plugin in this vault. null: it is not there. Throws when something else has its place. */
  private async mine(): Promise<string | null> {
    const at = this.folder();
    const there = await lstat(at).catch(() => null);
    if (!there) return null;
    if (!there.isDirectory()) throw Error('In your vault, something else has the place of Milo’s plugin. Milo changed nothing.');
    const text = await readFile(path.join(at, 'manifest.json'), 'utf8').catch(() => null);
    if (text === null) return null;
    let m: { id?: unknown; author?: unknown; version?: unknown } = {};
    try {
      m = JSON.parse(text);
    } catch {
      /* it is not ours */
    }
    if (m.id !== ID || m.author !== 'Milo') throw Error('In your vault there is another plugin with the name “milo”. Milo changed nothing.');
    return String(m.version);
  }
  /** Puts the plugin into the vault, only there and only its own two files. The user switches it on in Obsidian. */
  async add() {
    const at = this.folder();
    await this.mine();
    // A link could lead the files to somewhere else.
    for (const above of [path.dirname(path.dirname(at)), path.dirname(at), at]) {
      const info = await lstat(above).catch(() => null);
      if (info && !info.isDirectory()) throw Error('The plugins folder of this vault is a link to another place. Milo changed nothing.');
    }
    if (!(await lstat(path.dirname(path.dirname(at))).catch(() => null))) throw Error('This vault has no settings of Obsidian any more.');
    await mkdir(at, { recursive: true });
    for (const file of FILES) await writeFile(path.join(at, file), await readFile(path.join(this.deps.source, file)));
    this.pair();
    return this.view();
  }
  /** From now on the plugin may ask to be connected, for a few minutes. */
  pair() {
    this.pairing = { until: Date.now() + PAIR_MS, code: String(randomInt(0, 10_000)).padStart(4, '0'), socket: null };
    // One that was turned away tries again by itself, so that it sees the open door.
    for (const s of this.sockets) if (!this.joined.has(s)) s.destroy();
    this.deps.changed();
  }
  async remove() {
    this.forget();
    const at = this.folder();
    if (await this.mine()) {
      for (const file of FILES) await rm(path.join(at, file), { force: true });
      // What Obsidian or the user put there stays.
      await rmdir(at).catch(() => {});
    }
    return this.view();
  }
  /** Its key is worth nothing any more. */
  private forget() {
    this.repo.saveSetting('brain.plugin', null);
    this.pairing = null;
    for (const s of this.sockets) s.destroy();
    this.deps.changed();
  }
  /** The user chose another vault, or none. */
  sync() {
    if (this.repo.setting<Kept | null>('brain.plugin', null) && !this.kept()) this.forget();
  }

  listen() {
    const server = net.createServer((s) => this.meet(s));
    server.maxConnections = 8;
    // Another Milo listens already, or the computer does not allow it: everything else works without.
    server.on('error', (e) => console.warn(`Milo: no connection to Obsidian: ${e.message}`));
    server.listen(this.deps.pipe);
    this.server = server;
  }
  private meet(socket: net.Socket) {
    this.sockets.add(socket);
    const say = (what: object) => void (socket.destroyed || socket.write(`${JSON.stringify(what)}\n`));
    const late = setTimeout(() => socket.destroy(), 5000);
    let text = '';
    let turn = Promise.resolve();
    socket.setEncoding('utf8');
    socket.on('error', () => {});
    socket.on('close', () => {
      clearTimeout(late);
      this.sockets.delete(socket);
      if (this.pairing?.socket === socket) this.pairing.socket = null;
      this.joined.delete(socket);
      this.deps.changed();
    });
    socket.on('data', (more: string) => {
      text += more;
      if (text.length > LINE) return void socket.destroy();
      const lines = text.split('\n');
      text = lines.pop()!;
      for (const line of lines)
        turn = turn.then(async () => {
          if (socket.destroyed) return;
          const m = JSON.parse(line) as Heard;
          if (!m || typeof m !== 'object') throw Error('not a message');
          if (m.hello) clearTimeout(late);
          await this.heard(socket, m, say);
        }).catch(() => void socket.destroy());
    });
  }
  private async heard(socket: net.Socket, m: Heard, say: (what: object) => void) {
    if (this.joined.has(socket)) {
      if (m.changed) return this.deps.touched();
      const [rel, work] = typeof m.show === 'string' ? [m.show, this.deps.show] : typeof m.ask === 'string' ? [m.ask, this.deps.ask] : [null, null];
      if (rel === null || !work) return;
      const no = (await this.inside(rel)) ? await work(rel).catch((e: Error) => e.message) : 'Milo cannot find this note.';
      if (no) say({ say: no });
      return;
    }
    if (m.hello) {
      const vault = this.deps.vault();
      if (!vault || typeof m.vault !== 'string' || (await real(m.vault)) !== (await real(vault))) return void socket.destroy();
      const kept = this.kept();
      if (kept && typeof m.token === 'string' && same(hash(m.token), kept.token)) return this.join(socket, say);
      const p = this.pairing;
      if (!p || p.until < Date.now() || (p.socket && p.socket !== socket)) return void socket.destroy();
      p.socket = socket;
      say({ code: p.code });
      return this.deps.changed();
    }
    const p = this.pairing;
    if (p?.socket !== socket) return void socket.destroy();
    // One answer for each code, right or wrong.
    this.pairing = null;
    if (typeof m.yes !== 'string' || p.until < Date.now() || !same(m.yes, p.code)) {
      this.deps.changed();
      return void socket.destroy();
    }
    const token = randomBytes(32).toString('hex');
    this.repo.saveSetting('brain.plugin', { of: this.deps.vault()!, token: hash(token) } satisfies Kept);
    say({ token });
    this.join(socket, say);
  }
  private join(socket: net.Socket, say: (what: object) => void) {
    this.joined.add(socket);
    say({ ok: true });
    this.deps.changed();
    this.deps.touched();
  }
  /** A note that truly lies in the vault. */
  private async inside(rel: string) {
    const vault = await real(this.deps.vault() || '');
    if (!vault || !/\.md$/i.test(rel) || path.isAbsolute(rel) || rel.split(/[\\/]/).some((p) => p.startsWith('.'))) return false;
    const at = await real(path.join(vault, rel));
    return Boolean(at?.startsWith(vault + path.sep));
  }
  close() {
    for (const s of this.sockets) s.destroy();
    this.server?.close();
    this.server = null;
  }
}
