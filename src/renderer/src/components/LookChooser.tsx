import { Blend, Moon, Plus, Sparkles, Sun } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { resolveTheme, SPREAD_MS, SPREADS, type SpreadName, type ThemeStudio } from '../../../shared/appearance';
import { WAY_NAMES, WAYS } from '../../../shared/ways';
import { smallSpread, spread } from '../look/spread';
import { Milo } from '../mascot/Milo';
import { useMilo } from '../state';
import { variables, type Look } from '../theme';
import { useMoving } from './MovingSettings';
import { PaletteMenu } from './PaletteList';
import { PickMenu } from './PickMenu';
import { Button } from './ui';
import { WayPicture } from './WayPicture';

const BASES = [['dark', 'Dark'], ['light', 'Light'], ['black', 'True Black'], ['system', 'System']] as const;
const OFF = 'off', CHANCE = 'chance';
const systemLight = () => matchMedia('(prefers-color-scheme: light)').matches;
const coloursOf = (look: Look) => [...new Set(look.dots.filter((_, i) => i % 3))];

/** One theme as a small Milo window. */
function Small({ studio, on, look, press }: { studio: ThemeStudio; on: boolean; look: Look; press?: (at: HTMLElement) => void }) {
  return (
    <div className="look-window" style={variables(look) as CSSProperties}>
      {on && <WayPicture wide way={studio.moving.way} moving={studio.moving} look={look} />}
      <div className="look-side"><b><Plus size={12} /></b><i /><i className="is-open" /><i /><i /></div>
      <div className="look-main">
        <Milo size={3} />
        <strong>What shall we make?</strong>
        <div className="look-box"><span>Message Milo</span><b /></div>
      </div>
      <button type="button" className="look-light" aria-label="Try the change of light and dark" tabIndex={press ? 0 : -1} onClick={(e) => press?.(e.currentTarget)}>{look.base === 'light' ? <Sun size={16} /> : <Moon size={16} />}</button>
    </div>
  );
}
/** The theme that is in use, small. */
export function SmallLook() {
  const { studio, look } = useMilo();
  const { on } = useMoving();
  return <div className="look-view" aria-hidden="true"><Small studio={studio} on={on} look={look} /></div>;
}
type Change = { old: Look; style: ReturnType<typeof smallSpread>; key: number };

/** Palette, moving background and the change of light and dark: tried in a small window first, and used with one press. */
export function LookChooser({ own }: { own: () => void }) {
  const { studio, updateStudio } = useMilo();
  const { on: onNow, turn } = useMoving();
  const [picked, setPicked] = useState<Partial<ThemeStudio>>({});
  const [pickedOn, setPickedOn] = useState<boolean | null>(null);
  const [trying, setTrying] = useState<Partial<ThemeStudio> | null>(null);
  const draft = { ...studio, ...picked };
  const shown = { ...draft, ...trying };
  const on = pickedOn ?? onNow;
  // The small window can show the other side of the theme, without changing what is chosen.
  const [other, setOther] = useState(false);
  const light = shown.base === 'light' || (shown.base === 'system' && systemLight());
  const side = (flip: boolean): ThemeStudio => (flip ? { ...shown, base: light ? shown.night : 'light' } : shown);
  const key = JSON.stringify([shown, other]);
  const look = useMemo(() => resolveTheme(side(other), systemLight()), [key]);
  const [change, setChange] = useState<Change | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const playing = useRef(0);
  /** Plays one change to the other side of the theme, or back. */
  const turnTo = (name: SpreadName, to: boolean) => {
    const button = box.current?.querySelector<HTMLElement>('.look-now .look-light');
    if (!button || document.documentElement.dataset.reducedMotion === 'true') return setOther(to), 0;
    const b = box.current!.getBoundingClientRect(), a = button.getBoundingClientRect();
    const ms = SPREAD_MS[shown.change.time];
    const next = ++playing.current;
    setChange({ old: resolveTheme(side(!to), systemLight()), key: next, style: smallSpread({ name, x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top, width: b.width, height: b.height, ms, colours: coloursOf(resolveTheme(side(to), systemLight())) }) });
    setOther(to);
    setTimeout(() => void (playing.current === next && setChange(null)), ms + 60);
    return ms;
  };
  /** There and back again, so that the window shows in the end what is chosen. */
  const play = (name: SpreadName) => {
    const ms = turnTo(name, true);
    const now = playing.current;
    setTimeout(() => void (playing.current === now && turnTo(name, false)), ms + 700);
  };
  useEffect(() => () => void playing.current++, []);
  const pick = (patch: Partial<ThemeStudio>) => {
    setTrying(null);
    setPicked((now) => ({ ...now, ...patch }));
  };
  const same = JSON.stringify(draft) === JSON.stringify(studio) && on === onNow;
  const back = () => {
    setPicked({});
    setPickedOn(null);
    playing.current++;
    setChange(null);
    setOther(false);
  };
  const use = (e: React.MouseEvent<HTMLButtonElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const all = () => {
      updateStudio(picked);
      if (on !== onNow) turn(on, draft.moving);
      back();
    };
    const visible = (['base', 'palette', 'colors'] as const).some((k) => JSON.stringify(draft[k]) !== JSON.stringify(studio[k]));
    if (!visible) return all();
    void spread({ name: draft.change.spread, ms: SPREAD_MS[draft.change.time], x: b.left + b.width / 2, y: b.top + b.height / 2, colours: coloursOf(resolveTheme(draft, systemLight())), change: () => flushSync(all) });
  };
  const way = (id: string) => ({ moving: { ...draft.moving, way: id } });
  const ways = (look: Look) => [
    { items: [{ id: OFF, label: 'Off' }, { id: CHANCE, label: 'Surprise me' }] },
    ...WAYS.map((g) => ({ name: g.group, items: g.ways.map(([name]) => ({ id: name, label: name, icon: <WayPicture way={name} moving={draft.moving} look={look} /> })) })),
  ];
  return (
    <section className="look-chooser" aria-label="Look">
      <div className="look-parts">
        <div className="look-view" ref={box} role="group" aria-label="Preview" style={change?.style.box as CSSProperties}>
          {change && <div className="look-layer" aria-hidden="true" style={change.style.old}><Small studio={shown} on={on} look={change.old} /></div>}
          <div className="look-layer look-now" key={change?.key || 'now'} style={change?.style.now}><Small studio={shown} on={on || Boolean(trying?.moving)} look={look} press={() => turnTo(shown.change.spread, !other)} /></div>
        </div>
        <div className="base-options" role="group" aria-label="Appearance mode" id="appearance-mode">
          {BASES.map(([value, label]) => (
            <button
              key={value} type="button" aria-pressed={draft.base === value} className={draft.base === value ? 'selected' : ''}
              onClick={() => (playing.current++, setChange(null), setOther(false), pick({ base: value, ...((value === 'dark' || value === 'black') && { night: value }) }))}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="look-menus">
          <div id="theme-palette"><PaletteMenu look={draft} change={pick} tryOut={setTrying} own={own} /></div>
          <div id="moving-way">
            <PickMenu
              stays tiles label="Moving background" caption="Moving background" icon={<Sparkles size={18} aria-hidden="true" />} value={on ? draft.moving.way : OFF} groups={ways(look)}
              tryOut={(id) => setTrying(id && id !== OFF && id !== CHANCE ? way(id) : null)}
              choose={(id) => {
                setPickedOn(id !== OFF);
                if (id === OFF) return setTrying(null);
                const others = WAY_NAMES.filter((w) => w !== draft.moving.way);
                pick(way(id === CHANCE ? others[Math.floor(Math.random() * others.length)] : id));
              }}
            />
          </div>
          <div id="light-dark">
            <PickMenu
              stays label="Light and dark change" caption="Light and dark" icon={<Blend size={18} aria-hidden="true" />} value={draft.change.spread}
              groups={[{ items: SPREADS.map(([name, about]) => ({ id: name, label: name, about })) }]}
              tryOut={(id) => id && play(id as SpreadName)}
              choose={(id) => (pick({ change: { ...draft.change, spread: id as SpreadName } }), play(id as SpreadName))}
            />
          </div>
        </div>
        <div className="look-actions">
          <Button variant="primary" disabled={same} onClick={use}>Use this look</Button>
          <Button disabled={same} onClick={back}>Undo</Button>
        </div>
      </div>
    </section>
  );
}
