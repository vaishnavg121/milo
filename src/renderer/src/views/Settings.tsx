import { ThemeStudioView } from '../components/ThemeStudio';
import { HardDrive, Keyboard, ShieldCheck, Sparkles } from 'lucide-react';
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
      <ThemeStudioView />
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
                {info?.version || '0.4.1'}{' '}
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
              OpenCode sessions are available in Working Mode. Accounts, subscription quotas and
              automatic orchestration are connected. These arrive as independently tested
              milestones.
            </p>
            <span className="future-chips">
              OpenCode · v0.4 <i /> More integrations · Future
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
        Manual mode comes first. Agent providers and Jev orchestration are not connected in this
        version.
      </p>
    </div>
  );
}
