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
import { PaletteMenus } from './PaletteList';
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
        <Milo key={Object.values(look.milo).join()} size={3} />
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
type Side = { studio: ThemeStudio; on: boolean };
type Change = { old: Side; style: ReturnType<typeof smallSpread> };
/** The other side of a theme: light for a dark one, and back. */
const flipped = (s: ThemeStudio): ThemeStudio => ({ ...s, base: s.base === 'light' || (s.base === 'system' && systemLight()) ? s.night : 'light' });
const lookOf = (s: ThemeStudio) => resolveTheme(s, systemLight());
const alike = (a: Side, b: Side) => JSON.stringify([lookOf(a.studio), a.on && a.studio.moving]) === JSON.stringify([lookOf(b.studio), b.on && b.studio.moving]);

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
  const seen = other ? flipped(shown) : shown;
  const look = useMemo(() => lookOf(seen), [JSON.stringify(seen)]);
  const [change, setChange] = useState<Change | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const playing = useRef(0);
  /** Plays the way from one look to another, as it goes over the whole window when it is used. How long it takes. */
  const show = (old: Side, next: Side, set: () => void, name = next.studio.change.spread) => {
    const now = ++playing.current;
    const button = box.current?.querySelector<HTMLElement>('.look-now .look-light');
    if (!button || alike(old, next) || document.documentElement.dataset.reducedMotion === 'true') return setChange(null), set(), 0;
    const b = box.current!.getBoundingClientRect(), a = button.getBoundingClientRect();
    const ms = SPREAD_MS[next.studio.change.time];
    setChange({ old, style: smallSpread({ name, x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top, width: b.width, height: b.height, ms, colours: coloursOf(lookOf(next.studio)), turn: now }) });
    set();
    setTimeout(() => void (playing.current === now && setChange(null)), ms + 60);
    return ms;
  };
  const turnTo = (name: SpreadName, to: boolean) => {
    const sides = [{ studio: shown, on }, { studio: flipped(shown), on }];
    return show(sides[Number(!to)], sides[Number(to)], () => setOther(to), name);
  };
  /** There and back again, so that the window shows in the end what is chosen. */
  const play = (name: SpreadName) => {
    const ms = turnTo(name, true);
    const now = playing.current;
    setTimeout(() => void (playing.current === now && turnTo(name, false)), ms + 700);
  };
  useEffect(() => () => void playing.current++, []);
  /** What is seen now. Where that is the next look already, because the window shows its other side: what was chosen. */
  const before = (next: Side): Side => {
    const now = { studio: other ? flipped(draft) : draft, on };
    return alike(now, next) ? { studio: draft, on } : now;
  };
  /** Chooses, and plays the way from what was chosen before. */
  const pick = (patch: Partial<ThemeStudio>, moves = on) =>
    void show(before({ studio: { ...draft, ...patch }, on: moves }), { studio: { ...draft, ...patch }, on: moves }, () => {
      setTrying(null);
      setPicked((now) => ({ ...now, ...patch }));
      setPickedOn(moves === onNow ? null : moves);
      setOther(false);
    });
  const same = JSON.stringify(draft) === JSON.stringify(studio) && on === onNow;
  const back = () => {
    setPicked({});
    setPickedOn(null);
    playing.current++;
    setChange(null);
    setOther(false);
  };
  const undo = () => void show(before({ studio, on: onNow }), { studio, on: onNow }, () => {
    setPicked({});
    setPickedOn(null);
    setOther(false);
  });
  const use = (e: React.MouseEvent<HTMLButtonElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const all = () => {
      updateStudio(picked);
      if (on !== onNow) turn(on, draft.moving);
      back();
    };
    const visible = (['base', 'palette', 'colors'] as const).some((k) => JSON.stringify(draft[k]) !== JSON.stringify(studio[k]));
    if (!visible) return all();
    void spread({ name: draft.change.spread, ms: SPREAD_MS[draft.change.time], x: b.left + b.width / 2, y: b.top + b.height / 2, colours: coloursOf(lookOf(draft)), change: () => flushSync(all) });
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
          {change && <div className="look-layer" aria-hidden="true" style={change.style.old}><Small studio={change.old.studio} on={change.old.on} look={lookOf(change.old.studio)} /></div>}
          <div className="look-layer look-now" style={change?.style.now}><Small studio={shown} on={on || Boolean(trying?.moving)} look={look} press={() => turnTo(shown.change.spread, !other)} /></div>
        </div>
        <div className="base-options" role="group" aria-label="Appearance mode" id="appearance-mode">
          {BASES.map(([value, label]) => (
            <button
              key={value} type="button" aria-pressed={draft.base === value} className={draft.base === value ? 'selected' : ''}
              onClick={() => pick({ base: value, ...((value === 'dark' || value === 'black') && { night: value }) })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="look-menus">
          <PaletteMenus look={draft} change={pick} tryOut={setTrying} own={own} />
          <div id="moving-way">
            <PickMenu
              stays tiles label="Moving background" caption="Moving background" icon={<Sparkles size={18} aria-hidden="true" />} value={on ? draft.moving.way : OFF} groups={ways(look)}
              tryOut={(id) => setTrying(id && id !== OFF && id !== CHANCE ? way(id) : null)}
              choose={(id) => {
                if (id === OFF) return pick({}, false);
                const others = WAY_NAMES.filter((w) => w !== draft.moving.way);
                pick(way(id === CHANCE ? others[Math.floor(Math.random() * others.length)] : id), true);
              }}
            />
          </div>
          <div id="light-dark">
            <PickMenu
              stays label="Light and dark change" caption="Light and dark" icon={<Blend size={18} aria-hidden="true" />} value={draft.change.spread}
              groups={[{ items: SPREADS.map(([name, about]) => ({ id: name, label: name, about })) }]}
              tryOut={(id) => id && play(id as SpreadName)}
              choose={(id) => {
                setTrying(null);
                setPicked((now) => ({ ...now, change: { ...draft.change, spread: id as SpreadName } }));
                play(id as SpreadName);
              }}
            />
          </div>
        </div>
        <div className="look-actions">
          <Button variant="primary" disabled={same} onClick={use}>Use this look</Button>
          <Button disabled={same} onClick={undo}>Undo</Button>
        </div>
      </div>
    </section>
  );
}
