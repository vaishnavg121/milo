# Milo 0.10.4: Side Chat, Workspace Hub, native fonts and Settings refinement

Status words: **unit-tested** (real services, disposable folders and repositories), **desktop-tested** (the Electron app driven by Playwright, stub runtimes), **packaged-tested** (the built `Milo.exe`), **live-verified** (a real runtime with your existing sign-in), **manual pending** (yours; nothing here claims you tested it).

Auto Mode is unchanged and non-executing. Side Chat and the Workspace Hub are manually controlled: nothing starts, routes or switches on its own.

## Where to find everything (in the installed app)

| Feature | Location |
| --- | --- |
| Fonts, including Comic Sans MS | Settings → Appearance → **Typography** |
| Side Chat | Speech-bubbles button at the top right of any conversation, or **Ctrl+Shift+J** |
| Workspace Hub | Grid button next to it, or **Ctrl+Shift+B**. Side Chat and the Hub are tabs of one right-hand panel |
| Settings | Every page now uses one layout system |

## Initial state and installed-version check

| Item | Finding |
| --- | --- |
| Repository | `main` at `2711558` (Release 0.10.3), clean, in sync with `origin/main` |
| Installed app | **0.10.3** at `%LOCALAPPDATA%\Programs\Milo\Milo.exe`, built 28 Nov 13:51 (the final 0.10.3 package) |
| What the shortcut opens | The Start Menu shortcut opens that file. **There is no desktop shortcut** |
| Bundle contents | The installed `app.asar` contains every 0.10.3 feature (Performance, Project intelligence, "Needs sign-in", leases). 0.10.3 was correctly packaged and installed; the earlier gaps were features that did not exist yet, not a stale build |

**0.10.4 is packaged but not installed.** Installing it is your step (see "Installer").

## 1. Settings layout

**Route coverage.** The automated audit reads the route registry (`settingsRegistry.ts`) and visits every page and subsection:

| Section | Subsections |
| --- | --- |
| General | Startup and defaults, Interface, Conversation behavior, Keyboard Shortcuts |
| Appearance | Theme Studio, Typography |
| AI & Agents | Coding runtimes, Inference providers, Primary agents, New OpenCode conversations, Model catalog, Antigravity, Codex, Claude Code, Cursor, Performance, Jev (Connection, Playground, Auto Mode preview) |
| Account Management | Connections, Current conversation |
| Usage & Limits | Conversation usage, Provider limits, Recovery |
| Workspace | Project intelligence, Editor, Terminal, Panels and layout, Browser and Git, Permissions |
| Data & Privacy | Local data, Privacy and export, Connection privacy, API-key storage, Browser and agent access |
| Advanced | Diagnostics, Application information |
| About & Legal | About Milo, Legal and provider information |

Every section is checked at 1440×900, at 900×850 and 150% zoom, and with Comic Sans MS. The main sections are also checked at 1024×768, at 1280×800 and 125% zoom, and with Comic Sans at 1024×768 and 125% zoom. That makes 42 route checks and 186 screenshots, with the list in `settings-after/manifest.json`.

**Defects found (before), measured in the running app:**
- **54 buttons flush against their card edge.** This affected Add API key, Check again, Open Codex CLI, Sign in, Export, Delete records, Run evaluation, Add question, Build profile, the legal links and Add Connection. The cause was cards with zero padding whose content brought its own.
- **3 misaligned groups.** On Account Management, a loose bottom button set its own right edge.
- **Mixed heading weights.** Some section titles were 600 weight, others 400.
- **A tall page header** pushed the content down by about 100 px.
- **Documentation links rendered as rows of full buttons** (Codex, Claude Code, Cursor, Antigravity, About).
- **"Sign out" and "Remove" sat flush with ordinary actions.**
- **At 900 px and 150% zoom, the Jev key field and action rows ran past the card.** The card's grid sized itself to its widest content (412 px in a 299 px column).

The first audit run also flagged 24 "tall buttons" (the Theme Studio palette tiles, which are tall on purpose) and 4 unreachable last controls (the check picked the last control in DOM order, not the lowest on screen). Both were audit mistakes, and the check was corrected.

**What changed** (`styles/settings-system.css`, loaded last, inherited by every page):
- **Spacing:** a 4/8/12/16/24/32 px scale and a 920 px content width.
- **Header:** compact, on one line.
- **Scrolling:** one scroller with 64 px of bottom space and scroll padding for targeted sections.
- **Cards:** one card model. Anything in a card that is not a settings row gets 16×18 px padding, whichever component put it there. Nested account panels are flattened into their card.
- **Buttons:** sized to their content, 32 px high, never stretched by a flex or grid parent.
- **Action rows:** wrap, with 8 px gaps. Destructive actions are pushed to the end of their row.
- **Grids** size to the card, not to their widest content.
- **Runtime cards** (Codex, Claude Code, Cursor) read top to bottom: account and its actions, what may run, then models. Installation, usage and documentation are folded under one "Installation, usage and documentation" disclosure. Documentation and legal links are links.

**After: 0 defects in strict mode at every size,** including Comic Sans MS. `settings.spec`, `ui-polish` and the earlier layout tests also pass.

**Model picker → Settings:** the existing journey still passes with the new layout. It covers the exact section, in view, highlighted and focused, then Back with the draft and the picker restored. The targeted scroll waits for the element (MutationObserver), not a timeout.

## 2. OpenCode connections (no regression)

There is a new packaged-app test (`tests/packaged/opencode-connect.spec.ts`, using the stand-in OpenCode shared with the desktop tests). With OpenCode initialized, NVIDIA connects from the picker's "Needs sign-in" list with exactly one backend call. Settings never opens, and the draft is kept. The three desktop journeys from 0.10.3 also pass.

**Side Chat's picker:** OpenCode is shown as unavailable there, with the reason. Inline provider connection stays in the main picker.

## 3. Native fonts

| Topic | Implementation | Status |
| --- | --- | --- |
| Discovery | Read once per session from the Windows font registry (`HKLM` and `HKCU …\Fonts`), names only. On this computer: 100+ families, **Comic Sans MS installed** (4 styles) | Unit-tested parser; desktop and packaged |
| Choices | Four independent settings: interface, conversation (Main and Side Chat messages, Markdown, composer), code (code blocks, Monaco, diffs) and terminal. Each picker is searchable and lists recommended fonts first (Comic Sans MS, Segoe UI, Segoe UI Variable, Arial, Calibri, Aptos, Verdana, Tahoma, Trebuchet MS, Georgia, Times New Roman, Consolas, Cascadia Code and Mono, Courier New, JetBrains Mono, Fira Code, Inter), and monospace fonts first for code and terminal. Each shows installed or not installed; an unavailable font falls back to the default | Desktop and packaged |
| Sizes | Conversation size (12–22 px) and line spacing for conversation, code and terminal. Editor and terminal sizes are the existing Workspace settings. Interface size follows Application zoom | Desktop |
| Applying | Live through CSS variables. Monaco and the terminal update without restarting. Kept after restart. "Use Comic Sans MS", apply-to-all and reset | Desktop (Comic Sans, Consolas and Courier New chosen, restart, still applied; reset) |
| Safety | Family names are validated before they reach CSS (injection attempts are rejected). No font files are read, bundled or downloaded | Unit-tested |
| Bug found and fixed | Several quick font changes could lose one (a stale merge, then a refresh racing a later save) | Now passes repeatedly under load |

**Comic Sans MS layout:** the Settings audit and the combined-layout check both run with Comic Sans everywhere. No clipping, overflow or squeezed controls. Screenshots are in `typography/` and `layout/comic-*`.

## 4. Side Chat

**Architecture.** A side chat is an ordinary conversation linked to its main one. It has its own id, native sessions, model, effort, draft, attachments, history, execution state, sync markers and usage. It is kept out of the sidebar and search, and stays in the same project as its parent. It is shown with the same conversation component as the main chat, so it renders the same rich responses, questions, permissions, streaming and Stop. Deleting the main conversation deletes its side chats; Promote makes a side chat an ordinary conversation.

**Independent agent.** Side Chat has its own model picker (the universal one). It runs on Claude Code, Codex or Cursor. OpenCode is shown as unavailable because Milo keeps one active OpenCode session per folder, so a side session would take over the main one. Antigravity coding is blocked as before. Changing the side model never touches the main one.

**Read-only, enforced by the runtimes.** A side chat is always in Chat mode. The runtime service forces this for linked conversations, and switching to Work is refused. Chat mode is each runtime's own read-only mechanism:

| Runtime | Mechanism |
| --- | --- |
| Codex | OS-level read-only sandbox |
| Claude Code | `--tools Read,Grep,Glob`, plan mode, and Milo's approval tool denying everything else |
| Cursor | Ask mode, with every permission declined |

The side agent can read the project but not change it, and it takes no workspace lease, so it never conflicts with a main agent that is writing.

**Correction made during testing:** an earlier version of the UI text said the side agent ran "outside the project". The desktop test showed its working folder is the project (read-only). The wording was corrected everywhere.

**Context modes**, built by the context engine (`HandoffService.sideContext`) with advisor framing ("you are a separate advisor… answer the user's questions about it"), never the main conversation's sync markers:

| Mode | Behaviour |
| --- | --- |
| Follow Main Chat (default) | The first question carries the main conversation (Maximum context, budgeted to the side model's window); later questions carry only the new main messages and the current project state. A package that was not delivered (refused turn) is rebuilt, never lost. A busy main agent is noted |
| Snapshot | Frozen now; sent once |
| Custom | You pick the main messages; sent once |
| Independent | No context |

**Inspect context** shows exactly what is sent. The context is queued just before each side question through the same path handoffs use, and counted as delivered only when the runtime accepts the turn.

**Send to Main Chat** takes the selected side text, or the last reply. It is appended to the main draft, quoted and attributed "From Side Chat (Claude Code)". It is never sent and never replaces your draft.

**Interactions:** new side chat (choose the agent), switch between side chats, rename, open in full conversation, promote, delete (confirmed), resize the panel. The draft is kept per side chat.

**Verification:**
- **Unit:** independent ids and sessions; Chat mode even if Work is written; hidden from the sidebar and search; same project; Follow (first full, follow-up only new, undelivered rebuilt); Snapshot and Custom sent once; Independent sends nothing; a main Codex turn and a side Claude Code turn at the same time, with replies landing in their own conversations; promote; attribution.
- **Desktop:** Codex works in the main conversation while Claude Code answers in Side Chat. The side agent's log shows the main objective in its context and `--permission-mode plan` with read-only tools. The main agent keeps running. Send to Main Chat appends to the existing draft, and Codex received exactly one prompt. After restart, the side chat, its history and the panel come back, and it is not in the sidebar.
- **Packaged:** button, panel, its own picker, Follow, and the linked context shown.
- **Live:** a real Cursor side agent (Chat/Ask mode, your sign-in) answered "**MARIGOLD-42**, with **one** retry". Both facts existed only in the main conversation's context package. The main conversation was untouched.

## 5. Workspace Hub

**Architecture.** `HubService` reads existing services: Git (read-only, `--no-optional-locks`), the browser tab registry, the terminal registry, the runtime services' live turns, project intelligence and telemetry. It writes nothing. The panel refreshes agents, tabs and terminals every 3 s while open and visible. Git is read on open, on Refresh, on window focus and at most every 20 s. Nothing runs while the panel is closed.

| Section | Shows | Actions |
| --- | --- | --- |
| Needs you | Questions, approvals, failed turns, expired sign-ins and crash interruptions, with source agent and conversation. A dot on the toolbar button when something waits | Opens the conversation (a side chat opens in the panel) |
| Agents | Every Milo-managed turn, main and side: runtime, model, effort, mode, state (Thinking, Writing, Executing, Running tests, Waiting for you or for approval, Stopping, Failed, Completed), elapsed time and the runtime's latest reported activity. No progress percentages | Focus, Stop |
| Git | Branch, upstream with ahead/behind, short head and subject, counts of staged, changed and untracked files, changed files (up to 40 listed), recent commits, branches, worktrees, and unsaved editor buffers. A non-Git folder says so | A file opens in the existing editor; Open Git view; Refresh. **It never stages, commits, pushes, pulls, resets, checks out, merges or deletes**; branch switching stays in the Git view |
| Open tools | Editor files (with the active one marked), terminal tabs and running terminal processes, and browser tabs with title and a safe host (no query, fragment or credentials) | Brings the existing tab forward (never a duplicate); close a browser tab; new browser tab |
| Project | Project facts, profile freshness, and the last reported check with "files changed since, so it does not describe the current state" when that is true | Context and token use, only as reported, otherwise "not reported" |

**Verification:**
- **Unit:** Git facts on a disposable repository with an upstream: branch, ahead 1, 1 staged, 1 changed, 1 untracked, commits, branches, 7-character head; `git status` is identical before and after. Safe host stripping.
- **Desktop:** branch `main`, the commit, auth.py and notes.md changed, `feature/refresh` among the branches, Codex "Waiting for approval", and "Needs you" listing it. Clicking auth.py opens the editor. Approving clears the pending item live. Git is unchanged and still on `main`. Both panels work as tabs.
- **Packaged:** Git, changed files, commits, tools, agents and Needs you.

## 6. Combined layout

`layout-0104.spec.ts` measures:
- both toolbar buttons;
- the panel against the window;
- the main conversation's width;
- every control inside the panel;
- sideways scrolling.

It runs at 1920×1080, 1600×900, 1440×900, 1280×800, 1024×768 and 900×640, and at 80%, 90%, 110%, 125% and 150% zoom, with the default theme, Comic Sans MS and the light theme. Result: **0 problems.** Below 520 px of room for the conversation, the panel becomes an overlay instead of squeezing it; close it with its ✕ (it covers the toolbar). An earlier run of this check claimed Comic Sans without really applying it; that was found by looking at the screenshots and fixed.

## 7. Security and privacy

- **No new credentials paths.** Side Chat reuses each CLI's own sign-in, and its context passes through the existing redaction. Approvals never carry between the main and side agents.
- **Validation:** all new operations (`fonts.list`, `sidechat.*`, `hub.state`, panel preferences) are validated with zod, and font family names are pattern-checked before they reach CSS.
- **Read-only by construction:** the Hub exposes only the open folder's state, never mutates Git, and strips browser URLs to host and path. Side Chat's read-only mode is enforced by each runtime, not by a prompt.
- **Unchanged:** no fonts are downloaded or bundled, and no new runtimes, dangerous flags or automatic approvals were added. Auto Mode is unchanged.

## 8. Database

**No migration (schema stays 8).** Side chats are ordinary conversations. Links, context modes, panel state and fonts are settings and preferences, so 0.10.3 data opens unchanged.

## 9. Performance (this computer, single runs)

| Measurement | Time |
| --- | --- |
| Hub Git read of this repository | 302 ms, then 268 ms (only on open, Refresh, focus or at most every 20 s) |
| Side Chat context, first package (400-message main conversation, 27,869 of 32,000 tokens) | 90 ms |
| Side Chat context, follow-up (1 new message, 134 tokens) | 21 ms |
| Font discovery | Once per session |

No work is done for closed panels.

## 10. Tests

| Suite | Result |
| --- | --- |
| Type check | clean |
| Unit | **268 passed, 0 failed** (10 new: typography 3, Side Chat 5, Hub 2) |
| Desktop (full) | **67 passed, 2 opt-in skips, 2 failures, both fixed or explained:** `typography.spec` lost a font choice under load (a real race, fixed; it then passed 3 times in a row) and `journeys.spec` timed out under suite load (passes alone, as in earlier milestones) |
| Settings audit (strict) | 0 defects across 42 route checks |
| Packaged (full, 0.10.4) | **34 of 35 passed** with 4 opt-in live skips on the first run. The new visibility check failed once because it counted the font options before the list had loaded (a test race; discovery itself works in the packaged app). Fixed to wait; it then passed twice, with the packaged OpenCode connect check |
| Live | Cursor Side Chat answered from main-conversation context. Claude Code is not run from this session (standing rule) |

New tests:
- `settings-audit.spec`, `typography.spec`, `panels-0104.spec`, `layout-0104.spec` (desktop);
- `opencode-connect.spec`, `visibility0104.spec` (packaged);
- `typography`, `sideChat`, `hub` (unit);
- `sideChatLive` (live, opt-in).

## 11. Visual evidence (local, not in Git)

`artifacts/v0.10.4-verification/`:

| Folder | Contents |
| --- | --- |
| `settings-before/` and `settings-after/` | Checkpoints A and B: same sizes and pages, with manifests |
| `typography/` | Checkpoint D: font selector, Comic Sans preview, after restart |
| `panels/` | Checkpoints E and F: toolbar buttons, side picker, linked context, side reply with the main agent still working, sent to the main draft, after restart, Hub, Hub tools, dock tabs |
| `layout/` | Checkpoint G |
| `packaged/` | Checkpoint H: the packaged app showing Typography with Comic Sans, AI & Agents, Side Chat and the Workspace Hub |
| `live/` | Live results |

Checkpoint C is the existing picker → Settings → back journey (passes) and the packaged OpenCode connect test.

## 12. Git commits (all pushed fast-forward; remote verified after each)

| Commit | Change |
| --- | --- |
| `a2bb658` | Normalize settings page layouts |
| `efecb6b` | Ignore v0.10.4 verification evidence |
| `14f0b8c` | Verify inline OpenCode provider connections in the packaged app |
| `c1e55c8` | Support Comic Sans and independent typography |
| `9679eab` | Isolate side chat native sessions |
| `325a9dd` | Add contextual side chat and workspace hub panels |
| `39d3fd9` | Add combined layout regression coverage for the new panels |
| `64063ab` | Keep every font choice when several are saved quickly |
| (release) | Version 0.10.4, live test, this report |

## 13. Installer

- `release\Milo-Setup-0.10.4-x64.exe`
- 178,610,590 bytes
- SHA-256 `af299438d02ebfb2e9e5ae9cc1cf68daf893c558f221c4d520feb7eb7e582955`
- Built 28 Nov 18:05 from the commits above. The bundle was checked to contain Side chat, Workspace hub, `sidechat.prepare`, `hub.state`, "Use Comic Sans MS", `fonts.list`, "Send to Main Chat" and version 0.10.4.
- Not code-signed.

**Packaged, not installed.** To install, run the file above. It updates the existing per-user installation in `%LOCALAPPDATA%\Programs\Milo` and its Start Menu shortcut. The database stays at schema 8 (no migration), so conversations, connections, Jev, themes and settings are kept, and 0.10.3 could still open the data afterwards. I did not run the installer over your installed copy: it would replace the app you use and its shortcut.

## 14. Remaining limitations

- **Side Chat:**
  - Codex, Claude Code and Cursor only. OpenCode cannot run a second session per folder in Milo.
  - Custom context picks messages, not individual tool results or files.
  - Only one side agent works per side chat (several side chats are possible).
  - Side Chat history is reloaded every 1.5 s while open, a light database read.
- **Workspace Hub:**
  - Shows terminal processes and terminal tabs separately (their ids differ), and unsaved editor buffers as a count, not per file.
  - The OpenCode agent state is coarser than the CLI runtimes' (no per-tool activity).
  - Quota balances are not reported by these runtimes and are never shown.
- **Fonts:** the interface size is not separate from Application zoom.
- **Not live-tested here:** Claude Code as a side agent (standing rule) and OpenCode provider sign-in (needs your credentials).

## 15. Manual acceptance checklist

| # | Where | Do | Expected |
| --- | --- | --- | --- |
| 1 | Settings (sidebar, bottom left) | Look at the version next to Settings | `v0.10.4` (after you run the installer below) |
| 2 | Settings → Appearance → Typography | Search "comic", choose **Comic Sans MS** for Interface font (or press **Use Comic Sans MS**) | The whole app switches immediately: sidebar, Settings, buttons. Code and terminal keep their monospace fonts unless you change them |
| 3 | Settings → every section | Scroll each page; resize the window narrower | Even padding; buttons sized to their text, never touching card edges; destructive buttons (Sign out, Remove key, Delete) at the end of their row; no sideways scrolling |
| 4 | Settings → AI & Agents | Look at Codex, Claude Code and Cursor cards; open "Installation, usage and documentation" | Account and actions first, models next, details folded; documentation as links |
| 5 | Any conversation → model chip → OpenCode | Connect a provider listed under "Needs sign-in" | Stays in the picker; never opens Settings; your draft is kept |
| 6 | A conversation with Codex or Claude Code working | Click the **Side chat** button (speech bubbles, top right) or press Ctrl+Shift+J, then **Ask Claude Code** (or Codex/Cursor) | A panel on the right; its own model chip; "Follow Main Chat" |
| 7 | Side Chat | Click **Inspect context**, then ask "What is the main agent doing?" | The preview shows your main conversation; the answer refers to it; the main agent keeps working (its Stop button stays) |
| 8 | Side Chat | Select part of the answer (or nothing), click **Send to Main Chat** | The text appears quoted at the end of the main draft, labelled "From Side Chat"; nothing is sent |
| 9 | Top right, grid icon (**Workspace hub**) or Ctrl+Shift+B | Open it in a Git project | Branch, ahead/behind, changed files, recent commits, branches; agents and anything waiting for you |
| 10 | Workspace Hub | Click a changed file; open a browser tab and a terminal in Tools, then look at "Open tools" | The file opens in the existing editor; tabs and terminals are listed and clicking one brings it forward |
| 11 | The panel's left edge | Drag to resize; switch between the Side Chat and Workspace Hub tabs | Width is remembered |
| 12 | Restart Milo | Reopen the conversation | Fonts, the side conversation and the panel come back |
