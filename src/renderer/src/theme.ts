import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { resolveTheme, type ThemeStudio } from '../../shared/appearance';
const REST_AFTER_MS = 20_000;
/** What is shown now. */
export type Look = ReturnType<typeof resolveTheme>;
/** The colours as the variables that every style of Milo reads, for the window or for a small picture of it. */
export const variables = (resolved: Look): Record<string, string> => ({
  '--bg': resolved.background,
  '--sidebar': resolved.sidebar,
  '--surface': resolved.surface,
  '--raised': resolved.raised,
  '--code-bg': resolved.code,
  '--accent': resolved.primary,
  '--accent-2': resolved.secondary,
  '--accent-3': resolved.tertiary,
  '--accent-text': resolved.accentText,
  '--sage-text': resolved.secondaryText,
  ...Object.fromEntries(Object.entries(resolved.text).map(([tone, color]) => [`--${tone}`, color])),
  '--on-accent': resolved.onAccent,
  '--highest': resolved.highest,
  '--line': resolved.line,
  '--inverse': resolved.inverse,
  '--on-inverse': resolved.onInverse,
  '--primary-container': resolved.containers.primary,
  '--on-primary-container': resolved.containers.onPrimary,
  '--secondary-container': resolved.containers.secondary,
  '--on-secondary-container': resolved.containers.onSecondary,
  '--tertiary-container': resolved.containers.tertiary,
  '--on-tertiary-container': resolved.containers.onTertiary,
  '--danger-container': resolved.containers.danger,
  '--on-danger-container': resolved.containers.onDanger,
  '--milo-body': resolved.milo.body,
  '--milo-shade': resolved.milo.shade,
  '--milo-belly': resolved.milo.belly,
  '--milo-spikes': resolved.milo.spikes,
  '--glint': resolved.light.glint,
  '--cast': resolved.light.shadow,
  '--step': resolved.light.step,
  '--hollow': resolved.light.hollow,
});
/** Gives the window the colours of the theme, and returns them. */
export function useAppearance(studio: ThemeStudio, legacyReduced: boolean): Look {
  const [systemLight, setSystemLight] = useState(
    () => matchMedia('(prefers-color-scheme: light)').matches,
  );
  const [systemReduced, setSystemReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const light = matchMedia('(prefers-color-scheme: light)'),
      reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const updateLight = () => setSystemLight(light.matches),
      updateReduced = () => setSystemReduced(reduced.matches);
    let left: number | null = null;
    const visibility = async () => {
      // Behind another window or beside one you work in, Milo rests after a moment.
      left = document.hasFocus() ? null : (left ?? Date.now());
      const state = await window.milo?.invoke('window.state', undefined).catch(() => null);
      const resting =
        document.hidden || (left !== null && Date.now() - left > REST_AFTER_MS) || (state?.ok ? state.value.minimized || !state.value.visible : false);
      document.documentElement.dataset.paused = String(resting);
    };
    const nativeVisibility = setInterval(visibility, 1500);
    light.addEventListener('change', updateLight);
    reduced.addEventListener('change', updateReduced);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', visibility);
    window.addEventListener('focus', visibility);
    visibility();
    return () => {
      clearInterval(nativeVisibility);
      light.removeEventListener('change', updateLight);
      reduced.removeEventListener('change', updateReduced);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', visibility);
      window.removeEventListener('focus', visibility);
    };
  }, []);
  const { base, palette, accentMode, colors } = studio;
  const resolved = useMemo(() => resolveTheme(studio, systemLight), [base, palette, accentMode, colors.join(), systemLight]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const reduced = legacyReduced || systemReduced;
    for (const [key, value] of Object.entries({
      theme: resolved.base,
      palette: studio.palette,
      glass: studio.glass,
      reducedMotion: String(reduced),
    })) {
      if (root.dataset[key] !== value) root.dataset[key] = value;
    }
    for (const [key, value] of Object.entries(variables(resolved))) {
      if (root.style.getPropertyValue(key) !== value) root.style.setProperty(key, value);
    }
  }, [resolved, studio.palette, studio.glass, systemReduced, legacyReduced]);
  return resolved;
}
