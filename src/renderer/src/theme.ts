import { useEffect, useLayoutEffect, useState } from 'react';
import {
  ambientDuration,
  ambientEase,
  resolveTheme,
  type ThemeStudio,
} from '../../shared/appearance';
const REST_AFTER_MS = 20_000;
/** Longer than any spring in interaction.css. */
const HOLD_MS = 600;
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
    let left: number | null = null,
      resting = false,
      held = false,
      release: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      const root = document.documentElement;
      if (resting || held) {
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
    // While a menu, button or message moves, every frame would redraw the background behind it as
    // well. Holding the slow background for that moment is not visible and halves the work.
    const hold = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('.ambient-background')) return;
      clearTimeout(release);
      release = setTimeout(() => {
        held = false;
        sync();
      }, HOLD_MS);
      if (held) return;
      held = true;
      sync();
    };
    const visibility = async () => {
      // Behind another window or beside one you work in, the background rests after a moment.
      left = document.hasFocus() ? null : (left ?? Date.now());
      const state = await window.milo?.invoke('window.state', undefined).catch(() => null);
      resting =
        document.hidden || (left !== null && Date.now() - left > REST_AFTER_MS) || (state?.ok ? state.value.minimized || !state.value.visible : false);
      document.documentElement.dataset.paused = String(resting);
      sync();
    };
    const nativeVisibility = setInterval(visibility, 1500);
    light.addEventListener('change', updateLight);
    reduced.addEventListener('change', updateReduced);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', visibility);
    window.addEventListener('focus', visibility);
    document.addEventListener('transitionrun', hold);
    document.addEventListener('animationstart', hold);
    visibility();
    return () => {
      clearTimeout(release);
      document.removeEventListener('transitionrun', hold);
      document.removeEventListener('animationstart', hold);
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
    // Separate from Theme Studio's background motion: only the user's or Windows'
    // reduced-motion preference removes movement from interface feedback.
    const reduced = legacyReduced || systemReduced;
    for (const [key, value] of Object.entries({
      theme: resolved.base,
      palette: studio.palette,
      background: studio.background,
      glass: studio.glass,
      motion: reduced ? 'off' : studio.motion,
      reducedMotion: String(reduced),
    })) {
      if (root.dataset[key] !== value) root.dataset[key] = value;
    }
    for (const [key, value] of Object.entries({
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
      '--gradient-opacity': String(resolved.gradientOpacity),
      '--ambient-duration': `${ambientDuration(studio.animationSpeed)}s`,
      '--ambient-ease': ambientEase(ambientDuration(studio.animationSpeed)),
    })) {
      if (root.style.getPropertyValue(key) !== value) root.style.setProperty(key, value);
    }
  }, [studio, systemLight, systemReduced, legacyReduced]);
}
