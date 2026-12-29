import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FolderInput, RefreshCw, Star, Trash2, Type } from 'lucide-react';
import {
  DEFAULT_TYPOGRAPHY,
  COMIC_SANS,
  FONT_WEIGHTS,
  QUICK_FONTS,
  RECOMMENDED_FONTS,
  TYPOGRAPHY_LIMITS,
  cssFamily,
  normalizeTypography,
  withRecent,
  type FontCategory,
  type InstalledFont,
  type Typography,
} from '../../../shared/typography';
import {
  CURATED_PACK,
  DEVELOPER,
  ROUNDED,
  categoryLabel,
  previewFamily,
  sourceLabel,
  type CatalogFont,
  type LibraryCategory,
  type LibrarySource,
  type LocalFont,
  type SystemFontFile,
} from '../../../shared/fontLibrary';
import { request, useMilo } from '../state';
import { ensurePreview, loadFontFaces, localFonts, onLocalFonts } from '../fontFaces';
import { Button } from './ui';
import { SettingsGroup, SettingsRow } from './SettingsControls';

type Meta = { title: string; label: string; description: string; mono: boolean; inherit?: string };
const CATEGORY: Record<FontCategory, Meta> = {
  ui: { title: 'Interface font', label: 'Interface font family', description: 'Sidebar, Settings, buttons, menus and dialogs.', mono: false },
  chat: { title: 'Conversation font', label: 'Conversation font family', description: 'Main Chat messages, Markdown and the composer.', mono: false },
  sideChat: { title: 'Side Chat font', label: 'Side Chat font family', description: 'Side Chat messages. Follows Main Chat unless you choose one.', mono: false, inherit: 'Same as Main Chat' },
  code: { title: 'Code font', label: 'Code font family', description: 'Code blocks, diffs and technical output.', mono: true },
  editor: { title: 'Editor font', label: 'Editor font family', description: 'The Monaco code editor. Follows the code font unless you choose one.', mono: true, inherit: 'Same as code' },
  terminal: { title: 'Terminal font', label: 'Terminal font family', description: 'The workspace terminal.', mono: true },
};
const ORDER: FontCategory[] = ['ui', 'chat', 'sideChat', 'code', 'editor', 'terminal'];

/** One family Milo can offer, from whichever source has it. */
type Entry = {
  key: string;
  family: string;
  source: LibrarySource | 'catalog';
  category: LibraryCategory;
  license: string;
  styles: string;
  variable: boolean;
  monospace: boolean;
  id?: string;
  local?: LocalFont;
};

function useFonts() {
  const [system, setSystem] = useState<InstalledFont[] | null>(null);
  const [local, setLocal] = useState<LocalFont[]>(localFonts());
  const [error, setError] = useState('');
  useEffect(() => {
    void request('fonts.list', undefined)
      .then((r) => {
        setSystem(r.fonts);
        setError(r.error);
      })
      .catch((e) => setError((e as Error).message));
    void loadFontFaces().then(setLocal);
    return onLocalFonts(setLocal);
  }, []);
  return { system, local, error };
}

/** Families you can choose right now: installed, bundled, downloaded and imported. */
function available(system: InstalledFont[] | null, local: LocalFont[]): Entry[] {
  const out: Entry[] = local.map((f) => ({
    key: `${f.source}:${f.id}`,
    family: f.family,
    source: f.source,
    category: f.category,
    license: f.license,
    styles: f.variable ? 'variable' : `${f.faces.length} style${f.faces.length === 1 ? '' : 's'}`,
    variable: f.variable,
    monospace: f.category === 'monospace',
    id: f.id,
    local: f,
  }));
  const seen = new Set(out.map((e) => e.family));
  for (const f of system || [])
    if (!seen.has(f.family))
      out.push({ key: `system:${f.family}`, family: f.family, source: 'system', category: f.monospace ? 'monospace' : 'other', license: 'Installed on Windows', styles: `${f.styles.length} style${f.styles.length === 1 ? '' : 's'}`, variable: false, monospace: f.monospace });
  return out;
}

/** A searchable family list for one category, grouped by where each family comes from. */
function FontPicker({ category, value, fonts, recent, favorites, loading, onChange }: { category: FontCategory; value: string | null; fonts: Entry[]; recent: string[]; favorites: string[]; loading: boolean; onChange: (family: string | null) => void }) {
  const [query, setQuery] = useState('');
  const meta = CATEGORY[category];
  const byFamily = useMemo(() => new Map(fonts.map((f) => [f.family, f])), [fonts]);
  const needle = query.trim().toLowerCase();
  const match = (f: Entry) => !needle || f.family.toLowerCase().includes(needle);
  const rank = (f: Entry) => {
    const r = RECOMMENDED_FONTS.indexOf(f.family);
    return (meta.mono && !f.monospace ? 100 : 0) + (r >= 0 ? r : 50);
  };
  const sorted = [...fonts].filter(match).sort((a, b) => rank(a) - rank(b) || a.family.localeCompare(b.family));
  const groups: [string, Entry[]][] = [
    ['Recently used', recent.map((f) => byFamily.get(f)).filter((f): f is Entry => Boolean(f && match(f)))],
    ['Favorites', favorites.map((f) => byFamily.get(f)).filter((f): f is Entry => Boolean(f && match(f)))],
    [sourceLabel.system, sorted.filter((f) => f.source === 'system').slice(0, 500)],
    [sourceLabel.bundled, sorted.filter((f) => f.source === 'bundled')],
    [sourceLabel.downloaded, sorted.filter((f) => f.source === 'downloaded')],
    [sourceLabel.imported, sorted.filter((f) => f.source === 'imported')],
  ];
  const current = value ? byFamily.get(value) : null;
  const missing = Boolean(value && value !== COMIC_SANS && !loading && !current);
  return (
    <div className="font-picker">
      <input type="search" aria-label={`Search ${meta.title.toLowerCase()}s`} placeholder="Search fonts…" value={query} onChange={(e) => setQuery(e.target.value)} />
      <select aria-label={meta.label} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{meta.inherit || `Default (${meta.mono ? 'Google Sans Code' : 'Google Sans'})`}</option>
        {value && !groups.some(([, l]) => l.some((f) => f.family === value)) && (
          <option value={value}>
            {value}
            {missing ? ' (unavailable)' : ''}
          </option>
        )}
        {groups.map(([label, list]) =>
          list.length ? (
            <optgroup key={label} label={label}>
              {list.map((f) => (
                <option key={`${label}-${f.key}`} value={f.family} style={{ fontFamily: `"${f.family}"` }}>
                  {f.family}
                  {f.monospace ? ' · monospace' : ''}
                </option>
              ))}
            </optgroup>
          ) : null,
        )}
      </select>
      <span className={`font-status${missing ? ' is-missing' : ''}`} role="status">
        {loading
          ? 'Reading fonts…'
          : missing
            ? `${value} is unavailable here: the ${meta.inherit ? meta.inherit.toLowerCase() : 'default'} font is used.`
            : current
              ? `${current.family} · ${sourceLabel[current.source]} · ${current.styles}`
              : `${fonts.length} fonts available`}
      </span>
    </div>
  );
}

/** The genuine-font check: what Comic Sans MS's own files say (name table), not just its name in a list. */
function ComicCheck() {
  const [files, setFiles] = useState<SystemFontFile[] | null>(null);
  useEffect(() => {
    void request('fonts.inspect', { family: 'Comic Sans MS' })
      .then((r) => setFiles(r.files))
      .catch(() => setFiles([]));
  }, []);
  if (!files) return null;
  const genuine = files.filter((f) => f.family === 'Comic Sans MS' && /microsoft/i.test(`${f.manufacturer} ${f.trademark}`));
  return (
    <p className="muted comic-check" role="note" aria-label="Comic Sans MS check">
      {genuine.length
        ? `Comic Sans MS: ${genuine.length} genuine Microsoft font file${genuine.length === 1 ? '' : 's'} on this computer (${genuine.map((f) => `${f.file} ${f.subfamily || ''}`.trim()).join(', ')}; ${genuine[0].version || 'version unknown'}). Milo uses them in place; it does not copy or redistribute them.`
        : 'Comic Sans MS was listed but its files could not be confirmed.'}
    </p>
  );
}

/** Appearance → Typography: six independent font choices, weights, sizes, ligatures and a live preview. */
export function TypographySettings() {
  const { data, attempt, refresh } = useMilo();
  const t = normalizeTypography(data.preferences.typography);
  const { system, local, error } = useFonts();
  const fonts = useMemo(() => available(system, local), [system, local]);
  // Quick successive changes merge into the latest value (not the one from the last render),
  // so choosing several fonts in a row never loses an earlier choice.
  const latest = useRef(t);
  const pending = useRef(0);
  const saved = JSON.stringify(t);
  useEffect(() => {
    if (!pending.current) latest.current = JSON.parse(saved);
  }, [saved]);
  // General had a small choice of its own until a.47. What was chosen there counts until this one is used.
  const older = { arial: 'Arial', segoe: 'Segoe UI', system: null }[data.preferences.fontFamily || 'system'];
  const update = (typography: Typography, ui = true) => {
    latest.current = typography;
    pending.current++;
    void attempt(async () => {
      try {
        await request('preferences.update', { typography, ...(ui && older ? { fontFamily: 'system' } : {}) });
      } finally {
        pending.current--;
      }
      if (!pending.current) await refresh();
    });
  };
  const save = (change: Partial<Typography>) => update({ ...latest.current, ...change }, 'ui' in change);
  const choose = (category: FontCategory, family: string | null) => save({ [category]: family, recent: withRecent(latest.current.recent, family) } as Partial<Typography>);
  const comic = system?.some((f) => f.family === COMIC_SANS);
  return (
    <SettingsGroup
      icon={<Type size={20} />}
      title="Typography"
      id="typography"
      description="A font for each part of Milo: fonts installed on this computer, fonts bundled with Milo, open-license fonts you download and font files you import. Changes apply immediately and are kept after a restart."
    >
      <div className="quick-fonts" role="group" aria-label="Quick fonts">
        {QUICK_FONTS.map((f) => {
          const selected = !(older && !t.ui) && t.ui === f.family && (t.chat === f.family || (t.chat === null && t.ui !== null)) && t.sideChat === null;
          return (
            <button
              key={f.name}
              type="button"
              aria-label={f.family ? `Use ${f.family}` : 'Use the default font'}
              title="For the interface and conversations. Code and terminal keep their fonts."
              aria-pressed={selected}
              onClick={() => save({ ui: f.family, chat: f.family, sideChat: null, recent: withRecent(latest.current.recent, f.family) })}
            >
              <span className="quick-font-sample" aria-hidden="true" style={{ fontFamily: cssFamily('ui', f.family) }}>
                Aa
              </span>
              <strong style={{ fontFamily: cssFamily('ui', f.family) }}>{f.name}</strong>
              <small>{f.style}</small>
            </button>
          );
        })}
      </div>
      {ORDER.map((c) => (
        <SettingsRow key={c} title={CATEGORY[c].title} description={CATEGORY[c].description}>
          <FontPicker category={c} value={(t[c] as string | null) ?? (c === 'ui' ? older : null)} fonts={fonts} recent={t.recent} favorites={t.favorites} loading={!system} onChange={(family) => choose(c, family)} />
        </SettingsRow>
      ))}
      <SettingsRow title="Font weight" description="Interface and conversation text, where the font has that weight.">
        {(
          [
            ['uiWeight', 'Interface font weight'],
            ['chatWeight', 'Conversation font weight'],
          ] as const
        ).map(([key, label]) => (
          <select key={key} aria-label={label} title={label} value={t[key]} onChange={(e) => save({ [key]: Number(e.target.value) } as Partial<Typography>)}>
            {FONT_WEIGHTS.map((w) => (
              <option key={w} value={w}>
                {label.split(' ')[0]} {w === 400 ? 'regular (400)' : w}
              </option>
            ))}
          </select>
        ))}
      </SettingsRow>
      <SettingsRow title="Text size" description={`Conversation text, ${TYPOGRAPHY_LIMITS.chatSize[0]}–${TYPOGRAPHY_LIMITS.chatSize[1]} pixels. Interface size follows Application zoom.`}>
        <label className="inline-field">
          Main Chat
          <input type="number" aria-label="Conversation text size" min={TYPOGRAPHY_LIMITS.chatSize[0]} max={TYPOGRAPHY_LIMITS.chatSize[1]} value={t.chatSize} onChange={(e) => e.target.value && save({ chatSize: Math.round(Number(e.target.value)) })} />
        </label>
        <label className="inline-field">
          Side Chat
          <select aria-label="Side Chat text size" value={t.sideChatSize ?? ''} onChange={(e) => save({ sideChatSize: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Same as Main Chat</option>
            {Array.from({ length: TYPOGRAPHY_LIMITS.chatSize[1] - TYPOGRAPHY_LIMITS.chatSize[0] + 1 }, (_, i) => TYPOGRAPHY_LIMITS.chatSize[0] + i).map((v) => (
              <option key={v} value={v}>
                {v} px
              </option>
            ))}
          </select>
        </label>
      </SettingsRow>
      <SettingsRow title="Line spacing" description="Conversation, code and terminal.">
        {(
          [
            ['chatLineHeight', 'Conversation line spacing'],
            ['codeLineHeight', 'Code line spacing'],
            ['terminalLineHeight', 'Terminal line spacing'],
          ] as const
        ).map(([key, label]) => (
          <select key={key} aria-label={label} title={label} value={t[key]} onChange={(e) => save({ [key]: Number(e.target.value) } as Partial<Typography>)}>
            {[1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 2]
              .filter((v) => v >= TYPOGRAPHY_LIMITS[key][0] && v <= TYPOGRAPHY_LIMITS[key][1])
              .map((v) => (
                <option key={v} value={v}>
                  {label.split(' ')[0]} {v}
                </option>
              ))}
          </select>
        ))}
      </SettingsRow>
      <SettingsRow title="Programming ligatures" description="Joined symbols such as => and != in code blocks and the editor, for fonts that have them (Fira Code, JetBrains Mono, Cascadia Code). The terminal does not draw ligatures.">
        <label className="check-row">
          <input type="checkbox" aria-label="Programming ligatures" checked={t.codeLigatures} onChange={(e) => save({ codeLigatures: e.target.checked })} />
          <span>Use ligatures</span>
        </label>
      </SettingsRow>
      <div className="typography-preview" aria-label="Typography preview">
        <div className="preview-ui">
          <h4>Heading in the interface font</h4>
          <p>Ordinary application text, as in Settings and menus.</p>
        </div>
        <div className="settings-actions">
          <Button>A button</Button>
        </div>
        <div className="preview-chat">The agent replied: the tests pass after the last change, and the plan has two steps left.</div>
        <div className="preview-side-chat">Side Chat: the main agent is editing auth.py and waits for your approval.</div>
        <pre className="preview-code">{'function add(a, b) {\n  return a + b; // => != === code font\n}'}</pre>
        <pre className="preview-editor">{'const total = items.reduce((a, b) => a + b, 0); // editor font'}</pre>
        <pre className="preview-terminal">{'PS C:\\project> pnpm test\n✔ 12 passed (terminal font)'}</pre>
      </div>
      {comic ? <ComicCheck /> : system && <p className="muted">Comic Sans MS is not installed on this computer, so Milo shows Comic Relief instead: a bundled, open font with the same look and letter widths.</p>}
      <div className="settings-actions">
        {t.ui && <Button onClick={() => save({ chat: t.ui, sideChat: null, code: t.ui, editor: null, terminal: t.ui })}>Apply interface font to all</Button>}
        <Button data-tone="destructive" onClick={() => update({ ...DEFAULT_TYPOGRAPHY, favorites: latest.current.favorites, recent: latest.current.recent })}>
          Reset fonts
        </Button>
      </div>
      {error && <p className="muted">{error}</p>}
      <FontLibrary fonts={fonts} system={system} typography={t} save={save} choose={choose} />
    </SettingsGroup>
  );
}

const FILTERS: [string, string][] = [
  ['all', 'All'],
  ['installed', 'Installed'],
  ['sans-serif', 'Sans serif'],
  ['serif', 'Serif'],
  ['monospace', 'Monospace'],
  ['handwriting', 'Handwritten'],
  ['display', 'Display'],
  ['rounded', 'Rounded'],
  ['variable', 'Variable'],
  ['developer', 'Developer'],
  ['favorites', 'Favorites'],
  ['mine', 'Downloaded & imported'],
];
const APPLY: [FontCategory | 'all', string][] = [
  ['ui', 'Interface'],
  ['chat', 'Main Chat'],
  ['sideChat', 'Side Chat'],
  ['code', 'Code blocks'],
  ['editor', 'Editor'],
  ['terminal', 'Terminal'],
  ['all', 'Everything'],
];
const PAGE = 40;
const mb = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(n > 10485760 ? 0 : 1)} MB`);

/** Browse installed, bundled and downloadable fonts with live previews; download, import, remove, apply. */
function FontLibrary({ fonts, system, typography: t, save, choose }: { fonts: Entry[]; system: InstalledFont[] | null; typography: Typography; save: (c: Partial<Typography>) => void; choose: (c: FontCategory, f: string | null) => void }) {
  const { notify } = useMilo();
  const [catalog, setCatalog] = useState<CatalogFont[]>([]);
  const [catalogNote, setCatalogNote] = useState('Loading the catalog…');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState<Record<string, string>>({});
  const [stored, setStored] = useState(0);
  const loadCatalog = (refresh = false) =>
    void request('fonts.catalog', refresh ? { refresh } : undefined)
      .then((c) => {
        setCatalog(c.fonts);
        setCatalogNote(c.error || `${c.fonts.length.toLocaleString('en-US')} open-license families from ${c.source}${c.fetchedAt ? `, updated ${new Date(c.fetchedAt).toLocaleDateString()}` : ''}.`);
      })
      .catch((e) => setCatalogNote((e as Error).message));
  useEffect(() => {
    loadCatalog();
    void request('fonts.library', undefined).then((l) => setStored(l.storedBytes)).catch(() => {});
  }, []);
  const entries = useMemo(() => {
    const have = new Set(fonts.map((f) => f.family));
    const remote: Entry[] = catalog
      .filter((c) => !have.has(c.family))
      .map((c) => ({ key: `catalog:${c.id}`, family: c.family, source: 'catalog', category: c.category, license: c.license, styles: c.variable ? 'variable' : `${c.weights.length} weight${c.weights.length === 1 ? '' : 's'}`, variable: c.variable, monospace: c.category === 'monospace', id: c.id }));
    return [...fonts, ...remote];
  }, [fonts, catalog]);
  const idOf = useMemo(() => new Map(catalog.map((c) => [c.family, c.id])), [catalog]);
  const needle = query.trim().toLowerCase();
  const pass = (e: Entry) => {
    if (needle && !e.family.toLowerCase().includes(needle)) return false;
    const id = e.id || idOf.get(e.family) || '';
    switch (filter) {
      case 'installed':
        return e.source !== 'catalog';
      case 'rounded':
        return ROUNDED.has(id);
      case 'variable':
        return e.variable;
      case 'developer':
        return e.monospace || DEVELOPER.has(id);
      case 'favorites':
        return t.favorites.includes(e.family);
      case 'mine':
        return e.source === 'downloaded' || e.source === 'imported';
      case 'all':
        return true;
      default:
        return e.category === filter;
    }
  };
  // Curated families first when browsing everything, then installed ones, then the rest by name.
  const curated = new Map(CURATED_PACK.map((id, i) => [id, i]));
  const list = entries
    .filter(pass)
    .sort((a, b) => {
      const ra = curated.get(a.id || idOf.get(a.family) || '') ?? (a.source === 'catalog' ? 1000 : 500);
      const rb = curated.get(b.id || idOf.get(b.family) || '') ?? (b.source === 'catalog' ? 1000 : 500);
      return ra - rb || a.family.localeCompare(b.family);
    });
  const page = list.slice(0, shown);
  useEffect(() => {
    for (const e of page) if (e.source === 'catalog' && e.id) ensurePreview(e.id);
  }, [page.map((e) => e.key).join('|')]);

  const run = async (key: string, label: string, job: () => Promise<void>) => {
    setBusy((b) => ({ ...b, [key]: label }));
    try {
      await job();
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy((b) => {
        const { [key]: _, ...rest } = b;
        return rest;
      });
    }
  };
  const afterChange = async () => {
    await loadFontFaces();
    setStored((await request('fonts.library', undefined)).storedBytes);
  };
  const download = (e: Entry) =>
    run(e.key, 'Downloading…', async () => {
      const f = await request('fonts.download', { id: e.id! });
      await afterChange();
      notify(`${f.family} downloaded (${f.license}). It stays in Milo's data folder.`);
    });
  const apply = (e: Entry, target: FontCategory | 'all') =>
    run(e.key, 'Applying…', async () => {
      if (e.source === 'catalog') {
        await request('fonts.download', { id: e.id! });
        await afterChange();
      }
      if (target === 'all') save({ ui: e.family, chat: e.family, sideChat: null, code: e.family, editor: null, terminal: e.family });
      else choose(target, e.family);
      notify(`${e.family} applied to ${APPLY.find(([k]) => k === target)?.[1]}.`);
    });
  const remove = (e: Entry) =>
    run(e.key, 'Removing…', async () => {
      await request('fonts.remove', { id: e.local!.id });
      await afterChange();
      notify(`${e.family} removed. Parts of Milo that used it fall back to their default font.`);
    });
  const star = (e: Entry) => save({ favorites: t.favorites.includes(e.family) ? t.favorites.filter((f) => f !== e.family) : [e.family, ...t.favorites].slice(0, 40) });
  const pack = () =>
    run('pack', 'Downloading the curated pack…', async () => {
      const r = await request('fonts.downloadPack', undefined);
      await afterChange();
      notify(`Curated pack: ${r.added.length} downloaded, ${r.skipped.length} already here${r.failed.length ? `, ${r.failed.length} failed (${r.failed[0].id}: ${r.failed[0].error})` : ''}.`, Boolean(r.failed.length));
    });
  const importFiles = () =>
    run('import', 'Importing…', async () => {
      const added = await request('fonts.import', undefined);
      if (!added.length) return;
      await afterChange();
      notify(`Imported ${added.map((f) => f.family).join(', ')}.`);
    });
  return (
    <section className="font-library" id="font-library" aria-label="Font library">
      <header className="font-library-head">
        <h3>Font library</h3>
        <p className="muted">
          {catalogNote} Downloads come only from Fontsource (api.fontsource.org, cdn.jsdelivr.net), keep their license file, and stay in Milo's data folder
          {stored ? ` (${mb(stored)} now)` : ''}; nothing is installed system-wide.
        </p>
      </header>
      <div className="font-library-tools">
        <input type="search" aria-label="Search the font library" placeholder={`Search ${entries.length.toLocaleString('en-US')} fonts…`} value={query} onChange={(e) => (setQuery(e.target.value), setShown(PAGE))} />
        <div className="font-filters" role="group" aria-label="Font categories">
          {FILTERS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => (setFilter(id), setShown(PAGE))}>
              {label}
            </button>
          ))}
        </div>
        <div className="settings-actions">
          <Button disabled={Boolean(busy.import)} onClick={() => void importFiles()}>
            <FolderInput size={14} /> {busy.import || 'Import font files…'}
          </Button>
          <Button disabled={Boolean(busy.pack)} onClick={() => void pack()} title={`${CURATED_PACK.length} useful open-license families for offline use (about 5 MB)`}>
            <Download size={14} /> {busy.pack || 'Download curated pack'}
          </Button>
          <Button variant="ghost" onClick={() => loadCatalog(true)}>
            <RefreshCw size={14} /> Refresh catalog
          </Button>
        </div>
      </div>
      <p className="muted font-count" role="status">
        {list.length.toLocaleString('en-US')} font{list.length === 1 ? '' : 's'}
        {!system ? ' (reading installed fonts…)' : ''}
      </p>
      <ul className="font-list" aria-label="Fonts">
        {page.map((e) => {
          const preview = e.source === 'catalog' ? `"${previewFamily(e.id!)}", sans-serif` : `"${e.family}", sans-serif`;
          return (
            <li key={e.key} className="font-item" aria-label={e.family}>
              <div className="font-item-main">
                <div className="font-item-name">
                  <strong>{e.family}</strong>
                  <span className={`font-source is-${e.source}`}>{sourceLabel[e.source]}</span>
                </div>
                <p className="font-sample" style={{ fontFamily: preview }}>
                  The quick brown fox jumps over the lazy dog · 0123 {'{ } => !='}
                </p>
                <small className="muted">
                  {e.source === 'system' ? 'Installed on Windows' : categoryLabel[e.category]} · {e.styles} · {e.license}
                  {e.local?.version ? ` · ${e.local.version}` : ''}
                </small>
              </div>
              <div className="font-item-actions">
                <button type="button" className="font-star" aria-pressed={t.favorites.includes(e.family)} aria-label={`${t.favorites.includes(e.family) ? 'Unstar' : 'Star'} ${e.family}`} onClick={() => star(e)}>
                  <Star size={14} />
                </button>
                {busy[e.key] ? (
                  <span className="muted">{busy[e.key]}</span>
                ) : (
                  <>
                    {e.source === 'catalog' && (
                      <Button onClick={() => void download(e)} aria-label={`Download ${e.family}`}>
                        Download
                      </Button>
                    )}
                    <select aria-label={`Apply ${e.family} to`} value="" onChange={(ev) => ev.target.value && void apply(e, ev.target.value as FontCategory | 'all')}>
                      <option value="">Apply to…</option>
                      {APPLY.map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                    {(e.source === 'downloaded' || e.source === 'imported') && (
                      <button type="button" className="font-remove" aria-label={`Remove ${e.family}`} onClick={() => void remove(e)}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {list.length > shown && (
        <div className="settings-actions">
          <Button variant="ghost" onClick={() => setShown(shown + PAGE)}>
            Show more ({(list.length - shown).toLocaleString('en-US')} left)
          </Button>
        </div>
      )}
      <p className="muted font-note">
        Previews of fonts you have not downloaded are fetched once from Fontsource and cached; they are not added to your fonts. Hack is not in the Fontsource catalog: import its files from its official release if you want it.
      </p>
    </section>
  );
}
