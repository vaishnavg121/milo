# Milo 0.9.0: multi-agent integration report

The brief named this milestone v0.8.0. The repository was already at **0.8.2**, because Codex and Claude Code shipped in 0.8.0–0.8.1 and the picker and accounts pass in 0.8.2. This release is therefore **0.9.0**. Its main addition is **Cursor**, the fifth runtime.

## 1. Starting point

- **Repository:** `https://github.com/vaishnavg121/milo` (private), branch `main`. The working tree was clean at `43c056b` (0.8.2), and the configured author was used.
- **Runtimes already in place:**
  - OpenCode, through its server/SDK;
  - Antigravity, through ACP, with execution gated;
  - Codex, through `codex app-server`, live-verified;
  - Claude Code, headless (`claude -p`), live-verified.
- **Runtime CLIs already installed:** Codex 0.172.0, signed in with ChatGPT Plus; Claude Code 2.1.332, signed in with Claude Pro; OpenCode (Google and NVIDIA providers); Antigravity CLI.
- **Not installed:** Cursor. You approved installing it with Cursor's official Windows command.

## 2. Architecture

The runtime abstraction already existed: `CliRuntimeService` (Codex, Claude Code, now Cursor), `AgentService` (OpenCode), `AntigravityService` (ACP). It already had:
- capability-gated execution (`VERIFIED_EXECUTION`) and a shared turn lifecycle (`turnLifecycle.ts`);
- one account status store pushed to every view (`AccountHub`);
- per-chat sessions (`runtime_sessions`);
- reviewed handoffs (`RecoveryService`, "Review continuation").

I extended it rather than rewriting it:
- Cursor became one more `CliRuntimeId` with its own adapter (`src/main/cursorAcp.ts`).
- The gate can now allow read-only Chat while blocking Work (`CliGate.workEnabled`, `WORK_BLOCKED`).
- Model caches are keyed by runtime and route.
- Database **v5** widens `runtime_sessions` to Cursor and copies every row unchanged.

## 3. What changed in 0.9.0

| Commit | Change |
| --- | --- |
| `27e96f5` | Cursor runtime over its official ACP server: discovery, status, sign-in reuse, sign-out, models, Chat turns, resume, Stop, error classification, migration v5, unit tests, live checks |
| `ae6d5c3` | Cursor in Settings; a stand-in Cursor CLI and a desktop journey; chip and welcome wording |
| `072f990` | `docs/MODEL_AVAILABILITY_MATRIX.md` and its generator |
| release commit | 0.9.0, this report, changelog |

The earlier commits in this conversation (`e69162a`, `c4b6303`, `c7269db`, `43c056b`) delivered the 0.8.2 polish: a still composer, an honest turn indicator, the picker and accounts. See `MILO_POLISH_PICKER_ACCOUNTS_REPORT.md`.

## 4–8. Runtime status: capability matrix

Legend:
- **LV:** supported and live-verified.
- **AT:** implemented and automated-tested, with stand-in runtimes.
- **OW:** implemented; waiting for you, per the checklists in §34.
- **PS:** partially supported.
- **BP:** blocked by provider behaviour or restrictions.
- **US:** unsupported.

| Capability | OpenCode | Antigravity | Codex | Claude Code | Cursor |
| --- | --- | --- | --- | --- | --- |
| Detect existing install | LV | LV | LV | LV | LV |
| Install when missing (official method, with consent) | AT | LV (0.7.6) | LV (0.8.0) | LV (0.8.0) | **LV** (this milestone) |
| Reuse existing sign-in | LV (provider auth in OpenCode) | BP for personal Google sign-in (Google's FAQ); Enterprise / API key AT | **LV** (ChatGPT Plus) | **LV** (Claude Pro) | **LV** (`cursor_login` reuses `agent login`) |
| Start the official sign-in | AT | LV (owner) | AT (browser flow) | LV (owner) | **LV** (you completed `agent login`) |
| Status from the official interface | LV | session evidence only (no status command) | **LV** | **LV** | **LV** (`agent status/about --format json`) |
| Sign out (official) and verify | n/a | AT, OW | AT, OW | AT, OW (never from inside a Claude Code session) | AT, OW |
| Change account | n/a | AT, OW | AT, OW | AT, OW | AT, OW |
| Model discovery | **LV** (35 chat/coding) | AT (from ACP) | **LV** (10) | PS: documented aliases (5) | **LV** (49) |
| Thinking effort | **LV** (variants reach the provider request) | AT | **LV** (per model from `model/list`) | LV (`--effort low`) | **BP**: fixed per model by Cursor (ACP rejects other values); shown read-only |
| Native modes | Build / Plan AT | ACP modes AT | read-only and workspace-write sandbox LV | `manual` / `plan` LV | Ask **LV**; Agent **BP** (see §8) |
| Streaming | LV | AT | LV | LV | **LV** |
| Edits and commands with approval (Work mode) | LV | gated | **LV** | LV (owner) | **BP**: blocked |
| Cancellation (Stop) | AT | AT | **LV** (confirmed by Codex) | AT, OW | **LV** (confirmed by Cursor) |
| Session resume | LV (restart) | AT | LV | LV (owner) | **LV** (same session remembered) |
| Usage and context | LV | AT | LV (tokens, rate limits) | per-turn tokens | plan tier only (Cursor reports no usage) |

### 4. OpenCode

Preserved. `pnpm test:opencode` passed live (2/2):
- real authentication, the permission protocol, crash reconnect and database restart;
- reasoning variants reaching the provider's HTTP request.

### 5. Antigravity

Unchanged and not regressed: its three desktop journeys pass. Coding through Milo stays gated:
- Google does not let third-party apps use a personal Antigravity sign-in;
- its tool restrictions are not verified.

The Gemini API key and Enterprise routes remain available.

### 6. Codex

Native through `codex app-server`, with live checks (a)–(d) passed (0.8.0) and a live turn plus confirmed Stop (0.8.2). Nothing new was needed this milestone; it was re-verified by the journeys.

### 7. Claude Code

The official unmodified CLI in headless mode:
- no setting sources;
- Milo's approval MCP tool;
- a path check;
- never `bypassPermissions`.

Its live checks passed in 0.8.1, run by you outside any Claude Code session. This session must not launch Claude Code turns from inside Claude Code, so Claude Code's turn behaviour in 0.9.0 is covered by stand-in journeys plus §34.

### 8. Cursor (new)

Full findings are in `docs/RUNTIMES_CURSOR.md`.
- **Install:** the official `irm 'https://cursor.com/install?win32=true' | iex`. Its PATH write expanded your `%…%` entries; I restored them.
- **Sign-in:** you completed Cursor's own browser sign-in. Your plan is reported as **Free**.
- **Agent mode is unsafe to drive from Milo.**
  - Cursor's edit tool wrote a file **outside the project folder without asking**, even with `--sandbox enabled` and with Milo offering to handle file writes.
  - Shell commands did ask first.
- **So Milo runs Cursor in Chat mode only.** Chat mode uses Cursor's read-only **Ask** mode, and Milo also declines every permission request.
- **Work mode is blocked**, with that reason in the composer and Settings. Opening Cursor in a Work terminal tab still works; there you drive Cursor directly with its own approvals.
- **Live checks through Milo's real service:**
  - status;
  - 49 models;
  - Work refused before sending;
  - Ask mode created no files inside or outside the folder;
  - an inherited `CURSOR_API_KEY` was ignored;
  - resume remembered the earlier turn;
  - Stop was confirmed by Cursor.
- **Plan limit:** on the Free plan, Cursor answered "Upgrade your plan to continue" for a named model. Milo shows this as a billing error and suggests Auto.

## 9–11. Installation, sign-in, reuse of your logins

Detected and reused through each CLI's own status interface. Milo read no credential files.

| Runtime | Detected | Signed in as |
| --- | --- | --- |
| Codex 0.172.0 | yes | ChatGPT Plus |
| Claude Code 2.1.332 | yes | Claude Pro |
| Cursor 2026.11.22 | installed by me, with your approval | you signed in this session; reports Cursor Free |
| OpenCode | yes | Google and NVIDIA providers configured |
| Antigravity CLI | yes | personal sign-in cannot be used by Milo (Google's rule) |

A desktop app's login was never assumed to sign in its CLI.

## 12. What you still need to do

Only the account-changing tests and Claude Code turns remain (§34). Cursor's named models need a paid Cursor plan if you want them; Auto works on Free.

## 13–15. Models, effort, modes

- **Matrix:** `docs/MODEL_AVAILABILITY_MATRIX.md`, built from metadata, with no inference sent.
- **Live-verified models** (exact IDs only): Codex `gpt-6.2-sol` and `gpt-6-luna`, Claude Code `haiku`, Cursor `default[]` (Auto). Other models are "reported · selectable".
- **Effort** comes from each runtime:
  - Codex: per model;
  - OpenCode: variants;
  - Claude Code: documented levels;
  - Cursor: fixed per model, shown as "High (set by Cursor)".
- **Modes:** Chat and Work are Milo's, mapped onto each runtime's own mechanisms (sandbox, permission mode, Ask). They are not forced into one vocabulary.

## 16–18. Sessions, multiple conversations, tools and permissions

- **Sessions:** each conversation keeps its own runtime, route, native session ID, model, effort, mode, turn state, approvals and usage (`runs` per chat, `runtime_sessions` per chat).
- **Isolation:** events are routed by session or turn ID, and late events from an old turn are ignored (unit tests).
- **Concurrency:** different runtimes and conversations can run at the same time.
- **Not built:** coordination between two agents editing the **same** folder. Milo does not lock files across conversations. Use separate folders or worktrees (§30).

## 19–21. Accounts, context and usage, quota recovery

- One account status everywhere, with sign-out confirmed and verified (0.8.2), now including Cursor.
- **Context:** shown where the runtime reports it (Codex, Claude Code, OpenCode).
- **Codex rate limits** appear in Settings.
- **Quota or plan errors** are classified (`quota`, `billing`, `rate-limit`) and saved with the task. Milo offers Retry and "Review continuation"; it never switches account or runtime by itself.

## 22. Manual handoffs

"Review continuation" prepares a reviewed context. You check it and approve it before anything starts. It contains:
- the objective;
- recent turns;
- the Git state;
- changed files.

Targets are OpenCode, Codex, Claude Code and **Cursor**. It opens on connection issues and whenever you pick another runtime in a conversation that already has one. A live cross-runtime handoff (A implements, B reviews) was **not** run this milestone.

## 23–24. Browser, terminal, UI

The browser, terminal, docking, themes, sidebar, settings, picker and zoom journeys are in the desktop suite (§28). Cursor adds "Cursor" and "Cursor sign-in" Work terminal profiles.

## 25. Security

- **Credentials:** none read, copied or stored. Cursor's tokens stay in its CLI, and Milo sees only `isAuthenticated`, the email and the plan tier from its status output.
- **Environment allowlist:**
  - for Cursor, it drops any inherited `CURSOR_API_KEY`, `CURSOR_API_ENDPOINT` and `NODE_OPTIONS`;
  - a key saved in Milo goes only to the Cursor child, on the API-key route.
- **Unsafe flags refused:** `--force`, `--yolo`, `--approve-mcps`, `--trust`, `--auto-review`, `--sandbox disabled`.
- **No shell:** the Cursor program is started directly; its `.cmd` launcher is not run.
- **Secret scan:** run on every staged diff.

## 26–29. Tests

| Kind | Result |
| --- | --- |
| Unit | **183/183**: +10 for Cursor (discovery, argument guard, environment, models, error text, migration v5, status, Ask-mode turn with resume, Work refused, Stop, crash, plan limit, sign-out) |
| Desktop journeys | **45 passed**, 1 skipped (opt-in audit measurement), including the new Cursor journey |
| Packaged journeys | Full run: **26 passed**, 4 skipped (opt-in live specs), **2 failed**: the Antigravity account journey (CLI tab after sign-out) and the conversation UX journey (timeout). That worker had already run 23 tests and then hit a teardown timeout. **Both passed on an immediate re-run (4/4).** Recorded as intermittent under a long run, not fixed. |
| Live | OpenCode 2/2; Cursor through Milo's service (status, models, Work refused, (c), (d), resume, Stop); model-matrix metadata; earlier Codex and Claude Code live runs (0.8.0–0.8.2) |
| Coding benchmark (calculator) | Codex: done in 0.8.0 (Work mode, approvals, file created, resume). Cursor: not applicable (Work blocked). Claude Code: your checks (0.8.1); a calculator run is in §34. OpenCode: protocol regression only. **Not re-run across all runtimes this milestone.** |

## 30. Remaining limitations

- **Cursor:**
  - Chat only; effort fixed by Cursor.
  - Listing models opens and releases one empty Cursor session.
  - Cursor's service drops connections now and then (`ECONNRESET`); session setup is retried once.
  - Usage is not reported.
- **Antigravity** coding stays gated.
- **Claude Code** offers aliases, not a live catalogue.
- **Concurrency:** no cross-conversation file locking in a shared folder.
- **"Test Model" in Settings** exists for OpenCode only. For the CLI runtimes, "Refresh models" exists, but there is no per-model test button.
- **Cross-runtime handoff** was not live-tested.

## 31. Unresolved bugs

No known functional bug. Intermittent under long runs: two packaged journeys (above), and the OpenCode desktop journey once earlier. Each passed on re-run.

## 32. Commits and pushes

Each was pushed to `main` and its remote SHA verified: `e69162a`, `c4b6303`, `c7269db`, `43c056b`, `27e96f5`, `ae6d5c3`, `072f990`, then the 0.9.0 release commit with this report.

## 33. Installer

`release\Milo-Setup-0.9.0-x64.exe`, unsigned NSIS x64, not committed. 153,705,191 bytes, SHA-256 `956f34230d02193561504aad613706f1026d4dd6b3147416ca66ca06f74dfb90`.

## 34. Manual acceptance guide (where to click)

1. **Install:** run `release\Milo-Setup-0.9.0-x64.exe`.
2. **Choose a runtime and model:** in a chat, click the model chip at the bottom left ("OpenCode · …"). The top row lists OpenCode, Antigravity, Codex, Claude Code and Cursor. A runtime that can't run says why, with Install, Connect or Learn why.
3. **Connect:** pick the runtime, then **Connect <runtime>**. "Use this sign-in" ties the chat to it. Sign-in always opens the runtime's own page or terminal.
   - Codex: browser.
   - Claude Code and Cursor: a terminal tab, and for Cursor also your browser.
4. **Model and thinking:** choose a model; a thinking step follows where the model has choices. For Cursor, the chip shows "High (set by Cursor)". Use ★ for favorites; search covers every runtime.
5. **Chat or Work:** use the buttons at the top right of a chat.
   - Work mode asks you before every edit and command.
   - Cursor shows "Work mode is blocked for Cursor…" with **Open in terminal**.
6. **Several sessions:** click **New chat** for each task; each keeps its own runtime and model.
7. **Hand off:** pick another runtime in a conversation that already has one, then **Review continuation**. Read the handoff, tick approve, and continue.
8. **Accounts and usage:** Settings → AI & Agents → the runtime's section shows the account line, Sign out, Change account, API key, Refresh models, usage, and its limits.
9. **Checklists that need you** (each about 2 minutes, only when you're ready to sign back in):
   - **Codex, Antigravity, Claude Code:** see `MILO_POLISH_PICKER_ACCOUNTS_REPORT.md` §4. Do the Claude Code part outside any Claude Code window.
   - **Cursor:**
     1. In Settings → Cursor, click **Sign out** and confirm. Expected: "Signed out. Cursor confirmed…".
     2. Click **Sign in with Cursor** and finish in your browser. Expected: "Signed in · Cursor Free · …" appears by itself.
   - **Claude Code calculator** (outside Claude Code):
     1. Open a folder and start a Claude Code chat.
     2. Click **Work**, then ask "Create calc.py with add/subtract/multiply/divide (raise on division by zero) and test_calc.py, then run the tests".
     3. Approve each card. Expected: both files exist and the tests pass.

## 32b. Ready for Jev, not built

Milo can now report, per runtime:
- installation and account (the hub);
- models and effort (`catalog`, `models`);
- gates (Chat or Work);
- each conversation's turn state and native session;
- reviewed handoffs.

Those are the inputs a future orchestrator needs. Nothing chooses runtimes, models or accounts automatically.
