import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import {
  ALLOWED_LICENSES,
  BUNDLED_FONTS,
  CURATED_PACK,
  FONT_FILE,
  FONT_HOSTS,
  FONT_ID,
  fontKind,
  namesFromTable,
  normalizeCategory,
  readFontNames,
  type CatalogFont,
  type FontCatalogState,
  type FontNames,
  type LibraryFace,
  type LocalFont,
  type SystemFontFile,
} from '../shared/fontLibrary';
import { SAFE_FAMILY } from '../shared/typography';

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; arrayBuffer(): Promise<ArrayBuffer>; text(): Promise<string> }>;
type Options = {
  /** Milo's own font folder (downloaded and imported fonts). */
  userRoot: string;
  /** Bundled fonts (resources/fonts when packaged, build/fonts in development). */
  bundledRoot: string;
  fetch: Fetch;
  /** Installed families with their registry file entries (for inspection). */
  system?: () => Promise<{ family: string; files?: { file: string; style: string }[] }[]>;
  now?: () => number;
};

const API = 'https://api.fontsource.org/v1/fonts';
const CDN = 'https://cdn.jsdelivr.net';
const CATALOG_MAX_AGE = 7 * 24 * 3600 * 1000;
const MAX_FILE = 3 * 1024 * 1024;
const MAX_FAMILY = 12 * 1024 * 1024;
const MAX_IMPORT = 25 * 1024 * 1024;

const weightOf = (sub: string) => {
  const s = sub.toLowerCase();
  if (/thin|hairline/.test(s)) return 100;
  if (/extra\s*light|ultra\s*light/.test(s)) return 200;
  if (/semi\s*light|demi\s*light/.test(s)) return 350;
  if (/light/.test(s)) return 300;
  if (/medium/.test(s)) return 500;
  if (/semi\s*bold|demi\s*bold/.test(s)) return 600;
  if (/extra\s*bold|ultra\s*bold/.test(s)) return 800;
  if (/black|heavy/.test(s)) return 900;
  if (/bold/.test(s)) return 700;
  return 400;
};

/**
 * Milo's font library: bundled open-license families, Fontsource downloads (license-checked, from
 * api.fontsource.org and cdn.jsdelivr.net only) and imported font files, kept in Milo's data folder.
 * It never installs fonts system-wide, never runs anything from a font package, and contacts no other host.
 */
export class FontLibrary {
  private catalogCache: FontCatalogState | null = null;
  private previews = new Map<string, Promise<string | null>>();
  private downloads = new Map<string, Promise<LocalFont>>();
  constructor(private o: Options) {}

  private async get(url: string, kind: 'json' | 'font' | 'text', timeout = 20000) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !FONT_HOSTS.has(u.hostname)) throw new Error(`Milo fetches fonts only from Fontsource (refused ${u.hostname}).`);
    const response = await this.o.fetch(url, { signal: AbortSignal.timeout(timeout) });
    if (!response.ok) throw new Error(`${u.hostname} answered ${response.status}.`);
    if (kind === 'font') {
      const body = new Uint8Array(await response.arrayBuffer());
      if (body.length > MAX_FILE) throw new Error('A font file was larger than Milo accepts (3 MB).');
      if (fontKind(body) !== 'woff2') throw new Error('The download was not a WOFF2 font file.');
      return body;
    }
    const text = await response.text();
    if (text.length > 4 * 1024 * 1024) throw new Error('The response was unexpectedly large.');
    return text;
  }

  // ----------------------------------------------------------- local families

  private async readMeta(dir: string, source: LocalFont['source']): Promise<LocalFont | null> {
    try {
      const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8')) as LocalFont;
      if (!FONT_ID.test(meta.id) || !SAFE_FAMILY.test(meta.family)) return null;
      const faces = (meta.faces || []).filter((f) => FONT_FILE.test(f.file) && existsSync(path.join(dir, f.file)));
      if (!faces.length) return null;
      return { ...meta, source: source === 'bundled' ? 'bundled' : meta.source === 'imported' ? 'imported' : 'downloaded', faces };
    } catch {
      return null;
    }
  }

  async library() {
    const local: LocalFont[] = [];
    for (const b of BUNDLED_FONTS) {
      const m = await this.readMeta(path.join(this.o.bundledRoot, b.id), 'bundled');
      if (m) local.push(m);
    }
    let storedBytes = 0;
    const entries = await readdir(this.o.userRoot, { withFileTypes: true }).catch(() => []);
    for (const e of entries) {
      if (!e.isDirectory() || !FONT_ID.test(e.name)) continue;
      const m = await this.readMeta(path.join(this.o.userRoot, e.name), 'downloaded');
      if (m && !local.some((x) => x.id === m.id)) {
        local.push(m);
        storedBytes += m.bytes || 0;
      }
    }
    return { local: local.sort((a, b) => a.family.localeCompare(b.family)), storedBytes };
  }

  // ----------------------------------------------------------- catalog

  async catalog(refresh = false): Promise<FontCatalogState> {
    const file = path.join(this.o.userRoot, 'catalog.json');
    const now = this.o.now?.() ?? Date.now();
    if (!this.catalogCache) {
      try {
        this.catalogCache = JSON.parse(await readFile(file, 'utf8')) as FontCatalogState;
      } catch {}
    }
    const fresh = this.catalogCache?.fetchedAt && now - Date.parse(this.catalogCache.fetchedAt) < CATALOG_MAX_AGE;
    if (this.catalogCache && fresh && !refresh) return this.catalogCache;
    try {
      const raw = JSON.parse((await this.get(API, 'json', 30000)) as string) as Record<string, unknown>[];
      if (!Array.isArray(raw)) throw new Error('Unexpected catalog format.');
      const fonts: CatalogFont[] = raw
        .filter((f) => typeof f.id === 'string' && FONT_ID.test(f.id) && typeof f.family === 'string' && SAFE_FAMILY.test(f.family) && f.category !== 'icons')
        .map((f) => ({
          id: f.id as string,
          family: f.family as string,
          category: normalizeCategory(String(f.category || '')),
          license: String(f.license || 'unknown').slice(0, 40),
          variable: Boolean(f.variable),
          weights: (Array.isArray(f.weights) ? f.weights : []).filter((w): w is number => typeof w === 'number').slice(0, 12),
          styles: (Array.isArray(f.styles) ? f.styles : []).map(String).slice(0, 4),
          type: String(f.type || '').slice(0, 20),
        }));
      this.catalogCache = { fonts, fetchedAt: new Date(now).toISOString(), source: 'Fontsource (api.fontsource.org)', error: '' };
      await mkdir(this.o.userRoot, { recursive: true });
      await writeFile(file, JSON.stringify(this.catalogCache));
      return this.catalogCache;
    } catch (e) {
      const error = `The font catalog could not be refreshed: ${(e as Error).message}`;
      return this.catalogCache ? { ...this.catalogCache, error } : { fonts: [], fetchedAt: null, source: 'Fontsource (api.fontsource.org)', error };
    }
  }

  // ----------------------------------------------------------- download

  private async metadata(id: string) {
    if (!FONT_ID.test(id)) throw new Error('Unknown font.');
    const m = JSON.parse((await this.get(`${API}/${id}`, 'json')) as string) as {
      id: string;
      family: string;
      category: string;
      license: string;
      variable: boolean;
      weights: number[];
      styles: string[];
      defSubset: string;
      npmVersion: string;
      source?: string;
      variants: Record<string, Record<string, Record<string, { url: { woff2?: string } }>>>;
    };
    if (m.id !== id || !SAFE_FAMILY.test(m.family)) throw new Error('The font catalog answered with a different font.');
    if (!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(m.npmVersion || '')) throw new Error('The font has no published version.');
    if (!/^[a-z0-9-]{1,40}$/.test(m.defSubset || '')) throw new Error('The font has no usable character set.');
    return m;
  }

  /** Download one family (license-checked), atomically, into Milo's font folder. */
  download(id: string) {
    const running = this.downloads.get(id);
    if (running) return running;
    const job = this.downloadNow(id).finally(() => this.downloads.delete(id));
    this.downloads.set(id, job);
    return job;
  }

  private async downloadNow(id: string): Promise<LocalFont> {
    if (BUNDLED_FONTS.some((b) => b.id === id)) throw new Error('That font is already bundled with Milo.');
    const m = await this.metadata(id);
    if (!ALLOWED_LICENSES.has(m.license)) throw new Error(`${m.family} is licensed ${m.license || 'unknown'}, which Milo does not download for you.`);
    const subset = m.defSubset;
    const styles = (['normal', 'italic'] as const).filter((s) => m.styles.includes(s));
    const planned: { url: string; face: LibraryFace }[] = [];
    if (m.variable)
      for (const style of styles)
        planned.push({ url: `${CDN}/fontsource/fonts/${id}:vf@${m.npmVersion}/${subset}-wght-${style}.woff2`, face: { file: `${id}-${subset}-wght-${style}.woff2`, weight: `${Math.min(...m.weights)} ${Math.max(...m.weights)}`, style } });
    else {
      const wanted = m.weights.filter((w) => [300, 400, 500, 600, 700].includes(w));
      for (const w of wanted.length ? wanted : m.weights.slice(0, 3))
        for (const style of styles) {
          const url = m.variants?.[String(w)]?.[style]?.[subset]?.url?.woff2;
          if (url) planned.push({ url, face: { file: `${id}-${subset}-${w}-${style}.woff2`, weight: String(w), style } });
        }
    }
    if (!planned.length) throw new Error(`${m.family} has no downloadable files for this character set.`);
    const tmp = path.join(this.o.userRoot, `.tmp-${randomUUID()}`);
    await mkdir(tmp, { recursive: true });
    try {
      let bytes = 0;
      const faces: LibraryFace[] = [];
      for (const p of planned) {
        let body: Uint8Array;
        try {
          body = (await this.get(p.url, 'font')) as Uint8Array;
        } catch (e) {
          // Any missing file stops the whole download: a family is kept complete or not at all.
          throw new Error(`Downloading ${m.family} failed: ${(e as Error).message}`);
        }
        bytes += body.length;
        if (bytes > MAX_FAMILY) throw new Error(`${m.family} is larger than Milo accepts for one family.`);
        await writeFile(path.join(tmp, p.face.file), body);
        faces.push(p.face);
      }
      // The license travels with the files (OFL and Apache require it).
      const license = (await this.get(`${CDN}/npm/@fontsource/${id}@${m.npmVersion}/LICENSE`, 'text').catch(() => null)) as string | null;
      if (!license || license.length < 200) throw new Error(`${m.family}'s license text could not be downloaded, so the font was not kept.`);
      await writeFile(path.join(tmp, 'LICENSE'), license);
      const meta: LocalFont = {
        id,
        family: m.family,
        source: 'downloaded',
        category: normalizeCategory(m.category),
        variable: m.variable,
        weights: m.weights.slice(0, 12),
        styles: styles.slice(),
        license: m.license,
        licenseFile: 'LICENSE',
        version: m.npmVersion,
        origin: `https://fontsource.org/fonts/${id}`,
        faces,
        bytes,
        addedAt: new Date(this.o.now?.() ?? Date.now()).toISOString(),
      };
      await writeFile(path.join(tmp, 'meta.json'), JSON.stringify(meta, null, 2));
      const target = path.join(this.o.userRoot, id);
      await rm(target, { recursive: true, force: true });
      await rename(tmp, target);
      return meta;
    } catch (e) {
      await rm(tmp, { recursive: true, force: true }).catch(() => {});
      throw e;
    }
  }

  /** The curated pack: each family not yet bundled or downloaded, three at a time. */
  async downloadPack() {
    const have = new Set((await this.library()).local.map((f) => f.id));
    const todo = CURATED_PACK.filter((id) => !have.has(id));
    const added: string[] = [];
    const failed: { id: string; error: string }[] = [];
    const queue = [...todo];
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        for (let id = queue.shift(); id; id = queue.shift()) {
          try {
            await this.download(id);
            added.push(id);
          } catch (e) {
            failed.push({ id, error: (e as Error).message });
          }
        }
      }),
    );
    return { added, skipped: CURATED_PACK.filter((id) => have.has(id)), failed };
  }

  /** Remove a downloaded or imported family (bundled and system fonts are not Milo's to remove). */
  async remove(id: string) {
    if (!FONT_ID.test(id) || BUNDLED_FONTS.some((b) => b.id === id)) throw new Error('Only downloaded or imported fonts can be removed.');
    const target = path.resolve(this.o.userRoot, id);
    if (path.dirname(target) !== path.resolve(this.o.userRoot) || !existsSync(path.join(target, 'meta.json'))) return false;
    await rm(target, { recursive: true, force: true });
    return true;
  }

  // ----------------------------------------------------------- import

  /** Names from a font file's bytes: TTF/OTF/TTC directly, WOFF through its zlib tables; WOFF2 → null. */
  static names(bytes: Uint8Array): FontNames | null {
    const kind = fontKind(bytes);
    if (kind === 'ttf' || kind === 'otf' || kind === 'ttc') return readFontNames(bytes);
    if (kind === 'woff') {
      try {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const tables = view.getUint16(12);
        for (let i = 0; i < tables && i < 64; i++) {
          const r = 44 + i * 20;
          const tag = String.fromCharCode(bytes[r], bytes[r + 1], bytes[r + 2], bytes[r + 3]);
          if (tag !== 'name') continue;
          const offset = view.getUint32(r + 4);
          const compLength = view.getUint32(r + 8);
          const origLength = view.getUint32(r + 12);
          const raw = bytes.subarray(offset, offset + compLength);
          return namesFromTable(compLength < origLength ? new Uint8Array(inflateSync(raw)) : raw);
        }
      } catch {}
    }
    return null;
  }

  /** Copy font files you chose into Milo's font folder, grouped by family. Validated by content, never run. */
  async importFiles(files: string[]) {
    const groups = new Map<string, { file: string; kind: string; names: FontNames | null; bytes: number }[]>();
    for (const file of files.slice(0, 40)) {
      const ext = path.extname(file).toLowerCase();
      if (!['.ttf', '.otf', '.woff', '.woff2'].includes(ext)) throw new Error(`${path.basename(file)} is not a TTF, OTF, WOFF or WOFF2 font.`);
      const info = await stat(file);
      if (!info.isFile() || info.size > MAX_IMPORT) throw new Error(`${path.basename(file)} is not a font file Milo accepts (at most 25 MB).`);
      const bytes = new Uint8Array(await readFile(file));
      const kind = fontKind(bytes);
      if (!kind || kind === 'ttc' || (ext === '.woff2') !== (kind === 'woff2') || (ext === '.woff') !== (kind === 'woff')) throw new Error(`${path.basename(file)} is not a valid ${ext.slice(1).toUpperCase()} font file.`);
      const names = FontLibrary.names(bytes);
      const fallback = path.basename(file, ext).replace(/[-_](Regular|Bold|Italic|Light|Medium|SemiBold|BoldItalic|Thin|Black)$/i, '').replace(/[^\p{L}\p{N} .,&'()+_-]/gu, ' ').trim().slice(0, 80);
      const family = [names?.typographicFamily, names?.family, fallback].find((f) => f && SAFE_FAMILY.test(f)) || '';
      if (!family) throw new Error(`${path.basename(file)} has no usable family name.`);
      if (!groups.has(family)) groups.set(family, []);
      groups.get(family)!.push({ file, kind, names, bytes: bytes.length });
    }
    const out: LocalFont[] = [];
    for (const [family, items] of groups) {
      const id = `imported-${createHash('sha256').update(family.toLowerCase()).digest('hex').slice(0, 12)}`;
      const target = path.join(this.o.userRoot, id);
      const existing = await this.readMeta(target, 'imported');
      await mkdir(target, { recursive: true });
      const faces: LibraryFace[] = [...(existing?.faces || [])];
      let bytes = existing?.bytes || 0;
      for (const it of items) {
        const sub = it.names?.subfamily || path.basename(it.file);
        const style = /italic|oblique/i.test(sub) ? 'italic' : 'normal';
        const weight = String(weightOf(sub));
        const name = `${createHash('sha256').update(path.basename(it.file)).digest('hex').slice(0, 10)}${path.extname(it.file).toLowerCase()}`;
        await copyFile(it.file, path.join(target, name));
        if (!faces.some((f) => f.file === name)) faces.push({ file: name, weight, style });
        bytes += it.bytes;
      }
      const meta: LocalFont = {
        id,
        family,
        source: 'imported',
        category: 'other',
        variable: false,
        weights: [...new Set(faces.map((f) => Number(f.weight)))].sort(),
        styles: [...new Set(faces.map((f) => f.style))],
        license: 'Your own file: check its license yourself',
        licenseFile: null,
        version: items[0].names?.version || null,
        origin: 'Imported by you',
        faces,
        bytes,
        addedAt: new Date(this.o.now?.() ?? Date.now()).toISOString(),
      };
      await writeFile(path.join(target, 'meta.json'), JSON.stringify(meta, null, 2));
      out.push(meta);
    }
    return out;
  }

  // ----------------------------------------------------------- previews and serving

  /** A small preview file (400 normal) for a catalog font, cached; it is not added to your fonts. */
  preview(id: string) {
    if (!FONT_ID.test(id)) return Promise.resolve(null);
    let job = this.previews.get(id);
    if (!job) {
      job = (async () => {
        const file = path.join(this.o.userRoot, '.preview', `${id}.woff2`);
        if (existsSync(file)) return file;
        const m = await this.metadata(id);
        if (!ALLOWED_LICENSES.has(m.license)) return null;
        const weight = m.weights.includes(400) ? 400 : m.weights[0];
        const style = m.styles.includes('normal') ? 'normal' : m.styles[0];
        const url = m.variants?.[String(weight)]?.[style]?.[m.defSubset]?.url?.woff2;
        if (!url) return null;
        const body = (await this.get(url, 'font')) as Uint8Array;
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, body);
        return file;
      })().catch(() => null);
      this.previews.set(id, job);
      void job.then((f) => {
        if (!f) this.previews.delete(id);
      });
    }
    return job;
  }

  /** The absolute path of a served font file, or null. `kind` is the URL prefix. */
  async served(kind: 'user-fonts' | 'bundled-fonts' | 'font-preview', parts: string[]) {
    if (kind === 'font-preview') {
      const id = (parts[0] || '').replace(/\.woff2$/, '');
      return parts.length === 1 ? this.preview(id) : null;
    }
    const [id, file] = parts;
    if (parts.length !== 2 || !FONT_ID.test(id || '') || !FONT_FILE.test(file || '')) return null;
    const root = kind === 'bundled-fonts' ? this.o.bundledRoot : this.o.userRoot;
    const full = path.resolve(root, id, file);
    if (path.dirname(path.dirname(full)) !== path.resolve(root) || !existsSync(full)) return null;
    return full;
  }

  /** What the font files behind an installed family say about themselves (name table), for proof. */
  async inspect(family: string) {
    const list = (await this.o.system?.()) || [];
    const entry = list.find((f) => f.family === family);
    const files: SystemFontFile[] = [];
    const dirs = [path.join(process.env.SystemRoot || 'C:\\Windows', 'Fonts'), path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows', 'Fonts')];
    for (const f of (entry?.files || []).slice(0, 16)) {
      const candidates = path.isAbsolute(f.file) ? [f.file] : dirs.map((d) => path.join(d, f.file));
      const full = candidates.find((c) => existsSync(c));
      if (!full || !/\.(ttf|otf|ttc)$/i.test(full)) {
        files.push({ file: f.file, style: f.style, bytes: null, family: null, subfamily: null, fullName: null, version: null, manufacturer: null, trademark: null });
        continue;
      }
      const info = await stat(full);
      const names = info.size <= 40 * 1024 * 1024 ? readFontNames(new Uint8Array(await readFile(full))) : null;
      files.push({ file: path.basename(full), style: f.style, bytes: info.size, family: names?.family || null, subfamily: names?.subfamily || null, fullName: names?.fullName || null, version: names?.version || null, manufacturer: names?.manufacturer || null, trademark: names?.trademark || null });
    }
    return { family, files };
  }
}
