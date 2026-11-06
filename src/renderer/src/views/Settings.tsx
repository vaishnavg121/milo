import {
  Check,
  ChevronRight,
  CircleHelp,
  HardDrive,
  Info,
  Keyboard,
  Monitor,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { Preferences } from '../../../shared/contracts';
import { Button, PageHeader, SectionHeading } from '../components/ui';
import { request, useMilo } from '../state';
export function SettingsView() {
  const { data, info, refresh, attempt, notify } = useMilo();
  const save = (value: Partial<Preferences>) =>
    void attempt(async () => {
      await request('preferences.update', value);
      await refresh();
    });
  return (
    <div className="settings-page page-enter">
      <PageHeader
        eyebrow="MAKE YOURSELF AT HOME"
        title="Settings"
        description="A few thoughtful choices. A space that feels like yours."
      />
      <section className="settings-section">
        <SectionHeading title="Appearance" />
        <div className="settings-card">
          <div className="setting-description">
            <Palette size={18} />
            <div>
              <h3>Choose your atmosphere</h3>
              <p>Two quiet takes on a dark workspace.</p>
            </div>
          </div>
          <div className="theme-options">
            {(['obsidian', 'warm'] as const).map((theme) => (
              <button
                key={theme}
                className={`theme-option ${theme} ${data.preferences.theme === theme ? 'selected' : ''}`}
                onClick={() => save({ theme })}
                aria-pressed={data.preferences.theme === theme}
              >
                <span className="theme-preview">
                  <i />
                  <span>
                    <b />
                    <b />
                    <b />
                  </span>
                </span>
                <span>
                  {theme === 'obsidian' ? 'Obsidian' : 'Warm graphite'}
                  {data.preferences.theme === theme && <Check size={13} />}
                </span>
              </button>
            ))}
          </div>
          <div className="setting-row">
            <div>
              <h3>Reduced motion</h3>
              <p>System follows Windows. Reduced keeps transitions still.</p>
            </div>
            <select
              aria-label="Motion preference"
              value={data.preferences.motion}
              onChange={(e) => save({ motion: e.target.value as Preferences['motion'] })}
            >
              <option value="system">Follow system</option>
              <option value="reduced">Reduce motion</option>
            </select>
          </div>
        </div>
      </section>
      <section className="settings-section">
        <SectionHeading title="Everyday preferences" />
        <div className="settings-card">
          <label className="setting-row">
            <div>
              <h3>Save notes with Enter</h3>
              <p>Use Shift+Enter for a new line. Ctrl+Enter always saves.</p>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={data.preferences.sendWithEnter}
              onChange={(e) => save({ sendWithEnter: e.target.checked })}
            />
          </label>
          <label className="setting-row">
            <div>
              <h3>Compact sidebar</h3>
              <p>More room for the work in front of you.</p>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={data.preferences.sidebarCollapsed}
              onChange={(e) => save({ sidebarCollapsed: e.target.checked })}
            />
          </label>
        </div>
      </section>
      <section className="settings-section">
        <SectionHeading title="Local data & application" />
        <div className="settings-card">
          <div className="setting-description">
            <HardDrive size={19} />
            <div>
              <h3>Everything has a local home</h3>
              <p>SQLite database and desktop preferences are stored here.</p>
              <code className="data-directory">{info?.dataDirectory || 'Loading…'}</code>
              <Button
                variant="ghost"
                disabled={!info}
                onClick={() =>
                  void attempt(async () => {
                    await request('clipboard.write', { text: info!.dataDirectory });
                    notify('Data directory copied.');
                  })
                }
              >
                Copy path
              </Button>
            </div>
          </div>
          <div className="build-facts">
            <span>
              Milo
              <strong>
                {info?.version || '0.1.0'}{' '}
                <small>{info?.packaged ? 'Packaged desktop' : 'Development build'}</small>
              </strong>
            </span>
            <span>
              Electron<strong>{info?.electron}</strong>
            </span>
            <span>
              Chromium<strong>{info?.chromium}</strong>
            </span>
            <span>
              Node.js<strong>{info?.node}</strong>
            </span>
          </div>
        </div>
      </section>
      <section className="settings-section">
        <SectionHeading title="Integration readiness" />
        <div className="integration-setting">
          <ShieldCheck size={20} />
          <div>
            <h3>Local foundations: ready</h3>
            <p>
              No agent providers, accounts, models, quotas, or automatic orchestration are
              connected. These arrive as independently tested milestones.
            </p>
            <span className="future-chips">
              Agents · M1C <i /> Accounts & models · M1F <i /> Jev Auto mode · M2
            </span>
          </div>
        </div>
      </section>
      <div className="keyboard-reference">
        <Keyboard size={16} />
        <span>
          <kbd>Ctrl K</kbd> search
        </span>
        <span>
          <kbd>Ctrl N</kbd> new chat
        </span>
        <span>
          <kbd>Ctrl ,</kbd> settings
        </span>
        <span>
          <kbd>Ctrl Shift H</kbd> home
        </span>
      </div>
    </div>
  );
}
export function FutureView({ kind }: { kind: 'workspace' | 'agents' }) {
  const workspace = kind === 'workspace';
  return (
    <div className="future-page page-enter">
      <span className="future-orbit">
        <span />
        <span />
        <span />
        <Sparkles size={30} />
      </span>
      <span className="eyebrow">THE NEXT CHAPTER</span>
      <h1>{workspace ? 'One space. The whole workflow.' : 'Your tools. Working together.'}</h1>
      <p>
        {workspace
          ? 'The working space will connect your files, editor, terminal, browser, and Git. Your projects and conversations already have their place.'
          : 'Milo will bring your coding agents into one thoughtful workflow. Every integration will be real, permission-aware, and independently tested.'}
      </p>
      <span className="roadmap-badge">
        {workspace
          ? 'Available in M1B · not enabled in this version'
          : 'Integrations begin in M1C · no agents connected'}
      </span>
      <div className="roadmap-list">
        {(workspace
          ? [
              [
                'M1B',
                'A working development space',
                'Files, Monaco editor, terminal, browser, and Git.',
              ],
              ['M1C', 'OpenCode, connected', 'Session streaming, permissions, and cancellation.'],
            ]
          : [
              ['M1C', 'OpenCode', 'The first real provider integration.'],
              ['M1D', 'Antigravity', 'Agent sessions and switching workflows.'],
              ['M1E', 'Codex & Cursor', 'Subject to supported integration interfaces.'],
              ['M1F', 'Accounts & models', 'Authorized profiles, selection, and account health.'],
            ]
        ).map(([milestone, name, description]) => (
          <div key={milestone}>
            <span>{milestone}</span>
            <p>
              <strong>{name}</strong>
              <small>{description}</small>
            </p>
            <span className="not-enabled">Planned</span>
          </div>
        ))}
      </div>
      <p className="future-footnote">
        Manual mode comes first. Jev-powered Auto mode requires future API access and is not part of
        M1A.
      </p>
    </div>
  );
}
