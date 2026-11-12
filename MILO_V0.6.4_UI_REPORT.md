# Milo v0.6.4 — professional UI and conversation lifecycle

This release preserves the v0.6.3 Settings control center, the approved single-button sequential model picker, OpenCode v2, SQLite schema 3 and the dinosaur brand. No second coding runtime was added. The installed Milo and normal user database were not used as test fixtures or overwritten.

## Provider/model picker

The previous catalog search sorted primarily by provider/name. Fixed 52px virtual rows also forced long names into clipped single lines, and text-glyph chevrons looked inconsistent with other icons. Discovery now orders configured/connected providers first, followed by project/setup entries and disabled providers. Within groups, names and IDs provide stable ordering. The existing provider filter is retained through refresh.

Model search uses one shared metadata-based comparator: ready favorites, ready recent models, other verified eligible models, configured eligible models, setup/unknown/error/unavailable models. Configuration does not imply verified inference. Readiness remains based on OpenCode project/authentication and historical verification metadata. Known non-text output models cannot be selected for ordinary chat through the composer. Unknown capability metadata is kept unknown. Settings and detailed provider filters use the same configured-first provider ordering, and the Settings model table uses the same model comparator.

The composer still has one combined model/agent/effort button. Provider → Model → Agent → Effort replaces content inside one anchored popover. Disconnected OpenCode adds its connection step. There are no wizard tabs or extra confirmation screen. Final effort selection commits the configuration atomically; Back, Escape, outside click and Close preserve the previous committed choice. Variants are the exact discovered IDs, including Default semantics; model changes retain conversation history.

Model names now wrap in natural-height rows inside a bounded scrolling list. Discovery is paged and deduplicated. Status dots are labeled, and the combined chip and shared choice control use the established icon library for their chevrons. One Back control remains in the popover header. Setup normally shows the provider/model, a short status and Connect provider. The existing OpenCode-owned terminal performs authentication; completing setup refreshes metadata for the exact requested model and continues to agent/effort selection. Detailed authentication and errors remain in Settings. No raw credentials are collected or stored by this work.

## Conversation lifecycle and titles

Startup and New Chat now request temporary composers, stored separately from the chats table. Empty clicks reuse an empty draft. New Chat after typing/attaching or entering Work opens a clean composer without registering history. Returning from Settings to the current draft restores its text. Temporary composers are bounded to 32 and remain excluded from Recent Chats, search, project chat counts and OpenCode sessions. No draft manager is introduced; navigation resumes the current or most recent relevant draft.

On first submission, one SQLite transaction inserts the conversation, user message, title, project association and initial-submission marker. The draft keeps its ID, so existing attachment ownership and mode settings continue to work. The renderer guards reentrant sends synchronously. Repeated attempts to promote the same draft do not insert duplicate first messages.

For AI submission this durable record precedes native session creation. If connection/session setup fails, the message, titled conversation and exact non-secret provider/model/agent/variant choice remain available across restart. A pending-first marker allows only this known first submission to bind to a new native session, while existing unrelated history remains protected. When native history reports the same accepted user prompt, the temporary local copy is reconciled away; it does not impersonate an assistant response. Existing native permissions, variants, continuation and cancellation are retained.

Titles are generated locally from the opening useful prompt line: Markdown/fences/URLs/path noise and whitespace are normalized, common request prefixes removed, and titles capped at seven words/64 Unicode code points. “hello” becomes “Hello”; “Help me build a portfolio website” becomes “Build a portfolio website”. Non-language input uses a local-date/time Conversation fallback. Attachment contents are never read to generate a title. No title inference request is made.

Automatic naming happens once. Manual header/sidebar renames disable it, including an explicit manual title of “Untitled chat”. Existing ambiguous placeholder names are preserved: old data lacks trustworthy title-origin metadata, so this release does not guess or mass-rename existing/pinned chats. Rename, pin, search, delete and project mapping retain their existing workflows.

## Shared visual polish

The existing Theme Studio colors remain authoritative. Shared radius/type tokens and a small final stylesheet align buttons, sidebar rows, dock tabs, menus, dialogs, notifications and focus feedback. Primary buttons use solid accent surfaces. Standard buttons have readable 13px text and 36px minimum height; icon controls have consistent targets. Panels use existing theme-aware borders, shadows and graphite surfaces. No ambient effect is enabled by this release, and saved user effects/palettes/custom accents remain functional. Theme journeys cover all existing palettes, dark/light/black/system and custom accents, motion, narrow windows and restart.

## Application zoom

Electron webContents zoom remains the actual app-wide mechanism. Steps are 80/90/100/110/125/150/175/200%. Ctrl+Plus/Equal, Ctrl+Minus and Ctrl+0, including the existing native Add/Subtract handling, use the same persisted main-process state as Settings −/percentage/+ and Reset. Native before-input interception consumes physical events; a guarded renderer fallback handles renderer/CDP-dispatched keys that bypass that hook. Native handling prevents a second DOM zoom request. Preference refresh notifications keep Settings synchronized with keyboard changes.

Tests exercise Electron sendInputEvent, renderer key dispatch, picker and search focus, Settings controls, zoom extremes and restart. They assert single-step changes and actual webContents factors, allowing Electron floating-point representation. Existing work-tool zoom, independent browser zoom and editor font preferences remain covered. No CSS transform simulates app zoom. Per-monitor Windows scaling itself was not changed.

## Verification and existing data

Final checks: **145 passed** — 76 repository tests, 2 installed-OpenCode protocol tests, 30 native Electron journeys, 18 development journeys and 19 packaged journeys. Type checking and the production build passed. Final suite reports contain no failures, skipped tests or flaky results.

All **106 fingerprinted production files** match the native-tested output and final ASAR byte for byte. Packaged tests ran after the release artifact was built. The bundled catalog and original seven-resolution icon match their source assets. The additional final packaged visual probe reported version 0.6.4, packaged identity and no renderer errors.

See [verification facts](evidence/v0.6.4/verification.json), [native results](evidence/v0.6.4/desktop-test-results.json), [development results](evidence/v0.6.4/development-test-results.json), [packaged results](evidence/v0.6.4/packaged-test-results.json), [lifecycle facts](evidence/v0.6.4/lifecycle-packaged/facts.json) and [native zoom facts](evidence/v0.6.4/zoom-packaged/facts.json). The Settings matrix checks six sections at two window sizes and four zoom levels in all three builds; the dedicated zoom journey adds 175/200%, native input, renderer-dispatched keys and restart.

The first concurrent native protocol run had a fixture connection failure; its isolated loopback rerun passed. The two native protocol files now run serially to avoid overlapping crash/reconnect and custom-provider service tests. There is no inference retry policy change in production. Real installed OpenCode service/authentication enforcement, discovery, session creation/resume, permissions and crash recovery are tested. Synthetic localhost model responses and synthetic OAuth launch fixtures are explicitly test doubles; they do not prove a new real provider sign-in. No paid, unknown-price or external provider inference was run.

SQLite remains schema 3. Drafts and title provenance use additive settings records. Existing migration/reopen tests retain older conversations, projects, preferences and session metadata. All automated GUI tests use disposable data/workspace directories. Actual normal-profile upgrade/uninstall was not performed. App identity remains dev.milo.desktop and normal data remains %APPDATA%/Milo. Existing logs remain structured and credential-free; TLS verification stays enabled.

## Screenshots

Actual Electron test captures, with synthetic provider fixtures labeled:

- [Configured-first providers](evidence/v0.6.4/selection-packaged/providers.png), [model list](evidence/v0.6.4/selection-packaged/models.png), [native setup fixture](evidence/v0.6.4/selection-packaged/configure.png), [one combined chip](evidence/v0.6.4/selection-packaged/combined-chip.png).
- [New chat/sidebar](evidence/v0.6.4/screens/new-chat.png), [conversation](evidence/v0.6.4/screens/conversation.png), [work tools](evidence/v0.6.4/screens/work.png), [narrow chat](evidence/v0.6.4/screens/small-125-percent.png).
- [General](evidence/v0.6.4/settings-packaged/general.png), [Appearance](evidence/v0.6.4/settings-packaged/appearance.png), [light appearance](evidence/v0.6.4/settings-packaged/appearance-light.png), [AI & Agents](evidence/v0.6.4/settings-packaged/models.png), [Workspace](evidence/v0.6.4/settings-packaged/workspace.png), [Data & Privacy](evidence/v0.6.4/settings-packaged/privacy.png), [Advanced](evidence/v0.6.4/settings-packaged/advanced.png).
- [Saved title/sidebar](evidence/v0.6.4/lifecycle-packaged/saved-title.png), [200% Settings](evidence/v0.6.4/zoom-packaged/settings-200.png).

## Release and limitations

- NSIS installer: `C:\Users\gvnag\Documents\ChatGPT\Milo\release\Milo-Setup-0.6.4-x64.exe` — 153,439,909 bytes.
- Unpacked executable: `C:\Users\gvnag\Documents\ChatGPT\Milo\release\win-unpacked\Milo.exe`.
- Installer SHA-256: `ecb2c6ab7a915bda632f1d28cc7dda51ce4632e7954e9c750ecb603e3f7c258a`.
- ASAR SHA-256: `ef4294af101ab45a522247468e70612bd3c5d44b1e294e614387868db18875d2`.

The unpacked application loads bundled resources without a development server. Installer generation did not install, uninstall or overwrite the user's installed application.

The installer is unsigned and the unpacked executable requires its complete folder. Automatic updating, new coding runtimes, AI-generated titles and custom shortcut rebinding are outside this release. Native authentication is still an explicit external terminal/browser workflow. Temporary draft navigation restores current/recent drafts; there is no dedicated draft-history UI. Blank legacy chats are preserved, not silently deleted. Known large Monaco bundle advisories remain.

## Manual acceptance checklist

1. Open the unpacked app or review the installer. Check existing chats/projects/themes. No automated installation was performed.
2. Click New Chat five times: no new Recent Chats. Type, navigate to Settings and return: draft retained. Click New Chat again: clean composer, no saved history. Repeat inside a project and with an attachment.
3. Send “hello”: exactly one “Hello” chat. Try a long prompt and a code-only prompt. Rename in header and sidebar, send again, restart: manual title retained.
4. Choose an explicitly opened disposable workspace. Inspect provider/model ordering, search, wrapped names, status and exact variants. Cancel with Back/Close/Escape/outside click. Complete native provider setup only if desired. Do not run inference merely to inspect metadata.
5. Submit using an available configured model only when intentionally desired. On an error, verify the first message remains. Retry without creating duplicate history; switch models without losing prior messages.
6. Try Ctrl+Plus/Equal/Minus/0 in the composer, picker, search, Settings and Work. Check one step per keypress, 200% layout, restart persistence and independent browser zoom. Verify editor/terminal font preferences remain unchanged.
7. Review light/dark/black/system modes and a custom palette. Check narrow windows, menus, docking, attachments, exports, terminal, browser isolation and Git as normal.

## Git delivery

Existing branch master; author Venkatanaga Vaishnav Gadamsetty (gvnagavaishnav@gmail.com). No remote is configured; no push or repository creation was attempted.

| Stage                        | Local tested commit                        |
| ---------------------------- | ------------------------------------------ |
| A: picker and ordering       | 7653baa                                    |
| B: lifecycle/titles          | 9dd8fbc                                    |
| C: shared visual polish      | c65ee30                                    |
| D: application zoom          | fb983ab                                    |
| E: final integration/release | `9e12181b99688acb672e66ab047da2c601165f7b` |

Release binaries and disposable test databases/logs remain ignored. A separate evidence commit records the tested source and package fingerprints. Stop here for manual acceptance before planning the second coding-runtime integration.
