export type PaletteId =
  | 'aurora'
  | 'forest'
  | 'oceanic'
  | 'sunset'
  | 'cosmic'
  | 'arctic'
  | 'obsidian'
  | 'custom';
export type ThemeStudio = {
  version: 1;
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
  version: 1,
  base: 'dark',
  palette: 'aurora',
  accentMode: 'triple',
  colors: [...palettes[0].colors],
  background: 'aurora',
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
  if (studio) return studio;
  return theme === 'warm'
    ? {
        ...defaultStudio,
        palette: 'sunset',
        colors: [...palettes[3].colors],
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
const TONES = {
  light: { text: '#252837', secondary: '#42495d', muted: '#596175', faint: '#636a7d', success: '#1f7a45', warning: '#8a5a00', danger: '#a62d43' },
  dark: { text: '#eeeff5', secondary: '#c0c3d0', muted: '#a6aabd', faint: '#969bb0', success: '#7fcf9a', warning: '#e3bd6f', danger: '#efa7ac' },
};
/** The contrast each kind of text keeps on every background of the theme. */
const RATIOS = { text: 7, secondary: 5.5, muted: 4.8, faint: 4.5, success: 4.5, warning: 4.5, danger: 4.5 };
export function resolveTheme(studio: ThemeStudio, systemLight = false) {
  const base = studio.base === 'system' ? (systemLight ? 'light' : 'dark') : studio.base;
  const surface = tintSurface(
    base === 'light' ? '#ffffff' : base === 'black' ? '#111116' : '#20212b',
    studio.colors[0],
    studio.palette === 'obsidian' ? 0 : 0.035,
  );
  const [primary, secondary, tertiary] = studio.colors;
  const background =
    base === 'black'
      ? '#000000'
      : tintSurface(
          base === 'light' ? '#f2f3f8' : '#17181e',
          primary,
          studio.palette === 'obsidian' ? 0 : 0.035,
        );
  const raised = tintSurface(
    base === 'light' ? '#e6e8f1' : base === 'black' ? '#1b1c24' : '#292b36',
    primary,
    studio.palette === 'obsidian' ? 0 : 0.05,
  );
  const accents = [primary, studio.accentMode === 'single' ? primary : secondary, studio.accentMode === 'triple' ? tertiary : primary];
  const light = base === 'light';
  const ambient = studio.background === 'solid' ? 0 : gradientOpacity(studio.gradientIntensity, light);
  // Where text is hardest to read: the brightest (or in light themes the darkest) spot of the moving
  // background, also under a selected row's tint.
  const hardest = [raised, ...accents.map((accent) => tintSurface(background, accent, ambient))]
    .map((color) => tintSurface(color, primary, 0.13))
    .reduce((a, b) => (luminance(a) > luminance(b) === light ? b : a));
  const readable = (color: string, ratio: number) => readableAccent(color, hardest, ratio);
  const tones = TONES[light ? 'light' : 'dark'];
  return {
    base,
    surface,
    background,
    text: Object.fromEntries((Object.keys(RATIOS) as (keyof typeof RATIOS)[]).map((tone) => [tone, readable(tones[tone], RATIOS[tone])])) as Record<keyof typeof RATIOS, string>,
    gradientOpacity: ambient,
    sidebar: tintSurface(
      base === 'light' ? '#ebedf5' : base === 'black' ? '#08090c' : '#1b1c23',
      primary,
      studio.palette === 'obsidian' ? 0 : 0.1,
    ),
    raised,
    code: base === 'light' ? '#f0f2f8' : base === 'black' ? '#050609' : '#13151b',
    primary,
    secondary: accents[1],
    tertiary: accents[2],
    accentText: readable(primary, 4.5),
    secondaryText: readable(accents[1], 4.5),
    onAccent: contrast('#111111', primary) >= contrast('#ffffff', primary) ? '#111111' : '#ffffff',
  };
}
