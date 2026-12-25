/**
 * Typography (v0.10.4, extended in v0.10.5): independent font choices for the interface, Main Chat,
 * Side Chat, code blocks, the Monaco editor and the terminal — from fonts installed on this computer,
 * families bundled with Milo, downloaded open-license fonts and fonts you import. A family that is not
 * available falls back to the category's default stack.
 */
export type FontCategory = 'ui' | 'chat' | 'sideChat' | 'code' | 'editor' | 'terminal';

export type Typography = {
  /** null = the category default. */
  ui: string | null;
  /** Interface text weight (where the family has it). */
  uiWeight: number;
  chat: string | null;
  chatSize: number;
  chatLineHeight: number;
  chatWeight: number;
  /** Side Chat: null = the same as Main Chat. */
  sideChat: string | null;
  sideChatSize: number | null;
  code: string | null;
  codeLineHeight: number;
  /** Programming ligatures in code blocks and the editor (for fonts that have them). */
  codeLigatures: boolean;
  /** The Monaco editor: null = the same as code blocks. */
  editor: string | null;
  terminal: string | null;
  terminalLineHeight: number;
  /** Families you starred, and the ones you chose recently (newest first). */
  favorites: string[];
  recent: string[];
};

export const DEFAULT_TYPOGRAPHY: Typography = {
  ui: null,
  uiWeight: 400,
  chat: null,
  chatSize: 15,
  chatLineHeight: 1.6,
  chatWeight: 400,
  sideChat: null,
  sideChatSize: null,
  code: null,
  codeLineHeight: 1.5,
  codeLigatures: true,
  editor: null,
  terminal: null,
  terminalLineHeight: 1.2,
  favorites: [],
  recent: [],
};

export const TYPOGRAPHY_LIMITS = {
  chatSize: [12, 22],
  chatLineHeight: [1.2, 2],
  codeLineHeight: [1.2, 2],
  terminalLineHeight: [1, 1.6],
  weight: [300, 700],
} as const;
export const FONT_WEIGHTS = [300, 400, 500, 600, 700] as const;

/** Default stacks: what Milo uses when no family is chosen, and the fallback after a chosen one. */
export const DEFAULT_STACK: Record<FontCategory, string> = {
  ui: "'Google Sans Flex', 'Segoe UI Variable', 'Segoe UI', sans-serif",
  chat: "'Google Sans Flex', 'Segoe UI Variable', 'Segoe UI', sans-serif",
  sideChat: "'Google Sans Flex', 'Segoe UI Variable', 'Segoe UI', sans-serif",
  code: "'Google Sans Code', 'Cascadia Code', Consolas, monospace",
  editor: "'Google Sans Code', 'Cascadia Code', Consolas, monospace",
  terminal: "'Google Sans Code', 'Cascadia Mono', 'Cascadia Code', Consolas, monospace",
};

/** Add a family to the front of the recent list (at most 8, no duplicates). */
export function withRecent(recent: string[], family: string | null) {
  if (!family) return recent;
  return [family, ...recent.filter((f) => f !== family)].slice(0, 8);
}

export const COMIC_SANS = 'Comic Sans MS';
/** One-click fonts for the interface and conversations, shown as samples in Settings. null = Milo's default. */
export const QUICK_FONTS: { family: string | null; name: string; style: string }[] = [
  { family: null, name: 'Google Sans', style: 'Default' },
  { family: COMIC_SANS, name: 'Comic Sans', style: 'Casual' },
  { family: 'Nunito', name: 'Nunito', style: 'Rounded' },
  { family: 'Quicksand', name: 'Quicksand', style: 'Light and round' },
  { family: 'Fredoka', name: 'Fredoka', style: 'Playful' },
  { family: 'Poppins', name: 'Poppins', style: 'Geometric' },
  { family: 'Inter', name: 'Inter', style: 'Neutral' },
  { family: 'Atkinson Hyperlegible', name: 'Atkinson', style: 'Easy to read' },
  { family: 'Lora', name: 'Lora', style: 'Like a book' },
  { family: 'Shantell Sans', name: 'Shantell Sans', style: 'Handwritten' },
];

/** Fonts listed first in the picker when installed (Comic Sans MS included on purpose). */
export const RECOMMENDED_FONTS = [
  'Comic Sans MS', 'Segoe UI', 'Segoe UI Variable', 'Arial', 'Calibri', 'Aptos', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman',
  'Consolas', 'Cascadia Code', 'Cascadia Mono', 'Courier New', 'JetBrains Mono', 'Fira Code', 'Comic Mono', 'Inter', 'Comic Relief', 'Nunito',
];
/** Families known to be monospaced (suggested first for code and terminal). */
export const MONOSPACE_HINT = /\b(mono|code|consolas|courier|cascadia|fira|jetbrains|menlo|hack|source code|lucida console|terminal|fixedsys|ubuntu mono|sf mono|iosevka|inconsolata|roboto mono|ibm plex mono)\b/i;

/** A family name that is safe to place inside a quoted CSS font-family value. */
export const SAFE_FAMILY = /^[\p{L}\p{N} .,&'()+_-]{1,80}$/u;

export function cssFamily(category: FontCategory, family: string | null): string {
  if (!family || !SAFE_FAMILY.test(family)) return DEFAULT_STACK[category];
  // Comic Sans MS comes with Windows; Comic Relief (bundled) stands in for it where it is missing.
  return `"${family}", ${family === COMIC_SANS ? '"Comic Relief", ' : ''}${DEFAULT_STACK[category]}`;
}

export const clampNumber = (value: unknown, [min, max]: readonly [number, number], fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** Fill in defaults and clamp, so old or hand-edited preferences never break rendering. */
export function normalizeTypography(t: Partial<Typography> | undefined | null): Typography {
  const v = { ...DEFAULT_TYPOGRAPHY, ...(t || {}) };
  const family = (f: unknown) => (typeof f === 'string' && SAFE_FAMILY.test(f) ? f : null);
  const weight = (w: unknown, fallback: number) => Math.round(clampNumber(w, TYPOGRAPHY_LIMITS.weight, fallback) / 100) * 100;
  const names = (l: unknown) => (Array.isArray(l) ? [...new Set(l.filter((f): f is string => typeof f === 'string' && SAFE_FAMILY.test(f)))].slice(0, 40) : []);
  return {
    ui: family(v.ui),
    uiWeight: weight(v.uiWeight, 400),
    chat: family(v.chat),
    chatSize: Math.round(clampNumber(v.chatSize, TYPOGRAPHY_LIMITS.chatSize, DEFAULT_TYPOGRAPHY.chatSize)),
    chatLineHeight: clampNumber(v.chatLineHeight, TYPOGRAPHY_LIMITS.chatLineHeight, DEFAULT_TYPOGRAPHY.chatLineHeight),
    chatWeight: weight(v.chatWeight, 400),
    sideChat: family(v.sideChat),
    sideChatSize: v.sideChatSize == null ? null : Math.round(clampNumber(v.sideChatSize, TYPOGRAPHY_LIMITS.chatSize, DEFAULT_TYPOGRAPHY.chatSize)),
    code: family(v.code),
    codeLineHeight: clampNumber(v.codeLineHeight, TYPOGRAPHY_LIMITS.codeLineHeight, DEFAULT_TYPOGRAPHY.codeLineHeight),
    codeLigatures: v.codeLigatures !== false,
    editor: family(v.editor),
    terminal: family(v.terminal),
    terminalLineHeight: clampNumber(v.terminalLineHeight, TYPOGRAPHY_LIMITS.terminalLineHeight, DEFAULT_TYPOGRAPHY.terminalLineHeight),
    favorites: names(v.favorites),
    recent: names(v.recent).slice(0, 8),
  };
}

/**
 * Font families from `reg query` output of the Windows font registry keys. Entries look like
 * `Comic Sans MS Bold (TrueType)    REG_SZ    comicbd.ttf` or a collection
 * `Cambria & Cambria Math (TrueType)`. Style words are removed so each family appears once.
 */
export function familiesFromRegistry(output: string) {
  const styles = /\s+(Regular|Bold|Italic|Oblique|Light|Semilight|SemiLight|Semibold|SemiBold|Demibold|Heavy|Medium|Thin|ExtraLight|Extralight|ExtraBold|Extrabold|UltraLight|SemiCondensed|Semicondensed|Book)\b.*$/;
  const families = new Map<string, Set<string>>();
  // The files behind each family (registry value data), so Milo can read the fonts' own names.
  const files = new Map<string, { file: string; style: string }[]>();
  for (const line of output.split(/\r?\n/)) {
    const m = line.match(/^\s{2,}(.+?)\s+\((TrueType|OpenType|All res|VGA res)[^)]*\)\s+REG_(?:EXPAND_)?SZ\s+(.+)$/i) || line.match(/^\s{2,}(.+?)\s+REG_(?:EXPAND_)?SZ\s+(.+\.(?:ttf|otf|ttc))$/i);
    if (!m) continue;
    const file = (m[3] ?? m[2] ?? '').trim();
    for (const raw of m[1].split(/\s*&\s*/)) {
      const name = raw.trim();
      if (!name || /^@/.test(name)) continue;
      const full = name;
      const family = name.replace(styles, '').trim() || name;
      if (!SAFE_FAMILY.test(family)) continue;
      if (!families.has(family)) families.set(family, new Set());
      const style = full.slice(family.length).trim();
      families.get(family)!.add(style || 'Regular');
      const list = files.get(family) || [];
      if (file && /\.(ttf|otf|ttc|fon|fnt)$/i.test(file) && list.length < 16 && !list.some((f) => f.file === file)) list.push({ file, style: style || 'Regular' });
      files.set(family, list);
    }
  }
  return [...families.entries()]
    .map(([family, styles]) => ({ family, styles: [...styles].sort(), monospace: MONOSPACE_HINT.test(family), files: files.get(family) || [] }))
    .sort((a, b) => a.family.localeCompare(b.family));
}

export type InstalledFont = ReturnType<typeof familiesFromRegistry>[number];
export interface FontOperations {
  'fonts.list': { input: undefined; output: { fonts: InstalledFont[]; source: string; error: string } };
}
