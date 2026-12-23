/**
 * Font library (v0.10.5): fonts installed on this computer, a few open-license families bundled with
 * Milo, families downloaded on demand from Fontsource (open-source, license-tagged builds of Google
 * Fonts and other open fonts, served from jsDelivr), and font files you import. Downloaded and imported
 * fonts live in Milo's own data folder; nothing is installed system-wide.
 */
export type LibrarySource = 'system' | 'bundled' | 'downloaded' | 'imported';
export type LibraryCategory = 'sans-serif' | 'serif' | 'monospace' | 'handwriting' | 'display' | 'other';

/** One file of a local (bundled, downloaded or imported) family, served to the window by Milo. */
export type LibraryFace = { file: string; weight: string; style: 'normal' | 'italic' };

export type LocalFont = {
  /** Stable id: the Fontsource id for bundled/downloaded fonts, `imported-…` for imports. */
  id: string;
  family: string;
  source: Exclude<LibrarySource, 'system'>;
  category: LibraryCategory;
  variable: boolean;
  weights: number[];
  styles: ('normal' | 'italic')[];
  license: string;
  licenseFile: string | null;
  version: string | null;
  /** Where the files came from (https), or "Your file" for imports. */
  origin: string;
  faces: LibraryFace[];
  bytes: number;
  addedAt: string | null;
};

export type CatalogFont = {
  id: string;
  family: string;
  category: LibraryCategory;
  license: string;
  variable: boolean;
  weights: number[];
  styles: string[];
  /** google = Google Fonts, other = other open-source foundries (as Fontsource reports it). */
  type: string;
};

export type SystemFontFile = { file: string; style: string; bytes: number | null; family: string | null; subfamily: string | null; fullName: string | null; version: string | null; manufacturer: string | null; trademark: string | null };

export type FontLibraryState = {
  local: LocalFont[];
  /** Total bytes of downloaded and imported fonts in Milo's data folder. */
  storedBytes: number;
};

export type FontCatalogState = { fonts: CatalogFont[]; fetchedAt: string | null; source: string; error: string };

export interface FontLibraryOperations {
  'fonts.library': { input: undefined; output: FontLibraryState };
  'fonts.catalog': { input: { refresh?: boolean } | undefined; output: FontCatalogState };
  'fonts.download': { input: { id: string }; output: LocalFont };
  'fonts.downloadPack': { input: undefined; output: { added: string[]; skipped: string[]; failed: { id: string; error: string }[] } };
  'fonts.remove': { input: { id: string }; output: boolean };
  'fonts.import': { input: undefined; output: LocalFont[] };
  /** The files behind an installed family, read from the font files themselves (name table). */
  'fonts.inspect': { input: { family: string }; output: { family: string; files: SystemFontFile[] } };
}

/** Families bundled with Milo (latin, open license; copied from the official Fontsource packages at build time).
    Comic Relief has the look and letter widths of Comic Sans MS, which belongs to Microsoft and cannot be shipped. */
export const BUNDLED_FONTS = [
  { id: 'comic-relief', pkg: '@fontsource/comic-relief', family: 'Comic Relief', category: 'handwriting' as const, variable: false },
  { id: 'comic-neue', pkg: '@fontsource/comic-neue', family: 'Comic Neue', category: 'handwriting' as const, variable: false },
  { id: 'comic-mono', pkg: '@fontsource/comic-mono', family: 'Comic Mono', category: 'monospace' as const, variable: false },
  { id: 'inter', pkg: '@fontsource-variable/inter', family: 'Inter', category: 'sans-serif' as const, variable: true },
  { id: 'nunito', pkg: '@fontsource-variable/nunito', family: 'Nunito', category: 'sans-serif' as const, variable: true },
  { id: 'quicksand', pkg: '@fontsource-variable/quicksand', family: 'Quicksand', category: 'sans-serif' as const, variable: true },
  { id: 'fredoka', pkg: '@fontsource-variable/fredoka', family: 'Fredoka', category: 'sans-serif' as const, variable: true },
  { id: 'poppins', pkg: '@fontsource/poppins', family: 'Poppins', category: 'sans-serif' as const, variable: false },
  { id: 'atkinson-hyperlegible', pkg: '@fontsource/atkinson-hyperlegible', family: 'Atkinson Hyperlegible', category: 'sans-serif' as const, variable: false },
  { id: 'source-serif-4', pkg: '@fontsource-variable/source-serif-4', family: 'Source Serif 4', category: 'serif' as const, variable: true },
  { id: 'lora', pkg: '@fontsource-variable/lora', family: 'Lora', category: 'serif' as const, variable: true },
  { id: 'shantell-sans', pkg: '@fontsource-variable/shantell-sans', family: 'Shantell Sans', category: 'handwriting' as const, variable: true },
  { id: 'caveat', pkg: '@fontsource-variable/caveat', family: 'Caveat', category: 'handwriting' as const, variable: true },
  { id: 'jetbrains-mono', pkg: '@fontsource-variable/jetbrains-mono', family: 'JetBrains Mono', category: 'monospace' as const, variable: true },
  { id: 'cascadia-code', pkg: '@fontsource-variable/cascadia-code', family: 'Cascadia Code', category: 'monospace' as const, variable: true },
  { id: 'fira-code', pkg: '@fontsource-variable/fira-code', family: 'Fira Code', category: 'monospace' as const, variable: true },
];

/**
 * The curated pack (Download curated pack): useful families, all in the Fontsource catalog under OFL.
 * Hack is not in that catalog, so it is not offered (import its files from the official release instead).
 */
export const CURATED_PACK = [
  'inter', 'roboto', 'open-sans', 'lato', 'poppins', 'manrope', 'dm-sans', 'nunito', 'quicksand', 'montserrat', 'work-sans', 'outfit',
  'plus-jakarta-sans', 'space-grotesk', 'comic-neue', 'patrick-hand', 'kalam', 'caveat', 'jetbrains-mono', 'fira-code', 'cascadia-code',
  'ibm-plex-mono', 'source-code-pro', 'inconsolata', 'source-serif-4', 'lora', 'merriweather', 'atkinson-hyperlegible',
];
/** Rounded families (a filter of their own; Fontsource has no such category). */
export const ROUNDED = new Set(['nunito', 'quicksand', 'varela-round', 'm-plus-rounded-1c', 'comfortaa', 'fredoka', 'baloo-2', 'rubik', 'nunito-sans', 'sniglet']);
/** Developer fonts: monospace plus families Fontsource lists elsewhere (Cascadia Code is tagged sans-serif there). */
export const DEVELOPER = new Set(['cascadia-code', 'cascadia-mono']);

/** Licenses that allow Milo to download a font for you and keep it in its data folder. */
export const ALLOWED_LICENSES = new Set(['OFL-1.1', 'Apache-2.0', 'UFL-1.0', 'CC0-1.0', 'MIT', 'mit', 'Unlicense']);
export const FONT_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
/** Only these hosts are contacted for fonts. */
export const FONT_HOSTS = new Set(['api.fontsource.org', 'cdn.jsdelivr.net']);
export const FONT_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(woff2|woff|ttf|otf)$/;

export const categoryLabel: Record<LibraryCategory, string> = {
  'sans-serif': 'Sans serif',
  serif: 'Serif',
  monospace: 'Monospace',
  handwriting: 'Handwritten',
  display: 'Display',
  other: 'Other',
};
export const sourceLabel: Record<LibrarySource | 'catalog' | 'missing', string> = {
  system: 'Installed on this computer',
  bundled: 'Bundled with Milo',
  downloaded: 'Downloaded',
  imported: 'Imported',
  catalog: 'Available for download',
  missing: 'Unavailable',
};

export function normalizeCategory(c: string): LibraryCategory {
  return c === 'sans-serif' || c === 'serif' || c === 'monospace' || c === 'handwriting' || c === 'display' ? c : 'other';
}

/** @font-face rules for local families; `base` is the path Milo serves the files from. */
export function fontFaceCss(fonts: LocalFont[]) {
  const rules: string[] = [];
  for (const f of fonts) {
    const root = f.source === 'bundled' ? '/bundled-fonts' : '/user-fonts';
    for (const face of f.faces) {
      if (!FONT_FILE.test(face.file) || !/^[0-9]{3}( [0-9]{3})?$/.test(face.weight)) continue;
      const format = face.file.endsWith('.woff2') ? 'woff2' : face.file.endsWith('.woff') ? 'woff' : face.file.endsWith('.otf') ? 'opentype' : 'truetype';
      rules.push(
        `@font-face{font-family:"${f.family.replace(/["\\]/g, '')}";src:url("${root}/${f.id}/${face.file}") format("${format}");font-weight:${face.weight};font-style:${face.style};font-display:swap;}`,
      );
    }
  }
  return rules.join('\n');
}

/** The CSS family a catalog preview uses (a private name, so it never shadows a real family). */
export const previewFamily = (id: string) => `Milo Preview ${id}`;

// ---------------------------------------------------------------- font-file name tables

export type FontNames = { family: string | null; subfamily: string | null; fullName: string | null; version: string | null; manufacturer: string | null; trademark: string | null; typographicFamily: string | null };

/** The kind of font file, from its first four bytes (never from the extension alone). */
export function fontKind(head: Uint8Array): 'ttf' | 'otf' | 'ttc' | 'woff' | 'woff2' | null {
  if (head.length < 4) return null;
  const tag = String.fromCharCode(head[0], head[1], head[2], head[3]);
  if (head[0] === 0 && head[1] === 1 && head[2] === 0 && head[3] === 0) return 'ttf';
  if (tag === 'true') return 'ttf';
  if (tag === 'OTTO') return 'otf';
  if (tag === 'ttcf') return 'ttc';
  if (tag === 'wOFF') return 'woff';
  if (tag === 'wOF2') return 'woff2';
  return null;
}

/**
 * Read the `name` table of an uncompressed sfnt (TTF/OTF, or the first font of a TTC). Pure: takes
 * bytes, returns names; unreadable data gives nulls, never an exception.
 */
export function readFontNames(bytes: Uint8Array, offset = 0): FontNames {
  const empty: FontNames = { family: null, subfamily: null, fullName: null, version: null, manufacturer: null, trademark: null, typographicFamily: null };
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let base = offset;
    if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'ttcf') base = view.getUint32(12);
    const tables = view.getUint16(base + 4);
    let nameOffset = -1;
    let nameLength = 0;
    for (let i = 0; i < tables && i < 64; i++) {
      const rec = base + 12 + i * 16;
      const tag = String.fromCharCode(bytes[rec], bytes[rec + 1], bytes[rec + 2], bytes[rec + 3]);
      if (tag === 'name') {
        nameOffset = view.getUint32(rec + 8);
        nameLength = view.getUint32(rec + 12);
      }
    }
    if (nameOffset < 0 || nameOffset + nameLength > bytes.length) return empty;
    return namesFromTable(bytes.subarray(nameOffset, nameOffset + nameLength));
  } catch {
    return empty;
  }
}

/** Decode a `name` table: Windows Unicode (3,1 / 3,10) English entries first, then Mac Roman. */
export function namesFromTable(table: Uint8Array): FontNames {
  const view = new DataView(table.buffer, table.byteOffset, table.byteLength);
  const count = view.getUint16(2);
  const strings = view.getUint16(4);
  const found: Record<number, { score: number; value: string }> = {};
  for (let i = 0; i < count && i < 1024; i++) {
    const r = 6 + i * 12;
    if (r + 12 > table.length) break;
    const platform = view.getUint16(r);
    const encoding = view.getUint16(r + 2);
    const language = view.getUint16(r + 4);
    const nameId = view.getUint16(r + 6);
    const length = view.getUint16(r + 8);
    const off = strings + view.getUint16(r + 10);
    if (![1, 2, 4, 5, 7, 8, 16].includes(nameId) || off + length > table.length) continue;
    let value = '';
    let score = 0;
    if (platform === 3 && (encoding === 1 || encoding === 10)) {
      for (let j = 0; j + 1 < length; j += 2) value += String.fromCharCode(view.getUint16(off + j));
      score = language === 0x409 ? 3 : 2;
    } else if (platform === 1 && encoding === 0) {
      for (let j = 0; j < length; j++) value += String.fromCharCode(table[off + j]);
      score = language === 0 ? 1 : 0;
    } else continue;
    value = value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 200);
    if (value && (!found[nameId] || score > found[nameId].score)) found[nameId] = { score, value };
  }
  const get = (n: number) => found[n]?.value || null;
  return { family: get(1), subfamily: get(2), fullName: get(4), version: get(5), trademark: get(7), manufacturer: get(8), typographicFamily: get(16) };
}
