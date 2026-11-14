import { useState, useEffect } from 'react';
import { Check, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import {
  ambientDuration,
  defaultStudio,
  palettes,
  type ThemeStudio,
} from '../../../shared/appearance';
import { request, useMilo } from '../state';
import { Button, SectionHeading, Dialog } from './ui';

export function ThemeStudioView() {
  const { data, studio, updateStudio, themeSaving, themeError, attempt, refresh } = useMilo();
  const [reset, setReset] = useState(false);
  const [systemReduced, setSystemReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setSystemReduced(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  const count = studio.accentMode === 'single' ? 1 : studio.accentMode === 'dual' ? 2 : 3;
  const update = <K extends keyof ThemeStudio>(key: K, value: ThemeStudio[K]) =>
    updateStudio({ [key]: value });
  return (
    <section className="theme-studio settings-section" aria-label="Milo Theme Studio">
      <SectionHeading title="Milo Theme Studio">
        <span className={`theme-save-state ${themeError ? 'save-error' : ''}`} role="status">
          {themeError ? 'Not saved' : themeSaving ? 'Saving theme…' : 'Saved on this device'}
        </span>
      </SectionHeading>
      <p className="studio-intro">
        Choose your appearance, palette and accents. Changes apply immediately.
      </p>
      <div className="studio-layout">
        <div className="studio-controls">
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
                  onClick={() => update('base', value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="studio-group">
            <legend>Theme presets</legend>
            <div className="palette-options">
              {palettes.map((palette) => (
                <button
                  key={palette.id}
                  className={`palette-option ${studio.palette === palette.id ? 'selected' : ''}`}
                  aria-label={`${palette.name} palette`}
                  aria-pressed={studio.palette === palette.id}
                  onClick={() => updateStudio({ palette: palette.id, colors: [...palette.colors] })}
                >
                  <span className="palette-swatches">
                    {palette.colors.map((color) => (
                      <i key={color} style={{ backgroundColor: color }} />
                    ))}
                  </span>
                  <span>
                    <strong>{palette.name}</strong>
                    <small>{palette.description}</small>
                  </span>
                  {studio.palette === palette.id && <Check size={12} />}
                </button>
              ))}
              <button
                className={`palette-option ${studio.palette === 'custom' ? 'selected' : ''}`}
                aria-label="Custom palette"
                aria-pressed={studio.palette === 'custom'}
                onClick={() => update('palette', 'custom')}
              >
                <span className="palette-swatches custom-swatches">
                  <Sparkles size={16} />
                </span>
                <span>
                  <strong>Custom</strong>
                  <small>Your own point of view</small>
                </span>
                {studio.palette === 'custom' && <Check size={12} />}
              </button>
            </div>
          </fieldset>
          <fieldset className="studio-group">
            <legend>Accent configuration</legend>
            <div className="base-options">
              {(['single', 'dual', 'triple'] as const).map((mode) => (
                <button
                  key={mode}
                  aria-pressed={studio.accentMode === mode}
                  onClick={() => update('accentMode', mode)}
                >
                  {mode.charAt(0).toUpperCase() + mode.slice(1)}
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
              Foreground and button text adapt to keep custom accents readable.
            </p>
          </fieldset>
          <details className="advanced-appearance">
            <summary>Advanced Appearance</summary>
            <fieldset className="studio-group effects-controls">
              <legend>Atmosphere & effects</legend>
              <label>
                Background
                <select
                  aria-label="Background style"
                  value={studio.background}
                  onChange={(e) =>
                    updateStudio({
                      background: e.target.value as ThemeStudio['background'],
                      ...(studio.background === 'solid' &&
                      e.target.value !== 'solid' &&
                      studio.gradientIntensity === 0
                        ? { gradientIntensity: 35 }
                        : {}),
                    })
                  }
                >
                  {[
                    ['solid', 'Solid'],
                    ['waves', 'Flowing Waves'],
                    ['aurora', 'Aurora'],
                    ['mesh', 'Mesh'],
                    ['radial', 'Radial'],
                  ].map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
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
                Ambient motion
                <select
                  aria-label="Ambient motion"
                  disabled={studio.background === 'solid'}
                  value={studio.motion}
                  onChange={(e) => update('motion', e.target.value as ThemeStudio['motion'])}
                >
                  <option value="off">Off</option>
                  <option value="subtle">Subtle</option>
                  <option value="normal">Normal</option>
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
              <label className="range-label">
                Gradient intensity<output>{studio.gradientIntensity}%</output>
                <input
                  type="range"
                  aria-label="Gradient intensity"
                  disabled={studio.background === 'solid'}
                  min={0}
                  max={100}
                  value={studio.gradientIntensity}
                  onChange={(e) => update('gradientIntensity', Number(e.target.value))}
                />
              </label>
              <label className="range-label">
                Animation speed<output>{ambientDuration(studio.animationSpeed)}s cycle</output>
                <input
                  type="range"
                  aria-label="Animation speed"
                  disabled={studio.background === 'solid' || studio.motion === 'off'}
                  min={10}
                  max={100}
                  value={studio.animationSpeed}
                  onChange={(e) => update('animationSpeed', Number(e.target.value))}
                />
              </label>
            </fieldset>
          </details>
        </div>
        <aside className="studio-preview-column">
          <div className="theme-live-preview" aria-label="Live theme preview">
            <div className="preview-atmosphere ambient-background" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            <h3>Live preview</h3>
            <div className="preview-sidebar">Sidebar · {studio.palette}</div>
            <div className="preview-composer">
              Message Milo…{' '}
              <button type="button" className="button button-primary" tabIndex={-1}>
                Send
              </button>
            </div>
            <p>Readable text on your selected surface.</p>
            <p role="status" className="studio-help">
              {systemReduced || data.preferences.motion === 'reduced'
                ? 'Reduced motion is active. The preview stays static for accessibility.'
                : studio.background === 'solid'
                  ? 'Solid stays static.'
                  : studio.motion === 'off'
                    ? 'Ambient motion is off.'
                    : `Live ${ambientDuration(studio.animationSpeed)}s cycle · intensity ${studio.gradientIntensity}%.`}
            </p>
            <div className="theme-sample-accent">
              <strong>Accent</strong>
              <span>Selected state</span>
            </div>
            <pre>
              <code>const theme = "{studio.palette}";</code>
            </pre>
          </div>
          <div className="contrast-note">
            <ShieldCheck size={16} />
            <p>
              Windows reduced-motion preferences always take priority. Backgrounds pause while the
              window is inactive or hidden. Solid disables background-only controls; motion Off
              keeps gradients static.
            </p>
          </div>
          <Button onClick={() => setReset(true)}>
            <RotateCcw size={13} />
            Reset theme
          </Button>
        </aside>
      </div>
      {reset && (
        <Dialog title="Reset theme?" close={() => setReset(false)}>
          <p>
            Restore the default appearance, palette, accents and effects. Fonts, zoom, workspace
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
