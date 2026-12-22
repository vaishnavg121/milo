# Milo v0.6.3 · Settings control center

Milo Settings now has its own vertical navigation, working registered-settings search and consistent controls. The global app sidebar, corrected single-chip picker, live docking, OpenCode execution and existing data remain in place. This report describes the final v0.6.3 package; earlier milestone reports remain historical evidence.

## Navigation and visual structure

Settings contains General, Appearance, AI & Agents, Workspace, Data & Privacy and Advanced. Internal navigation is 200px wide (190px at intermediate widths), stays available while content scrolls, and changes to a dropdown at narrow widths. The content uses a maximum width of 960 CSS pixels. The last section persists through the existing preferences infrastructure and is restored when Settings opens again. A conversation's connection-settings action still opens AI & Agents explicitly.

Find a Setting searches the actual registered controls/groups, not a decorative list. It navigates to the corresponding section, opens required disclosure panels, scrolls the target into view and focuses controls or groups where appropriate. All 22 registered entries are exercised by the UI journey. Shared settings rows standardize labels, short helper text and right-hand controls. Body/control text is generally 14px, helpers 12–13px and headings 18–22px. Controls use comfortable heights, visible focus and theme-aware graphite surfaces. No new UI framework or agent integration is introduced.

## General

Interface contains available Windows system-font choices, the existing Electron zoom mechanism (80/90/100/110/125/150%) and Compact sidebar. Zoom shortcuts remain Ctrl+Plus/Minus/0 and Ctrl+wheel; remote browser zoom stays independent.

The old **Save notes with Enter** label is now **Send with Enter**. Its description accurately covers both AI messages and local notes: Enter submits when enabled, Shift+Enter inserts a line, and Ctrl+Enter always submits. Keyboard semantics were not changed. Draft retention is described as always enabled because there is no backend toggle. A searchable Keyboard Shortcuts reference replaces the tiny scattered labels; it lists supported fixed bindings, without implying custom rebinding.

## Appearance and Theme Studio

All modes (Dark, Light, True Black, System), seven presets and Custom, single/dual/triple accents, color inputs, background effects, glass and motion preferences remain. Changes still preview immediately and save through the existing serialized theme queue. Saving/error states reflect persistence outcomes.

Appearance mode, presets and accent controls are the everyday view. Background, glass, ambient motion, animation speed and gradient intensity sit inside **Advanced Appearance**. Preset cards have consistent dimensions, readable names and selected states. The smaller live preview uses the actual current theme tokens; at wide widths it stays beside controls, and at narrower widths it moves below them. Decorative mock navigation was removed.

Reset theme opens an explicit confirmation. It restores only the Theme Studio object; fonts, zoom, keyboard preferences, workspace settings and data remain untouched. Cancellation and confirmed reset scope are checked in the desktop, development and packaged journeys.

## AI & Agents

The page starts with the actual OpenCode runtime and project workspace. Manage OpenCode reveals service status, installed version, the last successful metadata/connection check in the current view, reconnect/disconnect and native provider setup. Unknown/not-yet-checked status is not presented as a successful check.

Inference providers and primary agents are separate groups. Providers come from OpenCode discovery and show authentication/project availability; their Configure action uses the existing native authentication workflow. Build, Plan and configured custom primary agents come from resolved native metadata. No future runtime is simulated or shown as connected.

The model catalog has search, provider/status filters, compact health indicators and on-demand details. It distinguishes Verified working, Configured but not verified, Setup required, Unavailable, Error and Unknown. A credential does not verify a model. Exact IDs, actual variant IDs, resolved context limits, price metadata, last verification and sanitized errors appear in the detail dialog. Empty metadata has a useful Refresh Metadata state; empty pagination such as 1–0 / 0 is gone. Connection diagnostics, active-session configuration and deliberately approved bounded verification live behind a disclosure.

Metadata refresh does not infer. Existing deliberate verification still requires usage acknowledgement, refuses paid/unknown-price entries and retains native deadlines/cancellation. No external inference was used for this milestone. Tests of native CLI connection/discovery/create/resume are real installed OpenCode checks. Authentication launches in the dedicated Settings model-management regression are synthetic fixtures and are not evidence of a new real provider sign-in. The earlier verified NVIDIA coding baseline remains the v0.5.1 evidence.

## Workspace

Editor font size, line wrapping, editor defaults and terminal font size/defaults are grouped controls. Numeric edits validate whole-number limits and apply on blur or Enter; invalid input shows a local error and is retained when moving between Settings sections. Valid changes persist and affect existing Monaco/xterm components.

Reset saved workspace layout requires confirmation. It restores default panel sizes and groups existing dock tabs together; it retains tabs, editor buffers, terminal processes and browser sessions. The live reset regression verifies an unchanged real PowerShell PID and unchanged dirty Monaco URI/text. Saved layouts update through the existing preference path with an additive reset revision; there is no schema migration or tab recreation.

Browser and Git describe their actual fixed capabilities: one sandboxed browser surface and read-only Git status/diffs. No fictional shell, Git automation or docking toggles were added. View Permission Rules provides short explanations of Chat/Work and existing provider approvals, without introducing unenforced permission switches.

## Data & Privacy and Advanced

Data & Privacy shows the actual current profile data path and supports **Open data folder** and **Copy path**. Folder IPC accepts only a data/logs enum; the renderer cannot supply an arbitrary path. It explains local storage, explicit provider submission, native credential handling and the existing per-conversation Markdown/JSON export. A full-database backup/import feature and destructive Reset All Data were not added.

Advanced shows Milo/Electron/Chromium/Node versions, build type, log location and truthful manual-update status. It adds bounded structured application logs (latest 100 startup and failed-operation events), Refresh diagnostics, View sanitized logs, Open logs folder and Copy diagnostic information. The log format deliberately excludes payloads, raw exceptions, prompts, provider responses, file contents and credentials. Whitelisted operation names and event codes are retained across startup; raw provider streams are never captured. Copied diagnostic information contains build versions, runtime status, security flags and those structured events, not conversations or projects. Public model-error text additionally redacts common credential/token/email patterns.

## Screenshots

| Section               | Before v0.6.2                                                            | Final packaged v0.6.3                                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| General / navigation  | [Previous Settings](evidence/v0.6.2/screens/settings.png)                | [General](evidence/v0.6.3/settings-packaged/general.png)                                                                                                                                                                   |
| Appearance            | [Previous Theme Studio](evidence/v0.6.2/screens/appearance.png)          | [Appearance](evidence/v0.6.3/settings-packaged/appearance.png), [Light](evidence/v0.6.3/settings-packaged/appearance-light.png)                                                                                            |
| AI & Agents           | [Previous diagnostics](evidence/v0.6.2/ux/diagnostics.png)               | [Metadata empty state](evidence/v0.6.3/settings-packaged/models.png), [synthetic management fixture](evidence/v0.6.3/settings-desktop/models-management.png), [installed CLI metadata](evidence/v0.6.3/ux/diagnostics.png) |
| Workspace             | Shared explanatory Settings panel                                        | [Workspace](evidence/v0.6.3/settings-packaged/workspace.png)                                                                                                                                                               |
| Data & Privacy        | Part of Advanced                                                         | [Local data](evidence/v0.6.3/settings-packaged/privacy.png)                                                                                                                                                                |
| Advanced              | [Previous Settings](evidence/v0.6.2/screens/settings.png)                | [Diagnostics / About](evidence/v0.6.3/settings-packaged/advanced.png)                                                                                                                                                      |
| Narrow, 150% app zoom | [Previous narrow Settings](evidence/v0.6.2/hardening/small-settings.png) | [General](evidence/v0.6.3/settings-packaged/general-narrow.png), [Workspace](evidence/v0.6.3/settings-packaged/workspace-narrow.png)                                                                                       |

Final section captures use Electron's native window capture so zoom is represented accurately. Browser/docking evidence retains the owned-HWND PrintWindow method from the previous release; no unrelated desktop capture is used.

## Verification and existing data

Final checks: **136 passed**, with no failed, skipped or flaky tests: 73 repository tests, 2 installed-OpenCode loopback protocol tests, 28 native Electron journeys, 16 development journeys and 17 packaged journeys. Type checking and the production build passed. Separate packaged checks passed for Ctrl+Minus/Plus/0, Ctrl+wheel, persisted zoom, bundled protocol loading and renderer security settings.

All **106 fingerprinted build files** match both the native-tested output and final ASAR byte for byte. Packaged regression tests ran after the final artifact was built. The packaged catalog and original seven-resolution icon also match their source assets. See [verification facts](evidence/v0.6.3/verification.json), [desktop](evidence/v0.6.3/desktop-test-results.json), [development](evidence/v0.6.3/development-test-results.json), [packaged](evidence/v0.6.3/packaged-test-results.json) and [zoom evidence](evidence/v0.6.3/zoom-shortcuts.json).

Release artifacts:

- Installer: `C:\Users\gvnag\Documents\ChatGPT\Milo\release\Milo-Setup-0.6.3-x64.exe` — 153,436,722 bytes.
- Unpacked executable: `C:\Users\gvnag\Documents\ChatGPT\Milo\release\win-unpacked\Milo.exe`. Keep the entire `win-unpacked` directory together.
- Installer SHA-256: `9dd0008aa2f9acf52de490b97b2cf43eb88fde7bb2075ac70b1fb99200c1a80b`.
- ASAR SHA-256: `82659e8e36baa752a4359773e77f9f8b21843afd1be5dfcb05ed5d675e12b6bb`.

The installer was built successfully and the unpacked application was exercised without a development server. Physical installation/upgrade/uninstall was deliberately left for manual acceptance.

No schema migration is needed: SQLite remains schema v3 and preferences merge additively. Repository tests reopen legacy preference shapes and verify history/preferences, and native journeys preserve chats/projects/drafts and layouts across application restarts. No real user database is used as a fixture. Existing settings are not reset on startup. The normal profile remains `%APPDATA%\Milo` and the application ID remains `dev.milo.desktop`.

The Settings matrix runs six sections × two window widths (1500/900 DIPs) × four zoom levels (80/100/125/150%) for each build, plus light appearance, reduced motion and every search registration. It checks root/content overflow. The pre-existing conversation matrix also checks 100/125/150% per-process Chromium scale on Windows at zoom extremes. Global Windows scaling settings were not changed; these are not claims about three physical monitor setups or a screen-reader certification.

The complete regression suites cover corrected sequential selection/live docking, native terminal/editor/browser/Git workflows, approvals/denials/stop, native local-provider variants and tokens, discovery/session identity, projects/chats/attachments, themes, persistence and security boundaries. Real model use is limited to the localhost fixture with synthetic credentials. No paid, unknown-price or external inference was requested.

## Known limits and manual acceptance

- The installer is unsigned. The existing installed Milo was not overwritten/uninstalled. Physical upgrade/uninstall and real provider OAuth/account interaction were not repeated.
- Metadata and verification facts are project-specific. Last relevant check time in Settings is scoped to the current view; saved inference verification remains in native model details. Account quotas and subscription usage are not inferred.
- Logs are minimal structured events, not raw provider or console logs. A full-database backup/import and automatic updater remain unimplemented and are not offered as working controls.
- Invalid numeric input persists while navigating Settings, but an invalid unsaved value is not committed across application exit. Valid preferences save immediately (numeric fields on blur/Enter).
- Existing four-group docking and single native browser limits remain. Running shells and unsaved buffers are not silently recreated after exit. Existing large Monaco bundle advisory and transient ResizeObserver notices during heavy resize remain; unexpected renderer errors fail the new UI journeys.

Manual checklist:

1. Open the unpacked app or review the installer; verify chats, projects and preferences remain available.
2. Search for a setting, change sections and restart. Try compact navigation and zoom extremes.
3. Change font, Enter preference, palette/accents and reduced motion. Cancel then confirm theme reset; unrelated preferences should remain.
4. Open AI & Agents, choose a workspace and Refresh Metadata. Inspect configured/unconfigured providers and model details without running inference. Deliberately connect/authenticate only if desired.
5. Change editor/terminal text sizes. In a disposable workspace, reset layout while a dirty file and shell are open. Inspect Data & Privacy folder actions and the copied structured diagnostics.

## Git delivery

Verified existing default branch: `master`. Author: Venkatanaga Vaishnav Gadamsetty (`gvnagavaishnav@gmail.com`). No remote is configured; no push or public repository creation was attempted.

| Gate                          | Tested local commit                        |
| ----------------------------- | ------------------------------------------ |
| A · shell/search/navigation   | `1b4087d`                                  |
| B · General/Appearance        | `9d33388`                                  |
| C · OpenCode management       | `b087bc1`                                  |
| D · Workspace/Data/Advanced   | `7b87107`                                  |
| E · final integration/package | `bd5840f521526b5bd209467e779c57d1fbfcfe8e` |

Gates A–E are committed locally on `master`. The separate report/evidence commit records this tested source commit and artifact fingerprints. Release binaries and disposable test data remain ignored. Final delivery requires a clean working tree; no remote exists, so there is no push.
