import { registerPlugin } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { INK } from '../../src/renderer/src/mascot/Milo';
import { HEIGHT, pose, STILL, WIDTH } from '../../src/renderer/src/mascot/sprite';
import { base64url } from '../../src/shared/phone';
import { pairing, usePlace } from './bridge';
import { graphColours, useGraphTheme } from './graphTheme';
import { gather, type HomeScreenData, type HomeScreenKind } from './homeScreen';
import { isApp } from './native';

/** Milo's colours as `#rrggbb`, and Milo himself in them, as a PNG. */
export type WidgetLook = Record<'ground' | 'text' | 'quiet' | 'accent' | 'line' | 'low' | 'none', string> & { milo: string; miloAsks: string; /** GitHub's own colours, where the user chose some. */ github?: Record<'ground' | 'text' | 'quiet' | 'accent' | 'low' | 'none', string> };
/** MiloWidgets.java */
export interface WidgetsPlugin {
  /** The kinds that stand on the home screen, and whether Android lets an app offer one. */
  state(): Promise<{ kinds: HomeScreenKind[]; canAdd: boolean }>;
  add(o: { kind: HomeScreenKind }): Promise<void>;
  save(o: { data: HomeScreenData; look: WidgetLook; /** What the update in the background needs to reach the computer. Kept encrypted. */ link: string }): Promise<void>;
  /** The phone was disconnected: nothing of the computer stays. */
  clear(): Promise<void>;
}
const native = registerPlugin<WidgetsPlugin>('MiloWidgets');
const NONE = 'color-mix(in srgb, var(--text) 9%, var(--raised))';
const EVERY_MS = 60_000, LOOK_MS = 1500;

/** Any colour that CSS knows, as six digits. */
function hex(css: string) {
  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')!;
  pen.fillStyle = css;
  pen.fillRect(0, 0, 1, 1);
  return `#${[...pen.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}
function look(): WidgetLook {
  const probe = document.body.appendChild(document.createElement('i'));
  const colour = (value: string) => {
    probe.style.color = value;
    return hex(getComputedStyle(probe).color);
  };
  const own = { g: colour('var(--milo-body)'), d: colour('var(--milo-shade)'), l: colour('var(--milo-belly)'), s: colour('var(--milo-spikes)'), q: colour('var(--milo-shade)') };
  const milo = (move: 'idle' | 'ask') => {
    const size = 8;
    const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH * size, height: HEIGHT * size });
    const pen = canvas.getContext('2d')!;
    const grid = pose(move, STILL);
    for (const y in grid) for (const x in grid[y]) {
      pen.fillStyle = ({ ...INK, ...own } as Record<string, string>)[grid[y][x]];
      pen.fillRect(Number(x) * size, Number(y) * size, size, size);
    }
    return canvas.toDataURL('image/png').split(',')[1];
  };
  const all: WidgetLook = {
    ground: colour('var(--raised)'), text: colour('var(--text)'), quiet: colour('var(--muted)'), accent: colour('var(--accent)'), low: colour('var(--danger)'),
    line: colour('var(--border)'), none: colour(NONE), milo: milo('idle'), miloAsks: milo('ask'),
  };
  const graph = graphColours();
  if (graph) {
    for (const [name, value] of Object.entries(graph)) probe.style.setProperty(name, value);
    Object.assign(all, { github: { ground: colour('var(--raised)'), text: colour('var(--text)'), low: colour('var(--danger)'), quiet: colour('var(--muted)'), accent: colour('var(--accent)'), none: colour(NONE) } });
  }
  probe.remove();
  return all;
}

export const forgetWidgets = () => void (isApp && native.clear().catch(() => {}));
async function fill(kinds: HomeScreenKind[]) {
  const known = pairing();
  if (!known) return;
  const data = await gather(kinds, known.ask);
  await native.save({ data, look: look(), link: JSON.stringify({ secret: base64url(known.keys.secret), host: known.host }) });
}
/** Filled first: the user goes to the home screen at once, and it stands there with what it has to say. */
export async function addWidget(kind: HomeScreenKind) {
  await Promise.race([fill([kind]).catch(() => {}), new Promise((done) => setTimeout(done, 2500))]);
  await native.add({ kind });
}
/** What stood on the home screen when the user last came from there. */
let settled: HomeScreenKind[] | null = null;
/** Null in a browser. `waiting`: added since then. */
export function usePlaced() {
  const [state, setState] = useState<(Awaited<ReturnType<WidgetsPlugin['state']>> & { waiting: HomeScreenKind[] }) | null>(null);
  useEffect(() => {
    if (!isApp) return;
    const read = () => void (document.visibilityState === 'visible' && native.state().then((now) => {
      settled ??= now.kinds;
      const next = { ...now, waiting: now.kinds.filter((k) => !settled!.includes(k)) };
      setState((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    }, () => {}));
    // Milo was away, so the home screen was there.
    const back = () => {
      settled = null;
      read();
    };
    read();
    document.addEventListener('visibilitychange', back);
    // Android's own question lies over Milo, which stays visible under it.
    const t = setInterval(read, LOOK_MS);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', back);
    };
  }, []);
  return state;
}
/** While Milo is open, what the home screen shows stays fresh from here. Otherwise Android starts widgetPage.ts now and then. */
export function useHomeScreen() {
  const ready = usePlace().link.at === 'ready';
  const placed = usePlaced()?.kinds.join() || '';
  const theme = JSON.stringify(useGraphTheme());
  useEffect(() => {
    if (!ready || !placed) return;
    const send = async () => {
      if (document.visibilityState === 'visible') await fill(placed.split(',') as HomeScreenKind[]);
    };
    const read = () => void send().catch(() => {});
    read();
    const t = setInterval(read, EVERY_MS);
    return () => clearInterval(t);
  }, [ready, placed, theme]);
}
