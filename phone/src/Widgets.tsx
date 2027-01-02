import { ArrowDown, ArrowUp, Folder, LayoutGrid, X } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { moved, WIDGETS, type HomeWidget } from '../../src/shared/home';
import type { ProjectChoice } from '../../src/shared/conversationProject';
import { PickMenu } from '../../src/renderer/src/components/PickMenu';
import { palettePatch, paletteGroups } from '../../src/renderer/src/components/PaletteList';
import { ABOUT, Agents, Calendar, PlanUsage } from '../../src/renderer/src/components/HomeWidgets';
import { Button, Dialog, IconButton } from '../../src/renderer/src/components/ui';
import { request, useMilo } from '../../src/renderer/src/state';
import { useWatch } from './bridge';
import { fitsNow, HOME_SCREEN, recentProjects, type HomeScreenKind } from './homeScreen';
import { graphColours, setGraphTheme, useGraphTheme, type GraphTheme } from './graphTheme';
import { isApp } from './native';
import type { Page } from './pages';
import { addWidget, usePlaced } from './homeScreenApp';

const key = 'milo.phone.widgets';
function saved(): HomeWidget[] {
  try {
    const kinds: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(kinds)) return [...new Set(kinds)].filter((k) => WIDGETS.includes(k)).map((kind) => ({ kind, wide: false }));
  } catch {
    // A damaged preference should not keep the home screen from opening.
  }
  return [];
}

function Contributions() {
  const { value, error } = useWatch('phone.contributions', undefined);
  return value ? <Calendar graph={value} /> : <p className="home-quiet">{error || 'Looking up contributions…'}</p>;
}

function Recent({ go }: { go: (page: Page) => void }) {
  const { data } = useMilo();
  const [choices, setChoices] = useState<ProjectChoice | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void request('project.choices', undefined).then((next) => live && setChoices(next), (e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, []);
  if (!choices) return <p className="home-quiet">{error || 'Looking for projects…'}</p>;
  const recent = recentProjects(choices, data);
  return recent.length ? (
    <ul className="home-rows">
      {recent.map((p) => (
        <li key={p.path}>
          <button type="button" disabled={!p.available} onClick={() => go({ page: 'files', project: { path: p.path, name: p.name }, path: '' })}>
            <Folder size={20} /><span><strong>{p.name}</strong><small>{p.available ? 'Open files' : 'Folder unavailable'}</small></span>
          </button>
        </li>
      ))}
    </ul>
  ) : <p className="home-quiet">Open a project folder on your computer to see it here.</p>;
}

const SAME = 'same';
const LIGHTS = [['dark', 'Dark'], ['light', 'Light'], ['black', 'True Black']] as const;
/** Days as GitHub shows them, made up: only their colours count here. */
const DAYS = Array.from({ length: 20 * 7 }, (_, i) => Math.max(0, Math.round(Math.sin(i * 1.7) * 2 + Math.sin(i * 0.37) * 2.4)));
/** The GitHub widget can have colours of its own on the home screen, whatever Milo's theme is. */
function GraphColours() {
  const { studio, look } = useMilo();
  const theme = useGraphTheme();
  const base = theme?.base || look.base;
  const choose = (patch: Partial<GraphTheme>) => setGraphTheme({ palette: studio.palette, accentMode: studio.accentMode, colors: studio.colors, ...theme, base, ...patch });
  return (
    <section className="graph-colours" aria-label="Colours of the GitHub widget">
      <h3>Colours of the GitHub widget</h3>
      <div className="graph-try" role="img" aria-label="The GitHub widget in these colours" style={(graphColours(theme) || undefined) as CSSProperties}>
        <div>{DAYS.map((level, i) => <i key={i} data-level={Math.min(4, level)} />)}</div>
      </div>
      <PickMenu
        stays label="Widget colours" caption="Colours" search="Search all palettes" value={theme?.palette || SAME}
        groups={[{ items: [{ id: SAME, label: 'Same as the app' }, ...(theme?.palette === 'custom' || studio.palette === 'custom' ? [{ id: 'custom', label: 'My own colours' }] : [])] }, ...paletteGroups()]}
        choose={(id) => (id === SAME ? setGraphTheme(null) : id === 'custom' ? choose({ palette: 'custom', colors: studio.colors, accentMode: studio.accentMode }) : choose(palettePatch(id)))}
      />
      <div className="base-options" role="group" aria-label="Light or dark widget">
        {LIGHTS.map(([id, name]) => <button key={id} type="button" aria-pressed={base === id} className={base === id ? 'selected' : ''} onClick={() => choose({ base: id })}>{name}</button>)}
      </div>
    </section>
  );
}

const ON_ANDROID: Record<HomeScreenKind, string> = { milo: 'Milo, with New chat', agents: ABOUT.agents.name, usage: ABOUT.usage.name, projects: ABOUT.projects.name, github: ABOUT.github.name };
/** The same ones for Android's own home screen. */
function OnHomeScreen() {
  const { attempt } = useMilo();
  const placed = usePlaced();
  if (!placed) return null;
  const full = placed.canAdd && HOME_SCREEN.some((kind) => !fitsNow(placed.waiting, kind));
  return (
    <section className="phone-android" aria-label="On your phone’s home screen">
      <h3>On your phone’s home screen</h3>
      <p className="home-quiet">{placed.canAdd ? 'They show no titles or words of your conversations. Hold one there to move it or change its size.' : 'Hold an empty place on your home screen, choose Widgets, and look for Milo.'}</p>
      {full && <p role="status">Look at your home screen once, so that the new ones find their place. Then add more here.</p>}
      {placed.canAdd && HOME_SCREEN.map((kind) => (
        <Button key={kind} disabled={!fitsNow(placed.waiting, kind)} onClick={() => void attempt(() => addWidget(kind))}>{kind === 'milo' ? <LayoutGrid size={17} aria-hidden="true" /> : ABOUT[kind].icon} Add {ON_ANDROID[kind]}</Button>
      ))}
    </section>
  );
}

export function Widgets({ go, open, connected }: { go: (page: Page) => void; open: (id: string) => void; connected: boolean }) {
  const [items, setItems] = useState(saved);
  const [editing, setEditing] = useState(false);
  function change(next: HomeWidget[]) {
    setItems(next);
    localStorage.setItem(key, JSON.stringify(next.map((w) => w.kind)));
  }
  const add = WIDGETS.filter((kind) => !items.some((w) => w.kind === kind));
  return (
    <section className="phone-widgets" aria-label="Home widgets">
      <Button onClick={() => setEditing(true)}><LayoutGrid size={16} />{items.length ? 'Arrange widgets' : 'Add widgets'}</Button>
      {items.map(({ kind }) => (
        <article className="home-widget" key={kind}>
          <header>{ABOUT[kind].icon}<h3>{ABOUT[kind].name}</h3></header>
          <div className="home-widget-body">
            {!connected ? <p className="home-quiet">Waiting for your computer.</p>
              : kind === 'github' ? <Contributions />
              : kind === 'usage' ? <PlanUsage />
              : kind === 'agents' ? <Agents open={open} />
              : <Recent go={go} />}
          </div>
        </article>
      ))}
      {editing && (
        <Dialog title="Home widgets" close={() => setEditing(false)}>
          <div className="phone-arrange">
            {isApp && <h3>In Milo</h3>}
            {items.map(({ kind }, i) => {
              const { name, icon } = ABOUT[kind];
              return (
                <div key={kind}>
                  {icon}<strong>{name}</strong>
                  <IconButton label={`Move ${name} up`} disabled={!i} onClick={() => change(moved(items, kind, i - 1))}><ArrowUp size={18} /></IconButton>
                  <IconButton label={`Move ${name} down`} disabled={i === items.length - 1} onClick={() => change(moved(items, kind, i + 1))}><ArrowDown size={18} /></IconButton>
                  <IconButton label={`Remove ${name}`} onClick={() => change(items.filter((w) => w.kind !== kind))}><X size={18} /></IconButton>
                </div>
              );
            })}
            {add.map((kind) => <Button key={kind} onClick={() => change([...items, { kind, wide: false }])}>{ABOUT[kind].icon} Add {ABOUT[kind].name}</Button>)}
            <OnHomeScreen />
            <GraphColours />
            <Button variant="primary" onClick={() => setEditing(false)}>Done</Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
