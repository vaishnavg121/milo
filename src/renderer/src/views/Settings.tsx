import { useState, useEffect, useRef } from 'react';
import { ModelDiagnostics } from '../components/ModelDiagnostics';
import { ThemeStudioView } from '../components/ThemeStudio';
import { HardDrive, Keyboard, ShieldCheck, Sparkles } from 'lucide-react';
import type { Preferences } from '../../../shared/contracts';
import { Button, PageHeader, SectionHeading } from '../components/ui';
import { request, useMilo } from '../state';
import { SettingsGroup, SettingsRow } from '../components/SettingsControls';
import { KeyboardShortcuts } from '../components/KeyboardShortcuts';
import { settingsSections, findSettings, type SettingsSection } from '../settingsRegistry';
export function SettingsView({
  openWorkspace,
  initialSection,
  sectionConsumed,
}: {
  openWorkspace?: () => void;
  initialSection?: string;
  sectionConsumed?: () => void;
}) {
  const { data, info, refresh, attempt, notify } = useMilo();
  const [section, setSection] = useState<SettingsSection>(
    () => (initialSection || data.preferences.settingsSection || 'general') as SettingsSection,
  );
  const [query, setQuery] = useState('');
  const results = findSettings(query);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    sectionConsumed?.();
  }, []);
  function navigate(next: SettingsSection, selector?: string) {
    setSection(next);
    setQuery('');
    void attempt(async () => {
      await request('preferences.update', { settingsSection: next });
      await refresh();
    });
    requestAnimationFrame(() => {
      scroll.current?.scrollTo(0, 0);
      if (selector) {
        const target = scroll.current?.querySelector<HTMLElement>(selector);
        if (target) {
          let parent = target.parentElement;
          while (parent) {
            if (parent instanceof HTMLDetailsElement) parent.open = true;
            parent = parent.parentElement;
          }
          target.scrollIntoView({ block: 'center' });
          target.focus({ preventScroll: true });
        }
      }
    });
  }

  const [pending, setPending] = useState<Partial<Preferences>>({});
  const preferences = { ...data.preferences, ...pending };
  const tools = preferences.workspaceTools || {
    editorFontSize: 14,
    terminalFontSize: 14,
    wordWrap: false,
  };
  const save = (value: Partial<Preferences>) => {
    setPending((current) => ({ ...current, ...value }));
    void attempt(async () => {
      try {
        await request('preferences.update', value);
        await refresh();
      } finally {
        setPending((current) => {
          const next = { ...current };
          for (const key of Object.keys(value) as (keyof Preferences)[])
            if (current[key] === value[key]) delete next[key];
          return next;
        });
      }
    });
  };
  return (
    <div className="settings-page page-enter">
      <PageHeader
        eyebrow="MILO"
        title="Settings"
        description="Appearance, models, workspace tools and local data."
      />
      <div className="settings-control-center">
        <aside className="settings-navigation">
          <label className="settings-find">
            <span>Find a Setting</span>
            <input
              type="search"
              aria-label="Find a Setting"
              placeholder="Search settings…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {query && (
            <div className="settings-search-results" aria-label="Settings search results">
              {results.length ? (
                results.map((result) => (
                  <button
                    key={result.label}
                    onClick={() => navigate(result.section, result.selector)}
                  >
                    <strong>{result.label}</strong>
                    <small>{settingsSections.find((s) => s[0] === result.section)?.[1]}</small>
                  </button>
                ))
              ) : (
                <p>No matching settings.</p>
              )}
            </div>
          )}
          <nav className="settings-categories" aria-label="Settings sections">
            {settingsSections.map(([id, label]) => (
              <Button key={id} aria-pressed={section === id} onClick={() => navigate(id)}>
                {label}
              </Button>
            ))}
          </nav>
          <select
            aria-label="Settings section"
            className="settings-mobile-navigation"
            value={section}
            onChange={(e) => navigate(e.target.value as SettingsSection)}
          >
            {settingsSections.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </aside>
        <div className="settings-content" ref={scroll}>
          <div hidden={section !== 'models'}>
            <ModelDiagnostics />
          </div>
          {
            <section className="settings-section" hidden={section !== 'workspace'}>
              <h2>Workspace & permissions</h2>
              <div className="workspace-preferences">
                <label>
                  Editor font size
                  <input
                    aria-label="Editor font size"
                    type="number"
                    min={11}
                    max={22}
                    value={tools.editorFontSize}
                    onChange={(e) =>
                      save({ workspaceTools: { ...tools, editorFontSize: Number(e.target.value) } })
                    }
                  />
                </label>
                <label>
                  Terminal font size
                  <input
                    aria-label="Terminal font size"
                    type="number"
                    min={10}
                    max={22}
                    value={tools.terminalFontSize}
                    onChange={(e) =>
                      save({
                        workspaceTools: { ...tools, terminalFontSize: Number(e.target.value) },
                      })
                    }
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={tools.wordWrap}
                    onChange={(e) =>
                      save({ workspaceTools: { ...tools, wordWrap: e.target.checked } })
                    }
                  />{' '}
                  Wrap editor lines
                </label>
              </div>
              <p>
                Chat denies agent tools. Work uses native OpenCode rules and explicit approvals.
                Build/Plan remains an independent agent selection.
              </p>
              <p>
                Monaco retains unsaved buffers and conflict detection. PowerShell terminals keep
                their sessions when hidden. Git status and diffs are read-only. Browser preview uses
                isolated, sandboxed web content with no Milo bridge.
              </p>
              <Button onClick={openWorkspace}>Open work tools</Button>
            </section>
          }
          <div hidden={section !== 'appearance'}>
            <ThemeStudioView />
          </div>
          <div hidden={section !== 'general'}>
            <SettingsGroup title="Interface" description="Make Milo comfortable on your display.">
              <SettingsRow
                title="Interface font"
                description="Use system fonts available on Windows."
              >
                <select
                  aria-label="Interface font"
                  value={preferences.fontFamily || 'system'}
                  onChange={(e) =>
                    save({ fontFamily: e.target.value as Preferences['fontFamily'] })
                  }
                >
                  <option value="system">System UI</option>
                  <option value="segoe">Segoe UI</option>
                  <option value="arial">Arial</option>
                </select>
              </SettingsRow>
              <SettingsRow
                title="Application zoom"
                description="Ctrl+Plus and Ctrl+Minus adjust zoom; Ctrl+0 resets it."
              >
                <select
                  aria-label="Application zoom"
                  value={preferences.zoomFactor || 1}
                  onChange={(e) => save({ zoomFactor: Number(e.target.value) })}
                >
                  {[0.8, 0.9, 1, 1.1, 1.25, 1.5].map((z) => (
                    <option key={z} value={z}>
                      {z * 100}%
                    </option>
                  ))}
                </select>
              </SettingsRow>
              <SettingsRow
                title="Compact sidebar"
                description="Collapse the main sidebar to leave more space for work."
              >
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="Compact sidebar"
                  checked={preferences.sidebarCollapsed}
                  onChange={(e) => save({ sidebarCollapsed: e.target.checked })}
                />
              </SettingsRow>
            </SettingsGroup>
            <SettingsGroup title="Conversation behavior">
              <SettingsRow
                title="Send with Enter"
                description="Enter sends an AI message or saves a local note. Shift+Enter adds a line. Ctrl+Enter always submits."
              >
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="Send with Enter"
                  checked={preferences.sendWithEnter}
                  onChange={(e) => save({ sendWithEnter: e.target.checked })}
                />
              </SettingsRow>
              <SettingsRow
                title="Draft retention"
                description="Unsent conversation drafts are saved locally as you type, including when switching views."
              >
                <span className="settings-status">Always enabled</span>
              </SettingsRow>
            </SettingsGroup>
            <KeyboardShortcuts />
          </div>
          <section
            className="settings-section"
            hidden={section !== 'privacy' && section !== 'advanced'}
          >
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
                    {info?.version || '0.5.0'}{' '}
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
        </div>
      </div>
    </div>
  );
}
