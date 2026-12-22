# Milo v0.10.6: universal chat, project-aware workspaces and a larger plugin ecosystem

## 1. Summary

- **Milo is a general assistant.** A conversation can have **no project**. The agent then works in an empty folder of its own, so a study, research or document question never picks up a repository's instructions, files or Git state.
- **Each conversation has its own project.** A compact project chip under the title opens a picker:
  - search;
  - Milo projects and recent folders;
  - Open folder…;
  - No project;
  - Show in tools.

  Agents run in that conversation's folder. Opening another folder in the tools changes no conversation.
- **Changing a project is safe:**
  - refused while the conversation's agent works;
  - the native session is never moved: the next turn starts a new one in the new folder;
  - the change is written into the conversation.
- **The Workspace Hub follows the conversation's project, and stale answers are ignored.**
  - It shows the repository root vs a project subfolder, nested repositories, merge conflicts, merge or rebase in progress, and a detached HEAD.
  - **No project** shows "No project selected. Select a project to view Git status."
- **Chat mode is not Plan mode.** Claude Code's Chat mode and Side Chat have only read-only tools plus web search and fetch, each asked first.
- **Codex, Claude Code and Cursor now take attachments:**
  - text and Word documents as content;
  - PDFs and images as Milo's read-only copies.
- **Side Chat is universal.**
  - It reads the main conversation's documents and adapts its suggestions to general conversations.
  - **Ask Side Chat** turns selected text into a quoted, attributed excerpt with quick prompts. Nothing is sent automatically.
- **Plugins:**
  - The reviewed catalog grows from 27 to 48 entries (45 offered; three stay listed as unavailable with the reason), with new Academic, Finance and Knowledge categories; every new entry was checked on 2026-11-29.
  - A second source searches the **official MCP Registry** live, clearly labelled as community listings, with launches Milo builds itself from pinned versions.
  - Guided setup checks for Node.js, uv, Python, Docker and Git, and offers winget installs of Node.js and uv after confirmation.
  - Key links show where to get keys, and grounded composer hints suggest a reviewed plugin when a draft clearly names its subject.
- **OpenCode and Antigravity plugin hand-off stays blocked.** The Runtimes tab gives the reason.
- **Auto Mode readiness** gains general task kinds and project-aware eligibility. Nothing is routed or installed autonomously.

**Installation status:** packaged, **not installed**. The installed app is still 0.10.5. Run `release\Milo-Setup-0.10.6-x64.exe` to update. Conversations, connections, Jev, themes, fonts, side chats, plugins and layouts carry over (no schema migration; project associations are new settings, and older conversations keep the folder their agent ran in).

## 2. Initial state (Gate A)

| Item | Finding |
| --- | --- |
| Repository | `main` at `dbf2be1`, matching `origin/main`; clean |
| Installed app | `%LOCALAPPDATA%\Programs\Milo\Milo.exe`, version 0.10.5 (the Start Menu shortcut points to it) |
| Workspace model before | One global "active workspace" (`WorkspaceService.activeId`). CLI runtimes ran in it whenever the renderer passed its ID, and in a shared `chat-only` folder otherwise. The Hub's Git always described the active workspace. `chat.projectId` was metadata only |
| Risk found | A conversation could silently run in, and show the Git state of, whichever folder was opened last. A Chat-mode question ran inside the open repository (its `AGENTS.md`/`CLAUDE.md` and files in reach) |

## 3. Chat and Work modes (Gate B)

- The header's **Chat / Work** control is Milo's mode, saved per conversation. Its tooltips say an agent's own modes (OpenCode Build/Plan) stay in the composer and are not overwritten.
- **Chat:**
  - No project: an isolated, Milo-owned folder per conversation, `…\cli-runtimes\sessions\<conversation>`.
  - Never the home folder, never another project; checked in tests.
  - Conversations from before v0.10.6 that used the shared `chat-only` folder keep it, so their native sessions resume.
- **Work:**
  - The conversation's project.
  - A conversation that never chose a project and switches to Work uses the folder open in the tools. This is written into the conversation and shown on the chip, never silent.
  - An explicit **No project** in Work mode works in the isolated folder.
- **Claude Code Chat mode:** `--permission-mode manual` with only `Read, Grep, Glob, WebSearch, WebFetch` (previously `plan` with `Read, Grep, Glob`).
  - Every WebSearch/WebFetch is a Milo approval showing the query or address.
  - Reads are path-checked against the conversation's folder.
  - Codex and Cursor Chat modes are unchanged (read-only sandbox / Ask mode).

## 4. Per-conversation projects (Gate C)

- **Model:** `src/main/conversationProjects.ts`.
  - The association is stored per conversation (`chat.project/<id>`) as `none` or a canonical folder, and linked to the Milo project with that folder when there is one. No competing registry.
  - Conversations from before v0.10.6 keep the folder their agent ran in (shown as "from this conversation's earlier work").
  - Side conversations always use their main conversation's project.
- **Changing:**
  - Refused while the agent works, with a message to let it finish, stop it or start a new conversation.
  - Native sessions bound to the old folder are forgotten (`forgetRuntimeSessions`), never redirected.
  - A note goes into the conversation.
  - Earlier context is not carried over unless you approve a hand-off.
- **Picker:**
  - Search, No project, Milo projects (pinned and recent first), recent folders (missing folders shown and disabled), Open folder…, Show in tools.
  - Choosing a folder adds it to the recent list without opening it in the tools (`WorkspaceService.remember`).
- **Agents run where the conversation says:**
  - `CliRuntimeService.conversationRoot` replaces the renderer-supplied workspace for Codex, Claude Code and Cursor.
  - OpenCode (which runs in the tools' folder) refuses to start a conversation whose project is elsewhere and says how to fix it.
  - One work-mode writer per folder still applies (leases).
- **Images and paths an agent mentions** are read from the conversation's folder (`project.image`, with link resolution and an in-folder check) and shown relative to it.

## 5. Project-scoped Workspace Hub (Gate D)

- **Scope:**
  - `hub.state(chatId)` returns `scope` (key, name, path, availability, whether the tools show it).
  - Git is read for that folder only. Project facts appear only when the tools show the same folder.
  - Plugins with a project scope appear only then.
- **Stale answers:**
  - Each Hub request is numbered.
  - Answers for another conversation, or older than one already shown, are dropped.
  - Git kept from an earlier answer is reused only for the same scope key.
  - Changing the project or conversation clears the Hub and reloads.
- **Git states:**
  - repository root vs project subfolder;
  - nested repositories (first level);
  - merge/rebase/cherry-pick/revert/bisect in progress;
  - conflict count;
  - detached HEAD;
  - missing folder;
  - not a repository;
  - Git not installed.
- **Diffs** come from the conversation's repository (`hub.diff`): paths are checked, `.git` and `.env` refused, untracked files capped.
- **Actions:**
  - A branch switch names the project and both branches. It targets the conversation's repository and is still refused with uncommitted changes, unsaved files or a working agent.
  - **Use here** makes a listed worktree this conversation's project.
  - **Show in tools** opens the project in files, editor and terminals, after the usual unsaved-files/terminals confirmation.
- **Global resources:** the Workspace view says the tools show one folder and that browser tabs are shared.

## 6. Universal Side Chat (Gates E–F)

- **Context:**
  - The main conversation's project facts and Git go into the context only when it has a project the tools show.
  - Its **attached documents** are included as content (text) or read-only copies (PDFs and images, readable by Claude Code).
  - Only attachments recorded on its own messages are read.
- **Empty state and suggestions:**
  - project work: what is the agent doing, review the plan…;
  - general conversations: explain more simply, an example, check for mistakes, what to learn first;
  - a fresh or independent side chat: study, summarise a document, compare options.
  - The read-only note now reads "It answers, explains and researches; it changes nothing" without a project.
- **Ask Side Chat:**
  - Select text in a Main Chat message (prose, code, table, formula) and a button appears beside the selection.
  - It opens Side Chat with the excerpt quoted and attributed ("From Main Chat (Codex):").
  - Quick prompts: Explain, Simplify, Example, Check correctness, Prerequisites, or write your own.
  - Excerpts sent while the panel opens are queued and appended after the saved draft.
  - Nothing is sent; Main Chat is not interrupted.
- **Side Chat is not Plan mode** (see Gate B). Independent permissions are unchanged: nothing is inherited from Main Chat.

## 7. Attachments for CLI agents

`+` in the Codex, Claude Code and Cursor composer (`AttachmentTray`):

- **Text** (including DOCX converted to text) is included in the message as data, not instructions. Up to 120,000 characters per file and 300,000 per message, with a note when cut.
- **PDFs and images** are named with Milo's read-only copy. Claude Code may `Read` exactly those files, in either mode.
- **Archives** must be unpacked first.
- Sent attachments leave the draft and are listed on the message.

## 8. Plugins (Gates G–J)

| Area | What changed |
| --- | --- |
| Reviewed catalog | +21 entries, each checked on 2026-11-29 (live initialize, OAuth challenge, npm or PyPI metadata) with the date and method shown. New categories: Academic (arXiv, Paper Search, Zotero), Finance (Stripe), Knowledge (Memory, Sequential Thinking). Also: Hugging Face, Astro Docs, Tavily, Firecrawl, MongoDB (read-only by default), AWS Documentation, Azure (beta, read-only), Kubernetes (non-destructive tools only), Cloudflare Workers, Netlify, Todoist, Canva, Fetch, Git, Time |
| MCP Registry | Live search of the official MCP Registry, labelled "Community (not reviewed)". See section 9 |
| Filters | Source, categories, No account needed, Installed |
| Guided setup | Program check with versions. Node.js and uv installable with winget after a confirmation that shows the exact command, in a visible terminal. Official download links for Python, Docker, Git. "Get it here" links for keys |
| Hints | A reviewed plugin is suggested when the draft clearly names its subject and nothing installed covers it; dismissible; never installs |
| Runtime matrix | Codex, Claude Code, Cursor supported (unchanged). OpenCode and Antigravity **blocked**, with reasons shown |

## 9. Security

- No API keys, OAuth tokens or provider credentials are read, logged or copied. Plugin secrets stay in per-value DPAPI files.
- Registry listings:
  - never supply a command;
  - names, versions, variable and header names are validated;
  - https only, no user info;
  - control characters removed;
  - the cache is re-mapped on load;
  - anything needing typed-in arguments becomes Manual setup.
- Web search and fetch in Chat mode are asked every time.
- Nothing is installed, enabled or granted automatically; Jev has no path to any of it.
- No Git mutation happens silently. Branch switching is the only one and is confirmed; worktree use changes only the conversation's association.
- The home folder is never used as a workspace; a conversation without a project never sees Milo's own repository or the last folder opened.

## 10. Tests

| Suite | Result |
| --- | --- |
| Type checking | Clean (also for each intermediate commit) |
| Unit | **301 passed**, 0 failed. New: conversation projects and Hub isolation with two repositories, Git states, agents in the right folder (7); attachments, Side Chat documents, Ask Side Chat, Chat mode arguments (4); MCP Registry mapping, safety, outage cache, catalog rules, hints (5); task kinds (1) |
| Desktop (development build), full suite | 77 tests: **70 passed, 2 skipped, 5 failed**. Afterwards, panels-0104 was updated (it asserted the old Plan-mode Side Chat) and passes. The other **4 failures read or paste the Windows clipboard**, which was locked system-wide during this session (`Set-Clipboard` in plain PowerShell also failed with “Requested Clipboard operation did not succeed”): browser-tabs, journeys, settings data diagnostics, setup. They are **not passed**; they need a rerun when the clipboard is free |
| Targeted desktop rerun after final changes | projects-0106, sidechat-0105, panels-0104 (both), plugins-0105, plugins-oauth-0105, composer-stability (both), simplified: **9 passed** |
| New desktop journey | `projects-0106`: No project shows no Git while another repo is open in the tools; a Chat question runs in the conversation’s own folder; Open folder… gives this conversation beta while the tools show alpha; Hub shows beta’s branch, changes and diff, never alpha’s; the next turn starts a new session in beta; changing project while the agent works is refused; a second conversation uses alpha; switching back shows beta again; Show in tools |
| Packaged app (release Milo.exe), full suite | 40 tests: 32 passed, 4 skipped, 4 failed. Readability timed out under load and **passed when rerun alone** (7.4 s). The other 3 failures are the same clipboard tests (browser-tabs, settings, setup): not passed. The **v0.10.6 packaged check passed**: version 0.10.6, No project Hub, Ask Side Chat with quick prompt, project picker with Open folder… and the project’s Git, Academic category, MCP Registry source. The v0.10.4 and v0.10.5 packaged checks were updated for per-conversation projects and pass |
| Live | MCP Registry searched live through Milo’s mapping (Node): “postgres” 38 listings (remote, npx, uvx, docker; 2 skipped), “figma” 27, “arxiv” 19. Catalog candidates verified live on 2026-11-29 (see section 8). No live agent turn was run for the new catalog entries |

Screenshots: `artifacts/v0.10.6-verification/` (projects, packaged). They are not committed.

## 11. Limitations (honest)

- The tools (files, editor, terminals, OpenCode) still show one folder at a time. A conversation whose project is elsewhere shows Git and diffs, but opening files needs **Show in tools**.
- OpenCode needs a project folder and runs in the tools' folder. Plugin hand-off to OpenCode and Antigravity is blocked.
- Project facts (project intelligence) appear in the Hub only when the tools show the project.
- PDFs and images in attachments are readable by Claude Code (Read). Codex and Cursor get their paths and may or may not open them.
- The MCP Registry is community content: Milo validates what it runs, not what a server does.
- Live plugin invocation was not re-run for the new catalog entries. They were verified by connection, OAuth challenge or package metadata only.

## 12. Commits

| Commit | |
| --- | --- |
| `60c737d` | Give each conversation its own project and make chat general-purpose |
| `be6f460` | Add the MCP Registry and a larger reviewed plugin catalog with guided setup |
| `7b682c4` | Describe general task kinds for Auto Mode readiness and add the 0.10.6 user guide |
| `d7dfb05` | Release Milo 0.10.6 (this report, version, packaged checks) |

None carry an AI co-author trailer. Each was pushed with an ordinary fast-forward and verified on the remote.

## 13. Installer

| Item | Value |
| --- | --- |
| Installer | `release\Milo-Setup-0.10.6-x64.exe`, 180,112,339 bytes, built 29 Nov 04:08 |
| SHA-256 | `ca0a91906079d97d39d8ab4303ea3b05eeb8044106cc461668c1892cd1f1c512` |
| Packaged app | `release\win-unpacked\Milo.exe`, version 0.10.6 (verified by the packaged suite) |
| Installed? | **No.** The installed copy (`%LOCALAPPDATA%\Programs\Milo\Milo.exe`, opened by the Start Menu shortcut) is still 0.10.5 |
