# Milo v0.6.2 · Picker and docking correction

This replaces the rejected v0.6.2 interaction. The earlier UX report is a historical record; use this report and the rebuilt installer for the corrected application.

## Takeover baseline · 10 November 2026

The checkout was version 0.6.2 on local `master`, at `2cc1b75` (verification documentation), following `46ed9bd` (the original picker/context/docking implementation). No Git remote was configured. Both UX corrections were already present as substantial uncommitted work, with this report's verification and delivery sections unfinished. That work was preserved, reviewed and completed.

The architecture remains Electron main services, validated preload IPC, a React renderer and local SQLite schema v3. Existing OpenCode integration, native authentication, workspace permissions, editor/terminal/browser boundaries and Dino identity were retained. Earlier v0.5.1 live coding evidence remains historical; this correction does not claim a new external-provider coding run.

## One combined model button

The composer now has one configuration chip: **model · agent · effort**. Context remains separate. There are no independent agent/effort dropdowns and no horizontal step tabs inside the popup.

The same anchored popup changes its entire body: Connect OpenCode when disconnected, then Provider → Model → Agent → Effort. A top-left back arrow appears after the first screen; the header names the current screen and has Close on the right. Provider and model lists are searchable and scrollable. Reopening starts at the provider screen with the current provider marked, and the current model/agent/effort remain preselected when reached.

Selecting the final supported effort commits the pending configuration and closes the popup automatically. There is no Apply footer. Back retains pending choices; Close, Escape and outside click discard incomplete changes. The chat input and attachments stay mounted. Only actual resolved OpenCode variants are offered, with exact IDs sent through the existing configuration path. Provider authentication and readiness use the existing implementation; configuration does not run an inference probe. Detailed diagnostics remain in existing Settings.

Actual packaged screenshots: [connection](evidence/v0.6.2-correction/selection-packaged/runtime.png), [provider](evidence/v0.6.2-correction/selection-packaged/providers.png), [model](evidence/v0.6.2-correction/selection-packaged/models.png), [agent](evidence/v0.6.2-correction/selection-packaged/agents.png), [effort](evidence/v0.6.2-correction/selection-packaged/effort.png), [one combined chip](evidence/v0.6.2-correction/selection-packaged/combined-chip.png).

These picker screenshots use explicitly synthetic NVIDIA/Nemotron UI metadata. Native installed OpenCode discovery, actual configuration/session identity and localhost-provider wire tests are verified separately; no new external NVIDIA inference is claimed.

Review also found that a configured provider's non-project catalogue entries were hidden without a way to reveal them. The provider-scoped model list now includes those entries, with their existing setup/readiness states. Search displays a loading state during its debounce. Provider search and all three dismissal paths are covered explicitly. Persisted split trees also reject duplicate pane identities.

## Live docking, without a split-selector overlay

The five labeled drop boxes have been removed. After a seven-CSS-pixel drag threshold, pointer position over a pane determines grouping or the nearest split edge. The actual editor/terminal/browser content containers move into the proposed layout while dragging. Only the destination pane gets a restrained highlight. Tab bars show an insertion marker.

Release commits that exact preview. Changing hover targets updates it; Escape or leaving the workspace restores the previous arrangement without saving the preview. Moving a tab is distinct from closing it. Existing context-menu alternatives, resizing and Undo remain; Undo snapshots now capture the previous layout before queued React updates.

A bounded, persistent split tree supports up to four tool groups, allowing Terminal right of Editor while Browser sits below Editor. Existing layouts load without a database migration. Empty groups collapse. Minimum dimensions are enforced; a split that would be too small falls back to grouping/focused layout. Pane and tab identities stay stable. Monaco content/model URI, PowerShell PID and browser WebContents are checked during real movement. The embedded native page hides during pointer dragging so it cannot intercept the drag; its session is retained and shown after release.

Actual intermediate/final packaged screenshots:

| Interaction | Live preview | Released / cancelled |
| --- | --- | --- |
| Terminal right of Editor | [Preview](evidence/v0.6.2-correction/docking-packaged/terminal-right-preview.png) | [Final](evidence/v0.6.2-correction/docking-packaged/terminal-right-final.png) |
| Browser below Editor, Terminal retained | [Preview](evidence/v0.6.2-correction/docking-packaged/browser-bottom-preview.png) | [Final native browser](evidence/v0.6.2-correction/docking-packaged/browser-bottom-final.png) |
| Git into Terminal's tab bar | [Grouping/insertion](evidence/v0.6.2-correction/docking-packaged/git-group-preview.png) | No extra split is created |
| Hover changes, then Escape | [Changed target](evidence/v0.6.2-correction/docking-packaged/changed-hover-preview.png) | [Original restored](evidence/v0.6.2-correction/docking-packaged/escape-restored.png) |

## Verification and package

**115 automated checks passed**: **68 repository/unit**, **2 installed OpenCode protocol/local-wire**, **22 native desktop**, **11 development**, and **12 packaged**. Final suite reports have zero failures, skipped or flaky tests. Type checking, production build, native ConPTY verification, reproducible brand generation and NSIS packaging also passed. See [verification.json](evidence/v0.6.2-correction/verification.json) for final suite summaries and artifact hashes.

Installer: [Milo-Setup-0.6.2-x64.exe](release/Milo-Setup-0.6.2-x64.exe), **153,432,181 bytes**, SHA-256 `637548503538a1d3d5bd38e69386223a42ff670d961ebb56eca9a65da283ccd0`. Run [Milo.exe](release/win-unpacked/Milo.exe) from the complete unpacked directory to review without installing.

Verification used the installed local tools directly because the sandbox Corepack shim tried to download pnpm. Final packaging used the existing pnpm/NSIS caches outside the sandbox; no project dependencies or installer settings changed. The two junction security tests also required an unsandboxed run. Initial UI test failures exposed synchronization gaps in the test helpers: configuration now waits for the committed chip, and recovery waits for the Save As tab before reopening. The final complete suites passed after those fixes.

The picker regression follows NVIDIA → Nemotron → Build → supported custom effort and verifies automatic close, a single combined chip, absent wizard navigation, provider filtering, Back, cancellation, native-auth handoff, preserved drafts, context states, zoom and reduced motion. This is real Electron UI rendering with synthetic model metadata, not a static mockup.

The docking regression checks that visible pane geometry during hover equals released geometry. It covers both requested nested splits, grouping, changed-hover/Escape, moving outside, short clicks below the drag threshold, real terminal/editor/browser identity, every split divider, minimum-size fallback and exact layout persistence after restart. The existing daily journey retains all-edge/reordering, safe close/reopen, main/sidebar divider and zoom coverage.

All tests use disposable workspaces and data roots. No paid or unknown-price inference was run; native wire execution uses a localhost fixture. TLS verification, OpenCode 2.0.32, schema v3, normal `%APPDATA%\Milo` data, application identity, Dino branding and existing Settings organization remain unchanged. The installed Milo was not overwritten or uninstalled.

Limits: at most four tool groups and one existing native browser surface; preview/undo is in-process. Context remains a last-response estimate. Running shells and unsaved file contents are not silently reconstructed after exit. The installer is unsigned; physical installation/upgrade and new external coding inference are left for manual review. Device-scale tests use per-process Chromium scale overrides on Windows, not changes to global monitor settings.

Manual check: open the rebuilt package, follow the single-chip selection flow and Back, then drag Terminal right of Editor, Browser below Editor and Git into Terminal's tab bar. Change hover targets and press Escape. Resize both dividers and restart to inspect the saved arrangement.

## Git delivery

Tested source commit: **`cba8bf912f93a02694dc4ce1b9e2821889a97a36`** on local `master`. Git author remains Venkatanaga Vaishnav Gadamsetty (`gvnagavaishnav@gmail.com`), matching the existing repository and package author; GitHub email association was not independently authenticated. This report and its evidence are recorded in a documentation follow-up. No Git remote is configured, so no push was possible or attempted and no repository was created. Release binaries, logs and disposable application data remain outside Git.
