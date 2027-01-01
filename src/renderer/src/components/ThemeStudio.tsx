import { useState, type ReactNode } from 'react';
import { Palette, RotateCcw, Waves } from 'lucide-react';
import { defaultStudio, type ThemeStudio, type Tones } from '../../../shared/appearance';
import { request, useMilo } from '../state';
import { Button, Dialog } from './ui';
import { LookChooser, SmallLook } from './LookChooser';
import { MovingSettings } from './MovingSettings';
import { SettingsGroup, SettingsRow, useOpenPage } from './SettingsControls';

const TONES: [Tones, string][] = [['single', 'One'], ['dual', 'Two'], ['triple', 'Three']];
const COUNT: Record<Tones, number> = { single: 1, dual: 2, triple: 3 };
export function ThemeStudioView({ children }: { /** The other pages of Appearance. */ children?: ReactNode }) {
  const { data, studio, updateStudio, themeSaving, themeError, attempt, refresh } = useMilo();
  const [reset, setReset] = useState(false);
  const openPage = useOpenPage();
  const count = COUNT[studio.accentMode];
  const update = <K extends keyof ThemeStudio>(key: K, value: ThemeStudio[K]) =>
    updateStudio({ [key]: value });
  return (
    <section className="theme-studio settings-section" aria-label="Milo Theme Studio">
      <LookChooser
        own={() => {
          if (studio.palette !== 'custom') update('palette', 'custom');
          openPage('accent-colours');
        }}
      />
      <h3 className="page-list-title">More</h3>
      <MovingSettings />
      <SettingsGroup
        icon={<Palette size={20} />}
        title="Your own colours"
        id="accent-colours"
        description="Choose one, two or three accent colours yourself."
      >
        <SmallLook />
        <SettingsRow title="Number of colours">
          <div className="base-options" role="group" aria-label="Number of colours">
            {TONES.map(([mode, label]) => (
              <button key={mode} type="button" aria-pressed={studio.accentMode === mode} onClick={() => updateStudio({ accentMode: mode, palette: 'custom' })}>{label}</button>
            ))}
          </div>
        </SettingsRow>
        {studio.colors.slice(0, count).map((color, index) => (
          <SettingsRow key={index} title={['First colour', 'Second colour', 'Third colour'][index]} description={index ? undefined : 'Milo picks the text colours, so that everything stays readable.'}>
            <label className="colour-pick">
              <code>{color.toUpperCase()}</code>
              <input
                type="color" aria-label={`${['Primary', 'Secondary', 'Tertiary'][index]} accent color`} value={color}
                onChange={(e) => {
                  const colors = [...studio.colors] as ThemeStudio['colors'];
                  colors[index] = e.target.value;
                  updateStudio({ colors, palette: 'custom' });
                }}
              />
            </label>
          </SettingsRow>
        ))}
      </SettingsGroup>
      <SettingsGroup
        icon={<Waves size={20} />}
        title="Glass and motion"
        id="glass-motion"
        description="See-through panels, and how much things move."
      >
        <SettingsRow title="Glass" description="How much shows through menus and panels.">
          <select aria-label="Glass intensity" value={studio.glass} onChange={(e) => update('glass', e.target.value as ThemeStudio['glass'])}>
            <option value="off">Off</option>
            <option value="subtle">Subtle</option>
            <option value="frosted">Frosted</option>
          </select>
        </SettingsRow>
        <SettingsRow title="Motion" description="When Windows asks for reduced motion, Milo follows it.">
          <select
            aria-label="Motion preference" value={data.preferences.motion}
            onChange={(e) => void attempt(async () => {
              await request('preferences.update', { motion: e.target.value as 'system' | 'reduced' });
              await refresh();
            })}
          >
            <option value="system">Follow Windows</option>
            <option value="reduced">Always reduce motion</option>
          </select>
        </SettingsRow>
      </SettingsGroup>
      {children}
      <div className="settings-actions">
        <Button onClick={() => setReset(true)}>
          <RotateCcw size={15} aria-hidden="true" />
          Reset theme
        </Button>
        <span className="theme-save-state" role="status">
          {themeError ? 'Not saved' : themeSaving ? 'Saving theme…' : 'Saved on this device'}
        </span>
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
          <p>{themeError}</p>
          <Button onClick={() => updateStudio({})}>Save again</Button>
        </div>
      )}
    </section>
  );
}
