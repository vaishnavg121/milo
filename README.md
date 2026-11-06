# Milo · 0.2.0

Milo is a local-first Windows desktop application for conversations, notes, and projects. Version 0.2 adds the lavender/graphite design system, persistent Theme Studio, and a resizable Working Mode layout. **No AI agent or model is connected.** Saving a note never sends it to an AI provider or fabricates a response.

![Milo home](evidence/ui-refinement/home-aurora.png)

## Run the desktop app

The current installer is `release/Milo-Setup-0.2.0-x64.exe`. The standalone application folder is `release/win-unpacked/`; run `Milo.exe` from that folder. Keep the entire folder together. Neither build needs Node, pnpm, Python, or a development server on the destination machine. Installers remain unsigned development artifacts.

For development, use Windows 11, Node.js 24.9+, and pnpm 10.32.1 (pinned in `package.json`):

```powershell
cd C:\Users\gvnag\Documents\ChatGPT\Milo
pnpm.cmd install --frozen-lockfile
pnpm.cmd exec install-electron --no
pnpm.cmd brand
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
- Resizable Working Mode layout with keyboard/pointer separators, optional preview pane, Focus Mode, project metadata selection, and saved layout preferences. Editor, file access, terminal, browser, and agent execution are explicitly unavailable.
- Collapsible chat history, note keyboard preferences, and persistent sidebar/window state. Ambient animation pauses while the window is inactive/hidden and respects Windows reduced motion.
- Native minimize/maximize/restore/close, app menu, single-instance behavior, startup errors, and renderer error boundaries.

Shortcuts: **Ctrl+N** new chat, **Ctrl+K** search, **Ctrl+,** settings, **Ctrl+Shift+H** home, **Ctrl+Enter** save note. Enter also saves when that preference is enabled; Shift+Enter inserts a line break. Use Tab/Shift+Tab to navigate controls and Escape to dismiss dialogs.

Working Mode is a layout foundation. Functional workspace tools, agents, accounts/models, usage, and Jev Auto mode remain future work. Milo does not read project source, run terminals, call providers, or manipulate Git. Ctrl+Shift+F toggles Working Mode's Focus Mode.

## Data and updates

Normal application data is `%APPDATA%\Milo\milo.sqlite3`, with SQLite WAL sidecars and Electron's standard local state. Settings shows the exact runtime path. Close the app before copying its user-data directory for backup. The app records no provider credentials. Uninstall is configured to preserve user data and never touches linked projects. There is no active update service or release publishing.

This repository replaces the earlier Jev Forge web prototype; that implementation remains in Git history. Legacy ignored `.jev-forge` data is preserved and is not imported into Milo. Its historical report is under `docs/history/`.

## Validate and package

```powershell
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build
pnpm.cmd test:desktop
pnpm.cmd package
pnpm.cmd test:packaged
```

The unit tests exercise real SQLite and filesystem sentinels. Desktop tests launch real Electron windows; they use isolated temporary data and mock only native file-picker/confirmation results where deterministic automation is needed. Packaged tests execute `release/win-unpacked/Milo.exe`, use the packaged custom protocol, save data, restart, and verify desktop security and identity.

`scripts/installer-smoke.ps1` provides guarded **Install** and **Uninstall** stages for an isolated per-user installation. See [PACKAGING.md](PACKAGING.md) before running it; it intentionally refuses to overwrite an existing Milo installation.

See [UI_REFINEMENT_REPORT.md](UI_REFINEMENT_REPORT.md) for this milestone's results/screenshots, [M1A_REPORT.md](M1A_REPORT.md) for the desktop foundation history, [ARCHITECTURE.md](ARCHITECTURE.md) for boundaries, and [SECURITY.md](SECURITY.md) for guarantees and limits.
