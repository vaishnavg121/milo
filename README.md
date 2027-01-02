<p align="center"><img src="resources/brand/milo-128.png" width="88" alt="Milo's dinosaur logo"></p>

<h1 align="center">Milo</h1>

<p align="center">A Windows desktop workspace for the coding agents you already use.<br>Chats, project files, an editor, terminals and browser previews in one app, stored on your computer.</p>

![Milo's home screen](docs/images/home.png)

> **Early preview.** Milo is under active development. The current version is 0.11.0-stage-a.71, for Windows 11 (64-bit).

## Download

**[Download the Milo installer](https://github.com/vaishnavg121/milo/releases/download/v0.11.0-stage-a.71/Milo-Setup-0.11.0-stage-a.71-x64.exe)** (about 235 MB), or see [all releases](https://github.com/vaishnavg121/milo/releases).

1. Open the file. It is not signed yet, so Windows may say it does not know the publisher. Choose **More info**, then **Run anyway**, only if you downloaded it from this page. Each release lists a SHA-256 checksum you can compare.
2. Install at least one agent's own command-line tool (see [the table below](#what-works-with-each-agent)).
3. Open Milo, choose the agent in the message box, and sign in with your own account.

## What it does

- **One place for several agents.** Talk to OpenCode, Codex, Claude Code or Cursor through their own official command-line tools, with your own accounts.
- **Several accounts.** Add more of your own ChatGPT or Claude accounts and choose one per conversation.
- **Milo mode.** Describe a project. Milo plans it, gives the steps to your agents, checks what they build and tells you how to try it.
- **Handoffs you can read.** Switch agents in the middle of a conversation. The next agent gets the whole conversation as far as its window allows. Milo shows it first, and you can edit it before it is sent.
- **Approvals before changes.** In Work mode, agents ask before they edit files or run commands. In Settings you can let project edits and everyday commands run, and be asked only for serious things. Chat mode is for questions and makes no changes.
- **A project per conversation.** Each conversation has its own folder, or none at all.
- **Real tools beside the chat.** Monaco editor, PowerShell terminals, Git status and browser tabs in a dockable layout.
- **Side Chat** (Ctrl+Shift+J). Ask a second question about the main conversation without interrupting it.
- **Workspace Hub** (Ctrl+Shift+B). See Git, agents, terminals and anything waiting for you.
- **Plugins.** Add an MCP server once and allow it for OpenCode, Codex, Claude Code or Cursor. In Milo mode you approve them, and web search, together with the plan; changes outside the project still wait for your click.
- **Pictures, voice, music and video.** Agents can make pictures with your own free Cloudflare account or your graphics card, and speech in 31 languages, music, sound effects and short videos on your computer. Milo asks before it downloads a model.
- **Themes and fonts.** Presets, custom palettes and separate font settings.

## What works with each agent

| Agent | Chat | Work (edits and commands) | Notes |
| --- | --- | --- | --- |
| OpenCode 2 or newer | Yes | Yes, with approvals | Its own provider accounts or API keys |
| Codex | Yes | Yes, with approvals | ChatGPT sign-in or API key |
| Claude Code | Yes | Yes, with approvals | Its own sign-in or API key |
| Cursor | Yes | No | Chat only: its edit tool can write outside the open folder without asking |
| Antigravity | No | No | Setup and model listing only; it cannot run prompts inside Milo |

Install each agent's CLI separately. New versions work at once: Milo tries each one once on your computer, without your account and without using your plan, and sees whether it still stays in the open folder and asks before it changes anything. If one does not, Milo says what is wrong and switches off only what is not safe. Cursor cannot be tried without an account, so Milo runs it read-only and stops it if it changes a file.

## Known limits

- **Milo mode is new.** It works with Codex, Claude Code and OpenCode, and Milo has to stay open. Its automated tests use stand-in agents, so expect rough edges with real projects. It never deletes files or pushes, so projects that need that stop and ask you.
- **Jev is optional.** It picks the models in Milo mode, and it never runs anything. Without a Jev key, Milo picks them himself, by their test results, cost and what is left of your plans. With a key you can choose between the two at any time.
- Handoffs between real agents have been tested live only between Codex and Cursor. Other pairs are covered by automated tests with stand-in agents.
- A command that runs, whether you approved it or your approval level allowed it, has your normal Windows permissions. Approvals are not a sandbox.
- Installers are unsigned, so Windows may warn about them. Milo tells you when a newer version is on the downloads page and installs it after your click (from 0.11.0-stage-a.23 on; install that one by hand once).

See [known runtime limitations](docs/testing/KNOWN_RUNTIME_LIMITATIONS.md) for details.

## Run from source

You need Windows 11, Node.js 24.9 or later, and the pnpm version pinned in `package.json`.

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd exec install-electron --no
pnpm.cmd dev
```

To build an installer in `release/`, run `pnpm.cmd package`. See [packaging](PACKAGING.md).

## Your data

Conversations, projects, settings and drafts stay in a local database under `%APPDATA%\Milo`. The database is not encrypted. API keys you give Milo are encrypted with your Windows account. Each agent manages its own sign-in, and what you send to an agent goes to that agent's provider. See [security](SECURITY.md).

## Development

```powershell
pnpm.cmd typecheck
pnpm.cmd test           # unit tests
pnpm.cmd build
pnpm.cmd test:desktop   # Electron journeys with disposable profiles
pnpm.cmd test:packaged  # needs a packaged build
```

| Folder | Contents |
| --- | --- |
| `src/main` | Database, workspace access, terminals, browser and agent adapters |
| `src/preload` | The validated bridge between the app window and the main process |
| `src/renderer` | The React interface |
| `src/shared` | Typed contracts and validation rules |
| `tests` | Unit, desktop, packaged and opt-in live tests |

To continue the development of Milo, start with the [handover](HANDOVER.md). More reading: [architecture](ARCHITECTURE.md), [user guide](docs/USER_GUIDE_0.10.6.md), [Auto Mode design](docs/architecture/AUTO_MODE_V0.11_DESIGN.md), [changelog](CHANGELOG.md) and [development reports](docs/reports/README.md).
