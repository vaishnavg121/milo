import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TYPOGRAPHY,
  RECOMMENDED_FONTS,
  TYPOGRAPHY_LIMITS,
  normalizeTypography,
  type FontCategory,
  type InstalledFont,
  type Typography,
} from '../../../shared/typography';
import { request, useMilo } from '../state';
import { Button } from './ui';
import { SettingsGroup, SettingsRow } from './SettingsControls';

const CATEGORY: Record<FontCategory, { title: string; label: string; description: string; mono: boolean }> = {
  ui: { title: 'Interface font', label: 'Interface font family', description: 'Sidebar, Settings, buttons, menus and dialogs.', mono: false },
  chat: { title: 'Conversation font', label: 'Conversation font family', description: 'Main Chat and Side Chat messages, Markdown and the composer.', mono: false },
  code: { title: 'Code font', label: 'Code font family', description: 'Code blocks, the editor and diffs.', mono: true },
  terminal: { title: 'Terminal font', label: 'Terminal font family', description: 'The workspace terminal.', mono: true },
};

/** A searchable list of installed families; recommended fonts (and monospace ones for code) first. */
function FontPicker({ category, value, fonts, onChange }: { category: FontCategory; value: string | null; fonts: InstalledFont[] | null; onChange: (family: string | null) => void }) {
  const [query, setQuery] = useState('');
  const meta = CATEGORY[category];
  const installed = useMemo(() => new Set((fonts || []).map((f) => f.family)), [fonts]);
  const ordered = useMemo(() => {
    const list = fonts || [];
    const rank = (f: InstalledFont) => {
      const r = RECOMMENDED_FONTS.indexOf(f.family);
      return (meta.mono && !f.monospace ? 100 : 0) + (r >= 0 ? r : 50);
    };
    return [...list].sort((a, b) => rank(a) - rank(b) || a.family.localeCompare(b.family));
  }, [fonts, meta.mono]);
  const needle = query.trim().toLowerCase();
  const shown = needle ? ordered.filter((f) => f.family.toLowerCase().includes(needle)) : ordered;
  const missing = value && fonts && !installed.has(value);
  return (
    <div className="font-picker">
      <input type="search" aria-label={`Search ${meta.title.toLowerCase()}s`} placeholder="Search installed fonts…" value={query} onChange={(e) => setQuery(e.target.value)} />
      <select aria-label={meta.label} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">Default ({meta.mono ? 'Cascadia / Consolas' : 'Segoe UI'})</option>
        {value && !shown.some((f) => f.family === value) && <option value={value}>{value}{missing ? ' (not installed)' : ''}</option>}
        {shown.slice(0, 400).map((f) => (
          <option key={f.family} value={f.family} style={{ fontFamily: `"${f.family}"` }}>
            {f.family}{f.monospace ? ' · monospace' : ''}{f.styles.length > 1 ? ` · ${f.styles.length} styles` : ''}
          </option>
        ))}
      </select>
      <span className={`font-status${missing ? ' is-missing' : ''}`} role="status">
        {!fonts ? 'Reading installed fonts…' : missing ? `${value} is not installed here: the default is used.` : value ? `${value} · installed` : `${shown.length} installed fonts`}
      </span>
    </div>
  );
}

/** Appearance → Typography: four independent font choices, live preview, persisted in preferences. */
export function TypographySettings() {
  const { data, attempt, refresh } = useMilo();
  const t = normalizeTypography(data.preferences.typography);
  const [fonts, setFonts] = useState<InstalledFont[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    void request('fonts.list', undefined)
      .then((r) => {
        setFonts(r.fonts);
        setError(r.error);
      })
      .catch((e) => setError((e as Error).message));
  }, []);
  // Quick successive changes merge into the latest value (not the one from the last render),
  // so choosing several fonts in a row never loses an earlier choice.
  const latest = useRef(t);
  const pending = useRef(0);
  const saved = JSON.stringify(t);
  // Adopt the stored value only when no save of ours is still on its way (it may be older than ours).
  useEffect(() => {
    if (!pending.current) latest.current = JSON.parse(saved);
  }, [saved]);
  const update = (typography: Typography) => {
    latest.current = typography;
    pending.current++;
    void attempt(async () => {
      try {
        await request('preferences.update', { typography });
      } finally {
        pending.current--;
      }
      if (!pending.current) await refresh();
    });
  };
  const save = (change: Partial<Typography>) => update({ ...latest.current, ...change });
  const comic = fonts?.some((f) => f.family === 'Comic Sans MS');
  return (
    <SettingsGroup title="Typography" id="typography" description="Fonts installed on this computer, for each part of Milo. Changes apply immediately and are kept after a restart. Milo does not download or bundle fonts.">
      {(['ui', 'chat', 'code', 'terminal'] as FontCategory[]).map((c) => (
        <SettingsRow key={c} title={CATEGORY[c].title} description={CATEGORY[c].description}>
          <FontPicker category={c} value={t[c]} fonts={fonts} onChange={(family) => save({ [c]: family } as Partial<Typography>)} />
        </SettingsRow>
      ))}
      <SettingsRow title="Conversation text size" description={`${TYPOGRAPHY_LIMITS.chatSize[0]}–${TYPOGRAPHY_LIMITS.chatSize[1]} pixels. Interface size follows Application zoom.`}>
        <input type="number" aria-label="Conversation text size" min={TYPOGRAPHY_LIMITS.chatSize[0]} max={TYPOGRAPHY_LIMITS.chatSize[1]} value={t.chatSize} onChange={(e) => e.target.value && save({ chatSize: Math.round(Number(e.target.value)) })} />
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
                <option key={v} value={v}>{label.split(' ')[0]} {v}</option>
              ))}
          </select>
        ))}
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
        <pre className="preview-code">{'function add(a, b) {\n  return a + b; // code font\n}'}</pre>
        <pre className="preview-terminal">{'PS C:\\project> pnpm test\n✔ 12 passed (terminal font)'}</pre>
      </div>
      <div className="settings-actions">
        {comic && (
          <Button title="Comic Sans MS for the interface and conversations; code and terminal keep their fonts" onClick={() => save({ ui: 'Comic Sans MS', chat: 'Comic Sans MS' })}>Use Comic Sans MS</Button>
        )}
        {t.ui && <Button onClick={() => save({ chat: t.ui, code: t.ui, terminal: t.ui })}>Apply interface font to all</Button>}
        <Button data-tone="destructive" onClick={() => update(DEFAULT_TYPOGRAPHY)}>Reset fonts</Button>
      </div>
      {error && <p className="muted">{error}</p>}
    </SettingsGroup>
  );
}
