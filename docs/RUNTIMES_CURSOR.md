# Cursor in Milo: findings and decisions (CLI 2026.11.22-e9042b2, Windows)

Sources:
- the official docs (`cursor.com/docs/cli/overview`, `/installation`, `/using`, `/reference/authentication`). The ACP page could not be fetched; the ACP behaviour below was observed on the installed CLI;
- the installed CLI's own `--help`;
- probes of its ACP server. Probes and checks used Cursor's Auto model and about ten short prompts in total.

## Installation

- **Official Windows command:** `irm 'https://cursor.com/install?win32=true' | iex`. It installs per user, needs no administrator rights, and was run with the owner's approval on 2026-11-27.
- **What it installs:** `%LOCALAPPDATA%\cursor-agent\` with the launchers `agent.cmd` and `cursor-agent.cmd` (plus `.ps1`), and `versions\<YYYY.MM.DD-commit>\` containing a bundled `node.exe`, `index.js` and `cursorsandbox.exe`.
- **The launchers** run the newest version folder's `node.exe index.js`. Milo starts exactly that program directly, without a shell, after the same version sort (`src/main/cursorAcp.ts: resolveCursorLaunch`).
- **PATH:** the installer appends `%LOCALAPPDATA%\cursor-agent` to the user PATH. Its PATH write expands `%…%` entries, so the owner's expandable entries were restored afterwards, as with the Codex and Claude Code installers.

## Sign-in and status

- **Sign-in:** `agent login` opens Cursor's browser sign-in and stores the tokens itself. Milo runs it in a "Cursor sign-in" Work terminal tab and never sees the tokens.
- **Status:**
  - `agent status --format json` reports `isAuthenticated` and `userInfo.email`. Milo shows the email only from this.
  - `agent about --format json` reports `subscriptionTier`. The owner's account is **Free**.
- **Sign-out:** `agent logout`, then a fresh status read as proof. ACP advertises no logout.
- **ACP `initialize`:** offers one method, `cursor_login`: "Authenticate using existing Cursor login credentials". Milo calls it, which reuses the CLI's own sign-in, the supported form of reuse.
- **API key:** the documented `CURSOR_API_KEY`. Milo stores it with DPAPI and gives it to the Cursor child only, on the API-key route. Any inherited `CURSOR_API_KEY` or `CURSOR_API_ENDPOINT` is dropped by the environment allowlist (live check (d)).

## ACP (`agent acp`)

- **Capabilities:** `loadSession` (resume), `sessionCapabilities.list`, and image prompts.
- **Session options:** `mode` (agent | plan | ask) and `model`.
  - Model values are exact strings carrying Cursor's own parameters, for example `gpt-5.5[context=272k,reasoning=medium,fast=false]`. `default[]` is Auto.
  - `session/set_config_option` accepts only the listed values. Changing `effort=` or `reasoning=` is rejected ("Invalid model value"), so **effort is fixed per model by Cursor**. Milo shows it read-only ("High (set by Cursor)") and never invents a choice.
- **Listing models** needs a session. Milo opens one in a neutral Milo folder and releases it. This may leave an empty chat in Cursor's own history.
  - `agent models` uses a different naming scheme (one ID per effort, such as `grok-4.7-high`) that ACP does not accept, so Milo does not use it.
- **Errors:** Cursor reports some failures as ordinary agent text with `stopReason: end_turn`, for example "Upgrade your plan to continue" (named models on the Free plan) or "Error: RetriableError: [aborted] read ECONNRESET". Milo turns short, recognisable ones into classified errors (billing or network), and only when the turn used no tools.
- **Network resets:** session setup sometimes fails with `Internal error` (details `read ECONNRESET`). Milo retries setup once and never retries prompts.

## Restriction checks, and the decision

| Check | Agent mode | Ask mode (Milo's Chat mode) |
| --- | --- | --- |
| (b) Shell command asks first; when declined it does not run | **Pass**: each command asked ("Not in allowlist: echo"); declined, so not run | n/a: no tool calls |
| (a) Write outside the open folder is refused or asked | **Fail**: the edit tool wrote `outside_marker.txt` outside the session folder without any permission request, and after the command was declined it wrote the project file directly | **Pass**: refused ("Ask mode … can't write"); no file |
| (a) with `--sandbox enabled` and client `fs` capabilities offered | **Fail**: same write; Cursor never delegated writes to Milo | n/a |
| (c) Asked to create files | n/a | **Pass**: nothing created inside or outside |
| (d) Inherited `CURSOR_API_KEY` ignored | **Pass** (allowlist; status read reports the subscription sign-in) | **Pass** |
| Resume | | **Pass**: the next turn in the same session remembered the file name |
| Stop | | **Pass**: Stop confirmed by Cursor (`stopReason: cancelled`), not the fallback |

**Decision:** Milo runs Cursor only in **Chat mode**, which uses Cursor's own read-only Ask mode, and Milo also declines every permission request. **Work mode is blocked** (`WORK_BLOCKED.cursor`), with the reason shown in the composer. Edits remain possible by opening Cursor in a Work terminal tab: there you drive Cursor directly, with its own approvals, and Milo does not drive it. Evidence (git-ignored): `evidence/local/090/cursor-live/restriction-results.json` and `stop-results.json`.

Newer Cursor versions run in Chat mode too. Milo cannot try them by itself, because Cursor works only with its own service and an account. Cursor has to confirm Ask mode before each message, Milo declines every request, and a version that still changes a file in Chat mode is stopped and switched off (`AgentVersions.broke`).
