# Milo · 0.4.1

Milo is a local-first Windows development workspace with local conversations, projects, a bundled Monaco editor, real PowerShell/ConPTY terminals, read-only Git awareness, and persistent Theme Studio. OpenCode v2 is the first coding-agent integration. Local notes remain local; only explicitly submitted OpenCode prompts invoke the selected model. **Live NVIDIA inference remains unverified on this machine: the latest probe timed out; the earlier certificate-chain failure remains a distinct TLS error.**

![Milo workspace](evidence/v0.4.1/workspace.png)

## Run the desktop app

The current installer is `release/Milo-Setup-0.4.1-x64.exe`. The standalone application folder is `release/win-unpacked/`; run `Milo.exe` from that folder. Keep the entire folder together. The app bundles its editor, workers, and terminal native binaries and needs no development server. Tools you run manually (Git, Node, Python, pnpm) must be installed separately. Windows PowerShell is required. Installers remain unsigned development artifacts.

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

- Home, collapsed/expanded navigation, recent conversations and projects.
- Local chats: create, rename, pin/unpin, delete with native confirmation, attach to a project, and retain saved notes.
- Markdown, fenced code, syntax highlighting, and code copy. External links require native confirmation. Remote images and raw HTML execution are not enabled.
- Projects: name/description, optional native-picked local directory, rename/edit, overview/activity, project chats, and metadata removal with native confirmation. Removing a project preserves the actual directory **and its conversations**, which move to personal space.
- SQLite-backed global search across titles, notes, project names, and descriptions. Arrow keys and Enter navigate results.
- Theme Studio in Settings: Dark, Light, True Black, and System bases; seven palettes and Custom; single/dual/triple accents; five backgrounds; glass, motion, gradient intensity, and speed controls. All changes preview immediately and persist.
- Native Open Folder, recent workspaces, lazy file explorer, refresh, file/folder creation and rename, and confirmed Recycle Bin deletion. Explorer hides generated/Git folders by default and can reveal them. Links/junctions must be opened explicitly as separate workspaces; Git metadata is protected from explorer mutations.
- Monaco editor with syntax highlighting, line numbers, find/replace, undo/redo, multiple independent buffers, dirty indicators, Ctrl+S, and Save As for a new copy inside the workspace. UTF-8 and BOM-marked UTF-16 are supported up to 2 MiB. External changes require reload/compare/explicit overwrite, and unsaved edits have discard/close confirmation.
- Up to four real Windows PowerShell/ConPTY terminals with xterm.js, ANSI output, working-directory choice, resize, clear, restart, close, copy/paste, and process cleanup. Shells start only when requested; commands and shell output are not persisted by Milo.
- Read-only Git branch/status, including new repositories and detached HEAD. Milo never automatically stages, commits, resets, merges, or pushes workspace changes.
- Resizable Working Mode with explorer/assistant/terminal visibility toggles, optional disabled browser preview, Focus Mode, and saved proportions. Recent context and existing file tabs restore after restart; shells do not restart.
- Collapsible chat history, note keyboard preferences, and persistent sidebar/window state. Ambient animation pauses while the window is inactive/hidden and respects Windows reduced motion.
- Native minimize/maximize/restore/close, app menu, single-instance behavior, startup errors, and renderer error boundaries.

Shortcuts: **Ctrl+N** new chat, **Ctrl+K** search, **Ctrl+,** settings, **Ctrl+Shift+H** home, **Ctrl+Enter** save note. Enter also saves when that preference is enabled; Shift+Enter inserts a line break. Use Tab/Shift+Tab to navigate controls and Escape to dismiss dialogs.

Workspace → Open Folder explicitly authorizes filesystem editing in that workspace. Existing project links remain metadata until you open a folder in Working Mode. The terminal runs user-entered commands with your Windows account's normal permissions, including the ability to change directory. OpenCode connects through its separately installed v2.0.x CLI. Browser preview, other agents, account pooling and orchestration remain future work. Ctrl+Shift+F toggles Focus Mode; Ctrl+F / Ctrl+H find and replace in Monaco; Ctrl+Shift+C copies a terminal selection and Ctrl+V pastes.

## Data and updates

Normal application data is `%APPDATA%\Milo\milo.sqlite3`, with SQLite WAL sidecars and Electron's standard local state. Settings shows the exact runtime path. Close the app before copying its user-data directory for backup. The app records no provider credentials. Uninstall is configured to preserve user data and never touches linked projects. There is no active update service or release publishing.

This repository replaces the earlier Jev Forge web prototype; that implementation remains in Git history. Legacy ignored `.jev-forge` data is preserved and is not imported into Milo. Its historical report is under `docs/history/`.

## Validate and package

```powershell
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build
pnpm.cmd test:opencode # real CLI + isolated HTTP mock + one NVIDIA inference probe; may incur usage
pnpm.cmd test:desktop
pnpm.cmd test:development
pnpm.cmd package
pnpm.cmd test:packaged
```

The unit tests exercise real SQLite and filesystem sentinels. Desktop tests launch real Electron windows; they use disposable repositories and mock only native picker/confirmation results where deterministic automation is needed. Packaged tests execute `release/win-unpacked/Milo.exe`, exercise Monaco and native PowerShell with no development server, save files/data, restart, and verify security and local workers. See [PACKAGING.md](PACKAGING.md) for Node-API verification and the optional source rebuild path.

`scripts/installer-smoke.ps1` provides guarded **Install** and **Uninstall** stages for an isolated per-user installation. See [PACKAGING.md](PACKAGING.md) before running it; it intentionally refuses to overwrite an existing Milo installation.

See [MILO_V0.4.1_REPORT.md](MILO_V0.4.1_REPORT.md) for current results and manual test steps, [UI_REFINEMENT_REPORT.md](UI_REFINEMENT_REPORT.md) and [M1A_REPORT.md](M1A_REPORT.md) for history, [ARCHITECTURE.md](ARCHITECTURE.md) for boundaries, and [SECURITY.md](SECURITY.md) for guarantees and limits.

## OpenCode

Install/configure the official OpenCode v2.0.x CLI separately using [OpenCode setup](https://opencode.ai/docs). Milo detects the native executable from PATH, starts an authenticated loopback service in the explicitly opened workspace, and discovers actual providers/models and Build/Plan agents. Credentials stay in OpenCode; no key is copied into Milo.

In Working Mode, open a disposable folder, Connect OpenCode, explicitly choose provider/model/agent/project, and Create OpenCode session. Start submits the prompt; Stop requests and confirms a real interrupt. Approve each requested operation with Allow once or Deny. Persistent approval is opt-in and offered only for provider-supplied exact workspace read/edit paths. Approvals are not an OS sandbox: an approved shell command runs with your Windows permissions.

Responses and tool details use the existing chat message view; agent changes refresh the explorer/Git and open buffers retain their conflict protection. Session history preserves original remote IDs. After restarting, Resume saved session reconnects without creating a replacement or resending a prompt. Usage displays provider-reported tokens/cost; subscription quota is not exposed. No model fallback is automatic.

`@opencode/client@2.0.32` is the installed v2 CLI's first-party HTTP client. The brief's preferred `@opencode-ai/sdk` targets legacy v1 and is incompatible with this installed API. See the milestone report for the versioned integration references, limits, mocked/live evidence and exact manual verification procedure.


### Session controls and provider setup / 0.4.1

The compact toolbar selects the real primary agent (Build, Plan or configured custom primary), model, and that model's actual reasoning variant independently in the same OpenCode session. Default is always available; unsupported variants are never invented. Agent defaults are displayed while the explicit session model remains independent. Each response retains its actual provider/model/mode/variant after later changes.

Choose model opens a searchable, paginated catalogue with This Project, All Models, Ready to Use, Connected Models, Setup Required, Favorites and Recently Used views. Project choices come from the installed CLI, including custom models. A dated public models.dev snapshot supplies broader discovery; Refresh discovery refreshes that public metadata with TLS validation enabled. Catalogue presence, connection metadata, configured authentication and verified inference are distinct facts.

Configure & Select opens OpenCode's own interactive authentication console. Enter API keys or complete OAuth there, then return to Milo and choose Refresh & select requested model. Milo selects only that requested model after it appears enabled in the project. Cancel keeps the previous model. Credentials already saved in the native console remain OpenCode-managed. Public profile labels and authentication types are displayed where reported; Manage profiles opens OpenCode's native account picker. No account pool or per-session billing-account selection is implemented.

Test Connection requires an explicit usage acknowledgement and sends one short prompt in a separate temporary session with tools denied. Project instructions may be included by OpenCode. It can consume provider credits. TLS, network, rejected credentials, quota/model failures and successful inference have distinct results; authentication presence never means VERIFIED. Last successful inference time survives a later failed test. Cancel requests interrupt and preserves the original conversation.
