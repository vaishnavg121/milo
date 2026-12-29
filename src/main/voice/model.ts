import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, statSync } from 'node:fs';
import { copyFile, link, mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { VoiceView } from '../../shared/voice';

export type ModelSource = { base: string; files: { name: string; bytes: number; sha256: string; /** Where it is, if not under `base`. */ url?: string }[] };
/**
 * NVIDIA's Parakeet TDT 0.6B v2 (English, CC BY 4.0) as prepared by the sherpa-onnx project. One fixed revision, and
 * every file is compared with its checksum, so what runs is what was tested.
 */
export const PARAKEET: ModelSource = {
  base: 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/resolve/1ab9323565ddb038682214b292f588070a538ce2/',
  files: [
    { name: 'tokens.txt', bytes: 9384, sha256: 'ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d' },
    { name: 'joiner.int8.onnx', bytes: 1739080, sha256: '7946164367946e7f9f29a122407c3252b680dbae9a51343eb2488d057c3c43d2' },
    { name: 'decoder.int8.onnx', bytes: 7257753, sha256: 'b6bb64963457237b900e496ee9994b59294526439fbcc1fecf705b31a15c6b4e' },
    { name: 'encoder.int8.onnx', bytes: 652184296, sha256: 'a32b12d17bbbc309d0686fbbcc2987b5e9b8333a7da83fa6b089f0a2acd651ab' },
  ],
};
type Fetch = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;
const size = (file: string) => (existsSync(file) ? statSync(file).size : 0);

/** The speech model on this computer: fetched once when the user asks for it, and only used whole. */
export class VoiceModel {
  private work: AbortController | null = null;
  private checking = false;
  private error: string | null = null;
  constructor(readonly folder: string, private fetch: Fetch, private source: ModelSource = PARAKEET, /** The download is over, whether it worked or not. */ private ended?: () => void) {}

  /** Other models that hold some of the same files. Those are not downloaded twice. */
  near: VoiceModel[] = [];
  private at = (name: string) => join(this.folder, name);
  private shared(sha256: string): string | undefined {
    for (const m of this.near) {
      const f = m.source.files.find((x) => x.sha256 === sha256);
      if (f && size(m.at(f.name)) === f.bytes) return m.at(f.name);
    }
    return undefined;
  }
  /** What has to come from the internet, and what leaves the disk with it. */
  private get own() {
    return this.source.files.filter((f) => !this.shared(f.sha256));
  }
  get ready() {
    // A file gets its final name only after its checksum was right.
    return this.source.files.every((f) => size(this.at(f.name)) === f.bytes);
  }
  view(): VoiceView {
    const own = this.own;
    const done = own.reduce((n, f) => n + (size(this.at(f.name)) || Math.min(f.bytes, size(this.at(`${f.name}.part`)))), 0);
    return { state: this.work ? (this.checking ? 'checking' : 'downloading') : this.ready ? 'ready' : 'missing', done, total: own.reduce((n, f) => n + f.bytes, 0), error: this.error };
  }
  start() {
    if (this.work || this.ready) return;
    const work = (this.work = new AbortController());
    this.error = null;
    void this.download(work.signal)
      .catch((e: NodeJS.ErrnoException) => {
        if (!work.signal.aborted) this.error = e.code === 'ENOSPC' ? 'There is not enough free space on this disk.' : e instanceof Refused ? e.message : 'The download stopped. Check your internet connection and try again. It goes on where it stopped.';
      })
      .finally(() => {
        this.checking = false;
        if (this.work === work) this.work = null;
        this.ended?.();
      });
  }
  cancel() {
    this.work?.abort();
    this.work = null;
  }
  async remove() {
    this.cancel();
    this.error = null;
    await rm(this.folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  private async download(signal: AbortSignal) {
    await mkdir(this.folder, { recursive: true });
    for (const f of this.source.files) {
      if (size(this.at(f.name)) === f.bytes) continue;
      const part = this.at(`${f.name}.part`);
      if (size(part) > f.bytes) await rm(part);
      const there = this.shared(f.sha256);
      if (there) {
        await rm(part, { force: true });
        // The same file under two names, or a copy where the disk knows no such names.
        await link(there, part).catch(() => copyFile(there, part));
      }
      const have = size(part);
      if (have < f.bytes) {
        const answer = await this.fetch(f.url || this.source.base + f.name, { headers: have ? { range: `bytes=${have}-` } : {}, signal });
        if (!answer.ok || !answer.body) throw new Refused(`The download site answered with an error (${answer.status}). Try again later.`);
        // 200 means the whole file from its beginning, whatever was asked for.
        await pipeline(Readable.fromWeb(answer.body as never), createWriteStream(part, { flags: answer.status === 206 ? 'a' : 'w' }), { signal });
      }
      this.checking = true;
      const hash = createHash('sha256');
      await pipeline(createReadStream(part), hash, { signal });
      this.checking = false;
      if (hash.digest('hex') !== f.sha256) {
        await rm(part, { force: true });
        throw new Refused('The downloaded file is not the expected one, so Milo deleted it. Try again.');
      }
      await rename(part, this.at(f.name));
    }
  }
}
class Refused extends Error {}
