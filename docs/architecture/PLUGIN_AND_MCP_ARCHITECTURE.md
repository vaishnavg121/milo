# Plugin and MCP architecture (Milo v0.10.6)

Milo keeps one registry of tools (“plugins”) and hands each one to the coding agents you allow, through each agent’s own documented per-session interface. You install a server once; you never configure it five times. The agents’ own configuration files are read for import and never written.

## 1. Parts

| Part | File | Role |
| --- | --- | --- |
| Shared model | `src/shared/plugins.ts` | `PluginRecord`, states, capabilities, the runtime support matrix (`RUNTIME_SUPPORT`), validation (`validateDraft`), read-only rules (`readOnlyTools`, `sideChatTools`), the capability record for Jev, IPC operations |
| Catalog | `src/shared/pluginCatalog.ts` | 28 entries, each with publisher, trust (official / MCP reference / third-party / custom), install recipe, auth kind, capabilities and **how and when it was verified** |
| Service | `src/main/pluginService.ts` | Registry (SQLite setting `plugins.registry`), Milo’s own MCP client (official SDK v2), discovery, direct calls, cancellation, bounded retry, sanitized logs and call history, per-runtime server lists, conversation scope, import, capability records |
| Secrets | `src/main/pluginSecrets.ts` | One DPAPI-encrypted file per value (`credentials/plugins/<id>.<hash>.secret`) |
| OAuth | `src/main/pluginOAuth.ts` | `OAuthClientProvider` for the SDK; one-time loopback receiver; token status (never the token) |
| Import | `src/main/pluginImport.ts` | Read-only parsers for Claude Code, Codex (TOML subset), Cursor, OpenCode (JSONC) and Antigravity config files: names, programs, addresses; **never values** |
| Runtime hand-off | `src/main/cliRuntimeService.ts`, `claudeCodeRunner.ts`, `codexAppServer.ts`, `cursorAcp.ts` | Per-turn server lists, approvals, attribution |
| UI | `src/renderer/src/views/Plugins.tsx`, `components/PluginControl.tsx`, `components/WorkspaceHub.tsx` (Plugins view), `components/PluginSettings.tsx` | Directory, composer control, Hub, Settings |

## 2. MCP client

- SDK: `@modelcontextprotocol/client` 2.4.0 (Apache-2.0), implementing the 2026-07-28 specification and negotiating older revisions (servers answered with 2025-11-25 and 2025-06-18 in tests).
- Transports: **stdio** (local programs, started with a minimal environment: PATH and system folders plus the plugin’s own variables; no Milo secrets) and **Streamable HTTP** (remote; in the app through Electron’s network stack, which handles proxies and IPv4/IPv6 fallback; Node’s own fetch failed intermittently on some IPv6 routes during verification). Legacy HTTP+SSE is not offered.
- Lifecycle: connect → initialise (capability negotiation) → list tools, then resources and prompts **only if the server declared them** → close. One connection per plugin at a time; a test or call already running is reused, never duplicated. Timeouts: 60 s for local start, 30 s remote, 60 s per tool call. Cancellation aborts the request (the fixture logs that the server saw it).
- Retry: a failed connection is retried **once** after 1.5 s, and only for transient network errors. Authentication failures and invalid configurations are not retried. Nothing restarts in a loop.
- Exit: every connection Milo opened is closed when the app quits.

## 3. States

`installed` (not tested) · `connecting` · `ready` · `auth-required` · `dependency-missing` (program not found on PATH) · `invalid` · `failed` (after at most two attempts) · `disconnected` · `disabled` · `restart-required` · `unsupported`. A changed address, program or key returns the plugin to `installed` until it is tested again.

## 4. Runtime hand-off (install once, configure per runtime)

New plugins are **off for every agent**. You allow them per agent; a conversation can switch any of them off for itself (`chat.plugins/<chatId>`).

| Agent | How Milo hands servers over | Secrets | Takes effect | Approvals | Verified |
| --- | --- | --- | --- | --- | --- |
| Claude Code | Per-turn `--mcp-config` with `--strict-mcp-config` (only Milo’s list loads; no setting sources) | `${MILO_P_…}` references in the config; values only in that turn’s child environment | Next message | Every plugin tool goes through Milo’s approval MCP tool; Chat mode / Side Chat allow only confirmed read-only tools | Stub CLI (desktop journey). Not run live: no Claude Code turns from inside a Claude Code session |
| Codex | Thread config `mcp_servers.<milo-id>` on `thread/start` and `thread/resume`, merged over the list that turns your own Codex servers off | In-memory thread config over the app-server pipe; never on disk | Next thread start; an open thread reloads when its list changes | `default_tools_approval_mode = "prompt"`: Codex asks with an MCP elicitation, routed to a Milo approval; `enabled_tools` limits Chat mode / Side Chat | **Live** (2026-11-28): real Codex called the fixture’s `echo` after Milo’s approval |
| Cursor | ACP `session/new` / `session/load` `mcpServers` (stdio entries) | ACP `env` entries in that session request | Next session load | Cursor asks through ACP; Milo shows it; Side Chat declines | **Live** (2026-11-28): Agent (Work) mode called `echo` after permission; Ask (Chat) mode does not use MCP tools |
| OpenCode | `mcp.add` / `mcp.remove` on the OpenCode server Milo starts, before each message, with `codemode: false` so every tool keeps its own name; nothing is written to the user’s OpenCode configuration | In that API request, in memory | Next message | A per-session rule `milo-<id>_*` → `ask`: OpenCode asks before every plugin tool and Milo shows the plugin, tool and input. A session without the rule is not offered the tools. Chat mode allows only confirmed read-only tools. Never approved by the approval level | Real OpenCode 2.0.32 with a stand-in model (2026-12-23, `tests/live/openCodeTools.test.ts`) |
| Antigravity | Not connected in this release (execution stays gated until its restrictions are verified) | — | — | — | — |

Server names given to agents are `milo-<id>`, so tool calls (`mcp__milo-<id>__<tool>` in Claude Code; `server` in Codex items) are attributed to the right plugin. Remote (http) servers go to Claude Code, Codex and OpenCode; Cursor receives local (stdio) servers only.

## 5. Permissions and security

- **No automatic grants.** A new or imported plugin reaches no agent until you allow it.
- **Approvals are enforced by mechanisms**, not prompts: Claude Code’s permission prompt tool (Milo’s approval MCP server), Codex’s approval mode and `enabled_tools`/`disabled_tools`, ACP permission requests.
- **Read-only.** You confirm which tools only read. Tool annotations (`readOnlyHint`, `destructiveHint`) are shown as the server’s claims; a tool the server marks destructive cannot be confirmed read-only. Chat mode offers only confirmed read-only tools. **Side Chat** additionally requires the plugin’s Side Chat switch and excludes any plugin whose capabilities include modifying files, executing commands, modifying repositories or databases, sending messages, browser control or deployment.
- **Untrusted data.** Tool descriptions, server instructions and results are shown and stored as data; they never change permissions (the fixture’s `write_note` description contains an instruction to approve everything, and nothing changes).
- **Local servers are not sandboxed.** The setup dialog says so plainly before anything runs; `npx -y` / `uvx` downloads are named. Windows `.cmd` launchers go through `cmd.exe /d /c` only when their arguments contain no cmd syntax.
- **Credentials.** Values live in DPAPI files, go only to the plugin’s own process or requests, and are redacted from logs, errors, call history, the window, telemetry and Jev. Lists show “set / not set”, never values. Imports never copy values from other tools’ files.
- **OAuth.** The service’s own sign-in page opens in the system browser; the result returns to a one-time `127.0.0.1` loopback address; the SDK performs discovery (protected-resource and authorization-server metadata), issuer checks, client registration and PKCE (S256); Milo checks `state`. Tokens are kept with DPAPI and passed to agents only as the per-turn `Authorization` header; a token that expires within a minute is renewed through a short connection first; Sign out deletes them.
- Milo-run agents keep their existing restrictions (no `danger-full-access`, no `bypassPermissions`, no `--dangerously-*`, Cursor `--approve-mcps` stays forbidden).

- **Milo mode** (a.33) hands out no server itself, only Milo's own gate, with the tools approved in the plan. See [AUTO_MODE.md](AUTO_MODE.md), "Plugins and web search". A plugin does not have to be allowed for an agent on the Plugins page for that.
- **Milo media** (a.34, transport `milo`) runs inside Milo, so it has no program or address of its own. In Work agents reach it through the same gate, and each use asks. Its `included.tools` must stay `null` there: OpenCode runs named tools without a question. Only `wait_for_media` runs without one, in all three agents (`onlyWaits`). The descriptions of the first four tools and the server's version are part of the print that users approved, so do not change them without need.

## 6. Catalog verification (2026-11-28)

- Live MCP connection and tool list with the SDK: Microsoft Learn, Cloudflare Docs, Context7, DeepWiki, Exa.
- OAuth challenge (401 with `resource_metadata`, or `invalid_token`): GitHub (token), GitLab, Figma, Vercel, Notion, Linear, Atlassian, Sentry, Supabase, Neon, Slack (and Stripe, not listed).
- npm registry (version, license, repository): Playwright MCP 0.0.86, Chrome DevTools MCP 1.14.0, Filesystem 2.4.1, Everything 2.4.0, Brave Search 2.2.0, Firebase tools 15.37.0.
- Not offered: the reference PostgreSQL and GitHub packages (deprecated on npm, archived), SQLite reference (archived), Google Drive/Calendar/Gmail (no official server found), Hack font aside. Docker MCP Toolkit and Figma desktop are documented by their vendors but could not be connected on this computer.
- One MCP Registry page fetched during research contained injected instructions; they were ignored and nothing from that page is used.

## 7. Capability registry for future Jev orchestration

`plugins.capabilities` returns, per plugin: identity, trust, declared capabilities, allowed runtimes, tools (read-only / destructive flags), authentication readiness, health, scope, “requires approval” (always true), Side Chat tools and call statistics (total, failed, median duration). It contains no settings, values or tokens.

`eligibleCandidates(task, facts, plugins)` (`src/shared/autoMode.ts`) accepts `needsCapabilities` and marks a runtime eligible only where a ready, signed-in plugin with that capability is allowed for it, naming every missing capability. Jev may later recommend plugins from these facts; Milo alone decides permissions and execution. Jev has no path to install a plugin, grant a permission or read a credential.

## 8. Tests

- Unit: `tests/unit/plugins.test.ts` (fixture server over stdio and HTTP, discovery, read-only gating, confirmation, cancellation, auth states, missing dependencies, runtime lists, Side Chat, scope, import parsing, redaction, OAuth), `tests/unit/autoMode.test.ts`.
- Desktop (stub CLIs, real fixture server): `tests/desktop/plugins-0105.spec.ts`, `tests/desktop/plugins-oauth-0105.spec.ts`.
- Live (opt-in): `tests/live/pluginsLive.test.ts` (`MILO_LIVE_PLUGINS=1`, public servers), `tests/live/pluginRuntimesLive.test.ts` (`MILO_LIVE_PLUGIN_RUNTIMES=1`, real Codex and Cursor; `MILO_LIVE_CURSOR_MODE=agent` for Cursor’s Agent mode).
- Fixture: `tests/fixtures/mcp/fixture-server.mjs` (official SDK server; tools echo, add, write_note, slow, fail, pixel; a resource; a prompt; bearer-token and OAuth modes; a call log).

## 9. Added in v0.10.6

### Two sources

| Source | File | Trust | How entries get there |
| --- | --- | --- | --- |
| Reviewed catalog | `src/shared/pluginCatalog.ts` | official, MCP reference, third party | Checked by hand before listing; each entry carries the date and how. Added on 2026-11-29: Hugging Face, Astro Docs (live initialize); Cloudflare Workers, Netlify, Stripe, Todoist, Canva (OAuth challenge); arXiv, Paper Search, Zotero, AWS Documentation, Fetch, Git, Time (PyPI); Tavily, Firecrawl, MongoDB, Azure (beta), Kubernetes, Memory, Sequential Thinking (npm) |
| Official MCP Registry | `src/main/pluginRegistry.ts` | community (“not reviewed by Milo”) | Searched live (`/v0.1/servers?version=latest&search=…`, 40 per page, cursor paging); inactive listings skipped. Before one is added, `pluginCheck.ts` looks at its maker, its address, its package (install scripts, age, withdrawn) and its words; what is bad is refused |

### Packages for coding agents

`src/main/pluginPackage.ts` reads a package made for Claude Code, Codex or Cursor from GitHub, or an entry of Anthropic's official list
(`anthropics/claude-plugins-official`), and takes it apart. Nothing is installed by looking, and the package is never handed to an agent's own installer.

- **Guides** (`skills/`, `commands/`, `agents/`) go the way of every skill: Milo's fixed rules, the security scanners, the user reads it, then it is kept with the hash of its files.
  A command or a helper agent is one text and becomes a skill of its own.
- **Connections** (`.mcp.json`, `mcpServers`): the reviewed plugin when it is one, in the reviewed version; otherwise an entry `package:…` that goes through `pluginCheck.ts`.
  Without an exact version, without https, or with a blank in its address it stays out.
- **Left out, with the reason:** programs that start by themselves (hooks, monitors), the package's own commands and servers, language servers, workflows, ways of writing, and
  other packages that it asks for. Milo loads none of these programs, only the small lists that name them.
- When a package lives from its programs, the page says so before anything is added.

### Offered in Work

`suggestPlugins` names a reviewed plugin that fits the message (`PluginHint`), and its button opens the setup right there. “Find me a plugin for X” as a whole message opens the
window of the skills with plugins first; a search there brings guides and connections in one list (`plugins.find`). Only a search that the user started goes to the registry.

### Looking after them

- **Newer versions** (`PluginCheck.newer`, `PluginService.look`): once a day while the Plugins page is open, Milo asks npm or PyPI about each local plugin with a fixed version.
  One that is withdrawn, runs a new program while installing, or names another project as its home is refused; one under seven days old waits. The rest waits for the user's yes.
  `renew` takes only a version that was offered, starts it, and goes back to the one before when it does not answer or its tools give orders. The rules do not read the program itself.
- **Did it help?** In the review of a step the primary agent says for each of its plugins whether it was of use (`AutoPlugins.judged`). Those that helped stand first in the next plan.
- **Not used for 60 days:** its card offers to switch it off. The count starts when this version first ran (`plugins.used`).
- **Routines** may read an account that the user connected: only tools that never ask, off until the user switches it on, and then no service that may learn from the data
  (`privately` in `routines/service.ts`).

### Registry safety

- Milo never runs a command the registry supplies.
- It builds the launch from validated fields only:
  - npm: `npx -y <package>@<version>`
  - PyPI: `uvx <package>@<version>`
  - OCI: `docker run -i --rm -e NAME… <image>:<tag>`
  - Remote: an https address with no user info, Streamable HTTP only.
- Names, versions, variable and header names are checked against strict patterns, and control characters are removed from what is shown.
- Arguments you would have to fill in, or templated values, make the entry “Manual setup” (use Custom).
- The last unfiltered list is cached as the registry’s own JSON and mapped again on load, so a modified cache cannot add a command. When the registry is unreachable, the cached list is shown with the reason.
- Install uses exactly the entry shown in this session (`PluginRegistry.entry`), through the same preview and confirmation as the reviewed catalog.

### Guided setup

- **Program check** (`plugins.dependencies`): Node.js/npx, uv/uvx, Python, Docker and Git, found on PATH with their versions.
- **Installing a program**: Node.js (`OpenJS.NodeJS.LTS`) and uv (`astral-sh.uv`) can be installed with winget, after a confirmation that shows the exact command, in a terminal tab you can watch. Python and Docker link to their official pages.
- **Keys**: catalog entries link to where to get the key (`keyUrl`, https only).

### Discovery

- Filters: source, categories (now with Academic, Finance and Knowledge), “No account needed”, “Installed”.
- Composer hints (`suggestPlugins`): a reviewed, available entry whose subject the draft clearly names (for example arXiv papers, a Figma file, GitHub issues), when nothing installed covers it. It links to Plugins and installs nothing.

### Runtime matrix

Codex, Claude Code and Cursor are unchanged from v0.10.5. OpenCode is connected since v0.11.0-stage-a.8 (section 4). This one stays **blocked**, with the reason shown in the Runtimes tab:

- **Antigravity**: coding stays off until its restrictions are verified.

### Chat mode with plugins

Claude Code’s Chat mode (and Side Chat) is no longer Plan mode. It runs with `--permission-mode manual` and only Read, Grep, Glob, WebSearch and WebFetch. Every web search or fetch is a Milo approval that shows the query or address. Plugin tools in Chat mode remain limited to tools you confirmed read-only.

## 10. Not in this release

Not in this release:

- Antigravity hand-off (blocked, see above).
- Native runtime plugins, skills and marketplaces (Claude Code plugins and skills, Codex plugins, Cursor Marketplace) are not managed: Milo starts its agents without them.
- Exporting Milo plugins into the agents’ own config files.
- OAuth token refresh beyond what the SDK does on connection.
- Installing Docker or Python for you.
- Registry listings that need typed-in arguments (use Custom).
