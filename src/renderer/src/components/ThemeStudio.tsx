import { useState } from 'react';
import { Palette, RotateCcw, Sparkles, Waves } from 'lucide-react';
import { defaultStudio, palettes, type ThemeStudio, type Tones } from '../../../shared/appearance';
import { lookName } from '../../../shared/looks';
import { request, useMilo } from '../state';
import { Button, Dialog } from './ui';
import { ChoiceSelect } from './ChoiceSelect';
import { MovingSettings } from './MovingSettings';
import { PaletteList } from './PaletteList';
import { SettingsGroup, useOpenPage } from './SettingsControls';

const TONES: [Tones, string, string][] = [
  ['triple', 'Three tones', 'Three'],
  ['dual', 'Two tones', 'Two'],
  ['single', 'One tone', 'One'],
];
const COUNT: Record<Tones, number> = { single: 1, dual: 2, triple: 3 };
const Swatches = ({ colors }: { colors: string[] }) => (
  <span className="palette-swatches" aria-hidden="true">
    {colors.map((color) => <i key={color} style={{ backgroundColor: color }} />)}
  </span>
);
export function ThemeStudioView() {
  const { data, studio, updateStudio, themeSaving, themeError, attempt, refresh } = useMilo();
  const [reset, setReset] = useState(false);
  const openPage = useOpenPage();
  /** Presets with another number of tones, looked at without changing the theme. */
  const [looking, setLooking] = useState<Tones | null>(null);
  const tones = looking ?? studio.accentMode;
  const count = COUNT[studio.accentMode];
  const update = <K extends keyof ThemeStudio>(key: K, value: ThemeStudio[K]) =>
    updateStudio({ [key]: value });
  return (
    <section className="theme-studio settings-section" aria-label="Milo Theme Studio">
      <span className={`theme-save-state ${themeError ? 'save-error' : ''}`} role="status">
        {themeError ? 'Not saved' : themeSaving ? 'Saving theme…' : 'Saved on this device'}
      </span>
      <fieldset className="studio-group">
        <legend>Appearance mode</legend>
        <div className="base-options">
          {(
            [
              ['dark', 'Dark'],
              ['light', 'Light'],
              ['black', 'True Black'],
              ['system', 'System'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={studio.base === value}
              className={studio.base === value ? 'selected' : ''}
              onClick={() => updateStudio({ base: value, ...((value === 'dark' || value === 'black') && { night: value }) })}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="studio-group">
        <legend>Theme presets</legend>
        <div className="palette-row">
          <label>
            Tones
            <ChoiceSelect below showIcon label="Number of tones" value={tones} options={TONES.map(([id, label]) => ({ id, label }))} change={(id) => setLooking(id as Tones)} />
          </label>
          <label>
            Theme
            <ChoiceSelect
              below showIcon label="Theme preset" value={studio.palette} none={lookName(studio.palette) || 'Choose one'}
              options={palettes.filter((p) => p.tones === tones).map((p) => ({ id: p.id, label: p.name, icon: <Swatches colors={p.colors.slice(0, COUNT[p.tones])} /> }))}
              change={(id) => {
                const palette = palettes.find((p) => p.id === id)!;
                setLooking(null);
                updateStudio({ palette: palette.id, colors: [...palette.colors], accentMode: palette.tones });
              }}
            />
          </label>
          <Button
            className="palette-custom" aria-pressed={studio.palette === 'custom'} title="Pick the colours yourself"
            onClick={() => {
              setLooking(null);
              if (studio.palette !== 'custom') update('palette', 'custom');
              openPage('accent-colours');
            }}
          >
            <Sparkles size={16} aria-hidden="true" /> Custom
          </Button>
        </div>
        <PaletteList chosen={() => setLooking(null)} />
      </fieldset>
      <MovingSettings />
      <SettingsGroup
        icon={<Palette size={20} />}
        title="Your own colours"
        id="accent-colours"
        description="Choose one, two or three accent colours yourself."
      >
        <fieldset className="studio-group">
          <legend>Number of colours</legend>
          <div className="base-options">
            {[...TONES].reverse().map(([mode, , label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={studio.accentMode === mode}
                onClick={() => updateStudio({ accentMode: mode, palette: 'custom' })}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="custom-color-controls">
            {studio.colors.slice(0, count).map((color, index) => (
              <label key={index}>
                <input
                  type="color"
                  aria-label={`${['Primary', 'Secondary', 'Tertiary'][index]} accent color`}
                  value={color}
                  onChange={(e) => {
                    const colors = [...studio.colors] as ThemeStudio['colors'];
                    colors[index] = e.target.value;
                    updateStudio({ colors, palette: 'custom' });
                  }}
                />
                <span>
                  {['Primary', 'Secondary', 'Tertiary'][index]}
                  <code>{color.toUpperCase()}</code>
                </span>
              </label>
            ))}
          </div>
          <p className="studio-help">
            Milo picks the text colours, so that everything stays readable.
          </p>
        </fieldset>
        <div className="theme-live-preview" aria-label="Live theme preview">
          <h3>Live preview</h3>
          <div className="preview-sidebar">Sidebar · {studio.palette}</div>
          <div className="preview-composer">
            Message Milo…{' '}
            <button type="button" className="button button-primary" tabIndex={-1}>
              Send
            </button>
          </div>
          <p>Readable text on your selected surface.</p>
          <div className="theme-sample-accent">
            <strong>Accent</strong>
            <span>Selected state</span>
          </div>
          <pre>
            <code>const theme = "{studio.palette}";</code>
          </pre>
        </div>
      </SettingsGroup>
      <SettingsGroup
        icon={<Waves size={20} />}
        title="Glass and motion"
        id="glass-motion"
        description="See-through panels, and how much things move."
      >
        <fieldset className="studio-group effects-controls">
          <legend>Effects</legend>
          <label>
            Glass intensity
            <select
              aria-label="Glass intensity"
              value={studio.glass}
              onChange={(e) => update('glass', e.target.value as ThemeStudio['glass'])}
            >
              <option value="off">Off</option>
              <option value="subtle">Subtle</option>
              <option value="frosted">Frosted</option>
            </select>
          </label>
          <label>
            Motion preference
            <select
              aria-label="Motion preference"
              value={data.preferences.motion}
              onChange={(e) =>
                void attempt(async () => {
                  await request('preferences.update', {
                    motion: e.target.value as 'system' | 'reduced',
                  });
                  await refresh();
                })
              }
            >
              <option value="system">Follow Windows</option>
              <option value="reduced">Always reduce motion</option>
            </select>
          </label>
        </fieldset>
        <p className="studio-help">
          When Windows asks for reduced motion, Milo follows it.
        </p>
      </SettingsGroup>
      <div className="settings-actions">
        <Button variant="ghost" onClick={() => setReset(true)}>
          <RotateCcw size={15} aria-hidden="true" />
          Reset theme
        </Button>
      </div>
      {reset && (
        <Dialog title="Reset theme?" close={() => setReset(false)}>
          <p>
            Restore the default appearance, palette, accents, moving background and effects. Fonts, zoom, workspace
            preferences and data stay unchanged.
          </p>
          <div className="dialog-actions">
            <Button onClick={() => setReset(false)}>Keep theme</Button>
            <Button
              variant="primary"
              onClick={() => {
                updateStudio({ ...defaultStudio, colors: [...defaultStudio.colors] });
                setReset(false);
              }}
            >
              Restore default theme
            </Button>
          </div>
        </Dialog>
      )}
      {themeError && (
        <div className="inline-error" role="alert">
          Theme preview is active, but saving failed: {themeError}{' '}
          <button className="arrow-link" onClick={() => updateStudio({})}>
            Retry saving
          </button>
        </div>
      )}
    </section>
  );
}
