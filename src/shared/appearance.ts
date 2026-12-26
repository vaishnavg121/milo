import { hueOf, tone } from './tones';
export type PaletteId =
  | 'milo'
  | 'aurora'
  | 'forest'
  | 'oceanic'
  | 'sunset'
  | 'cosmic'
  | 'arctic'
  | 'obsidian'
  | 'custom';
export type ThemeStudio = {
  /** Below 3: chosen before Milo's background became one flat colour (see `studioForLegacy`). */
  version: 1 | 2 | 3;
  base: 'dark' | 'light' | 'black' | 'system';
  palette: PaletteId;
  accentMode: 'single' | 'dual' | 'triple';
  colors: [string, string, string];
  background: 'solid' | 'waves' | 'aurora' | 'mesh' | 'radial';
  glass: 'off' | 'subtle' | 'frosted';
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
export const palettes: {
  id: Exclude<PaletteId, 'custom'>;
  name: string;
  description: string;
  colors: [string, string, string];
}[] = [
  {
    id: 'milo',
    name: 'Milo',
    description: 'Dinosaur green',
    colors: ['#6fbf8b', '#9cc7a4', '#7dbdd0'],
  },
  {
    id: 'aurora',
    name: 'Aurora',
    description: 'Lavender · sage · graphite',
    colors: ['#b9a6ea', '#a8c4b0', '#90bdd3'],
  },
  {
    id: 'forest',
    name: 'Forest',
    description: 'Sage · moss · graphite',
    colors: ['#a8c7ad', '#cad1a0', '#8bbdb7'],
  },
  {
    id: 'oceanic',
    name: 'Oceanic',
    description: 'Blue · cyan',
    colors: ['#90b7e6', '#8bcdd0', '#acb8e6'],
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Amber · coral',
    colors: ['#e6b38c', '#dfa29e', '#c7abd3'],
  },
  {
    id: 'cosmic',
    name: 'Cosmic',
    description: 'Violet · magenta',
    colors: ['#ba9ee6', '#d2a1ce', '#9eaee1'],
  },
  {
    id: 'arctic',
    name: 'Arctic',
    description: 'Ice blue · slate',
    colors: ['#a4ccd9', '#aab6d0', '#a6c9c0'],
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    description: 'Quiet monochrome',
    colors: ['#c4c7d0', '#aeb4bf', '#d6d8df'],
  },
];
export const defaultStudio: ThemeStudio = {
  version: 3,
  base: 'dark',
  palette: 'milo',
  accentMode: 'triple',
  colors: [...palettes[0].colors],
  background: 'solid',
  glass: 'off',
  motion: 'normal',
  gradientIntensity: 26,
  animationSpeed: 30,
};
// Keep the persisted slider compatible while giving each setting a useful movement period.
export function ambientDuration(speed: number): number {
  const value = Math.min(100, Math.max(10, speed));
  return Math.round((value <= 35 ? 18 - (value - 10) * 10 / 25 : 8 - (value - 35) * 4.5 / 65) * 100) / 100;
}
/**
 * The background's easing, drawn at about 12 frames a second instead of the screen's full rate. Its layers are
 * large, soft and slow, so it looks the same, but everything over them (blurred panels included) is redrawn far
 * less often: at full rate this alone kept most of a processor core busy. The number of steps is a multiple of
 * three so that the three layers, a third of a cycle apart, move in the same frame.
 */
export function ambientEase(seconds: number, framesPerSecond = 12): string {
  const steps = Math.max(3, Math.round((seconds / 2) * framesPerSecond / 3) * 3);
  const round = (n: number) => Math.round(n * 10000) / 10000;
  return `linear(${Array.from({ length: steps }, (_, i) => {
    const value = (1 - Math.cos((Math.PI * i) / steps)) / 2;
    return `${round(value)} ${round((i * 100) / steps)}% ${round(((i + 1) * 100) / steps)}%`;
  }).join(', ')})`;
}
export const defaultLayout: WorkspaceLayout = {
  explorer: 21,
  agent: 28,
  terminal: 29,
  focus: false,
  preview: false,
  projectId: null,
};

export function studioForLegacy(theme: 'obsidian' | 'warm', studio?: ThemeStudio): ThemeStudio {
  if (studio?.version === 3) return studio;
  // Colours and brightness stay, the background becomes one flat colour once; a soft one can be chosen again in
  // Settings. Who never chose colours before the redesign gets Milo's green.
  if (studio)
    return {
      ...studio,
      version: 3,
      background: 'solid',
      ...(studio.version === 1 && studio.palette === 'aurora' ? { palette: defaultStudio.palette, colors: [...defaultStudio.colors] } : {}),
    };
  return theme === 'warm'
    ? {
        ...defaultStudio,
        palette: 'sunset',
        colors: [...palettes.find((p) => p.id === 'sunset')!.colors],
        accentMode: 'single',
        background: 'solid',
        motion: 'off',
        gradientIntensity: 0,
        animationSpeed: 35,
      }
    : defaultStudio;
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
/** How strongly the moving background shows. It lies behind everything that has no surface of its own. */
export function gradientOpacity(intensity: number, light: boolean) {
  return Math.sqrt(intensity / 100) * (light ? 0.26 : 0.44);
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
  const ambient = studio.background === 'solid' ? 0 : gradientOpacity(studio.gradientIntensity, light);
  // Where text is hardest to read: the brightest (or in light themes the darkest) surface, or the moving
  // background's strongest spot, also under a selected row's tint.
  const hardest = [highest, ...accents.map((accent) => tintSurface(background, accent, ambient))]
    .map((color, i) => (i ? tintSurface(color, accents[0], 0.13) : color))
    .reduce((a, b) => (luminance(a) > luminance(b) === light ? b : a));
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
    gradientOpacity: ambient,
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
      secondary: container(0, 0.03, 30, 88),
      onSecondary: container(0, 0.03, 90, 22),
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
      spikes: tone(seeds[2].hue, 0.05, pick(78, 62)),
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
  };
}
