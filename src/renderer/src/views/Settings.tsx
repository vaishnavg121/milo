import { sure } from '../components/Asks';
import { zoomSteps } from '../../../shared/zoom';
import { useState, useEffect, useRef } from 'react';
import { CircleArrowUp, Code2, Footprints, Globe, MessagesSquare, Monitor, Mountain, PanelsTopLeft, Power, ShieldCheck, SquareTerminal } from 'lucide-react';
import { ModelDiagnostics } from '../components/ModelDiagnostics';
import { AntigravitySettings } from '../components/AntigravitySettings';
import { CliRuntimeSettings } from '../components/CliRuntimeSettings';
import { JevSettings } from '../components/JevSettings';
import { PerformanceSettings } from '../components/PerformanceSettings';
import { ProjectIntelSettings } from '../components/ProjectIntelSettings';
import { MemorySettings } from '../components/MemorySettings';
import { VoiceSettings } from '../components/VoiceSettings';
import { PhoneSettings } from '../components/PhoneSettings';
import { SharingSettings } from '../components/SharingSettings';
import { TypographySettings } from '../components/TypographySettings';
import { ApprovalSettings } from '../components/ApprovalSettings';
import { SkillSettings } from '../components/Skills';
import { FreeModels } from '../components/FreeModels';
import { MediaSettings } from '../components/MediaSettings';
import { LimitSettings } from '../components/LimitControl';
import { PluginSettings } from '../components/PluginSettings';
import { ConnectionManager } from '../components/ConnectionManager';
import { TellSettings } from '../components/TellSettings';
import { UsagePage } from '../components/UsagePage';
import {
  ActiveConnection,
  ProviderInformation,
  UsageSettings,
} from '../components/RuntimeSettings';
import type { CodingRuntime } from '../../../shared/antigravity';
import { ThemeStudioView } from '../components/ThemeStudio';
import type { Preferences } from '../../../shared/contracts';
import { PickMenu } from '../components/PickMenu';
import { Button, PageHeader, Dialog } from '../components/ui';
import { request, useMilo } from '../state';
import { SettingsGroup, SettingsPages, SettingsRow, pagesAround } from '../components/SettingsControls';
import { KeyboardShortcuts } from '../components/KeyboardShortcuts';
import { defaultLayout } from '../../../shared/appearance';
import { resetDockLayout } from '../../../shared/dock';
import { NumberSetting } from '../components/NumberSetting';
import { UpdateSettings } from '../components/MiloUpdate';
import { BackupSettings } from '../components/BackupSettings';
import { AdvancedSettings, DataPrivacySettings } from '../components/DataSettings';
import { AgentLogo } from '../components/AgentLogo';
import { settingsSections as allSections, findSettings, type SettingsSection } from '../settingsRegistry';
import { onPhone } from '../device';
import { showAround } from '../tour/start';
/** Pairing phones and the tools beside a conversation belong to the computer itself. */
const settingsSections = allSections.filter(([id]) => !onPhone || !['phone', 'sharing', 'workspace'].includes(id));
export function SettingsView({
  openWorkspace,
  initialSection,
  initialTarget,
  sectionConsumed,
  chatId,
  connectRuntime,
  returnToPicker,
  finishAntigravity,
}: {
  openWorkspace?: () => void;
  initialSection?: string;
  /** A selector inside that section to reveal (for example `#codex-management`). */
  initialTarget?: string;
  sectionConsumed?: () => void;
  chatId?: string;
  connectRuntime?: CodingRuntime;
  returnToPicker?: () => void;
  finishAntigravity?: (profileId: string, workspaceId: string) => Promise<void>;
}) {
  const { data, info, refresh, attempt, notify } = useMilo();
  const [section, setSection] = useState<SettingsSection>(
    () => (initialSection || (!onPhone && data.preferences.settingsSection) || 'general') as SettingsSection,
  );
  const [query, setQuery] = useState('');
  /** The page open inside the section, and the page inside that one. */
  const [path, setPath] = useState<string[]>([]);
  /** The pages of this section, for the second menu on the phone. They are read from the page, because some come later. */
  const [pages, setPages] = useState<{ id: string; label: string; inner: boolean }[]>([]);
  const readPages = () => {
    const next = [...(scroll.current?.querySelectorAll<HTMLElement>('[data-page]') || [])]
      .filter((el) => !el.closest('.settings-content > [hidden]'))
      .map((el) => ({ el, around: pagesAround(el) }))
      .map(({ el, around }) => ({ id: around.join('\n'), label: el.dataset.title!, inner: around.length > 1 }));
    setPages((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
  };
  useEffect(() => void (onPhone && readPages()));
  const [finding, setFinding] = useState(false);
  useEffect(() => {
    const find = () => setFinding((on) => !on);
    window.addEventListener('milo:find-setting', find);
    return () => window.removeEventListener('milo:find-setting', find);
  }, []);
  const openPage = (next: string[]) => {
    setPath(next);
    toTop();
  };
  // On the phone the whole page scrolls, and its Back leads out of a page before it leaves the settings.
  const toTop = () => (scroll.current?.closest('.phone-scroll') || scroll.current)?.scrollTo(0, 0);
  useEffect(() => {
    if (!path.length) return;
    const up = (e: Event) => {
      e.preventDefault();
      openPage(path.slice(0, -1));
    };
    window.addEventListener('milo:up', up);
    return () => window.removeEventListener('milo:up', up);
  }, [path]);
  const [profileId, setProfileId] = useState<string>();
  const [preferredProfile, setPreferredProfile] = useState<string>();
  useEffect(() => {
    if (!chatId) return;
    let live = true;
    void request('runtime.get', { chatId })
      .then(async (runtime) =>
        runtime === 'antigravity' ? request('connections.current', { chatId }) : undefined,
      )
      .then((id) => {
        if (live) setPreferredProfile(id);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [chatId]);
  const [resetLayout, setResetLayout] = useState(false);
  const results = findSettings(query).filter((r) => settingsSections.some(([id]) => id === r.section) && !(onPhone && /keyboard-shortcuts|antigravity/.test(r.selector)));
  // The phone or the computer changed something meanwhile. What somebody is typing here stays.
  const [fresh, setFresh] = useState(0);
  useEffect(
    () =>
      window.milo?.onPush((p) => {
        if (p.type === 'settings' && !document.querySelector('dialog[open]') && !scroll.current?.querySelector('input:focus:not([type=checkbox]), textarea:focus')) setFresh((n) => n + 1);
      }),
    [],
  );
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (initialSection) navigate(initialSection as SettingsSection, initialTarget);
    sectionConsumed?.();
  }, [initialSection, initialTarget]);
  const revealing = useRef<(() => void) | undefined>(undefined);
  /**
   * Bring a section into view once it is actually rendered and laid out (sections mount after the
   * category switch, and some load data first): watch the content until the target appears, then
   * scroll it to the top of the content area, focus it and highlight it briefly.
   */
  function reveal(selector: string) {
    revealing.current?.();
    const container = scroll.current;
    if (!container) return;
    const show = (target: HTMLElement) => {
      let parent = target.parentElement;
      while (parent) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
        parent = parent.parentElement;
      }
      // Two frames: the first lets the section finish layout, the second measures it.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          target.scrollIntoView({ block: 'start' });
          target.focus({ preventScroll: true });
          target.classList.remove('settings-target');
          void target.offsetWidth;
          target.classList.add('settings-target');
          target.addEventListener('animationend', () => target.classList.remove('settings-target'), { once: true });
        }),
      );
    };
    /** Opens the pages around the target first; it is ready once it has a place on the screen. */
    const ready = () => {
      const target = container.querySelector<HTMLElement>(selector);
      if (!target) return null;
      const around = pagesAround(target.closest('[data-page]') ? target : target.querySelector('[data-page]') || target);
      setPath((now) => (now.join('\n') === around.join('\n') ? now : around));
      const card = target.matches('[data-page]') ? target.querySelector<HTMLElement>('.control-card') : target;
      return card?.offsetParent ? target : null;
    };
    const found = ready();
    if (found) return show(found);
    const observer = new MutationObserver(() => {
      const target = ready();
      if (target) {
        stop();
        show(target);
      }
    });
    const stop = () => {
      observer.disconnect();
      container.removeEventListener('wheel', stop);
      revealing.current = undefined;
    };
    observer.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    // The user scrolling first wins: stop waiting.
    container.addEventListener('wheel', stop, { once: true });
    revealing.current = stop;
  }
  useEffect(() => () => revealing.current?.(), []);
  function navigate(next: SettingsSection, selector?: string) {
    const changed = next !== section;
    setSection(next);
    setPath([]);
    setQuery('');
    setFinding(false);
    if (!onPhone) void attempt(async () => {
      await request('preferences.update', { settingsSection: next });
      await refresh();
    });
    // A different section starts at its top; a target is revealed when it is ready.
    if (changed || !selector) toTop();
    if (selector) reveal(selector);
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
      {!onPhone && <PageHeader
        title="Settings"
        description=""
        action={returnToPicker && <Button onClick={returnToPicker}>Back to conversation</Button>}
      />}
      <div className="settings-control-center">
        <aside className="settings-navigation">
          {(!onPhone || finding) && <label className="settings-find">
            <span>Find a Setting</span>
            <input
              type="search"
              aria-label="Find a Setting"
              placeholder="Search settings…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus={onPhone}
            />
          </label>}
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
          {onPhone ? <>
            <PickMenu label="Settings section" value={section} groups={[{ items: settingsSections.map(([id, label]) => ({ id, label })) }]} choose={(id) => navigate(id as SettingsSection)} />
            {pages.length > 0 && <PickMenu label="Page" value={path.join('\n')} opens={readPages} groups={[{ items: [{ id: '', label: 'Overview' }, ...pages] }]} choose={(id) => openPage(id ? id.split('\n') : [])} />}
          </> : <select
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
          </select>}
        </aside>
        <div className={`settings-content${path.length ? ' is-deeper' : ''}`} ref={scroll}>
          <SettingsPages key={fresh} path={path} open={openPage}>
          {!path.length && <h2 className="settings-title">{settingsSections.find((s) => s[0] === section)?.[1]}</h2>}
          <div hidden={section !== 'models'}>
            <h3 className="page-list-title">Coding agents</h3>
            <SettingsGroup icon={<AgentLogo runtime="opencode" size={40} />} title="OpenCode" id="opencode-management" description="Connection, providers and models for OpenCode.">
              <ModelDiagnostics startConnecting={connectRuntime === 'opencode'} />
            </SettingsGroup>
            {section === 'models' && <CliRuntimeSettings runtime="codex" />}
            {section === 'models' && <CliRuntimeSettings runtime="claude-code" />}
            {section === 'models' && <CliRuntimeSettings runtime="cursor" />}
            {section === 'models' && !onPhone && (
              <AntigravitySettings
                profileId={profileId}
                manageConnections={() => navigate('accounts')}
              />
            )}
            {section === 'models' && <FreeModels />}
            {section === 'models' && <MediaSettings />}
            {section === 'models' && <SkillSettings />}
            <h3 className="page-list-title">For every agent</h3>
            {section === 'models' && <ApprovalSettings level={preferences.approvalLevel || 'ask'} onChange={(approvalLevel) => save({ approvalLevel })} />}
            {section === 'models' && <LimitSettings />}
            {section === 'models' && <PluginSettings />}
            {section === 'models' && <PerformanceSettings />}
            {section === 'models' && <JevSettings />}

          </div>
          {section === 'memory' && <MemorySettings />}
          {section === 'phone' && <PhoneSettings />}
          {section === 'sharing' && <SharingSettings />}
          {section === 'accounts' && (
            <div>
              <ConnectionManager
                onSelect={setProfileId}
                startSetup={connectRuntime === 'antigravity'}
                preferredProfile={preferredProfile}
                onReady={finishAntigravity}
              />
              <ActiveConnection chatId={chatId} />
              <div className="settings-actions">
                {!onPhone && <Button onClick={() => navigate('models', '#antigravity-management')}>
                  Runtime and installation settings
                </Button>}
                {returnToPicker && <Button onClick={returnToPicker}>Return to conversation</Button>}
              </div>
            </div>
          )}
          {section === 'usage' && (
            <div>
              {!path.length && <UsagePage />}
              <h3 className="page-list-title" hidden={path.length > 0}>More</h3>
              <UsageSettings chatId={chatId} />
            </div>
          )}
          {section === 'notifications' && <TellSettings preferences={preferences} save={save} />}
          {section === 'about' && (
            <div>
              <ProviderInformation />
            </div>
          )}
          <div hidden={section !== 'workspace'}>
            {section === 'workspace' && <ProjectIntelSettings onOpenFile={openWorkspace} />}
            <SettingsGroup icon={<Code2 size={20} />}
              title="Editor"
              description="Text size and line wrapping."
            >
              <SettingsRow title="Editor font size" description="11–22 pixels.">
                <NumberSetting
                  label="Editor font size"
                  min={11}
                  max={22}
                  value={tools.editorFontSize}
                  change={(n) => save({ workspaceTools: { ...tools, editorFontSize: n } })}
                />
              </SettingsRow>
              <SettingsRow
                title="Wrap editor lines"
                description="Wrap long lines to the width of the editor."
              >
                <input
                  role="switch"
                  aria-label="Wrap editor lines"
                  type="checkbox"
                  checked={tools.wordWrap}
                  onChange={(e) =>
                    save({ workspaceTools: { ...tools, wordWrap: e.target.checked } })
                  }
                />
              </SettingsRow>
              <SettingsRow
                title="Restore editor defaults"
                description="14px text with word wrap off."
              >
                <Button
                  onClick={() =>
                    save({ workspaceTools: { ...tools, editorFontSize: 14, wordWrap: false } })
                  }
                >
                  Restore editor defaults
                </Button>
              </SettingsRow>
            </SettingsGroup>
            <SettingsGroup icon={<SquareTerminal size={20} />} title="Terminal" description="Text size and what closing does.">
              <SettingsRow
                title="Terminal font size"
                description="10–22 pixels. Uses the installed PowerShell shell."
              >
                <NumberSetting
                  label="Terminal font size"
                  min={10}
                  max={22}
                  value={tools.terminalFontSize}
                  change={(n) => save({ workspaceTools: { ...tools, terminalFontSize: n } })}
                />
              </SettingsRow>
              <SettingsRow
                title="Session behavior"
                description="Hiding or moving a terminal keeps it running. Closing a running terminal asks for confirmation."
              >
                <span className="settings-status">Protected close</span>
              </SettingsRow>
              <SettingsRow
                title="Restore terminal default"
                description="Restore terminal text to 14px."
              >
                <Button
                  onClick={() => save({ workspaceTools: { ...tools, terminalFontSize: 14 } })}
                >
                  Restore terminal default
                </Button>
              </SettingsRow>
            </SettingsGroup>
            <SettingsGroup icon={<PanelsTopLeft size={20} />} title="Panels and layout" id="workspace-layout" description="Saved panes and dividers.">
              <SettingsRow
                title="Saved workspace layout"
                description="Resize dividers, move tabs and split panes in Work. Layouts are saved per workspace."
              >
                <Button onClick={() => setResetLayout(true)}>Reset saved workspace layout</Button>
              </SettingsRow>
              <SettingsRow title="Open work tools" description="Return to your active workspace.">
                <Button onClick={openWorkspace}>Open work tools</Button>
              </SettingsRow>
            </SettingsGroup>
            <SettingsGroup icon={<Globe size={20} />} title="Browser and Git" id="workspace-browser" description="Links, logins, zoom and Git status.">
              <SettingsRow
                title="Browser preview"
                description="New tabs open Google. Pages run in a sandbox and cannot reach Milo, your files or your agents."
              >
                <span className="settings-status">Sandbox enabled</span>
              </SettingsRow>
              <SettingsRow
                title="Open ordinary links"
                description="Applies to links in Milo. Sign-in links for agents always use your normal browser."
              >
                <select
                  aria-label="Open ordinary links"
                  value={preferences.browserLinks || 'internal'}
                  onChange={(e) =>
                    save({ browserLinks: e.target.value as 'internal' | 'external' })
                  }
                >
                  <option value="internal">In Milo</option>
                  <option value="external">System browser</option>
                </select>
              </SettingsRow>
              <SettingsRow
                title="Restore browser pages"
                description="Reopen the same pages and zoom after a restart. Search words and other private parts of an address are not saved."
              >
                <input
                  aria-label="Restore browser pages"
                  role="switch"
                  type="checkbox"
                  checked={preferences.browserRestore !== false}
                  onChange={(e) => save({ browserRestore: e.target.checked })}
                />
              </SettingsRow>
              <SettingsRow
                title="Saved logins"
                description="Sites you sign in to, Google included, stay signed in after a restart."
              >
                <Button
                  data-tone="destructive"
                  onClick={async () => {
                    if (!(await sure('Sign out of every site in Milo’s browser?', 'Sign out', 'This also clears their cookies and saved data.'))) return;
                    void attempt(async () => {
                      await request('preview.clearData', undefined);
                      notify('Browser logins and site data cleared.');
                    });
                  }}
                >
                  Clear browser logins
                </Button>
              </SettingsRow>
              <SettingsRow
                title="Default browser zoom"
                description="Page zoom is separate from Milo’s application zoom."
              >
                <select
                  aria-label="Default browser zoom"
                  value={preferences.browserZoom || 1}
                  onChange={(e) => save({ browserZoom: Number(e.target.value) })}
                >
                  {[0.75, 1, 1.25, 1.5, 2].map((n) => (
                    <option key={n} value={n}>
                      {n * 100}%
                    </option>
                  ))}
                </select>
              </SettingsRow>
              <SettingsRow
                title="Git awareness"
                description="View status and diffs. Milo does not stage, commit or push from the Git pane."
              >
                <span className="settings-status">Read-only</span>
              </SettingsRow>
            </SettingsGroup>
            <SettingsGroup icon={<ShieldCheck size={20} />} title="Permissions" description="What agents may do in Chat and Work.">
              <SettingsRow
                title="Chat and Work"
                description="Chat denies agent tools. Work follows native OpenCode rules and asks for approvals. Build and Plan are separate primary-agent choices."
              >
                <span className="settings-status">Provider-enforced</span>
              </SettingsRow>
              <details className="permission-reference" id="permission-rules">
                <summary>View Permission Rules</summary>
                <ul>
                  <li>Only the explicitly opened workspace is attached.</li>
                  <li>Existing OpenCode denies remain enforced.</li>
                  <li>External directories and subagent execution are denied.</li>
                  <li>Approve or deny provider requests in the conversation.</li>
                  <li>Build/Plan choice does not bypass Chat/Work permissions.</li>
                </ul>
              </details>
            </SettingsGroup>
          </div>
          <div hidden={section !== 'appearance'}>
            <ThemeStudioView>
              <SettingsGroup icon={<Mountain size={20} />} title="Milo mode" description="What is behind Milo while he works.">
                <SettingsRow title="Landscape" description="It follows the project: day, night, rain and a house that grows with every step.">
                  <select aria-label="Milo landscape" value={preferences.miloScene || 'subtle'} onChange={(e) => save({ miloScene: e.target.value as 'off' | 'subtle' | 'full' })}>
                    <option value="off">Off</option>
                    <option value="subtle">Subtle</option>
                    <option value="full">Full</option>
                  </select>
                </SettingsRow>
              </SettingsGroup>
              {section === 'appearance' && <TypographySettings />}
            </ThemeStudioView>
          </div>
          <div hidden={section !== 'general'}>
            <SettingsGroup icon={<Power size={20} />} title="Startup and defaults" description="What opens first, and what new conversations use.">
              <SettingsRow title="When Milo opens">
                <select
                  aria-label="Startup behavior"
                  value={preferences.startup || 'restore'}
                  onChange={(event) =>
                    save({ startup: event.target.value as 'restore' | 'new-chat' })
                  }
                >
                  <option value="restore">Restore last conversation</option>
                  <option value="new-chat">Open a new conversation</option>
                </select>
              </SettingsRow>
              <SettingsRow
                title="Default project"
                description="Use a linked project folder for new conversations."
              >
                <select
                  aria-label="Default project"
                  value={
                    data.projects.some((p) => p.id === preferences.defaultProjectId)
                      ? preferences.defaultProjectId!
                      : ''
                  }
                  onChange={(event) => save({ defaultProjectId: event.target.value || null })}
                >
                  <option value="">No project</option>
                  {data.projects
                    .filter((p) => p.directory)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </SettingsRow>
              <SettingsRow title="Default chat mode">
                <select
                  aria-label="Default chat mode"
                  value={preferences.defaultChatMode || 'chat'}
                  onChange={(event) =>
                    save({ defaultChatMode: event.target.value as 'chat' | 'work' })
                  }
                >
                  <option value="chat">Chat</option>
                  <option value="work">Work</option>
                </select>
              </SettingsRow>
              <SettingsRow title="Keep running when closed" description="Agents go on with their work after you close the window. Milo stays by the clock, where you can open or quit it.">
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="Keep running when closed"
                  checked={preferences.keepRunning !== false}
                  onChange={(event) => save({ keepRunning: event.target.checked })}
                />
              </SettingsRow>
              <SettingsRow title="Automatic chat naming">
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="Automatic chat naming"
                  checked={preferences.automaticChatNames !== false}
                  onChange={(event) => save({ automaticChatNames: event.target.checked })}
                />
              </SettingsRow>
              <SettingsRow title="Default browser">
                <select
                  aria-label="Default browser"
                  value={preferences.browserLinks || 'internal'}
                  onChange={(event) =>
                    save({ browserLinks: event.target.value as 'internal' | 'external' })
                  }
                >
                  <option value="internal">Milo browser</option>
                  <option value="external">System browser</option>
                </select>
              </SettingsRow>
            </SettingsGroup>
            <SettingsGroup icon={<CircleArrowUp size={20} />} title="Updates" description="See whether a newer Milo is out, and install it.">
              <UpdateSettings />
            </SettingsGroup>
            <SettingsGroup icon={<Monitor size={20} />} title="Interface" description="Zoom and sidebar.">
              <SettingsRow
                title="Application zoom"
                description="Ctrl+Plus, Ctrl+Minus and Ctrl+wheel change it one step at a time; Ctrl+0 resets it."
              >
                <div className="zoom-controls">
                  <Button
                    type="button"
                    aria-label="Zoom out"
                    disabled={(preferences.zoomFactor || 1) <= 0.8}
                    onClick={() =>
                      void attempt(async () => {
                        await request('app.zoom', { action: 'out' });
                        await refresh();
                      })
                    }
                  >
                    −
                  </Button>
                  <select
                    aria-label="Application zoom"
                    value={preferences.zoomFactor || 1}
                    onChange={(e) => save({ zoomFactor: Number(e.target.value) })}
                  >
                    {zoomSteps.map((z) => (
                      <option key={z} value={z}>
                        {Math.round(z * 100)}%
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    aria-label="Zoom in"
                    disabled={(preferences.zoomFactor || 1) >= 2}
                    onClick={() =>
                      void attempt(async () => {
                        await request('app.zoom', { action: 'in' });
                        await refresh();
                      })
                    }
                  >
                    +
                  </Button>
                  <Button
                    type="button"
                    aria-label="Reset application zoom"
                    onClick={() =>
                      void attempt(async () => {
                        await request('app.zoom', { action: 'reset' });
                        await refresh();
                      })
                    }
                  >
                    Reset
                  </Button>
                </div>
              </SettingsRow>
              <SettingsRow
                title="Sidebar behavior"
                description="Pin it open, use an icon rail, or expand temporarily on hover."
              >
                <select
                  aria-label="Sidebar mode"
                  value={
                    preferences.sidebarMode ||
                    (preferences.sidebarCollapsed ? 'collapsed' : 'expanded')
                  }
                  onChange={(e) =>
                    save({ sidebarMode: e.target.value as 'expanded' | 'collapsed' | 'hover' })
                  }
                >
                  <option value="expanded">Expanded</option>
                  <option value="collapsed">Collapsed</option>
                  <option value="hover">Expand on Hover</option>
                </select>
              </SettingsRow>
            </SettingsGroup>
            <SettingsGroup icon={<MessagesSquare size={20} />} title="Conversation behavior" description="Sending and drafts.">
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
            {section === 'general' && <VoiceSettings />}
            <SettingsGroup icon={<Footprints size={20} />} title="Show me around" id="walkthrough" description="The walkthrough of Milo.">
              <SettingsRow title="The walkthrough" description="All of Milo, only the basics, or one part. It changes nothing.">
                <Button onClick={() => showAround()}>Show me around</Button>
              </SettingsRow>
            </SettingsGroup>
            {!onPhone && <KeyboardShortcuts />}
          </div>
          <div hidden={section !== 'privacy'}>
            <DataPrivacySettings />
            {!onPhone && <BackupSettings />}
            <SettingsGroup
              title="Connection privacy"
              description="Conversations and settings are stored locally. When you send a prompt, the selected runtime and provider receive its content and any selected context."
            />
            <SettingsGroup
              title="API-key storage"
              description="Milo protects saved Gemini API keys with Windows encryption tied to your Windows user. OpenCode manages its own credentials."
            />
            <SettingsGroup
              title="Browser and agent access"
              description="The preview browser runs in a separate session. OpenCode follows workspace access rules and requests approval for supported actions. Antigravity coding is disabled."
            />
          </div>
          <div hidden={section !== 'advanced'}>
            <AdvancedSettings active={section === 'advanced'} />
          </div>
          </SettingsPages>
          {resetLayout && (
            <Dialog title="Reset workspace layout?" close={() => setResetLayout(false)}>
              <p>
                Return saved panels to their default sizes and group open tool tabs together. Open
                files, unsaved edits, terminal processes, browser sessions and conversations are
                kept.
              </p>
              <div className="dialog-actions">
                <Button onClick={() => setResetLayout(false)}>Keep layout</Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const layouts = Object.fromEntries(
                      Object.entries(data.preferences.dockLayouts || {}).map(([id, l]) => [
                        id,
                        resetDockLayout(l),
                      ]),
                    );
                    save({
                      dockLayouts: layouts,
                      dockSize: 50,
                      workspaceLayout: {
                        ...defaultLayout,
                        projectId: data.preferences.workspaceLayout?.projectId || null,
                      },
                      layoutResetRevision: (data.preferences.layoutResetRevision || 0) + 1,
                    });
                    setResetLayout(false);
                  }}
                >
                  Reset layout
                </Button>
              </div>
            </Dialog>
          )}
        </div>
      </div>
    </div>
  );
}
