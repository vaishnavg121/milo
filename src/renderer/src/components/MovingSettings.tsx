import { Shuffle, SunMoon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SPREAD_MS, SPREADS, type Moving, type ThemeStudio } from '../../../shared/appearance';
import { WAY_NAMES, WAYS } from '../../../shared/ways';
import { onPhone } from '../device';
import { dotsOn } from '../look/dots';
import { useMilo } from '../state';
import { DayNight } from './DayNight';
import { DOTS, SPEED, STRONG } from './MovingBackground';
import { setPhoneMoving, usePhoneMoving } from './phoneMoving';
import { SettingsGroup, SettingsRow } from './SettingsControls';
import { Button } from './ui';

const WIDE = 168, HIGH = 92;
/** Small pictures of the ways that are in view, all drawn by one canvas and copied. They move while the page is in front. */
function usePreviews(moving: Moving) {
  const { look } = useMilo();
  const list = useRef<HTMLDivElement>(null);
  const now = useRef({ moving, look });
  now.current = { moving, look };
  useEffect(() => {
    const source = document.createElement('canvas');
    const paint = dotsOn(source, true);
    if (!paint) return;
    const seen = new Set<HTMLCanvasElement>();
    const old = new Set<HTMLCanvasElement>();
    let timer: ReturnType<typeof setTimeout>;
    let t = 40, still = false;
    const draw = (one: HTMLCanvasElement) => {
      const { moving: m, look: l } = now.current;
      const r = Math.min(devicePixelRatio, 2);
      paint({ width: WIDE, height: HIGH, r, left: 0, way: one.dataset.way!, pitch: Math.max(DOTS[m.dots].pitch, 3.6 / r) * 0.8, grain: DOTS[m.dots].grain, strong: STRONG[m.strength], calm: 1, zones: [], dots: l.dots, ground: l.background, t });
      if (one.width !== source.width) (one.width = source.width), (one.height = source.height);
      const pen = one.getContext('2d')!;
      pen.clearRect(0, 0, one.width, one.height);
      pen.drawImage(source, 0, 0);
    };
    const step = () => {
      still = !document.hasFocus() || document.hidden || document.documentElement.dataset.reducedMotion === 'true';
      // One new way in a step, because each has to be prepared first.
      const fresh = [...seen].find((c) => !old.has(c));
      if (fresh) (draw(fresh), old.add(fresh));
      if (!still) {
        t += 0.1 * SPEED[now.current.moving.speed];
        for (const c of seen) if (old.has(c)) draw(c);
      }
      timer = setTimeout(step, fresh ? 30 : still ? 500 : 100);
    };
    const watch = new IntersectionObserver((entries) => {
      for (const e of entries) (e.isIntersecting ? seen.add(e.target as HTMLCanvasElement) : seen.delete(e.target as HTMLCanvasElement));
    });
    for (const c of list.current!.querySelectorAll('canvas')) watch.observe(c);
    step();
    return () => {
      clearTimeout(timer);
      watch.disconnect();
      source.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [look, moving.dots, moving.strength]);
  return list;
}

function Choice<T extends string>({ label, value, options, change }: { label: string; value: T; options: readonly (readonly [T, string])[]; change: (value: T) => void }) {
  return (
    <div className="base-options" role="group" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} className={value === id ? 'selected' : ''} onClick={() => change(id)}>{name}</button>
      ))}
    </div>
  );
}

function Ways({ moving, set }: { moving: Moving; set: (patch: Partial<Moving>) => void }) {
  const [group, setGroup] = useState(() => WAYS.find((g) => g.ways.some(([name]) => name === moving.way)) || WAYS[0]);
  const list = usePreviews(moving);
  return (
    <>
      <div className="way-head">
        <Choice label="Kind of animation" value={group.group} options={WAYS.map((g) => [g.group, g.group] as const)} change={(name) => setGroup(WAYS.find((g) => g.group === name)!)} />
        <Button
          variant="ghost" title="Another one by chance"
          onClick={() => {
            const others = WAY_NAMES.filter((w) => w !== moving.way);
            const way = others[Math.floor(Math.random() * others.length)];
            setGroup(WAYS.find((g) => g.ways.some(([name]) => name === way))!);
            set({ way });
          }}
        >
          <Shuffle size={15} aria-hidden="true" /> Surprise me
        </Button>
      </div>
      <div ref={list} className="way-list" role="group" aria-label="Animation">
        {WAYS.map((g) => g.ways.map(([name, about]) => (
          <button key={name} type="button" hidden={g !== group} className="way-tile" aria-pressed={moving.way === name} title={about} onClick={() => set({ way: name })}>
            <canvas data-way={name} aria-hidden="true" />
            <span>{name}</span>
          </button>
        )))}
      </div>
    </>
  );
}

export function MovingSettings() {
  const { studio, updateStudio } = useMilo();
  const { moving, change } = studio;
  const phone = usePhoneMoving();
  const on = onPhone ? phone : moving.on;
  const set = (patch: Partial<Moving>) => updateStudio({ moving: { ...moving, ...patch } });
  const setChange = (patch: Partial<ThemeStudio['change']>) => updateStudio({ change: { ...change, ...patch } });
  return (
    <>
      <SettingsGroup icon={<Shuffle size={20} />} title="Moving background" id="moving-background" description="Fine dots that move slowly behind the start page and your chats." status={on ? `On · ${moving.way}` : 'Off'}>
        <SettingsRow title="Moving background" description={onPhone ? 'On this phone, behind the start page. It holds still when the battery runs low.' : 'It holds still while you type or scroll, when another window is in front, and when the battery runs low.'}>
          <input type="checkbox" role="switch" aria-label="Moving background" checked={on} onChange={(e) => (onPhone ? setPhoneMoving(e.target.checked) : set({ on: e.target.checked }))} />
        </SettingsRow>
        {on && (
          <>
            <Ways moving={moving} set={set} />
            <SettingsRow title="Strength" description="Behind words the dots are always quieter."><Choice label="Strength" value={moving.strength} options={[['calm', 'Calm'], ['full', 'Full']]} change={(strength) => set({ strength })} /></SettingsRow>
            <SettingsRow title="Dots"><Choice label="Dots" value={moving.dots} options={[['fine', 'Fine'], ['finer', 'Finer']]} change={(dots) => set({ dots })} /></SettingsRow>
            <SettingsRow title="Speed"><Choice label="Speed" value={moving.speed} options={[['slow', 'Slow'], ['normal', 'Normal']]} change={(speed) => set({ speed })} /></SettingsRow>
          </>
        )}
      </SettingsGroup>
      <SettingsGroup icon={<SunMoon size={20} />} title="Light and dark" id="light-dark" description="How the theme changes when you press the sun and moon at the top right." status={change.spread}>
        <SettingsRow title="Try it" description="It changes the theme, and another press changes it back."><DayNight /></SettingsRow>
        <div className="spread-list" role="group" aria-label="How it spreads">
          {SPREADS.map(([name, about]) => (
            <button key={name} type="button" aria-pressed={change.spread === name} onClick={() => setChange({ spread: name })}>
              <strong>{name}</strong>
              <small>{about}</small>
            </button>
          ))}
        </div>
        <SettingsRow title="How long it takes">
          <Choice label="How long it takes" value={change.time} options={(Object.keys(SPREAD_MS) as (keyof typeof SPREAD_MS)[]).map((id) => [id, `${{ quick: 'Quick', slow: 'Slow', 'very-slow': 'Very slow' }[id]}`] as const)} change={(time) => setChange({ time })} />
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
