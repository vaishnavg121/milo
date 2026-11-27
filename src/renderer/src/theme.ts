import { useEffect, useLayoutEffect, useState } from 'react';
import {
  ambientDuration,
  readableAccent,
  resolveTheme,
  type ThemeStudio,
} from '../../shared/appearance';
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
    const suspended = new Map<Animation, number>();
    const visibility = async () => {
      const state = await window.milo?.invoke('window.state', undefined).catch(() => null);
      const paused =
        document.hidden || (state?.ok ? state.value.minimized || !state.value.visible : false);
      const root = document.documentElement;
      root.dataset.paused = String(paused);
      if (paused) {
        for (const layer of document.querySelectorAll('.ambient-background i'))
          for (const animation of layer.getAnimations()) {
            if (suspended.has(animation)) continue;
            suspended.set(animation, animation.playbackRate);
            animation.pause();
            // A hidden Chromium view may not deliver the frame that commits a
            // pending CSS pause. A zero rate also freezes its timeline immediately.
            animation.playbackRate = 0;
          }
      } else {
        for (const [animation, rate] of suspended) {
          animation.playbackRate = rate;
          if (
            root.dataset.motion !== 'off' &&
            root.dataset.background !== 'solid' &&
            animation.playState !== 'idle'
          )
            animation.play();
        }
        suspended.clear();
      }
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
    // Separate from Theme Studio's background motion (default off): only the user's or Windows'
    // reduced-motion preference removes movement from interface feedback.
    root.dataset.reducedMotion = legacyReduced || systemReduced ? 'true' : 'false';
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
      String(Math.sqrt(studio.gradientIntensity / 100) * (resolved.base === 'light' ? 0.26 : 0.44)),
    );
    root.style.setProperty('--ambient-duration', `${ambientDuration(studio.animationSpeed)}s`);
  }, [studio, systemLight, systemReduced, legacyReduced]);
}
