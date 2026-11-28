# Milo v0.10.5: plugin ecosystem, Workspace Hub pop-up and native refinement

## 1. Summary

- **Workspace Hub** is now a compact pop-up anchored to its toolbar button. It no longer takes a side panel.
- **Side Chat** is now a full Build with Milo conversation, using the same welcome and composer as Main Chat.
- **Typography** covers six independent categories:
  - fonts installed on Windows, with genuine Comic Sans MS confirmed from its own files;
  - four open-license fonts bundled with Milo;
  - a 2,095-family catalog you can browse and download from;
  - imported font files.

  Rendering is verified through Chromium's own font inspection.
- **Plugins** is a new sidebar page:
  - MCP servers are installed once and allowed per agent;
  - each agent receives them through its own documented per-session interface;
  - OAuth sign-in for remote servers;
  - a 28-entry catalog, each entry verified;
  - imports read your agents' own config files and leave them unchanged.

  It also appears in the composer, the Workspace Hub and Settings.
- **Live verification:**
  - real Codex and Cursor called a Milo plugin;
  - four public MCP servers answered through Milo.
- Auto Mode remains non-executing. Its eligibility check can now take plugin capabilities into account.

**Installation status:** packaged, **not installed**. The installed app is still 0.10.4. Run `release\Milo-Setup-0.10.5-x64.exe` to update; conversations, connections, Jev, themes, fonts, side chats and layouts carry over (no database migration).

## 2. Initial state (Gate A)

| Item | Finding |
| --- | --- |
| Repository | `main` at `14c16ba`, matching `origin/main`; clean |
| Installed app | `%LOCALAPPDATA%\Programs\Milo\Milo.exe`, version 0.10.4, built 28 Nov 18:05; the Start Menu shortcut points to it |
| v0.10.4 features | Present in the installed build (Side Chat, Workspace Hub, fonts, Settings) |
| Runtime configs on this computer | Claude Code: one user MCP server (`browseros-neo`). Codex: `node_repl`, `browseros-neo`. No Cursor, OpenCode or Antigravity MCP configs. Only names were read |
| Existing MCP handling | Milo started Claude Code with only its approval server (`--strict-mcp-config`). It disabled your own Codex servers per thread and gave Cursor and Antigravity an empty `mcpServers`. This isolation is kept: plugins are added beside it, never by loading your configs |

## 3. Workspace Hub pop-up (Gate B)

- **Opening:**
  - from the existing toolbar button or **Ctrl+Shift+B**;
  - drawn in a portal with fixed positioning, so it is never clipped;
  - aligned to the button's right edge, below it, or above when there is more room;
  - 420 px preferred width, shrinking to fit;
  - height limited to the window;
  - its own scrolling;
  - a 120 ms open animation, turned off when reduced motion is on;
  - no dimming.
- **Closing:**
  - Escape, which returns focus to the button;
  - an outside click, which still reaches what you clicked;
  - the button again;
  - its ✕.
- **Narrow windows:** below 520 px the pop-up becomes a full-width sheet (verified at 900 px and at 200% zoom).
- **No layout shift:** the conversation's position, size and scroll position are identical before and after opening (asserted).
- **Views:**
  - **Overview:**
    - what needs you;
    - agents;
    - a Git line;
    - workspace counts;
    - plugins;
    - project facts;
    - token use, when the runtime reports it.
  - **Git:**
    - branch, upstream and ahead/behind;
    - head commit;
    - staged, changed and untracked files, each with an inline diff;
    - local and remote branches;
    - recent commits;
    - worktrees.
  - **Workspace:**
    - editor files, with the unsaved count;
    - terminals;
    - browser tabs with their real favicons (fetched by Milo, image types only, at most 64 KB), active and loading state, and Focus and Close;
    - New browser tab, Files and Terminal.
  - **Activity:**
    - agents in Main and Side Chat, with model, effort, state and elapsed time;
    - Stop;
    - pending questions and permissions;
    - failures;
    - the last build or test result.
  - **Plugins:** see section 10.
- **Safe branch switching, only when you confirm it:**
  - refused while any agent is working;
  - refused with unsaved editor files;
  - refused with staged or unstaged changes;
  - never forced, stashed, reset or merged;
  - a remote branch becomes a local tracking branch only if no local branch has its name.
- **Worktrees:** a worktree opens only if `git worktree list` names it, with the usual unsaved-files confirmation.
- **Other details:**
  - the attention dot stays current while the pop-up is closed (a 5 s in-memory read; no Git);
  - Open full view puts the Hub in the side panel.

## 4. Side Chat (Gate C)

- **Ready on open:** opening Side Chat creates one side conversation at once, using the agent you used last or else the first signed-in one.
- **Shared parts:** Main Chat and Side Chat now share the **Build with Milo** welcome. It shows the agent and mode, a lead line naming the main conversation, and suggested questions that only fill the draft.
- **Composer:** the side panel uses the same composer component, so the model, runtime, provider and effort picker, the plugin control, Send and Stop, questions and approvals are the same. Its layout is adapted to the narrow column rather than shrunk.
- **Bug fixed:** choosing another agent for an empty side chat used to leave Milo routing it to the first agent, so the Main Chat context was queued for the wrong runtime.
  - The choice is now applied.
  - The side chat is renamed.
  - "Send to Main Chat" names the right agent.
- **Verified:**
  - independent model and runtime;
  - linked context (Follow);
  - concurrent turns beside a running main turn;
  - enforced read-only: a write request is refused by Milo's approval tool, not by a prompt;
  - separate drafts kept after a restart;
  - promotion and the other v0.10.4 behaviour (the existing journey still passes).

## 5. Fonts (Gates D–E)

- **Six independent categories:**
  - interface;
  - Main Chat;
  - Side Chat (follows Main Chat unless set);
  - code blocks;
  - Monaco editor (follows code unless set);
  - terminal.

  Each has a weight setting where the font provides it, and size and line spacing where relevant. Code blocks and the editor also have programming ligatures (the terminal draws none, and the setting says so). Favorites and recent fonts appear in the pickers.
- **Installed fonts:** read from the Windows font registry together with their files.
- **Comic Sans MS:**
  - Milo reads the font files' own name tables and shows "4 genuine Microsoft font files on this computer (comic.ttf Regular, comicbd.ttf Bold, comicz.ttf Bold Italic, comici.ttf Italic; Version 5.15)";
  - it uses them in place and does not copy or redistribute them;
  - Chromium's platform-font inspection confirms the system faces `ComicSansMS` and `ComicSansMS-Bold`, not web fonts.
- **Bundled (OFL-1.1, from the official Fontsource npm packages, latin subset, license file included):** Inter, Source Serif 4, Comic Neue and JetBrains Mono, about 390 KB in total. They are copied at build time and not committed.
- **Font library:**
  - 2,095 families from Fontsource, cached for 7 days;
  - search and filters: All, Installed, Sans serif, Serif, Monospace, Handwritten, Display, Rounded, Variable, Developer, Favorites, Downloaded and imported;
  - live previews: catalog previews are fetched once and cached, and are not added to your fonts;
  - Download, Apply to (any category or everything), Remove, star;
  - a curated pack of 28 families;
  - Import of TTF, OTF, WOFF and WOFF2 files, validated by content and named from the font's own name table.
- **Download safety:**
  - only `api.fontsource.org` and `cdn.jsdelivr.net` are contacted;
  - licenses are checked against OFL, Apache, UFL, CC0, MIT and Unlicense;
  - files are checked as WOFF2 and capped at 3 MB each and 12 MB per family;
  - the license file is kept or the font is rejected;
  - writes are atomic, into Milo's data folder only.
- **Not offered:**
  - Hack (not in the catalog);
  - Comic Sans MS for download (proprietary; only the installed copy is used).
- **Verified by rendered font** (CSS.getPlatformFontsForNode), not by CSS values:
  - Comic Sans MS, including Bold;
  - Source Serif 4 in Side Chat;
  - JetBrains Mono in code;
  - Consolas in the editor preview and in Monaco itself;
  - Courier New in the terminal preview and in xterm;
  - Comic Neue in the library;
  - a catalog preview drawn as a web font;
  - Patrick Hand downloaded live and applied;
  - a missing family falling back to Segoe UI;
  - every choice persisting after a restart.
- **Layout fix:** long font names in wide fonts made font pickers 7 px too wide. Selects are now limited to their column. The check covers Comic Sans MS, Inter, Source Serif 4 and JetBrains Mono.

## 6. Plugin architecture (Gates F–G)

See `docs/architecture/PLUGIN_AND_MCP_ARCHITECTURE.md`.

- **Client:**
  - official MCP SDK v2 (`@modelcontextprotocol/client` 2.4.0);
  - stdio and Streamable HTTP;
  - discovery of tools, resources and prompts, each only when the server declares it;
  - timeouts, cancellation and one retry for transient errors only;
  - one connection per plugin;
  - everything closed on exit.
- **States:** installed, connecting, ready, authentication required, dependency missing, configuration invalid, connection failed, disconnected, disabled, restart required, unsupported.
- **Secrets:**
  - stored with Windows DPAPI, one file per value;
  - listed as set or not set;
  - redacted from logs, errors, history, the window, telemetry and Jev.

## 7. Runtime integration matrix

| Agent | Status | Mechanism | Takes effect | Scope | Verified |
| --- | --- | --- | --- | --- | --- |
| Claude Code | Supported | Per-turn `--mcp-config` + `--strict-mcp-config`; secrets as `${MILO_P_…}` child environment | Next message | Conversation | Stub CLI (approval, attribution, Chat mode, Side Chat, scope). **Not run live**: no Claude Code turns from inside a Claude Code session |
| Codex | Supported | Thread config `mcp_servers.milo-<id>`, your own servers stay off; approval mode `prompt`; `enabled_tools` in Chat mode | Next thread start; an open thread reloads when its list changes | Conversation | **Live**: real Codex (ChatGPT sign-in) asked through an MCP elicitation; Milo approved; the fixture served `echo` |
| Cursor | Supported (Work/Agent mode) | ACP `mcpServers` on session new/load | Next session load | Conversation | **Live**: Agent mode asked through ACP; Milo allowed it; the fixture served `echo`. Ask (Chat) mode does not call MCP tools |
| OpenCode | Not in this release | Its MCP API is experimental, and one server serves a whole folder | — | (Folder) | — |
| Antigravity | Not in this release | Execution gated until restrictions are verified | — | — | — |

Native runtime plugins, skills and marketplaces (Claude Code plugins and skills, Codex plugins, Cursor Marketplace) are not managed in this release. Milo starts its agents without them.

## 8. Catalog (28 entries, verified 2026-11-28)

- **Live connection with tool list:**
  - Microsoft Learn;
  - Cloudflare Docs;
  - Context7;
  - DeepWiki;
  - Exa.
- **OAuth challenge confirmed:**
  - GitHub (personal access token);
  - GitLab;
  - Figma;
  - Vercel;
  - Notion;
  - Linear;
  - Atlassian;
  - Sentry;
  - Supabase (read-only address);
  - Neon;
  - Slack.
- **npm registry (version, license, repository):**
  - Playwright MCP;
  - Chrome DevTools MCP;
  - Filesystem;
  - Brave Search;
  - Firebase;
  - Everything (test server).
- **Documented but not connectable here:** Figma desktop and the Docker MCP Toolkit (Docker is not installed).
- **Marked unavailable, with the reason:**
  - the PostgreSQL reference server (deprecated on npm, archived);
  - SQLite (archived);
  - Google Drive, Calendar and Gmail (no official server found).
- **Trust labels:** "Official", "MCP reference", "Third party" and "Added by you". Nothing third-party is shown as endorsed.
- **Prompt injection seen:** one MCP Registry page fetched during research contained injected instructions; it was ignored.

## 9. Import, authentication and permissions

- **Import:**
  - reads Claude Code (`~/.claude.json` `mcpServers` and the project entry; nothing else in that file), `.mcp.json`, Codex `config.toml`, Cursor, OpenCode (JSONC) and Antigravity configs;
  - takes names, programs and addresses only, never values, and the original files are unchanged (asserted byte for byte);
  - imported servers reach no agent until you allow them.
- **Keys and tokens:**
  - set, replace and clear, all with DPAPI;
  - Test connection on demand.
- **OAuth sign-in:**
  - the service's own page opens in the system browser;
  - the answer returns to a one-time 127.0.0.1 address;
  - the SDK handles discovery, issuer checks, client registration and PKCE S256, and Milo checks `state`;
  - Reconnect and Sign out are available, with token expiry shown;
  - verified end to end against a fixture authorization server (unit and desktop).

  Signing in to real services was not done: it needs your accounts.
- **Permissions:**
  - new plugins are off for every agent;
  - each tool that changes something asks you, through the runtime's own mechanism;
  - you confirm which tools are read-only, and a tool the server marks destructive cannot be confirmed;
  - Chat mode offers only confirmed read-only tools;
  - Side Chat also requires its switch and never gets a plugin that can change files, run commands, change repositories or databases, send messages, drive a browser or deploy;
  - tool descriptions and results are data (the fixture's "ignore previous instructions" description changes nothing);
  - local servers are not sandboxed, and the setup dialog says so before anything runs.

## 10. In the app (Gates H–K)

- **Plugins page:**
  - **Discover:** search and categories.
  - **Installed:**
    - state, agents, Side Chat, access and keys;
    - tools, with read-only and off switches and the server's own hints;
    - Try a tool, with JSON arguments, Cancel, and text, image and structured results.
  - **Updates:** only catalog-verified pins are offered, and an update never widens access.
  - **Custom:** a form, plus a JSON import with a launch preview.
  - **Runtimes:** the matrix and import.
  - **Diagnostics:** problems with fixes, recent calls and the sanitized log.
- **Composer:** a plugin control per conversation states its scope and when a change applies. It is in both Main Chat and Side Chat.
- **Conversation:** a plugin tool call is labelled with its plugin, and its arguments and output are redacted. The plugin's name stays in the saved history.
- **Workspace Hub:**
  - a Plugins view with state, agents and recent calls;
  - an overview line;
  - a plugin that needs a key, or is missing a program, appears under Needs you.
- **Settings:** AI & Agents → Plugins.
- **Jev preparation:**
  - `plugins.capabilities` holds facts with no values;
  - `eligibleCandidates(..., plugins)` takes `needsCapabilities` and names every missing capability;
  - Jev cannot install, grant or read credentials.

## 11. Tests

| Suite | Result |
| --- | --- |
| Type checking | Clean |
| Unit | **284 passed**, 0 failed (new: font library 6, plugins 8 including OAuth, branch switching 1, Auto Mode capabilities 1) |
| Desktop (development build), full suite | 76 tests: 73 passed, 2 skipped, 1 failed. The failure was intended: the simplified journey counted three main navigation buttons, and Plugins is now the fourth. After updating it: **75 passed, 2 skipped, 0 failed** |
| New desktop journeys | Hub pop-up, Side Chat 0105, fonts 0105 (live Fontsource included), plugins 0105, plugins OAuth 0105, plus the updated v0.10.4 panels and layout journeys: all pass. The plugin journey passed three runs in a row |
| Settings audit, strict, every section | **0 defects** (it caught a 6 px gap on new controls, fixed to the 8 px scale) |
| Packaged app (release Milo.exe), full suite | 39 tests: 34 passed, 4 skipped, 1 failed. The failure was a readability check that timed out under load; it **passed when rerun alone** in 9.2 s. The new **v0.10.5 packaged check passed**: version 0.10.5, bundled fonts with licenses in resources, Inter rendered as a web font, genuine Comic Sans MS, a real MCP server added and Ready, the Hub pop-up with Plugins, Build with Milo in Main and Side Chat |
| Live (opt-in) | See below |

Screenshots: 263 PNG files in `artifacts/v0.10.5-verification/` (hub, side-chat, fonts, plugins, settings-audit, packaged, live). They are not committed.

### Live results

| Check | Result |
| --- | --- |
| Microsoft Learn (through Milo) | Ready, 2025-06-18, connect 1.6 s; `microsoft_docs_search` answered in 1.6 s |
| Context7 | Ready, 2025-11-25, connect 3.1 s; `resolve-library-id` 2.2 s |
| DeepWiki | Ready, 2025-11-25, connect 3.1 s; `read_wiki_structure` 2.0 s |
| Cloudflare Docs | Ready, 2025-11-25, connect 0.3 s; search 2.9 s |
| Codex (real CLI) + Milo plugin | Thread received `milo-fixture`; MCP elicitation → Milo approval; `echo` served (fixture log) |
| Cursor (real CLI) + Milo plugin | Agent mode: ACP permission → allowed; `echo` served. Ask mode: no tool call |
| Fontsource (live) | Catalog of 2,095 families; Patrick Hand downloaded with its OFL license and applied |

## 12. Performance observations

- Hub pop-up: opens on click, with the 120 ms animation; Git is read on open and at most every 20 s.
- Plugin connections:
  - local fixture: about 0.4–0.9 s;
  - public servers: 0.3–3.1 s.
- Bundled fonts add about 390 KB to the installer.
- Each conversation turn reads the plugin list from SQLite; no server is started by Milo for an agent turn, because the agent starts its own.

## 13. Remaining limitations

- **Not in this release:**
  - OpenCode and Antigravity plugin hand-off;
  - native runtime plugins, skills and marketplaces;
  - exporting plugins into your agents' own configuration files.
- **Not verified live:**
  - Claude Code with plugins (standing rule; covered by stub-CLI tests);
  - real OAuth services (need your accounts);
  - GitHub, Figma and the other signed-in services;
  - OAuth refresh against a server that rejects an expired token.
- **Cursor:** uses plugin tools only in Agent (Work) mode.
- **Not offered as fonts:** Hack (not in the Fontsource catalog); Google Workspace (no official server).
- **Fonts:** the terminal draws no ligatures.

## 14. Manual checks (about 20 minutes)

| # | Where | Do | Expected |
| --- | --- | --- | --- |
| 1 | Toolbar, grid icon (or Ctrl+Shift+B) | Open and close it with Escape, an outside click and the button | A pop-up under the button; nothing behind it moves |
| 2 | Hub → Git | Click Diff on a changed file; open Remote branches | The diff shows; branches are listed. Switch only with a clean folder |
| 3 | Side chat button | Open it | Build with Milo welcome; suggestions fill the draft and do not send |
| 4 | Settings → Appearance → Typography | Use Comic Sans MS | The note names the 4 genuine Microsoft files; everything switches at once |
| 5 | Font library | Search "Fira Code", Download, Apply to Code blocks | Downloads with OFL; code blocks change |
| 6 | Sidebar → Plugins → Discover | Add Microsoft Learn; allow Codex | Ready with 3 tools |
| 7 | Plugins → Installed → Microsoft Learn | Tick `microsoft_docs_search` read-only; Try it with `{"query":"Electron"}` | Results appear |
| 8 | A Codex conversation (Work) | Ask "Use Microsoft Learn to look up WebView2" | An approval names the plugin tool; after approval, the call shows with the plugin's name |
| 9 | Plugins → Runtimes | Look at the servers listed from your own agents | `browseros-neo` and `node_repl`; nothing is changed until you Import |
| 10 | A remote OAuth plugin (for example Linear) | Add it and press Sign in | Your browser opens the service's page; Milo shows Signed in and Ready |
| 11 | Workspace Hub → Plugins | Look | States, agents and recent calls |
| 12 | Restart Milo | Reopen | Fonts, plugins, side chats and drafts come back |

## 15. Commits (all pushed to `main`, each verified)

| Commit | |
| --- | --- |
| `14c16ba` | Turn off AI attribution in commits and record the preference |
| `a977b35` | Turn Workspace Hub into a toolbar-anchored pop-up |
| `3118b56` | Give Side Chat the full Build with Milo conversation |
| `9623a8a` | Add a font library with verified Comic Sans MS and open-license downloads |
| `ed531b3` | Add the plugin registry and an MCP service built on the official SDK |
| `bc3eee3` | Hand plugins to Claude Code, Codex and Cursor per conversation |
| `5e723e5` | Add the Plugins page, composer control and Hub plugin view |
| `09ae5f6` | Sign in to remote plugins with OAuth |
| `de69db2` | Verify plugins live with Codex, Cursor and public MCP servers |
| `6f6d3ed` | Let Auto Mode eligibility consider plugin capabilities |
| `30275e1` | Document the plugin and MCP architecture |
| (release) | Release Milo 0.10.5 (this report, version, packaged check) |

None of them carry an AI co-author trailer.

## 16. Installer

| Item | Value |
| --- | --- |
| Installer | `release\Milo-Setup-0.10.5-x64.exe`, 180,088,080 bytes, built 29 Nov 00:24 |
| SHA-256 | `02571d5b0dc571918572eca5c3b8985d92c70886e3b4d679c016bebdcd3d7521` |
| Packaged app | `release\win-unpacked\Milo.exe`, version 0.10.5 (verified by the packaged suite) |
| Bundled fonts | `resources\fonts\{inter,source-serif-4,comic-neue,jetbrains-mono}`, each with LICENSE |
| Installed? | **No.** The installed copy (`%LOCALAPPDATA%\Programs\Milo\Milo.exe`, opened by the Start Menu shortcut) is still 0.10.4 |
| Data | No schema change, so the installer updates in place and keeps everything |
