# Milo

Milo is a local-first Windows workspace for developing software with an assistant. It keeps conversations, project folders, a code editor, terminals, and browser previews in one desktop app.

![Milo Settings and Theme Studio](evidence/v0.7.0/settings-packaged/appearance.png)

## Install and run

Run the versioned Windows x64 installer built in `release/`. It is named `Milo-Setup-<version>-x64.exe`, where the version is the one in `package.json`. Building an installer does not update an installed copy; Settings shows the version you are running. To run the packaged app without installing, keep the matching `win-unpacked/` folder together and start its `Milo.exe`. Local installers are unsigned. Milo also runs from the source checkout using the commands below.

Milo stores conversation history, projects, settings, attachments and drafts locally. Opening a workspace grants access to its folder. A linked project stays a reference until you open it, and removing that reference preserves its files and conversations.

## Choose a runtime

| Runtime | What works in Milo |
| --- | --- |
| OpenCode v2.0.x | Coding through the separately installed CLI. Connect it, choose a model and compatible Build or Plan agent, and review work-mode tool requests. The picker shows project-available model IDs, favorites, recents and supported thinking levels. [OpenCode setup](https://opencode.ai/docs/) |
| Codex | Chat and Work through the official CLI, with your ChatGPT sign-in or an API key. Work mode is sandboxed and asks before edits and commands. |
| Claude Code | Chat and Work through the official CLI, with its own sign-in or an API key. Work mode asks before edits and commands. |
| Cursor | Chat only, through the official CLI. Work mode is blocked because Cursor's edit tool can write outside the open folder without asking. |
| Antigravity ACP | Approved Gemini API-key setup, native model and thinking discovery, session configuration and resumption. Antigravity inference and tools inside Milo remain disabled pending verification of workspace and tool containment. [Authorization report](MILO_ANTIGRAVITY_AUTHORIZATION_COMPLETION_REPORT.md) |

Use **Settings → AI & Agents → Antigravity runtime → Connect Google Account in CLI** to open the official standalone CLI. Milo skips installation when a compatible CLI is present. If installation is needed, Milo asks permission, verifies the download and continues automatically. Use the CLI’s own system-browser flow when it asks for Google sign-in. **Sign Out in CLI** and **Change Google Account in CLI** guide you to the native `/logout` command. The Google account stays in Antigravity’s own applications.

For model discovery in Milo, use **Antigravity → Connect Antigravity** in the composer and a separately approved Gemini API key. **Return to model picker** reopens the original conversation after verification. Choose the model and open its thinking options to pick a level advertised by the runtime.

Running Codex, Claude Code or Cursor from Milo is enabled per CLI version, after its restriction checks pass on that version.

## Conversations

- **Switching agents:** a reviewed handoff shows what the next agent will receive. You can edit it before it goes with your next message.
- **Projects:** each conversation has its own project folder, or no project at all.
- **Side Chat** (Ctrl+Shift+J): ask Codex, Claude Code or Cursor a separate question about the main conversation. It changes nothing.
- **Workspace Hub** (Ctrl+Shift+B): Git, agents, tabs, terminals and anything waiting for you, for the conversation's project.
- **Plugins:** install an MCP server once and allow it for Codex, Claude Code or Cursor. OpenCode and Antigravity do not receive plugins.
- **Jev** (optional): an evaluator you can try in Settings. It never runs anything.
- **Auto Mode Lab:** replays sample scenarios to show routing decisions. It does not run agents.

## Workspaces

- Write local notes, search saved chats and projects, and attach files before submitting a prompt.
- Use the bundled Monaco editor, PowerShell terminals, Git status and browser tabs in the dockable Work view. Chat mode blocks agent tools. Approved shell commands run with your Windows user permissions.
- Set theme, sidebar, zoom and layout preferences in Settings. Ordinary application links open inside Milo by default. Authentication links use the system browser.

## Develop and contribute

Use Windows 11, Node.js 24.9 or later, and the pnpm version pinned in `package.json`. Run from the repository root.

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd exec install-electron --no
pnpm.cmd dev
```

```powershell
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build
pnpm.cmd test:desktop
pnpm.cmd test:development
pnpm.cmd test:opencode
pnpm.cmd package
pnpm.cmd test:packaged
```

`test:opencode` uses the real local OpenCode service and a mock HTTP provider. Desktop tests use disposable workspaces and profiles. To verify the versioned Windows build, set `MILO_PACKAGED_EXE` to the executable in its `win-unpacked` directory. See [packaging and installer smoke testing](PACKAGING.md).

- `src/main` owns SQLite, workspace access, the isolated browser, terminal processes and runtime adapters.
- `src/preload` exposes validated requests to the trusted application renderer.
- `src/renderer` holds the React UI. `src/shared` holds the typed contracts and validation rules.
- `tests` covers unit logic, desktop journeys, packaged behavior and separately gated integration checks.

Use the configured Git author and commit each meaningful change after the relevant tests and a staged secret check. Push to the authorized default branch and verify its remote tip. Keep local databases, credentials, diagnostic captures and release binaries out of Git. See [AGENTS.md](AGENTS.md) and the [changelog](CHANGELOG.md).

## Data and roadmap

Normal user data lives under `%APPDATA%\Milo`. OpenCode manages its own credentials. Milo encrypts its optional Gemini API keys with Windows user-bound storage. Google OAuth credentials and authorization codes stay with the official Antigravity CLI and the system browser. See [architecture](ARCHITECTURE.md) and [security boundaries](SECURITY.md).

The next Antigravity gates are to verify supported workspace and tool restrictions on the installed CLI and test authorized execution in disposable projects. Enterprise authentication and consumer OAuth integration remain unavailable in Milo. Release signing and an update channel remain future work.
