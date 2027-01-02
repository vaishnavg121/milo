import { readdir } from 'node:fs/promises';
import path from 'node:path';
import type { BrainFolder, BrainView } from '../../shared/brain';
import { VAULT_OWN } from '../../shared/vault';
import { BrainMap, isKindFolder, reachable } from './map';
import { pictureOf } from './subjects';
import { within } from '../vault/vaultIndex';
import { countNotes } from './vaults';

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
  private soon: NodeJS.Timeout | null = null;
  constructor(
    private repo: { setting: <T>(key: string, fallback: T) => T; saveSetting: (key: string, value: unknown) => void },
    private deps: { file: string; vault: () => { folder: string; read: string[] } | null; clean: (text: string) => string; open: (url: string) => Promise<unknown>; changed: () => void },
  ) {}
  /** The vault, the folders in the picture, and those that agents may get something from. Until the user chose for the picture, both are the same. */
  private place() {
    const s = this.deps.vault();
    const see = this.repo.setting<{ of: string; folders: string[] } | null>('brain.see', null);
    return s && { folder: s.folder, read: see?.of === s.folder ? see.folders : s.read, agents: s.read };
  }
  private drawn() {
    const agents = this.place()?.agents || [];
    return (this.picture ||= pictureOf(this.maps().notes().map((n) => ({ ...n, open: n.open && within(n.path, agents) })), isKindFolder, this.deps.clean));
  }
  private maps = () => (this.map ||= new BrainMap(this.deps.file));

  async view(): Promise<BrainView> {
    const s = this.place();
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
  /** The folders at the top of the vault, and the notes beside them. */
  async folders(): Promise<BrainFolder[]> {
    const s = this.place();
    if (!s) return [];
    const names = (await readdir(s.folder, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules' && e.name.toLowerCase() !== VAULT_OWN.toLowerCase()).map((e) => e.name).sort((a, b) => a.localeCompare(b));
    const all = await Promise.all(['', ...names].map(async (at) => ({ path: at, notes: (await countNotes(path.join(s.folder, at), at !== '')).notes, on: s.read.some((f) => f === at || (at !== '' && f.startsWith(`${at}/`))) })));
    return all.filter((f) => f.notes > 0 || f.on);
  }
  /** What the picture shows. Agents get nothing by this. */
  async show(folders: string[]): Promise<BrainView> {
    const s = this.place();
    if (!s) throw Error('Choose your vault first.');
    const there = (await this.folders()).map((f) => f.path);
    if (folders.some((f) => !there.includes(f))) throw Error('This folder is not in your vault.');
    this.repo.saveSetting('brain.see', { of: s.folder, folders });
    return this.view();
  }
  /** Looks through titles and texts, private notes too: only the user asks here. */
  find(words: string, shown: number): number[] | null {
    const s = this.place();
    if (!s || this.repo.setting('brain.of', '') !== s.folder) return [];
    const { places, notes } = this.drawn();
    if (notes.length !== shown) return null;
    return [...new Set(this.maps().find(words).flatMap((id) => places.get(id) ?? []))];
  }
  /** Brings the map up to date, once at a time and at most every half minute. Another choice of folders is read at once. */
  refresh(): Promise<void> {
    const s = this.place();
    const of = JSON.stringify(s);
    if (this.reading && of === this.of) return this.reading;
    if (!s || (of === this.of && Date.now() - this.at < 30_000)) return Promise.resolve();
    this.stop.abort();
    this.stop = new AbortController();
    const signal = this.stop.signal;
    const before = this.reading;
    this.of = of;
    // Who may see a note can be another now, although the note is the same.
    this.picture = null;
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
  /** Obsidian says that a note changed: the picture follows at once, and many changes are one. */
  touched() {
    this.soon ||= setTimeout(async () => {
      await this.reading?.catch(() => {});
      this.soon = null;
      this.at = 0;
      void this.refresh();
    }, 1500);
  }
  /** The number of this note in the picture, read anew when it is not known yet. null: its folder is not shown. */
  async idOf(at: string): Promise<number | null> {
    const s = this.place();
    if (!s) return null;
    await this.reading?.catch(() => {});
    if (this.maps().idOf(at) === null) (this.at = 0, await this.refresh().catch(() => {}));
    return this.repo.setting('brain.of', '') === s.folder ? this.maps().idOf(at) : null;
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
    this.repo.saveSetting('brain.see', null);
  }
  async open(id: number) {
    const s = this.place();
    const at = s && this.repo.setting('brain.of', '') === s.folder ? this.maps().at(id) : null;
    if (!s || !at) throw Error('This note is not there any more.');
    await this.deps.open(`obsidian://open?path=${encodeURIComponent(path.join(s.folder, at))}`);
    return true;
  }
  async close() {
    if (this.soon) clearTimeout(this.soon);
    this.stop.abort();
    await this.reading?.catch(() => {});
    this.map?.close();
    this.map = null;
  }
}
