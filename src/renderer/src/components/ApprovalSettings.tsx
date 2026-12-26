import { APPROVAL_LEVELS, approvalLevelText, type ApprovalLevel } from '../../../shared/approvalLevels';
import { ShieldCheck } from 'lucide-react';
import { SettingsGroup } from './SettingsControls';

/** How often agents stop for approval in Work mode: one choice for every agent (v0.11.0). */
export function ApprovalSettings({ level, onChange }: { level: ApprovalLevel; onChange: (level: ApprovalLevel) => void }) {
  return (
    <div id="approval-level">
      <SettingsGroup icon={<ShieldCheck size={20} />} status={approvalLevelText[level].name} title="Approvals in Work mode" description="One choice for every agent, from its next action. Questions from an agent always wait for you.">
        <div className="approval-levels" role="radiogroup" aria-label="Approvals in Work mode">
          {APPROVAL_LEVELS.map((l) => (
            <label key={l} className="approval-level" data-selected={l === level}>
              <input type="radio" name="approval-level" value={l} checked={l === level} onChange={() => onChange(l)} />
              <span>
                <strong>{approvalLevelText[l].name}</strong>
                <small>{approvalLevelText[l].description}</small>
              </span>
            </label>
          ))}
        </div>
        {level === 'serious' && (
          <p className="approval-note" role="note">
            This is not a sandbox. A project script or test can do anything your Windows account can, so choose this only for projects you trust.
          </p>
        )}
      </SettingsGroup>
    </div>
  );
}
