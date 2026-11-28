/**
 * Typography (v0.10.4): independent font choices for the interface, conversations, code and the
 * terminal, chosen from fonts actually installed on this Windows computer. Milo ships no font files;
 * an unavailable family falls back to the category's default stack.
 */
export type FontCategory = 'ui' | 'chat' | 'code' | 'terminal';

export type Typography = {
  /** null = the category default. */
  ui: string | null;
  chat: string | null;
  chatSize: number;
  chatLineHeight: number;
  code: string | null;
  codeLineHeight: number;
  terminal: string | null;
  terminalLineHeight: number;
};

export const DEFAULT_TYPOGRAPHY: Typography = {
  ui: null,
  chat: null,
  chatSize: 15,
  chatLineHeight: 1.6,
  code: null,
  codeLineHeight: 1.5,
  terminal: null,
  terminalLineHeight: 1.2,
};

export const TYPOGRAPHY_LIMITS = {
  chatSize: [12, 22],
  chatLineHeight: [1.2, 2],
  codeLineHeight: [1.2, 2],
  terminalLineHeight: [1, 1.6],
} as const;

/** Default stacks: what Milo uses when no family is chosen, and the fallback after a chosen one. */
export const DEFAULT_STACK: Record<FontCategory, string> = {
  ui: "'Segoe UI Variable', 'Segoe UI', sans-serif",
  chat: "'Segoe UI Variable', 'Segoe UI', sans-serif",
  code: "'Cascadia Code', Consolas, monospace",
  terminal: "'Cascadia Mono', 'Cascadia Code', Consolas, monospace",
};

/** Fonts listed first in the picker when installed (Comic Sans MS included on purpose). */
export const RECOMMENDED_FONTS = [
  'Comic Sans MS', 'Segoe UI', 'Segoe UI Variable', 'Arial', 'Calibri', 'Aptos', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman',
  'Consolas', 'Cascadia Code', 'Cascadia Mono', 'Courier New', 'JetBrains Mono', 'Fira Code', 'Inter',
];
/** Families known to be monospaced (suggested first for code and terminal). */
export const MONOSPACE_HINT = /\b(mono|code|consolas|courier|cascadia|fira|jetbrains|menlo|hack|source code|lucida console|terminal|fixedsys|ubuntu mono|sf mono|iosevka|inconsolata|roboto mono|ibm plex mono)\b/i;

/** A family name that is safe to place inside a quoted CSS font-family value. */
export const SAFE_FAMILY = /^[\p{L}\p{N} .,&'()+_-]{1,80}$/u;

export function cssFamily(category: FontCategory, family: string | null): string {
  if (!family || !SAFE_FAMILY.test(family)) return DEFAULT_STACK[category];
  return `"${family}", ${DEFAULT_STACK[category]}`;
}

export const clampNumber = (value: unknown, [min, max]: readonly [number, number], fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** Fill in defaults and clamp, so old or hand-edited preferences never break rendering. */
export function normalizeTypography(t: Partial<Typography> | undefined | null): Typography {
  const v = { ...DEFAULT_TYPOGRAPHY, ...(t || {}) };
  const family = (f: unknown) => (typeof f === 'string' && SAFE_FAMILY.test(f) ? f : null);
  return {
    ui: family(v.ui),
    chat: family(v.chat),
    chatSize: Math.round(clampNumber(v.chatSize, TYPOGRAPHY_LIMITS.chatSize, DEFAULT_TYPOGRAPHY.chatSize)),
    chatLineHeight: clampNumber(v.chatLineHeight, TYPOGRAPHY_LIMITS.chatLineHeight, DEFAULT_TYPOGRAPHY.chatLineHeight),
    code: family(v.code),
    codeLineHeight: clampNumber(v.codeLineHeight, TYPOGRAPHY_LIMITS.codeLineHeight, DEFAULT_TYPOGRAPHY.codeLineHeight),
    terminal: family(v.terminal),
    terminalLineHeight: clampNumber(v.terminalLineHeight, TYPOGRAPHY_LIMITS.terminalLineHeight, DEFAULT_TYPOGRAPHY.terminalLineHeight),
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
  for (const line of output.split(/\r?\n/)) {
    const m = line.match(/^\s{2,}(.+?)\s+\((TrueType|OpenType|All res|VGA res)[^)]*\)\s+REG_(?:EXPAND_)?SZ\s+(.+)$/i) || line.match(/^\s{2,}(.+?)\s+REG_(?:EXPAND_)?SZ\s+(.+\.(?:ttf|otf|ttc))$/i);
    if (!m) continue;
    for (const raw of m[1].split(/\s*&\s*/)) {
      const name = raw.trim();
      if (!name || /^@/.test(name)) continue;
      const full = name;
      const family = name.replace(styles, '').trim() || name;
      if (!SAFE_FAMILY.test(family)) continue;
      if (!families.has(family)) families.set(family, new Set());
      const style = full.slice(family.length).trim();
      families.get(family)!.add(style || 'Regular');
    }
  }
  return [...families.entries()]
    .map(([family, styles]) => ({ family, styles: [...styles].sort(), monospace: MONOSPACE_HINT.test(family) }))
    .sort((a, b) => a.family.localeCompare(b.family));
}

export type InstalledFont = ReturnType<typeof familiesFromRegistry>[number];
export interface FontOperations {
  'fonts.list': { input: undefined; output: { fonts: InstalledFont[]; source: string; error: string } };
}
