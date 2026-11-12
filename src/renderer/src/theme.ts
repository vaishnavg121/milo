import { useEffect, useLayoutEffect, useState } from 'react';
import { ambientDuration, readableAccent, resolveTheme, type ThemeStudio } from '../../shared/appearance';
export function useAppearance(studio: ThemeStudio, legacyReduced: boolean) {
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
    const visibility = async () => {
      const state = await window.milo?.invoke('window.state', undefined).catch(() => null);
      document.documentElement.dataset.paused = String(
        document.hidden ||
          (state?.ok
            ? state.value.minimized || !state.value.visible || !state.value.focused
            : !document.hasFocus()),
      );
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
  useLayoutEffect(() => {
    const root = document.documentElement,
      resolved = resolveTheme(studio, systemLight);
    root.dataset.theme = resolved.base;
    root.dataset.palette = studio.palette;
    root.dataset.background = studio.background;
    root.dataset.glass = studio.glass;
    root.dataset.motion = legacyReduced || systemReduced ? 'off' : studio.motion;
    for (const [key, value] of Object.entries({
      bg: resolved.background,
      sidebar: resolved.sidebar,
      surface: resolved.surface,
      raised: resolved.raised,
      'code-bg': resolved.code,
    }))
      root.style.setProperty(`--${key}`, value);
    root.style.setProperty('--accent', resolved.primary);
    root.style.setProperty('--accent-2', resolved.secondary);
    root.style.setProperty('--accent-3', resolved.tertiary);
    root.style.setProperty('--accent-text', resolved.accentText);
    root.style.setProperty('--sage-text', readableAccent(resolved.secondary, resolved.surface));
    root.style.setProperty('--on-accent', resolved.onAccent);
    root.style.setProperty(
      '--gradient-opacity',
      String((studio.gradientIntensity / 100) * (resolved.base === 'light' ? 0.54 : 0.82)),
    );
    root.style.setProperty('--ambient-duration', `${ambientDuration(studio.animationSpeed)}s`);
  }, [studio, systemLight, systemReduced, legacyReduced]);
}
