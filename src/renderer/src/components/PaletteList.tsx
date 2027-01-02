import { palettes, type ThemeStudio } from '../../../shared/appearance';
import { lookColours, lookGroups, lookName } from '../../../shared/looks';
import { PickMenu, type Pick as Choice, type PickGroup } from './PickMenu';

const COUNT = { single: 1, dual: 2, triple: 3 } as const;
const Dot = ({ colours }: { colours: string[] }) => <i className="palette-dot" aria-hidden="true">{colours.map((c, i) => <i key={i} style={{ backgroundColor: c }} />)}</i>;
type Kind = { name: string; about: string; items: Choice[] };
const ORDER = ['One tone', 'One colour, different shades', 'Two tones', 'Three tones', 'Several colours', 'Grey with one accent'];
let made: Kind[] | null = null;
/** Every palette by its kind: first by how many colours it has, then the collections, and the presets that Milo always had. */
const kinds = () => (made ??= [
  ...[...lookGroups].sort((a, b) => (ORDER.indexOf(a.name) + 1 || 99) - (ORDER.indexOf(b.name) + 1 || 99)).map((g) => ({ name: g.name, about: g.about, items: g.looks.map(({ id, name }) => ({ id, label: name, icon: <Dot colours={lookColours(id)} /> })) })),
  { name: 'Milo’s first themes', about: 'The fuller colours Milo began with.', items: palettes.map((p) => ({ id: p.id, label: p.name, icon: <Dot colours={p.colors.slice(0, COUNT[p.tones])} /> })) },
]);
export const paletteGroups = (): PickGroup[] => kinds().map(({ name, items }) => ({ name, items }));
/** What choosing a palette changes. */
export function palettePatch(id: string): Pick<ThemeStudio, 'palette' | 'colors' | 'accentMode'> {
  const preset = palettes.find((p) => p.id === id);
  if (preset) return { palette: id, colors: [...preset.colors], accentMode: preset.tones };
  const colors = lookColours(id);
  // The three colours also stand for it where its name is not known, such as in an older phone app.
  return { palette: id, colors: [0, 1, 2].map((i) => colors[i % colors.length]) as ThemeStudio['colors'], accentMode: colors.length > 2 ? 'triple' : colors.length > 1 ? 'dual' : 'single' };
}

const OWN = 'custom';
/** First the kind of colours, then the palettes of that kind. The search goes through all of them. */
export function PaletteMenus({ look, change, tryOut, own }: { look: ThemeStudio; change: (patch: Partial<ThemeStudio>) => void; tryOut: (patch: Partial<ThemeStudio> | null) => void; own: () => void }) {
  const mine = look.palette === OWN;
  const colours = <Dot colours={look.colors.slice(0, COUNT[look.accentMode])} />;
  const kind = kinds().find((k) => k.items.some((i) => i.id === look.palette));
  const ownItem = { id: OWN, label: 'My own colours', about: 'Choose them yourself', icon: colours };
  const first = (name: string) => palettePatch(kinds().find((k) => k.name === name)!.items[0].id);
  return (
    <>
      <div id="theme-kind">
        <PickMenu
          stays label="Colours" caption="Colours" value={mine ? OWN : kind?.name || ''}
          groups={[{ items: kinds().map((k) => ({ id: k.name, label: k.name, about: k.about, icon: k.items[0].icon })) }, { items: [ownItem] }]}
          tryOut={(id) => tryOut(id && id !== OWN && id !== kind?.name ? first(id) : null)}
          choose={(id) => (id === OWN ? own() : id !== kind?.name && change(first(id)))}
        />
      </div>
      <div id="theme-palette">
        <PickMenu
          stays label="Palette" caption="Palette" search="Search all palettes" value={look.palette} none={lookName(look.palette)}
          groups={mine ? [{ items: [ownItem] }] : kind ? [{ name: kind.name, items: kind.items }] : []}
          others={paletteGroups().filter((g) => g.name !== kind?.name)}
          tryOut={(id) => tryOut(id && id !== OWN ? palettePatch(id) : null)}
          choose={(id) => (id === OWN ? own() : change(palettePatch(id)))}
        />
      </div>
    </>
  );
}
