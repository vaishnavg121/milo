import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { palettes, type ThemeStudio } from '../../../shared/appearance';
import { lookColours, lookGroups } from '../../../shared/looks';
import { useMilo } from '../state';

type Entry = { id: string; name: string; colors: string[]; set: () => Partial<ThemeStudio> };
const COUNT = { single: 1, dual: 2, triple: 3 } as const;
let made: { name: string; about: string; entries: Entry[] }[] | null = null;
/** Every theme in its group: the calm palettes first, then the presets that Milo always had. */
function groups() {
  return (made ??= [
    ...lookGroups.map((g) => ({
      name: g.name, about: g.about,
      entries: g.looks.map(({ id, name }): Entry => {
        const colors = lookColours(id);
        // The three colours also stand for it where its name is not known, such as in an older phone app.
        const three = [0, 1, 2].map((i) => colors[i % colors.length]) as ThemeStudio['colors'];
        return { id, name, colors, set: () => ({ palette: id, colors: three, accentMode: colors.length > 2 ? 'triple' : colors.length > 1 ? 'dual' : 'single' }) };
      }),
    })),
    {
      name: 'Milo’s first themes', about: 'Brighter colours on a nearly grey ground.',
      entries: palettes.map((p): Entry => ({ id: p.id, name: p.name, colors: p.colors.slice(0, COUNT[p.tones]), set: () => ({ palette: p.id, colors: [...p.colors], accentMode: p.tones }) })),
    },
  ]);
}
const bare = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function PaletteList({ chosen }: { chosen: () => void }) {
  const { studio, updateStudio } = useMilo();
  const [query, setQuery] = useState('');
  const wanted = bare(query);
  const shown = useMemo(
    () => groups().map((g) => ({ ...g, entries: bare(g.name).includes(wanted) ? g.entries : g.entries.filter((e) => bare(e.name).includes(wanted)) })).filter((g) => g.entries.length),
    [wanted],
  );
  return (
    <>
      <label className="palette-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" aria-label="Search palettes" placeholder="Search palettes, such as sage, rose or grey" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="palette-groups">
        {shown.map((g) => (
          <section key={g.name} aria-label={g.name}>
            <h3>{g.name}</h3>
            <p>{g.about}</p>
            <div className="palette-tiles">
              {g.entries.map((e) => (
                <button key={e.id} type="button" aria-pressed={studio.palette === e.id} onClick={() => (chosen(), updateStudio(e.set()))}>
                  <span aria-hidden="true">{e.colors.map((c, i) => <i key={i} style={{ backgroundColor: c }} />)}</span>
                  {e.name}
                </button>
              ))}
            </div>
          </section>
        ))}
        {!shown.length && <p role="status">No palette is called that.</p>}
      </div>
    </>
  );
}
