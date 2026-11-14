# Milo · 0.7.1

Milo is a local-first Windows development workspace with local conversations, projects, a bundled Monaco editor, real PowerShell/ConPTY terminals, read-only Git awareness, and persistent Theme Studio. OpenCode v2 is the first coding-agent integration. Local notes remain local; only explicitly submitted OpenCode prompts invoke the selected model. **Real NVIDIA inference and coding are verified in packaged v0.5.1 using `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`. The earlier Gemma-specific timeout remains unresolved. TLS validation remains enabled; no paid-model tests were run.**

![Milo Settings](evidence/v0.7.0/settings-packaged/appearance.png)

## Runtime status after the v0.7.1 audit

The single model chip now opens a full-width, keyboard-accessible picker with properly separated provider rows and no trailing glyph. Animated backgrounds use 18-second Slow, 8-second Normal and 3.5-second Fast cycles, while Solid runs no ambient animation. Existing theme preferences remain compatible.

Google Antigravity is available from **Change runtime** in that same popover. The source now discovers the official CLI in `%LOCALAPPDATA%\agy\bin` and supports choosing an absolute executable through a native dialog. Installed `agy` **1.5.8** was verified with ACP v1, API-key authentication acknowledgment, exact native model/thinking options and same-session recovery. The desktop IDE does not substitute for the CLI. Use the [official CLI setup guide](https://antigravity.google/docs/install?tab=cli), then Check installation again.

Consumer Google sign-in is disabled in Milo. The implemented route uses an approved `GEMINI_API_KEY` in the main/native environment and a separate Milo-owned Gemini-provider profile. Keep keys out of chats and workspace files. The user's approved free-tier-only `gemini-3.8-flash` returned native **503 / UNAVAILABLE** errors during minimal response verification; no successful answer or real coding result is claimed. No paid or unknown-cost model was requested.

**Antigravity prompting and coding remain disabled in Electron’s main process.** Native workspace/tool/subagent containment and real Allow/Deny coding still require verification. OpenCode remains the working coding runtime. Existing conversations retain their original runtime and native IDs; start a new chat when changing a bound conversation's runtime. See the [v0.7.1 completion audit](MILO_V0.7.1_ANTIGRAVITY_COMPLETION_REPORT.md) for actual protocol evidence and blockers. The local v0.7.1 validation build includes terminal setup, browser tabs and visible theme motion; Antigravity agent execution remains incomplete. See the [current integration report](MILO_V0.7.1_COMPLETE_INTEGRATION_REPORT.md). The existing v0.7.0 installer is preserved.

## Run the desktop app

The current local validation installer is `release/v0.7.1/Milo-Setup-0.7.1-x64.exe`. The standalone application folder is `release/v0.7.1/win-unpacked/`; run `Milo.exe` from that folder. Keep the entire folder together. The app bundles its editor, workers, and terminal native binaries and needs no development server. Tools you run manually (Git, Node, Python, pnpm) must be installed separately. Windows PowerShell is required. Installers remain unsigned development artifacts.

For development, use Windows 11, Node.js 24.9+, and pnpm 10.32.1 (pinned in `package.json`):

```powershell
cd C:\Users\gvnag\Documents\ChatGPT\Milo
pnpm.cmd install --frozen-lockfile
pnpm.cmd exec install-electron --no
pnpm.cmd brand
pnpm.cmd native:verify
pnpm.cmd dev
```

The Electron 45 package downloads its runtime separately. Run `install-electron` once after dependency installation; it is a no-op when the official binary is present. Initial dependency and packaging-tool downloads need internet. The installed app works locally without cloud services. `pnpm dev` opens a native Milo window; it does not ask the user to open a browser. Close Milo normally, or stop the development command with Ctrl+C.

To run a production compilation without packaging:

```powershell
pnpm.cmd build
pnpm.cmd start
```

## What works

- Conversation-first launch, collapsed/expanded navigation, recent conversations and projects.
- Local chats: create, rename, pin/unpin, delete with native confirmation, attach to a project, and retain saved notes.
- Markdown, fenced code, syntax highlighting, and code copy. Ordinary web links open in Milo’s browser; OAuth uses the system browser. Remote images and raw HTML execution are not enabled.
- Projects: name/description, optional native-picked local directory, rename/edit, overview/activity, project chats, and metadata removal with native confirmation. Removing a project preserves the actual directory **and its conversations**, which move to personal space.
- SQLite-backed global search across titles, notes, project names, and descriptions. Arrow keys and Enter navigate results.
- Theme Studio in Settings: Dark, Light, True Black, and System bases; seven palettes and Custom; single/dual/triple accents; five backgrounds; glass, motion, gradient intensity, and speed controls. All changes preview immediately and persist.
- Native Open Folder, recent workspaces, lazy file explorer, refresh, file/folder creation and rename, and confirmed Recycle Bin deletion. Explorer hides generated/Git folders by default and can reveal them. Links/junctions must be opened explicitly as separate workspaces; Git metadata is protected from explorer mutations.
- Monaco editor with syntax highlighting, line numbers, find/replace, undo/redo, multiple independent buffers, dirty indicators, Ctrl+S, and Save As for a new copy inside the workspace. UTF-8 and BOM-marked UTF-16 are supported up to 2 MiB. External changes require reload/compare/explicit overwrite, and unsaved edits have discard/close confirmation.
- Up to four real Windows PowerShell/ConPTY terminals with xterm.js, ANSI output, working-directory choice, resize, clear, restart, close, copy/paste, and process cleanup. Shells start only when requested; commands and shell output are not persisted by Milo.
- Read-only Git branch/status, including new repositories and detached HEAD. Milo never automatically stages, commits, resets, merges, or pushes workspace changes.
- Resizable Working Mode with explorer/assistant/terminal visibility toggles, dockable browser tabs, Focus Mode, and saved proportions. Recent context and existing file tabs restore after restart; shells do not restart.
- Collapsible chat history, note keyboard preferences, and persistent sidebar/window state. Ambient animation pauses while the window is hidden/minimized and respects Windows reduced motion.
- Native minimize/maximize/restore/close, app menu, single-instance behavior, startup errors, and renderer error boundaries.

Shortcuts: **Ctrl+N** new chat, **Ctrl+K** search, **Ctrl+,** settings, **Ctrl+Shift+H** last conversation, **Ctrl+Enter** save note. Enter also saves when that preference is enabled; Shift+Enter inserts a line break. Use Tab/Shift+Tab to navigate controls and Escape to dismiss dialogs.

Workspace → Open Folder explicitly authorizes filesystem editing in that workspace. Existing project links remain metadata until you open a folder in Working Mode. The terminal runs user-entered commands with your Windows account's normal permissions, including the ability to change directory. OpenCode connects through its separately installed v2.0.x CLI. Browser preview is available in Work tools; other agents, account pooling and orchestration remain future work. Ctrl+Shift+F toggles Focus Mode; Ctrl+F / Ctrl+H find and replace in Monaco; Ctrl+Shift+C copies a terminal selection and Ctrl+V pastes.

## Data and updates

Normal application data is `%APPDATA%\Milo\milo.sqlite3`, with SQLite WAL sidecars and Electron's standard local state. Settings shows the exact runtime path. Close the app before copying its user-data directory for backup. OpenCode credentials remain OpenCode-managed. Antigravity’s optional API-key setup encrypts its key with Windows safeStorage under the owned user-data credentials folder and injects it only into native Antigravity processes. Raw keys never enter SQLite, workspace files or command arguments. Uninstall is configured to preserve user data and never touches linked projects. There is no active update service or release publishing.

This repository replaces the earlier Jev Forge web prototype; that implementation remains in Git history. Legacy ignored `.jev-forge` data is preserved and is not imported into Milo. Its historical report is under `docs/history/`.

## Validate and package

```powershell
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build
pnpm.cmd test:opencode # installed-service protocol + local HTTP mock; no live provider inference
pnpm.cmd test:desktop
pnpm.cmd test:development
pnpm.cmd package
pnpm.cmd test:packaged
```

The unit tests exercise real SQLite and filesystem sentinels. Desktop tests launch real Electron windows; they use disposable repositories and mock only native picker/confirmation results where deterministic automation is needed. Set `MILO_PACKAGED_EXE` to `release/v0.7.1/win-unpacked/Milo.exe` for this candidate. Packaged tests execute that packaged application, exercise Monaco and native PowerShell with no development server, save files/data, restart, and verify security and local workers. See [PACKAGING.md](PACKAGING.md) for Node-API verification and the optional source rebuild path.

`scripts/installer-smoke.ps1` provides guarded **Install** and **Uninstall** stages for an isolated per-user installation. See [PACKAGING.md](PACKAGING.md) before running it; it intentionally refuses to overwrite an existing Milo installation.

See [MILO_V0.6.5_REFINEMENT_REPORT.md](MILO_V0.6.5_REFINEMENT_REPORT.md) for the current Settings release and verification, [MILO_PRE_MANUAL_QA_REPORT.md](MILO_PRE_MANUAL_QA_REPORT.md) for the preceding hardening pass, [MILO_V0.5.1_DEBUG_REPORT.md](MILO_V0.5.1_DEBUG_REPORT.md) for the previous live coding evidence, [ARCHITECTURE.md](ARCHITECTURE.md) for boundaries, and [SECURITY.md](SECURITY.md) for guarantees and limits.

## OpenCode

Install/configure the official OpenCode v2.0.x CLI separately using [OpenCode setup](https://opencode.ai/docs). Milo detects the native executable from PATH, starts an authenticated loopback service in the explicitly opened workspace, and discovers actual providers/models and Build/Plan agents. Credentials stay in OpenCode; no key is copied into Milo.

In Working Mode, open a disposable folder, Connect OpenCode, explicitly choose provider/model/agent/project, and Create OpenCode session. Start submits the prompt; Stop requests and confirms a real interrupt. Approve each requested operation with Allow once or Deny. Persistent approval is opt-in and offered only for provider-supplied exact workspace read/edit paths. Approvals are not an OS sandbox: an approved shell command runs with your Windows permissions.

Responses and tool details use the existing chat message view; agent changes refresh the explorer/Git and open buffers retain their conflict protection. Session history preserves original remote IDs. After restarting, Resume saved session reconnects without creating a replacement or resending a prompt. Usage displays provider-reported tokens/cost; subscription quota is not exposed. No model fallback is automatic.

`@opencode/client@2.0.32` is the installed v2 CLI's first-party HTTP client. The brief's preferred `@opencode-ai/sdk` targets legacy v1 and is incompatible with this installed API. See the milestone report for the versioned integration references, limits, mocked/live evidence and exact manual verification procedure.

### Session controls and provider setup

The compact toolbar selects the real primary agent (Build, Plan or configured custom primary), model, and that model's actual reasoning variant independently in the same OpenCode session. Default is always available; unsupported variants are never invented. Agent defaults are displayed while the explicit session model remains independent. Each response retains its actual provider/model/mode/variant after later changes.

Choose model opens quick selection with Configured, Favorites, Recent and All models views. Model details & setup opens the complete searchable, paginated catalogue with project, readiness, connection and setup filters. Project choices come from the installed CLI, including custom models. A dated public models.dev snapshot supplies broader discovery; Refresh discovery refreshes that public metadata with TLS validation enabled. Catalogue presence, connection metadata, configured authentication and verified inference are distinct facts.

Configure & Select opens OpenCode's own interactive authentication console. Enter API keys or complete OAuth there, then return to Milo and choose Refresh & select requested model. Milo selects only that requested model after it appears enabled in the project. Cancel keeps the previous model. Credentials already saved in the native console remain OpenCode-managed. Public profile labels and authentication types are displayed where reported; Manage profiles opens OpenCode's native account picker. No account pool or per-session billing-account selection is implemented.

Test Connection requires an explicit usage acknowledgement and sends one short prompt in a separate temporary session with tools denied. Project instructions may be included by OpenCode. It can consume provider credits. TLS, network, rejected credentials, quota/model failures and successful inference have distinct results; authentication presence never means VERIFIED. Last successful inference time survives a later failed test. Cancel requests interrupt and preserves the original conversation.

## Conversation workflow / 0.6.1

New Chat opens a conversation with OpenCode setup and a persistent draft. Choose an explicit folder, connect OpenCode, choose the inference provider/model, primary agent and supported effort, then Send. No model or paid fallback is selected automatically. Local notes remain available as an explicit alternative; existing local-note conversations are preserved. Only an empty conversation can be connected to a new remote session, retaining its identity and project.

The sidebar contains New Chat, Projects, Search, collapsible Pinned, dated Recent Chats and Settings. Recent conversation menus support rename, pin and confirmed delete; projects can be pinned too. The default appearance is solid graphite with one accent and no background animation or glass. Saved Theme Studio/custom settings remain unchanged.

Chat and Work are Milo interface modes, independent of OpenCode Build/Plan/custom primary agents. Chat denies all agent tools in the backend. Work uses the real effective OpenCode rules with approvals. Switching does not send a task. Work's Tools button opens a dock with Files, Editor, Terminal, Browser and Git tabs. One tool is visible at a time; switching tabs or closing the dock preserves editor buffers and terminal processes. Ctrl+Shift+W opens the complete workspace; Ctrl+Shift+L opens all conversations. The last active conversation and original session restore after restart, without replacing a missing session or replaying a prompt.

Use + to select files, images, PDFs, DOCX, ZIP contents or a folder reference. Review/remove chips before sending. Files are snapshotted into deduplicated local storage; provider transmission starts only when you submit. Text/code is UTF-8; DOCX converts its main document text; ZIP requires explicit selection of supported entries and has traversal/link/expansion limits. Folder references contain names only, without recursively attaching contents. Images/PDFs require the selected model to report that input modality. Native file drop and PNG paste are supported. Original files are never changed by attaching or removing them.

Browser tabs use separate sandboxed WebContentsViews with no Node or Milo bridge. Ordinary app links open internally by default, with an external-link preference. Tabs support address entry, HTTPS and HTTP localhost, history, reload/stop, errors, zoom, copy URL, close/reopen, docking and safe address restoration. Downloads and sensitive permissions are blocked; popups require an explicit new-tab action. OAuth uses the system browser. Privileged URL schemes and embedded authentication are blocked. Git diffs are read-only and bounded; no staging, committing or pushing of linked repositories is automatic.

Settings groups General, Appearance/Theme Studio, AI & Agents, Workspace and Advanced. The quick model picker shows provider, friendly model name and configured/verified state; Model details & setup and Settings expose exact IDs, authentication, capabilities, variants, pricing and diagnostics. The audit covers the complete public/project catalogue and distinguishes metadata from actual inference, with last success, latency and classified errors. Batch verification is explicit and sequential, with a request deadline and total time budget; paid/unknown-price or unconfigured choices are refused. Reported $0 pricing is not a subscription quota guarantee.

Ordinary regression commands do not invoke live providers. The separate `test:live-zero` script requires both `MILO_LIVE_ZERO_PRICE=1` and an explicitly approved `MILO_LIVE_MODEL` (for example, `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`). It refuses paid/unknown-price or unavailable choices and fails on incomplete inference. A timeout is not success. See the v0.5.1 debug report for verified scope and remaining manual checks.

The Dino Prompt identity is generated from shared vector geometry for monochrome interface marks, light/dark tiles, Windows icons and the installer. See [the brand guide](resources/brand/README.md) and [the three explored directions](resources/brand/directions.svg). Normal startup opens the last active conversation, even after leaving it for Settings, or creates one empty local conversation when no chats exist. No remote session or inference starts on launch.

The v0.6.1 composer contains provider/model, primary agent and exact supported effort controls. Enter follows the existing Enter preference, Shift+Enter inserts a line, and Ctrl+Enter submits. Work tabs can be reordered, moved and split into two resizable panes; the main divider and sidebar also resize and persist. Use a tab action menu to split right/down or maximize. Reopening a closed terminal never replays its command. Settings > General offers system font choices; Ctrl+Plus/Minus/0 and Ctrl+wheel apply persistent application zoom (80–150%) independently of embedded page zoom. Saved OpenCode history is displayed immediately and resumes through its original explicit Resume action.

The corrected v0.6.2 composer has one combined model/agent/effort chip. Its popup shows one screen at a time, with a top back arrow, and commits on the final effort choice. Tool dragging shows the actual final layout while hovering, without a split-selector overlay. See [the correction report](MILO_V0.6.2_CORRECTION_REPORT.md) for current screenshots, verification and package hashes.

Settings v0.6.3 introduced internal vertical navigation, real registered search, remembered sections, responsive Theme Studio, OpenCode management, workspace preferences, validated data/log folder actions and structured private diagnostics. See [the Settings report](MILO_V0.6.5_REFINEMENT_REPORT.md).

Milo v0.6.4 adds configured-first model discovery, natural-height picker rows, local first-prompt titles and lazy chat creation. Unsent drafts stay outside history; first submission saves exactly one conversation. Settings and Ctrl+Plus/Equal/Minus/0 share native persisted app zoom through 200%.

Milo v0.6.5 opens configured model choices directly, visualizes last-known context, coordinates palette surfaces and effects, and adds persistent expanded/collapsed/hover sidebar modes. See the refinement report for verification and limits.

Antigravity setup is available in Settings → AI & Agents. Open Setup Terminal creates a genuine named PowerShell tab without losing the conversation draft. Configure API key uses hidden native input and Windows encryption. Test Connection and Refresh Models inspect ACP metadata without sending a model prompt. Prepare native CLI uses an acknowledged model/thinking choice and leaves its command unsubmitted for review. The CLI’s own first-run setup may still require interaction. Manual native CLI operation uses normal Windows permissions and is distinct from the disabled supervised Milo ACP execution.
