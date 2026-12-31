import type { Preferences } from '../../../shared/contracts';
import { TELLS, tellsOn, type TellKind, type TellPlace, type TellSettings as Tells } from '../../../shared/tells';
import { onPhone } from '../device';
import { SettingsRow } from './SettingsControls';

const HOURS = { from: '23:00', to: '07:00' };
const Switch = ({ name, on, change }: { name: string; on: boolean; change: (on: boolean) => void }) => <input type="checkbox" role="switch" aria-label={name} checked={on} onChange={(e) => change(e.target.checked)} />;

/** What Milo tells when it isn't in front of the user, on which device, and when. */
export function TellSettings({ preferences, save }: { preferences: Preferences; save: (value: Partial<Preferences>) => void }) {
  const tells = preferences.tells || {};
  const put = (next: Partial<Tells>) => save({ tells: { ...tells, ...next } });
  const set = (place: TellPlace, kind: TellKind, on: boolean) => put({ [place]: { ...tells[place], [kind]: on } });
  const quiet = tells.quiet || null;
  return (
    <>
      <p className="group-description">What Milo tells you when it isn’t in front of you.</p>
      <section className="control-group" id="notifications" tabIndex={-1}>
        <div className="control-card tells">
          <div className="tell-row" aria-hidden="true"><span /><small>Computer</small><small>Phone</small></div>
          {TELLS.map((t) => (
            <div key={t.id} className="tell-row" role="group" aria-label={t.name}>
              <div><strong>{t.name}</strong><small>{t.about}</small></div>
              {(['computer', 'phone'] as const).map((place) => <Switch key={place} name={`${t.name}, on the ${place}`} on={tellsOn(preferences, place, t.id)} change={(on) => set(place, t.id, on)} />)}
            </div>
          ))}
        </div>
        <p className="group-description">{onPhone ? 'This phone' : 'Your phone'} asks your computer about every half hour while Milo is closed there, so news can come later than on the computer. Each phone also has one switch of its own, in the settings of its app.</p>
      </section>
      <section className="control-group">
        <h2>When</h2>
        <div className="control-card">
          <SettingsRow title="Quiet hours" description="Only questions that stop an agent come through.">
            <div className="tell-hours">
              {quiet && (['from', 'to'] as const).map((end) => <input key={end} type="time" required aria-label={end === 'from' ? 'Quiet from' : 'Quiet until'} value={quiet[end]} onChange={(e) => e.target.value && put({ quiet: { ...quiet, [end]: e.target.value } })} />)}
              <Switch name="Quiet hours" on={Boolean(quiet)} change={(on) => put({ quiet: on ? HOURS : null })} />
            </div>
          </SettingsRow>
          <SettingsRow title="Sound" description="The sound of Windows and of your phone.">
            <Switch name="Sound of notifications" on={tells.sound !== false} change={(sound) => put({ sound })} />
          </SettingsRow>
        </div>
      </section>
    </>
  );
}
