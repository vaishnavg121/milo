# Milo v0.6.0 · UX overhaul and brand system

Milo now opens directly into the last active conversation. A new installation creates one empty local conversation; launching does not create an OpenCode session or send a prompt. The sidebar retains New Chat, Projects, Search, Pinned, Recent Chats and Settings. The logo returns to the current conversation.

## Conversation and work tools

The header contains the title, project/workspace context, Chat/Work switch and contextual actions. OpenCode's provider, model, primary agent and supported effort occupy a compact row. Connection status is small; detailed setup is available through Connections & setup. The composer stays at the bottom, with attachments and a clear Send action. Local notes remain explicit and retain their existing behavior.

Messages have a restrained avatar, readable Markdown and local code highlighting. Exact historical execution metadata remains available under a collapsed **Response details** disclosure. Streaming, tool cards, errors, approval prompts, stop and resume continue to use the existing backend and session records.

Work keeps the same conversation and session. Its Tools button opens a right dock, or a bottom dock on smaller windows, with Files, Editor, Terminal, Browser and Git tabs. Opening a file switches to Editor. One tool is visible at a time. Closing the dock retains unsaved buffers and running terminals; the isolated browser remains mounted so its controls retain context. The complete workspace remains accessible with Ctrl+Shift+W.

Regression testing found and fixed a saved-session Resume button overlap. It also caught stale Files state after the new Connect-from-chat flow opened a workspace. Workspace buffers now synchronize when the active workspace changes while retaining buffers for an unchanged workspace. A synchronous creation guard prevents the native and renderer Ctrl+N handlers from duplicating a new conversation.

## Models and Settings

Quick selection presents friendly model/provider names, search, provider filtering, Configured/Favorites/Recent/All models and a small health indicator: green verified, amber configured, gray setup/unknown, red error. Exact identifiers remain accessible to assistive tools and in detailed view. Selecting an unsupported effort after a model change resets to Default; supported variants come from native metadata.

**Model details & setup** opens the existing detailed catalogue, authentication handoff, capabilities, variants, pricing, verification evidence and explicit connection test. Settings now has General, Appearance, AI & Agents, Workspace and Advanced. Theme Studio moved to Appearance; provider setup and diagnostics remain in AI & Agents. Existing palettes, custom themes, accent options and persisted preferences remain available.

## Brand

Three original vector directions were explored: Dino Prompt, M Dino and Terminal Fossil. **Dino Prompt** was selected for its recognizable silhouette, terminal underscore and clean monochrome rendering. The same canonical geometry generates the React mark, transparent symbol, graphite/light tiles, nine PNG sizes and seven-resolution Windows ICO. The sidebar, loading state, empty conversation, assistant avatar, window, executable and installer use this identity. See the [brand guide](resources/brand/README.md) and [direction sheet](evidence/v0.6.0/brand-directions.png).

The default remains solid graphite with restrained borders and accents. All custom theme colors continue to come from Theme Studio; no saved appearance is reset.

## Preservation and boundaries

- Application identity remains `dev.milo.desktop`; normal data stays in `%APPDATA%\Milo`.
- SQLite remains schema v3. `ui.lastConversation` is an additive validated setting; existing chats, projects, sessions and preferences are retained. Deleted conversation references are ignored.
- No provider SDK, service/event-stream implementation, tool policy, authentication store or API contract was replaced. The only main-process UX change records the last valid conversation through the existing route operation.
- Chat/Work permission rules, explicit workspace grants, exact approvals, conflict protection, browser isolation, attachment handling and explicit test-cost acknowledgement remain in place.
- No provider inference was run during this milestone. Installed OpenCode service/session tests and local HTTP fixtures verify compatibility without external inference. Successful live NVIDIA inference/coding remains the prior v0.5.1 evidence, not a new v0.6.0 claim.
- Normal user data and linked sources were not used as fixtures. All automated journeys use disposable data/workspaces. No existing installation was overwritten or uninstalled; no release was published.

## Validation and deliverables

**95 automated checks passed** with no failed, skipped or flaky checks in the final suites: 60 repository/unit, 2 installed OpenCode protocol/local-wire, 18 desktop, 7 development and 8 packaged. TypeScript and Windows NSIS packaging passed. The final source compilation was compared byte-for-byte against packaged output files; packaged tests ran after that artifact was built. A separate final packaged capture checked the empty chat, rendered Markdown/code, Settings, Appearance and the 900×640 window at 125% zoom with zero renderer errors. The zoom screenshot uses Electron's native capture to avoid Playwright clipping a zoomed frame.

Final results, source provenance and SHA-256 digests are recorded in [verification.json](evidence/v0.6.0/verification.json). The deliverables are `release/Milo-Setup-0.6.0-x64.exe` and the complete `release/win-unpacked` directory. Keep the entire unpacked directory together.

The regression suite covers SQLite preservation, projects, search, attachments, streaming/approval/stop fixtures, actual OpenCode discovery/session configuration/resume, Build/Plan and variant wire behavior, local Monaco workers, real PowerShell/ConPTY, Git, isolated browser navigation/zoom, themes, small windows and restart. The new UX journey runs in production-compiled, Vite development and packaged Electron builds and asserts zero prompt/test requests while checking quick selection, effort reset, single-chat startup, Ctrl+N, retained tool state and last-active-conversation restoration after visiting Settings.

Screenshots: [new chat](evidence/v0.6.0/new-chat.png), [conversation](evidence/v0.6.0/conversation.png), [focused editor](evidence/v0.6.0/packaged-ux/work-editor.png), [terminal](evidence/v0.6.0/packaged-ux/work-terminal.png), [quick models — synthetic metadata](evidence/v0.6.0/packaged-ux/quick-model-picker.png), [Settings](evidence/v0.6.0/settings.png), [Appearance](evidence/v0.6.0/appearance.png), [small window](evidence/v0.6.0/small-new-chat.png).

## Remaining rough edges and manual review

The detailed model/setup view intentionally retains dense technical metadata. The complete legacy workspace remains denser than the focused dock. At narrow widths tools move below the conversation and some header actions move into the existing action menu. Starting on an entirely empty database creates an ordinary empty chat record, so it appears in history until used or deleted.

The NSIS installer is unsigned. Physical installation, upgrade/uninstall, native account/OAuth interaction and fresh live-provider coding were not repeated. The prior Gemma-specific provider timeout remains unresolved. Monaco's large lazy chunks still produce a build-size advisory; workers and assets are bundled locally. Vite reported transient ResizeObserver loop warnings during dock resizing in the development journey; all seven development tests passed. The separate final packaged screenshot capture recorded no renderer errors.

For manual review, open the packaged build, inspect the new chat and model picker, submit one intentionally chosen configured model task if desired, toggle Chat/Work, edit a disposable file, hide/reopen Tools, and visit Appearance before restarting. Verify that the selected conversation, theme and same saved session return. Use normal approvals for actual tool requests.

## Artifact identity

Installer: **153,419,343 bytes**. SHA-256: `524d91a9a9bd0b32e0c0585b1ff112df6640ea81dcf185a930bbe3c74f4bd6f0`. The final rebuild matched all **106** packaged output files byte for byte; the packaged public catalogue and Dino Prompt ICO also match their source assets. Installer and unpacked executable were built locally; nothing was published.

Source commit: `3db3329ac3a11cdeb5f2bf0724f32024452f12f3` on local `master`. The evidence/report are committed separately. No Git remote is configured and nothing was pushed. Release binaries stay ignored; source, original assets, tests, screenshots and verification records are tracked.
