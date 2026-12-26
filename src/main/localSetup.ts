import { execFile } from 'node:child_process';
import { statfs } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { LOCAL_PICKS, LOCAL_SOURCES, roomName, runsInCloud, type LocalDownload } from '../shared/freeSources';
import { mostContext, sensibleRoom } from './localModels';

const GB = 1e9;
/** What stays free on the drive after a download. */
const SPARE = 10 * GB;
/** Ollama sends its progress all the time; silence for this long means that the connection is gone. */
const QUIET_MS = 2 * 60_000;

const run = (file: string, args: string[]) =>
  new Promise<string>((resolve) => execFile(file, args, { timeout: 5000, windowsHide: true, maxBuffer: 4e6 }, (error, out) => resolve(error ? '' : String(out))));

/** The largest graphics card's own memory in GB. Null when it cannot be told. */
export async function graphicsMemory(ask = run, platform = process.platform): Promise<number | null> {
  const nvidia = (await ask('nvidia-smi', ['--query-gpu=memory.total', '--format=csv,noheader,nounits'])).split('\n').map(Number).filter((n) => n > 0);
  if (nvidia.length) return Math.round(Math.max(...nvidia) / 1024);
  if (platform !== 'win32') return null;
  const key = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}';
  const reg = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
  const sizes = [...(await ask(reg, ['query', key, '/s', '/v', 'HardwareInformation.qwMemorySize'])).matchAll(/REG_QWORD\s+0x([0-9a-f]+)/gi)].map((m) => parseInt(m[1], 16));
  const most = Math.max(0, ...sizes);
  return most > 0 ? Math.round(most / 2 ** 30) : null;
}

/** Free space where Ollama keeps its models, as far as Milo can tell. */
async function freeSpace() {
  for (const folder of [process.env.OLLAMA_MODELS, path.join(os.homedir(), '.ollama'), os.homedir()]) {
    const disk = folder && (await statfs(folder).catch(() => null));
    if (disk) return disk.bavail * disk.bsize;
  }
  return Infinity;
}

/**
 * Downloads a model through Ollama, and sets models up so that agents have enough room. On most graphics cards Ollama
 * lets a model read 4,096 tokens at once, which an agent's own instructions already fill.
 */
export class LocalSetup {
  download: LocalDownload | null = null;
  private stop: AbortController | null = null;
  private card: Promise<number | null> | null = null;

  constructor(
    private deps: { /** A new model is there for agents. */ changed: (model: string) => void; origin?: string; memory?: () => Promise<number | null>; space?: () => Promise<number> },
  ) {}

  private get origin() {
    return this.deps.origin || LOCAL_SOURCES.ollama.origin;
  }
  memory() {
    return (this.card ||= (this.deps.memory || graphicsMemory)().catch(() => null));
  }

  /** Returns at once; `download` tells how it goes. */
  async start(id: string) {
    const pick = LOCAL_PICKS.find((p) => p.id === id);
    if (!pick) throw Error('Milo does not know this model. Download it in Ollama itself.');
    if (this.stop) throw Error('Another model is being downloaded. Wait for it, or stop it first.');
    // Taken before the first wait, so that two quick clicks do not start two downloads.
    const stop = (this.stop = new AbortController());
    try {
      const space = await (this.deps.space || freeSpace)();
      if (space < pick.download * GB + SPARE)
        throw Error(`There is not enough free space: ${pick.name} needs ${pick.download} GB, and ${SPARE / GB} GB should stay free. You have ${Math.floor(space / GB)} GB.`);
    } catch (error) {
      this.stop = null;
      throw error;
    }
    this.download = { model: id, name: pick.name, part: null, state: 'loading', error: '' };
    void this.pull(id, pick.context, stop).then(
      () => this.end('done'),
      (error: Error) => (stop.signal.aborted && stop.signal.reason === 'user' ? this.end('stopped') : this.end('failed', error.message)),
    );
  }
  /** What was loaded so far stays with Ollama, which goes on from there the next time. */
  cancel() {
    this.stop?.abort('user');
  }
  private end(state: LocalDownload['state'], error = '') {
    this.stop = null;
    this.download = { ...this.download!, state, error: error.slice(0, 300) };
  }

  private async pull(id: string, context: number, stop: AbortController) {
    const layers = new Map<string, { total: number; completed: number }>();
    await this.stream('/api/pull', { model: id }, stop, (line) => {
      if (!line.digest || !(Number(line.total) > 0)) return;
      layers.set(String(line.digest), { total: Number(line.total), completed: Number(line.completed) || 0 });
      const sum = (key: 'total' | 'completed') => [...layers.values()].reduce((n, l) => n + l[key], 0);
      this.download = { ...this.download!, part: Math.min(1, sum('completed') / sum('total')) };
    });
    await this.copy(id, context, stop);
    this.deps.changed(roomName(id, context));
  }

  /** Sets a model that is already there up for agents. */
  async room(id: string) {
    if (runsInCloud(id)) throw Error('This model does not run on this computer.');
    const response = await fetch(`${this.origin}/api/show`, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: id }), signal: AbortSignal.timeout(5000) }).catch(() => null);
    if (!response?.ok) throw Error('Ollama does not answer, or does not have this model any more.');
    const context = sensibleRoom(mostContext(await response.json()), LOCAL_PICKS.find((p) => p.id === id)?.context);
    if (!context) throw Error('This model cannot read enough at once for an agent.');
    await this.copy(id, context, new AbortController());
    this.deps.changed(roomName(id, context));
  }
  private copy(id: string, context: number, stop: AbortController) {
    return this.stream('/api/create', { model: roomName(id, context), from: id, parameters: { num_ctx: context } }, stop);
  }

  /** Ollama answers with one JSON object per line and ends with "success". */
  private async stream(route: string, body: object, stop: AbortController, each?: (line: Record<string, unknown>) => void) {
    let quiet: NodeJS.Timeout | undefined;
    const alive = () => {
      clearTimeout(quiet);
      quiet = setTimeout(() => stop.abort('quiet'), QUIET_MS);
    };
    alive();
    try {
      const response = await fetch(`${this.origin}${route}`, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal });
      let rest = '';
      let done = false;
      const read = (text: string) => {
        if (!text.trim()) return;
        const line = JSON.parse(text) as Record<string, unknown>;
        if (line.error) throw Error(`Ollama said: ${String(line.error)}`);
        if (line.status === 'success') done = true;
        each?.(line);
      };
      const decoder = new TextDecoder();
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        alive();
        const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
        rest = lines.pop()!;
        lines.forEach(read);
      }
      read(rest);
      if (!done) throw Error('Ollama ended before it was finished. Try again: it goes on where it stopped.');
    } catch (error) {
      if (stop.signal.reason === 'quiet') throw Error('Ollama stopped answering. Try again: it goes on where it stopped.');
      if ((error as Error).message === 'fetch failed') throw Error('Ollama does not answer. Start it and try again.');
      throw error;
    } finally {
      clearTimeout(quiet);
    }
  }
}
