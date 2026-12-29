import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Repository } from './database';
import { CARD_REST, GOOD_CONTEXT, LEAST_CONTEXT, LOCAL_SOURCES, type CardRest, type CardView, type LocalSource } from '../shared/freeSources';

type Json = Record<string, any>;
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter((x) => x && typeof x === 'object') : []);
const GB = 1e9;
const REST_MS: Record<CardRest, number> = { now: 8_000, five: 5 * 60_000, keep: Infinity };
/** Reading a large model from a slow drive takes minutes. */
const LOAD_MS = 5 * 60_000;

/** One model that Milo put into memory. `context` tells it from one that somebody loaded again since. */
type Mine = { source: LocalSource; model: string; name: string; instance: string; context: number; last: number };
export type Held = () => void;

const lmsPath = () => path.join(os.homedir(), '.lmstudio', 'bin', process.platform === 'win32' ? 'lms.exe' : 'lms');
/** LM Studio's own command line tool, which it puts there at its first start. */
export const lmsThere = () => existsSync(lmsPath());
const lms = (args: string[]) =>
  new Promise<string>((resolve, reject) => execFile(lmsPath(), args, { timeout: 60_000, windowsHide: true, maxBuffer: 1e6 }, (error, out, err) => (error ? reject(Error(String(err || out || error.message).trim().split('\n')[0].slice(0, 200))) : resolve(String(out)))));

async function ask(url: string, body?: unknown, ms = 3000): Promise<Json> {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(ms), ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  const said = (await response.json().catch(() => ({}))) as Json;
  if (!response.ok) throw Error(String(said.error?.message || said.error || said.message || `HTTP ${response.status}`).slice(0, 300));
  return said;
}

/** How much a model may read at once: the most first. A large one on a small card gets less, so that the card holds it. */
export function roomsFor(size: number, memory: number | null, most: number | null) {
  const spare = (memory ?? 8) - size / GB;
  const wish = spare >= 8 ? GOOD_CONTEXT : spare >= 2.5 ? GOOD_CONTEXT / 2 : LEAST_CONTEXT;
  return [...new Set([GOOD_CONTEXT, GOOD_CONTEXT / 2, LEAST_CONTEXT].filter((n) => n <= wish).map((n) => Math.min(n, most ?? n)))].filter((n) => n >= LEAST_CONTEXT);
}

/**
 * Puts a model of LM Studio or Ollama into memory when an agent uses it, and takes it out again afterwards, so that the
 * graphics card is free for other things. What somebody else loaded is used as it is and never taken out.
 */
export class LocalCard {
  private mine: Mine[] = [];
  private holds = new Map<string, Set<() => boolean>>();
  private line: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private repo: Pick<Repository, 'setting' | 'saveSetting'>,
    private deps: { memory: () => Promise<number | null>; origins?: Partial<Record<LocalSource, string>>; /** Turns LM Studio's server on. */ serve?: () => Promise<unknown>; restMs?: Partial<Record<CardRest, number>>; tickMs?: number; now?: () => number },
  ) {
    // Left behind by a Milo that ended without closing: it goes like any other.
    this.mine = repo.setting<Mine[]>('local.loaded', []).map((m) => ({ ...m, last: this.now() }));
    if (this.mine.length) this.watch();
  }
  private now = () => (this.deps.now || Date.now)();
  private origin = (s: LocalSource) => this.deps.origins?.[s] || LOCAL_SOURCES[s].origin;
  private key = (source: string, model: string) => `${source}/${model}`;
  private save() {
    this.repo.saveSetting('local.loaded', this.mine);
  }
  private busy(m: Mine) {
    const holds = this.holds.get(this.key(m.source, m.model));
    for (const used of holds || []) if (!used()) holds!.delete(used);
    return Boolean(holds?.size);
  }
  get rest(): CardRest {
    const rest = this.repo.setting<CardRest>('local.rest', 'five');
    return CARD_REST.includes(rest) ? rest : 'five';
  }
  setRest(rest: CardRest) {
    this.repo.saveSetting('local.rest', rest);
    // The time counts from now, not from a use long ago.
    for (const m of this.mine) m.last = this.now();
  }
  /** Milo turns LM Studio's server on by itself: from the first use of one of its models, or when the user says so. */
  get serves() {
    return this.repo.setting('local.serve', false);
  }
  setServes(on: boolean) {
    this.repo.saveSetting('local.serve', on);
  }
  view(): CardView {
    return { rest: this.rest, serves: this.serves, loaded: this.mine.map((m) => ({ source: m.source, name: m.name, busy: this.busy(m) })) };
  }

  /** Is LM Studio's server there? Turns it on when it is not. */
  async serve() {
    const there = () => ask(`${this.origin('lmstudio')}/api/v1/models`).then(() => true, (e: Error) => /^HTTP|token|auth/i.test(e.message));
    if (await there()) return;
    if (this.deps.serve) await this.deps.serve();
    else {
      if (!lmsThere()) throw Error('LM Studio is not installed, or was never opened. Install it, open it once, then try again.');
      await lms(['server', 'start', '--port', new URL(this.origin('lmstudio')).port]).catch((e: Error) => {
        throw Error(`LM Studio did not turn its server on: ${e.message}`);
      });
    }
    for (let i = 0; i < 20; i++) {
      if (await there()) return;
      await new Promise((r) => setTimeout(r, 500));
    }
    throw Error('LM Studio did not turn its server on. In LM Studio, open Model Server and switch it on.');
  }

  /** The model is needed now. It stays at least until the returned function is called, or `used` says no. */
  async hold(source: string, model: string, used: () => boolean = () => true): Promise<Held> {
    if (!Object.hasOwn(LOCAL_SOURCES, source)) return () => {};
    const key = this.key(source, model);
    let on = true;
    const mark = () => on && used();
    const holds = this.holds.get(key) || new Set();
    this.holds.set(key, holds.add(mark));
    const release = () => {
      if (!on) return;
      on = false;
      holds.delete(mark);
      const one = this.mine.find((m) => this.key(m.source, m.model) === key);
      if (one) one.last = this.now();
    };
    try {
      await this.next(() => (source === 'ollama' ? this.ollama(model) : this.studio(model)));
    } catch (error) {
      release();
      throw error;
    }
    return release;
  }
  /** One after the other: two loads at once would not see each other. */
  private next<T>(work: () => Promise<T>): Promise<T> {
    const next = this.line.then(work, work);
    this.line = next.catch(() => {});
    return next;
  }
  private add(m: Omit<Mine, 'last'>) {
    this.mine = [...this.mine.filter((x) => this.key(x.source, x.model) !== this.key(m.source, m.model)), { ...m, last: this.now() }];
    this.save();
    this.watch();
  }
  private async ollama(model: string) {
    const now = await ask(`${this.origin('ollama')}/api/ps`).catch(() => null);
    // It is not there: OpenCode says so better, with the message itself.
    if (!now) return;
    // Also beside a model that somebody else loaded: two of them do not fit on most cards.
    await this.room();
    if (list(now.models).some((m) => (m.model || m.name) === model)) return;
    // Ollama loads it with the first message, with the room it was set up for.
    this.add({ source: 'ollama', model, name: model, instance: model, context: 0 });
  }
  private async studio(model: string) {
    if (this.repo.setting<boolean | null>('local.serve', null) === null) this.setServes(true);
    if (this.serves) await this.serve();
    const about = list((await ask(`${this.origin('lmstudio')}/api/v1/models`)).models).find((m) => m.key === model);
    if (!about) throw Error('LM Studio does not have this model any more.');
    await this.room();
    if (list(about.loaded_instances).length) return;
    const rooms = roomsFor(Number(about.size_bytes) || 0, await this.deps.memory(), Number(about.max_context_length) || null);
    let why = `It reads at most ${about.max_context_length} tokens at once, too little for an agent.`;
    for (const context_length of rooms) {
      try {
        const done = await ask(`${this.origin('lmstudio')}/api/v1/models/load`, { model, context_length }, LOAD_MS);
        return this.add({ source: 'lmstudio', model, name: String(about.display_name || model), instance: String(done.instance_id || model), context: context_length });
      } catch (error) {
        why = (error as Error).message;
      }
    }
    throw Error(`LM Studio could not load ${about.display_name || model}: ${why}`);
  }
  /** What Milo loaded and nobody uses makes room for the next one. */
  private async room() {
    for (const m of [...this.mine]) if (!this.busy(m)) await this.eject(m);
  }
  private async eject(m: Mine) {
    try {
      if (m.source === 'ollama') await ask(`${this.origin('ollama')}/api/generate`, { model: m.model, keep_alive: 0 }, 15_000);
      else {
        const about = list((await ask(`${this.origin('lmstudio')}/api/v1/models`)).models).find((x) => x.key === m.model);
        // Somebody ejected it, and perhaps loaded it again in another way: then it is not Milo's any more.
        if (list(about?.loaded_instances).some((i) => i.id === m.instance && i.config?.context_length === m.context)) await ask(`${this.origin('lmstudio')}/api/v1/models/unload`, { instance_id: m.instance }, 15_000);
      }
    } catch {
      // The program is closed, and its models with it.
    }
    this.mine = this.mine.filter((x) => x !== m);
    this.save();
  }
  /** The user wants the card now. Models at work stay; returns their names. */
  async free() {
    await this.next(() => this.room());
    return this.mine.map((m) => m.name);
  }
  private watch() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), this.deps.tickMs ?? 2000);
    this.timer.unref?.();
  }
  private ticking = false;
  private async tick() {
    if (this.ticking) return;
    this.ticking = true;
    try {
      const rest = this.deps.restMs?.[this.rest] ?? REST_MS[this.rest];
      for (const m of [...this.mine]) {
        if (this.busy(m)) m.last = this.now();
        else if (this.now() - m.last >= rest) await this.next(async () => void (!this.busy(m) && this.mine.includes(m) && (await this.eject(m))));
      }
      if (!this.mine.length && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    } finally {
      this.ticking = false;
    }
  }
  /** Milo closes: nothing that it loaded stays behind. */
  async close() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.holds.clear();
    await this.next(() => this.room());
  }
}
