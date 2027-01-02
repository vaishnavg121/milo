import { palettes, type ThemeStudio } from '../../../shared/appearance';
import { lookColours, lookGroups, lookName } from '../../../shared/looks';
import { PickMenu, type PickGroup } from './PickMenu';

const COUNT = { single: 1, dual: 2, triple: 3 } as const;
const Dot = ({ colours }: { colours: string[] }) => <i className="palette-dot" aria-hidden="true">{colours.map((c, i) => <i key={i} style={{ backgroundColor: c }} />)}</i>;
let made: PickGroup[] | null = null;
/** Every theme in its group: the calm palettes first, then the presets that Milo always had. */
const groups = () => (made ??= [
  ...lookGroups.map((g) => ({ name: g.name, items: g.looks.map(({ id, name }) => ({ id, label: name, icon: <Dot colours={lookColours(id)} /> })) })),
  { name: 'Milo’s first themes', items: palettes.map((p) => ({ id: p.id, label: p.name, icon: <Dot colours={p.colors.slice(0, COUNT[p.tones])} /> })) },
]);
function patch(id: string): Partial<ThemeStudio> {
  const preset = palettes.find((p) => p.id === id);
  if (preset) return { palette: id, colors: [...preset.colors], accentMode: preset.tones };
  const colors = lookColours(id);
  // The three colours also stand for it where its name is not known, such as in an older phone app.
  return { palette: id, colors: [0, 1, 2].map((i) => colors[i % colors.length]) as ThemeStudio['colors'], accentMode: colors.length > 2 ? 'triple' : colors.length > 1 ? 'dual' : 'single' };
}

/** All palettes in one menu, with the user's own colours at its top. */
export function PaletteMenu({ look, change, tryOut, own }: { look: ThemeStudio; change: (patch: Partial<ThemeStudio>) => void; tryOut: (patch: Partial<ThemeStudio> | null) => void; own: () => void }) {
  const colours = <Dot colours={look.colors.slice(0, COUNT[look.accentMode])} />;
  return (
    <PickMenu
      stays label="Palette" caption="Palette" search="Search palettes" value={look.palette} none={lookName(look.palette)}
      groups={[{ items: [{ id: 'custom', label: 'My own colours', about: 'Choose them yourself', icon: colours }] }, ...groups()]}
      tryOut={(id) => tryOut(id && id !== 'custom' ? patch(id) : null)}
      choose={(id) => (id === 'custom' ? own() : change(patch(id)))}
    />
  );
}
