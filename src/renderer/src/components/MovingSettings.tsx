import { Shuffle } from 'lucide-react';
import { SPREAD_MS, type Moving } from '../../../shared/appearance';
import { onPhone } from '../device';
import { useMilo } from '../state';
import { setPhoneMoving, usePhoneMoving } from './phoneMoving';
import { SettingsGroup, SettingsRow } from './SettingsControls';

function Choice<T extends string>({ label, value, options, change }: { label: string; value: T; options: readonly (readonly [T, string])[]; change: (value: T) => void }) {
  return (
    <div className="base-options" role="group" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} className={value === id ? 'selected' : ''} onClick={() => change(id)}>{name}</button>
      ))}
    </div>
  );
}

/** The phone keeps for itself whether its start page moves; what moves is the same on both. */
export function useMoving() {
  const { studio, updateStudio } = useMilo();
  const phone = usePhoneMoving();
  const set = (patch: Partial<Moving>) => updateStudio({ moving: { ...studio.moving, ...patch } });
  return {
    on: onPhone ? phone : studio.moving.on,
    set,
    turn: (on: boolean, patch: Partial<Moving> = {}) => {
      if (!onPhone) return set({ ...patch, on });
      setPhoneMoving(on);
      if (Object.keys(patch).length) set(patch);
    },
  };
}

export function MovingSettings() {
  const { studio, updateStudio } = useMilo();
  const { moving, change } = studio;
  const { on, turn, set } = useMoving();
  return (
    <SettingsGroup icon={<Shuffle size={20} />} title="Movement" id="moving-background" description="How strong, fine and fast the dots are, and how long light and dark take to change.">
      <SettingsRow title="Moving background" description={onPhone ? 'On this phone. It holds still when the battery runs low.' : 'It holds still while you type or scroll, when another window is in front, and when the battery runs low.'}>
        <input type="checkbox" role="switch" aria-label="Moving background" checked={on} onChange={(e) => turn(e.target.checked)} />
      </SettingsRow>
      <SettingsRow title="Strength" description="Behind words the dots are always quieter."><Choice label="Strength" value={moving.strength} options={[['calm', 'Calm'], ['full', 'Full']]} change={(strength) => set({ strength })} /></SettingsRow>
      <SettingsRow title="Dots"><Choice label="Dots" value={moving.dots} options={[['fine', 'Fine'], ['finer', 'Finer']]} change={(dots) => set({ dots })} /></SettingsRow>
      <SettingsRow title="Speed"><Choice label="Speed" value={moving.speed} options={[['slow', 'Slow'], ['normal', 'Normal']]} change={(speed) => set({ speed })} /></SettingsRow>
      <SettingsRow title="Change of light and dark" description="How long it takes.">
        <Choice label="How long it takes" value={change.time} options={(Object.keys(SPREAD_MS) as (keyof typeof SPREAD_MS)[]).map((id) => [id, `${{ quick: 'Quick', slow: 'Slow', 'very-slow': 'Very slow' }[id]}`] as const)} change={(time) => updateStudio({ change: { ...change, time } })} />
      </SettingsRow>
    </SettingsGroup>
  );
}
