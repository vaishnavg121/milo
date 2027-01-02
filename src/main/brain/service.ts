import path from 'node:path';
import type { BrainView } from '../../shared/brain';
import { VAULT_OWN } from '../../shared/vault';
import { BrainMap, isKindFolder, reachable } from './map';
import { pictureOf } from './subjects';

const EMPTY = { subjects: [], notes: [], links: [], first: '', days: 1 };
const NOTHING = { ...EMPTY, places: new Map<number, number>() };

/** The second brain as the user sees it: the chosen folders of the vault, and what Milo wrote there itself. */
export class Brain {
  private map: BrainMap | null = null;
  private picture: ReturnType<typeof pictureOf> | null = null;
  private of = '';
  private at = 0;
  private reading: Promise<void> | null = null;
  private stop = new AbortController();
  constructor(
    private repo: { setting: <T>(key: string, fallback: T) => T; saveSetting: (key: string, value: unknown) => void },
    private deps: { file: string; vault: () => { folder: string; read: string[] } | null; clean: (text: string) => string; open: (url: string) => Promise<unknown>; changed: () => void },
  ) {}
  private drawn = () => (this.picture ||= pictureOf(this.maps().notes(), isKindFolder, this.deps.clean));
  private maps = () => (this.map ||= new BrainMap(this.deps.file));

  async view(): Promise<BrainView> {
    const s = this.deps.vault();
    if (!s) return { ...EMPTY, state: 'none', reading: false };
    if (!(await reachable(s.folder))) return { ...EMPTY, state: 'away', reading: false };
    void this.refresh();
    const reading = this.reading !== null;
    // Another vault, or none was read yet: what is known is not of this one.
    const mine = this.repo.setting('brain.of', '') === s.folder;
    const picture = mine ? this.drawn() : NOTHING;
    const { places: _, ...shown } = picture;
    return { ...shown, state: picture.notes.length || reading || s.read.length ? 'ready' : 'folders', reading };
  }
  /** Looks through titles and texts, private notes too: only the user asks here. */
  find(words: string, shown: number): number[] | null {
    const s = this.deps.vault();
    if (!s || this.repo.setting('brain.of', '') !== s.folder) return [];
    const { places, notes } = this.drawn();
    if (notes.length !== shown) return null;
    return [...new Set(this.maps().find(words).flatMap((id) => places.get(id) ?? []))];
  }
  /** Brings the map up to date, once at a time and at most every half minute. Another choice of folders is read at once. */
  refresh(): Promise<void> {
    const s = this.deps.vault();
    const of = JSON.stringify(s);
    if (this.reading && of === this.of) return this.reading;
    if (!s || (of === this.of && Date.now() - this.at < 30_000)) return Promise.resolve();
    this.stop.abort();
    this.stop = new AbortController();
    const signal = this.stop.signal;
    const before = this.reading;
    this.of = of;
    let run: Promise<void> | null = null;
    run = (async () => {
      await before?.catch(() => {});
      let changed = false;
      try {
        if (signal.aborted) return;
        if (this.repo.setting('brain.of', '') !== s.folder) (this.maps().clear(), (this.picture = null), this.repo.saveSetting('brain.of', s.folder));
        changed = await this.maps().refresh(s.folder, [...s.read.filter((f) => f.split('/')[0].toLowerCase() !== VAULT_OWN.toLowerCase()), VAULT_OWN], signal);
      } catch {
        // The vault went away, or the folders changed meanwhile. What is known stays until the next look.
        changed = true;
      }
      if (this.reading !== run) return;
      // Also after a failure: whoever is told looks again, and that must not start the next reading.
      this.at = Date.now();
      this.reading = null;
      if (changed) this.picture = null;
      this.deps.changed();
    })();
    this.reading = run;
    return run;
  }
  /** The user took the vault or a folder of it away: then nothing of it stays here. */
  async sync() {
    if (this.deps.vault()) return void this.refresh();
    this.stop.abort();
    await this.reading?.catch(() => {});
    this.reading = null;
    this.of = '';
    this.picture = null;
    if (this.repo.setting('brain.of', '')) (this.maps().clear(), this.repo.saveSetting('brain.of', ''));
  }
  async open(id: number) {
    const s = this.deps.vault();
    const at = s && this.repo.setting('brain.of', '') === s.folder ? this.maps().at(id) : null;
    if (!s || !at) throw Error('This note is not there any more.');
    await this.deps.open(`obsidian://open?path=${encodeURIComponent(path.join(s.folder, at))}`);
    return true;
  }
  async close() {
    this.stop.abort();
    await this.reading?.catch(() => {});
    this.map?.close();
    this.map = null;
  }
}
