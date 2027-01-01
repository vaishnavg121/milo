import { calmOf, calmed, dotsOf, isLook, LOOK_IDS, resolveLook } from './looks';
import { hueOf, tone } from './tones';
import { WAY_NAMES } from './ways';
/** How many colours a theme has beside its greys. */
export type Tones = 'single' | 'dual' | 'triple';
export const PALETTE_IDS = [
  'obsidian', 'moss', 'sky', 'rose', 'amber',
  'fern', 'lagoon', 'dusk', 'berry', 'citrus', 'plum',
  'milo', 'aurora', 'forest', 'oceanic', 'sunset', 'cosmic', 'arctic',
  'custom',
] as const;
export type PaletteId = (typeof PALETTE_IDS)[number];
/** What a theme can be called: one of the presets, the user's own colours, or one of the calm palettes of looks.ts. */
export const THEME_IDS: string[] = [...PALETTE_IDS, ...LOOK_IDS];
/** The moving background behind the start page and the chats. */
export type Moving = {
  on: boolean;
  /** Its name in ways.ts. */
  way: string;
  strength: 'calm' | 'full';
  dots: 'fine' | 'finer';
  speed: 'slow' | 'normal';
};
/** How the new colours come over the window when the button for light and dark is pressed. */
export const SPREADS = [
  ['Fine dots', 'The new theme arrives as tiny dots that grow until they close.'],
  ['Colour dots', 'The dots, with a soft wave of your palette running ahead of them.'],
  ['Random pixels', 'Loose pixels fly ahead, then more and more, until the screen has changed.'],
  ['Colour pixels', 'The random pixels over a soft wave of your palette.'],
  ['Soft light', 'One wide, gradual glow, with no visible edge.'],
  ['Colour wave', 'A broad band of all your palette’s colours sweeps across the screen.'],
  ['Ink', 'The new theme soaks in like ink into paper.'],
] as const;
export type SpreadName = (typeof SPREADS)[number][0];
export const SPREAD_MS = { quick: 1300, slow: 2200, 'very-slow': 3600 } as const;
export type ThemeStudio = {
  version: 5;
  base: 'dark' | 'light' | 'black' | 'system';
  palette: string;
  accentMode: Tones;
  colors: [string, string, string];
  glass: 'off' | 'subtle' | 'frosted';
  /** What the button for light and dark goes back to. */
  night: 'dark' | 'black';
  moving: Moving;
  change: { spread: SpreadName; time: keyof typeof SPREAD_MS };
};
/** As it was saved from 0.11.0-stage-a.36 to a.66. */
export type PlainStudio = Omit<ThemeStudio, 'version' | 'night' | 'moving' | 'change'> & { version: 4 };
/** As it was saved up to 0.11.0-stage-a.35, with a moving background of soft colours (see `studioForLegacy`). */
export type OldStudio = Omit<PlainStudio, 'version'> & {
  version: 1 | 2 | 3;
  background: 'solid' | 'waves' | 'aurora' | 'mesh' | 'radial';
  motion: 'off' | 'subtle' | 'normal';
  gradientIntensity: number;
  animationSpeed: number;
};
export type WorkspaceLayout = {
  explorer: number;
  agent: number;
  terminal: number;
  focus: boolean;
  preview: boolean;
  projectId: string | null;
  explorerHidden?: boolean;
  assistantHidden?: boolean;
  terminalHidden?: boolean;
};
type Preset = { id: Exclude<PaletteId, 'custom'>; name: string; description: string; tones: Tones; colors: [string, string, string] };
const preset = (tones: Tones) => (id: Preset['id'], name: string, description: string, ...colors: string[]): Preset => ({
  id, name, description, tones, colors: [colors[0], colors[1] || colors[0], colors[2] || colors[0]],
});
const one = preset('single');
const two = preset('dual');
const three = preset('triple');
export const palettes: Preset[] = [
  three('milo', 'Milo', 'Green · sage · sky', '#6fbf8b', '#9cc7a4', '#7dbdd0'),
  three('aurora', 'Aurora', 'Lavender · sage · ice', '#b9a6ea', '#a8c4b0', '#90bdd3'),
  three('forest', 'Forest', 'Sage · moss · teal', '#a8c7ad', '#cad1a0', '#8bbdb7'),
  three('oceanic', 'Oceanic', 'Blue · cyan · violet', '#90b7e6', '#8bcdd0', '#acb8e6'),
  three('sunset', 'Sunset', 'Amber · coral · lilac', '#e6b38c', '#dfa29e', '#c7abd3'),
  three('cosmic', 'Cosmic', 'Violet · magenta · blue', '#ba9ee6', '#d2a1ce', '#9eaee1'),
  three('arctic', 'Arctic', 'Ice · slate · mint', '#a4ccd9', '#aab6d0', '#a6c9c0'),
  two('fern', 'Fern', 'Green · coral', '#6fbf8b', '#e8967f'),
  two('lagoon', 'Lagoon', 'Teal · amber', '#5dbdb6', '#e5b45f'),
  two('dusk', 'Dusk', 'Indigo · peach', '#93a1ec', '#e9a784'),
  two('berry', 'Berry', 'Pink · mint', '#e38fb2', '#86c5a4'),
  two('citrus', 'Citrus', 'Lemon · blue', '#d9c556', '#7fabe6'),
  two('plum', 'Plum', 'Purple · honey', '#b78ce2', '#e0b468'),
  one('obsidian', 'Obsidian', 'Grey', '#c4c7d0'),
  one('moss', 'Moss', 'Green', '#94c26e'),
  one('sky', 'Sky', 'Blue', '#7fb5ec'),
  one('rose', 'Rose', 'Pink', '#e59ab1'),
  one('amber', 'Amber', 'Yellow', '#e3b15c'),
];
export const defaultStudio: ThemeStudio = {
  version: 5,
  base: 'dark',
  palette: 'milo',
  accentMode: 'triple',
  colors: [...palettes[0].colors],
  glass: 'off',
  night: 'dark',
  moving: { on: true, way: WAY_NAMES[0], strength: 'full', dots: 'fine', speed: 'normal' },
  change: { spread: 'Colour dots', time: 'slow' },
};
export const defaultLayout: WorkspaceLayout = {
  explorer: 21,
  agent: 28,
  terminal: 29,
  focus: false,
  preview: false,
  projectId: null,
};

/** What was saved by an older Milo, with the newer settings at their defaults. */
export function studioForLegacy(theme: 'obsidian' | 'warm', studio?: ThemeStudio | PlainStudio | OldStudio): ThemeStudio {
  if (studio?.version === 5) return studio;
  const { night, moving, change } = defaultStudio;
  // Brightness, colours and glass stay. Obsidian was grey three times and is one tone now. Who never chose colours
  // before the redesign gets Milo's green.
  if (studio) {
    const { base, palette, accentMode, colors, glass } = studio;
    const never = studio.version === 1 && palette === 'aurora';
    return {
      version: 5, base, glass,
      palette: never ? defaultStudio.palette : palette,
      colors: [...(never ? defaultStudio : { colors }).colors],
      accentMode: studio.version !== 4 && palette === 'obsidian' ? 'single' : accentMode,
      night: base === 'black' ? 'black' : night, moving, change,
    };
  }
  return theme === 'warm' ? { ...defaultStudio, palette: 'sunset', colors: [...palettes.find((p) => p.id === 'sunset')!.colors], accentMode: 'single' } : defaultStudio;
}
/** What only newer versions know. The phone keeps it while the computer's Milo is older than its app. */
export type NewerStudio = Pick<ThemeStudio, 'palette' | 'colors' | 'night' | 'moving' | 'change'>;
/** The theme as Milo up to a.66 understands it: a palette it has never heard of goes along as its three colours. */
export function studioForOlder({ base, palette, accentMode, colors, glass }: ThemeStudio): PlainStudio {
  return { version: 4, base, palette: (PALETTE_IDS as readonly string[]).includes(palette) ? palette : 'custom', accentMode, colors, glass };
}
/** An older computer's theme, with what this phone keeps of the newer settings. */
export function studioWithNewer(studio: ThemeStudio, kept: NewerStudio): ThemeStudio {
  const same = studio.palette === 'custom' && kept.colors.join() === studio.colors.join();
  return { ...studio, palette: same ? kept.palette : studio.palette, night: kept.night, moving: kept.moving, change: kept.change };
}
function channels(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}
function luminance(hex: string) {
  return channels(hex)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
}
export function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function readableAccent(color: string, background: string, ratio = 4.5) {
  if (contrast(color, background) >= ratio) return color;
  const end =
    contrast('#ffffff', background) > contrast('#111111', background) ? '#ffffff' : '#111111';
  const from = channels(color),
    to = channels(end);
  for (let step = 1; step <= 100; step++) {
    const mixed =
      '#' +
      from
        .map((v, i) =>
          Math.round((v + ((to[i] - v) * step) / 100) * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    if (contrast(mixed, background) >= ratio) return mixed;
  }
  return end;
}
function tintSurface(base: string, accent: string, amount: number) {
  const a = channels(base),
    b = channels(accent);
  return (
    '#' +
    a
      .map((v, i) =>
        Math.round((v + (b[i] - v) * amount) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
/** The contrast each kind of text keeps on every background of the theme. */
const RATIOS = { text: 7, secondary: 5.5, muted: 4.8, faint: 4.5, success: 4.5, warning: 4.5, danger: 4.5 };
/** Tones per role: [dark, light]. The first five are surfaces, from the page up to what lies on top of it. */
const ROLES = {
  background: [6, 98],
  sidebar: [10, 95.5],
  surface: [13, 93.5],
  raised: [17, 91.5],
  highest: [22, 89.5],
  code: [4, 100],
  text: [90, 10],
  secondary: [80, 30],
  muted: [70, 40],
  faint: [66, 43],
  line: [30, 80],
} as const;
export function resolveTheme(studio: ThemeStudio, systemLight = false) {
  const base = studio.base === 'system' ? (systemLight ? 'light' : 'dark') : studio.base;
  return isLook(studio.palette) ? resolveLook(studio.palette, base) : resolvePreset(studio, base);
}
/** How strong the dots may be behind the words of a theme, on the page and under a selected row's tint. */
export function calmFor(theme: ReturnType<typeof resolveTheme>) {
  const { text, secondary, ...small } = theme.text;
  return calmOf(theme.background, [text, secondary], [...Object.values(small), theme.accentText, theme.secondaryText], theme.dots);
}
function resolvePreset(studio: ThemeStudio, base: 'dark' | 'light' | 'black') {
  const light = base === 'light';
  const pick = (dark: number, bright: number) => (light ? bright : dark);
  const seeds = [
    studio.colors[0],
    studio.accentMode === 'single' ? studio.colors[0] : studio.colors[1],
    studio.accentMode === 'triple' ? studio.colors[2] : studio.colors[0],
  ].map(hueOf);
  const [seed] = seeds;
  // A grey seed stays grey everywhere.
  const colour = Math.min(1, seed.chroma / 0.06);
  const neutral = (at: number, chroma = 0.01) => tone(seed.hue, chroma * colour, at);
  const role = (name: keyof typeof ROLES, chroma?: number) => {
    let at: number = ROLES[name][light ? 1 : 0];
    if (base === 'black' && at < 25) at = name === 'background' || name === 'code' ? 0 : at - 4;
    return neutral(at, chroma);
  };
  const accents = seeds.map((s) => tone(s.hue, Math.min(s.chroma, 0.105), pick(80, 40)));
  const container = (i: number, amount: number, dark: number, bright: number) =>
    tone(seeds[i].hue, Math.min(seeds[i].chroma, amount), pick(dark, bright));
  const background = role('background');
  const highest = role('highest');
  // Where text is hardest to read: the brightest (or in light themes the darkest) surface, or the page under a
  // selected row's tint.
  const hardest = [highest, tintSurface(background, accents[0], 0.13)].reduce((a, b) => (luminance(a) > luminance(b) === light ? b : a));
  const readable = (color: string, ratio: number) => readableAccent(color, hardest, ratio);
  const status = { success: tone(2.65, 0.1, pick(80, 38)), warning: tone(1.4, 0.1, pick(80, 38)), danger: tone(0.45, 0.12, pick(80, 38)) };
  const tones = { text: role('text', 0.006), secondary: role('secondary'), muted: role('muted'), faint: role('faint'), ...status };
  return {
    base,
    background,
    sidebar: role('sidebar'),
    surface: role('surface'),
    raised: role('raised'),
    highest,
    code: role('code'),
    line: role('line'),
    text: Object.fromEntries((Object.keys(RATIOS) as (keyof typeof RATIOS)[]).map((name) => [name, readable(tones[name], RATIOS[name])])) as Record<keyof typeof RATIOS, string>,
    primary: accents[0],
    secondary: accents[1],
    tertiary: accents[2],
    accentText: readable(accents[0], 4.5),
    secondaryText: readable(accents[1], 4.5),
    onAccent: container(0, 0.09, 20, 100),
    /** Filled surfaces of the three accents, and what is written on them. */
    containers: {
      primary: container(0, 0.09, 30, 90),
      onPrimary: container(0, 0.09, 90, 22),
      secondary: container(1, 0.05, 30, 88),
      onSecondary: container(1, 0.05, 90, 22),
      tertiary: container(2, 0.06, 30, 90),
      onTertiary: container(2, 0.06, 90, 22),
      danger: tone(0.45, 0.12, pick(30, 90)),
      onDanger: tone(0.45, 0.08, pick(90, 25)),
    },
    /** Milo himself: body, shade, belly and spikes. */
    milo: {
      body: tone(seed.hue, Math.min(0.11, 0.02 + seed.chroma), 71),
      shade: tone(seed.hue, Math.min(0.11, 0.02 + seed.chroma), 56),
      belly: tone(seed.hue, Math.min(0.06, 0.01 + seed.chroma), 92),
      // Of two tones he wears both.
      spikes: tone(seeds[studio.accentMode === 'dual' ? 1 : 2].hue, 0.05, pick(78, 62)),
    },
    /** One light for everything: the lit edge of a raised part, its shadow, the step below it, and the floor of a hollow. */
    light: {
      glint: light ? '#ffffff' : tone(seed.hue, Math.min(0.06, 0.01 + seed.chroma), 92),
      shadow: light ? neutral(28, 0.03) : '#000000',
      step: light ? neutral(80, 0.03) : neutral(3),
      hollow: base === 'black' ? neutral(5) : neutral(pick(8, 86), 0.012),
    },
    inverse: neutral(pick(90, 20)),
    onInverse: neutral(pick(20, 95)),
    /** The colours of the moving dots: one, two or three, as calm as those of the palettes. */
    dots: dotsOf(studio.colors.slice(0, { single: 1, dual: 2, triple: 3 }[studio.accentMode]).map((c) => calmed(c, false)), light),
  };
}
