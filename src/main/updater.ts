import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { UpdateView } from '../shared/update';
import { VoiceModel } from './voice/model';

export const RELEASES_PAGE = 'https://github.com/vaishnavg121/milo/releases';
const API = 'https://api.github.com/repos/vaishnavg121/milo/releases?per_page=100';
const EVERY = 6 * 60 * 60_000;
/** Coming back to Milo looks again when the last answer is older than this. */
const FRESH = 60 * 60_000;
const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

/** Order of two versions as semver has it: 1.0.0-stage-a.9 < 1.0.0-stage-a.10 < 1.0.0. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => {
    const at = v.indexOf('-');
    return { core: (at < 0 ? v : v.slice(0, at)).split('.'), pre: at < 0 ? [] : v.slice(at + 1).split('.') };
  };
  const one = (x: string, y: string) => {
    const [n, m] = [/^\d+$/.test(x), /^\d+$/.test(y)];
    if (n && m) return Math.sign(Number(x) - Number(y));
    return n !== m ? (n ? -1 : 1) : x < y ? -1 : x > y ? 1 : 0;
  };
  const [p, q] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) {
    const d = one(p.core[i], q.core[i]);
    if (d) return d;
  }
  if (!p.pre.length || !q.pre.length) return Math.sign(q.pre.length - p.pre.length);
  for (let i = 0; i < Math.min(p.pre.length, q.pre.length); i++) {
    const d = one(p.pre[i], q.pre[i]);
    if (d) return d;
  }
  return Math.sign(p.pre.length - q.pre.length);
}

export type Release = { version: string; name: string; bytes: number; sha256: string };
/** The newest release after `current` that has an installer and a checksum for it. Somebody on a finished version is not offered previews. */
export function newestRelease(list: unknown, current: string): Release | null {
  let best: Release | null = null;
  for (const r of Array.isArray(list) ? list : []) {
    const version = String(r?.tag_name ?? '').replace(/^v/, '');
    if (r?.draft || !VERSION.test(version) || (version.includes('-') && !current.includes('-'))) continue;
    if (compareVersions(version, best?.version ?? current) <= 0) continue;
    const name = `Milo-Setup-${version}-x64.exe`;
    const file = Array.isArray(r.assets) ? r.assets.find((a: { name?: unknown }) => a?.name === name) : null;
    const sha256 = /^sha256:([0-9a-f]{64})$/.exec(file?.digest)?.[1];
    if (sha256 && Number.isSafeInteger(file.size) && file.size > 0) best = { version, name, bytes: file.size, sha256 };
  }
  return best;
}

type Deps = {
  version: string;
  folder: string;
  fetch: (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;
  /** What survives a restart: the switch, the version that Milo last closed for, and the popup that was put away. */
  setting: { get: <T>(key: string, or: T) => T; save: (key: string, value: unknown) => void };
  /** Whether this copy of Milo can be replaced by an installer. */
  installs: boolean;
  /** Tests bring their own downloads page. */
  api?: string;
  downloads?: string;
  /** A newer version was found, or it can be installed now. */
  changed: () => void;
};

/** Looks for a newer Milo on GitHub, downloads it when the user asks, and hands over an installer whose checksum is right. */
export class Updater {
  private release: Release | null = null;
  private file: VoiceModel | null = null;
  private lookedAt: string | null = null;
  private looking: Promise<void> | null = null;
  private error: string | null = null;
  private closing = false;
  private timers: NodeJS.Timeout[] = [];
  constructor(private deps: Deps) {
    const tried = deps.setting.get<string | null>('update.tried', null);
    if (!tried) return;
    deps.setting.save('update.tried', null);
    if (compareVersions(tried, deps.version) > 0) this.error = `Milo ${tried} was not installed. Try again, or get the installer from the downloads page.`;
  }

  get automatic() {
    return this.deps.setting.get('update.automatic', true);
  }
  view(): UpdateView {
    const f = this.file?.view();
    const state = !this.release || !f ? 'none' : this.closing ? 'closing' : f.state === 'missing' ? 'found' : f.state;
    return {
      state, version: this.release?.version ?? '', done: f?.done ?? 0, total: f?.total ?? 0,
      lookedAt: this.lookedAt, looking: Boolean(this.looking), automatic: this.automatic, installs: this.deps.installs,
      error: f?.error ?? this.error,
      asks: (state === 'found' || state === 'ready') && this.deps.setting.get<string | null>('update.later', null) !== this.popup(state),
    };
  }
  private popup = (state: string) => `${this.release?.version} ${state}`;
  /** The user put the popup away. The button in the sidebar stays. */
  later() {
    this.deps.setting.save('update.later', this.popup(this.view().state));
  }
  /** The user came back to Milo. */
  back() {
    if (this.automatic && this.lookedAt && Date.now() - Date.parse(this.lookedAt) > FRESH) void this.look(true);
  }
  /** Looks soon after the start, when Milo is not busy with it any more, and then every few hours. */
  begin(soon = 15_000) {
    void this.tidy();
    const look = () => void (this.automatic && this.look(true));
    this.timers = [setTimeout(look, soon), setInterval(look, EVERY)];
    this.timers.forEach((t) => t.unref());
  }
  close() {
    this.timers.forEach(clearTimeout);
    this.file?.cancel();
  }
  setAutomatic(on: boolean) {
    this.deps.setting.save('update.automatic', on);
  }

  /** `quietly`: nobody asked, so being offline is not worth a word. */
  look(quietly = false): Promise<void> {
    return (this.looking ??= this.ask(quietly).finally(() => (this.looking = null)));
  }
  private async ask(quietly: boolean) {
    // The version that is being fetched or installed is not swapped for another one.
    if (this.closing || ['downloading', 'checking'].includes(this.view().state)) return;
    let found: Release | null;
    try {
      const answer = await this.deps.fetch(this.deps.api ?? API, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20_000) });
      if (!answer.ok) throw Error(String(answer.status));
      found = newestRelease(await answer.json(), this.deps.version);
    } catch {
      if (!quietly) this.error = 'Milo could not reach the downloads page. Check your internet connection and try again.';
      return;
    }
    this.lookedAt = new Date().toISOString();
    if (!quietly) this.error = null;
    // The user may have started the download while the page was answering.
    if (this.closing || ['downloading', 'checking'].includes(this.view().state)) return;
    if (found?.sha256 === this.release?.sha256 && found?.version === this.release?.version) return;
    this.release = found;
    this.file = found && new VoiceModel(join(this.deps.folder, found.version), this.deps.fetch, {
      base: `${this.deps.downloads ?? `${RELEASES_PAGE}/download`}/v${found.version}/`,
      files: [found],
    });
    await this.tidy();
    this.deps.changed();
  }
  /** Installers of other versions are of no use any more. */
  private async tidy() {
    if (!this.release && !this.lookedAt) {
      // Before the first answer, only what is surely old goes: a download may wait to be continued.
      for (const v of await readdir(this.deps.folder).catch(() => []))
        if (!VERSION.test(v) || compareVersions(v, this.deps.version) <= 0) await this.drop(v);
      return;
    }
    for (const v of await readdir(this.deps.folder).catch(() => [])) if (v !== this.release?.version) await this.drop(v);
  }
  private drop(name: string) {
    // The installer that has just started this version may still hold its file: next time then.
    return rm(join(this.deps.folder, name), { recursive: true, force: true }).catch(() => {});
  }

  download() {
    if (!this.release || !this.file || this.closing) return;
    this.error = null;
    this.file.start();
  }
  pause() {
    this.file?.cancel();
  }

  /** The installer to run, compared with its checksum once more because it may have been waiting for days. */
  async installer(): Promise<string> {
    if (!this.deps.installs) throw Error('This copy of Milo cannot replace itself. Get the installer from the downloads page.');
    if (!this.release || !this.file?.ready || this.closing) throw Error('The new version is not downloaded yet.');
    const file = join(this.file.folder, this.release.name);
    const hash = createHash('sha256');
    await pipeline(createReadStream(file), hash);
    if (hash.digest('hex') !== this.release.sha256) {
      await this.file.remove();
      throw Error('The downloaded file was changed since, so Milo deleted it. Download it again.');
    }
    return file;
  }
  /** Milo is about to close for the installer, or the user decided against it. */
  leaving(yes: boolean) {
    this.closing = yes;
    this.deps.setting.save('update.tried', yes ? this.release?.version : null);
    if (yes) this.error = null;
  }
}
/**
 * How the installer is started: without its pages, because the user has clicked already. It waits until Milo has ended,
 * keeps the folder, shortcuts and data, and opens the new Milo.
 */
export const INSTALLER_ARGS = ['/S', '--updated', '--force-run'];
