# Milo Antigravity audit and repair (v0.7.6)

This report covers the full audit of Milo's Google Antigravity integration, what was actually broken, what was rebuilt, and what was verified at each level. Every claim below says how it was verified. Where something could not be verified, the report says so.

## The short version

- **The central finding is a policy limit, not only a bug.** Google's Antigravity FAQ says using third-party software to access Antigravity violates its Terms of Service and can get the account suspended. It names OpenCode-style coding agents as examples, and recommends a **Gemini API key** or **Gemini Enterprise** for third-party tools. Milo is a third-party app, so it **cannot legitimately use a personal (gmail.com) Antigravity sign-in** for its own model picker or agent sessions. This was not invented to avoid work. It is the reason every earlier "Connect Google Account" attempt ended in documentation pages, console hand-offs or API-key forms.
- **What Milo can do, and now does:**
  1. Install and find the official CLI.
  2. Run the CLI's own Google sign-in (`agy acp --login`) in a real Milo terminal, open Google's genuine link in your system browser, and detect completion from the CLI's real exit code.
  3. Sign out and change account with the official ACP `logout` method, then verify with a fresh server.
  4. Use Antigravity in Milo through a **Gemini API key** or a **Gemini Enterprise** Google sign-in. The CLI opens the browser and Milo continues on its own.
- **A real defect was found and closed.** The CLI keeps its Google sign-in in Windows Credential Manager (`gemini:antigravity`), not in the folder Milo was "isolating". Live probing showed that an Antigravity ACP server started with Milo's isolation flags and **no API key** still opened a session as the **personal consumer account**. The ACP server log reads "authenticated via keyring … authMethod=consumer". Milo was only safe because every path happened to call `authenticate("gemini-api-key")` first. That is now an enforced rule with tests: Milo never asks the server for a session without explicitly authenticating the route configured for that connection.
- **Antigravity coding in Milo is still gated** (by `AGENTS.md`) until its workspace and tool restrictions are verified on the installed CLI, which needs a live inference run. That run needs your authorization (see "What I need from you").

## 1. Initial state

- Repository: `C:\Users\<user>\Documents\ChatGPT\Milo`, remote `https://github.com/vaishnavg121/milo.git` (private), branch `main`, 79 commits, HEAD `ecf5bcb`. Twelve commits touch Antigravity, from `a0c4775` (ACP foundation) to `8b6c543`.
- App version: **0.7.5**. Stack: Electron 45, React 19, TypeScript 5.9, electron-vite, node-pty (ConPTY), xterm.js, SQLite, `@agentclientprotocol/sdk` 2.6.0.
- Baseline: type check passed and 127/127 unit tests passed.
- Installed CLI: `%LOCALAPPDATA%\agy\bin\agy.exe`, **1.5.16** (auto-updated from 1.5.14 on 2026-11-25; a `.old` file remains beside it). Your user PATH contains `%LOCALAPPDATA%\agy\bin`.
- Stray untracked `Microsoft/` folder: a PowerShell module-analysis cache written by an earlier test shell that had no `LOCALAPPDATA`. It is now git-ignored.

## 2. Previous architecture (v0.7.0 → v0.7.5)

| Layer | What existed |
| --- | --- |
| Picker | "Connect Antigravity" navigated away to **Settings → Account Management** and opened a five-step wizard (Welcome, Install, Authenticate, Verify, Select model). |
| Google account | `AntigravityCliSetup` + `AntigravitySetup` launched `agy.exe` in a **separate Windows console** via `Start-Process`, then told you to type `/logout` yourself. Milo could not see the result. |
| Milo's model access | API-key profiles only (`ConnectionProfiles` + DPAPI-encrypted keys), ACP via `AntigravityAdapter`, isolation through `--gemini-dir`. |
| Execution | `antigravity.prompt` always throws: execution is gated by `AGENTS.md`. |
| Tests | The account journeys **replaced the main-process IPC handler inside the test** and returned scripted states, so they never exercised the real controller, terminal or CLI. |

## 3. Root causes of the broken experience

1. **No supported consumer route existed, but the UI implied one.** Buttons labelled "Connect Google Account in CLI" opened a separate console. The real Google sign-in path for ACP clients (`agy acp --login`, the ACP "terminal auth" method) was not used, and neither was the official ACP `logout` method that the CLI advertises (`agentCapabilities.auth.logout`).
2. **Completion was unknowable by design.** A detached console gives no exit code or output, so Milo could only say "check the CLI". Hence the "I have completed setup"-style experience.
3. **Two conflicting setup paths.** The picker → Settings wizard and the console hand-off overlapped. The picker lost its place, and the API-key step showed a connection selector before any connection existed (the "empty dropdown").
4. **Isolation assumption was false.** `--gemini-dir` does not isolate credentials. The keyring entry is per Windows user and is shared with Google's other Antigravity apps. (Verified live; see §14.)
5. **Discovery missed the system PATH**, which reads the HKLM environment. The user PATH and default folder were already handled.
6. **Tests stubbed the IPC layer**, so they passed regardless of real behavior.

## 4. Official capabilities verified (docs + installed CLI 1.5.16)

From Google's pages ([FAQ](https://antigravity.google/docs/faq/), [CLI ACP](https://antigravity.google/docs/cli/acp/), [IDE ACP](https://antigravity.google/docs/ide/extensions/acp/), [CLI reference](https://antigravity.google/docs/cli/reference/), [Authenticate](https://antigravity.google/docs/install?tab=cli)):

- **Windows install:** `irm https://antigravity.google/cli/install.ps1 | iex`, default `C:\Users\<user>\AppData\Local\agy\bin`.
- **ACP auth methods:** `oauth-personal`, `oauth-business` (Gemini Enterprise), `gemini-api-key`, `agent-platform`, and `terminal-login`. Without a sign-in, requests fail with `Authentication required` (`-32000`).
- **Logout:** `/logout` in the CLI, plus the ACP `logout` method. No documented status command and no account-switch command.
- **Models over ACP:** session config options `model`, `thought_level` (Thinking Level), and `mode`.
- **Consumer restriction (FAQ):** third-party software accessing Antigravity violates the ToS. Wrapping `agy` in third-party apps and automating account rotation are unsupported on consumer plans. The FAQ recommends a Gemini Enterprise or AI Studio API key.

Checked directly on the installed CLI, with no prompts sent:

- `agy --help` and `agy acp --help` list `--login` ("Log in with Google interactively, then exit (ACP terminal auth)").
- `initialize` reports protocol 1, `loadSession`, `resume/close/load/list`, **`auth.logout`**, and the five auth methods. `terminal-login` appears only when the client declares terminal-auth support.
- `agy acp --login` prints a `https://accounts.google.com/o/oauth2/auth?...` link, waits for a pasted code, and **exits 1** with "login cancelled" when no code is entered.
- `authenticate("oauth-business")` with a personal token stored **does not reuse it**: the CLI opened the browser for an Enterprise sign-in (localhost callback).
- A session created on the personal sign-in offered models `gemini-4-hydrogen`, `gemini-3.8-flash`, `claude-sonnet-4-6`, `claude-opus-4-6-thinking` and `gpt-oss-120b-medium`, thinking levels `low/medium/high/xhigh`, and modes `default/accept-edits/auto/plan`. This catalogue was observed **only to prove the defect** and is not used by Milo. The probe logs (which contained your email) were deleted.

## 5. Architectural changes and justification

| Change | Why |
| --- | --- |
| `AntigravitySetup` rewritten as one coordinator: discover → install (approval) → rediscover → incompatible / sign-in / sign-out / change account / open CLI. It has operation IDs, cancellation, a timeout, and **evidence-only status** (`unknown`, `completed`, `signed-out`). | One state machine replaces the console hand-off. Duplicate clicks return the running operation. Stale cancels are ignored. Nothing is restored from disk on restart. |
| `TerminalService.startProgram()` runs the CLI **directly in ConPTY** with an argument array and exposes the real exit code. | Real interactive terminal, real exit code, no shell string. |
| `antigravityAccount.ts`: `authorizationUrl()` reads the link the CLI printed (ANSI and wrap tolerant) and accepts only `https://accounts.google.com/o/oauth2/...`. `signOutOfCli()` = ACP `logout`, then a fresh server must answer `-32000`. | Opens only Google's own page, in the system browser. Sign-out is verified, not assumed. |
| `AntigravityAdapter.authenticate()` refuses any method except the route configured for that connection. `oauth-personal` and `terminal-login` are always refused. `scrubbedCliEnvironment()` removes Milo keys, ADC and test variables from CLI processes. | Closes the keyring fallback described in §3.4 and §14. |
| Connections gain `authentication: 'gemini-api-key' \| 'oauth-business'`. There is one Enterprise connection, because the CLI has one Google sign-in per Windows user. | Supported Google sign-in for Milo. |
| `AntigravityConnect` dialog opens **in place** from the picker. `AntigravityAccountCard` holds the account actions and the embedded live terminal. Settings → AI & Agents → Antigravity was reorganized into Connection, Google account, Installation, Models, Other ways to authorize, Usage, and Documentation. | Simple picker; advanced information lives in Settings. |
| Discovery adds the HKLM system PATH. | Stale PATH is handled with no restart. |
| Removed: the separate-console launcher (`openAntigravityConsole`, `reuseAntigravityConsole`) and `AntigravityCliSetup.tsx`. | Dead or conflicting code. |

OpenCode, the browser, docking, themes and other unrelated systems were not changed.

## 6. Files modified

**Main:** `antigravityAccount.ts` (new), `antigravitySetup.ts` (rewritten), `antigravityAdapter.ts`, `antigravityService.ts`, `antigravityDiscovery.ts`, `antigravityCli.ts`, `connectionProfiles.ts`, `terminal.ts`, `index.ts`.

**Shared:** `antigravity.ts`, `connections.ts`, `validation.ts`.

**Renderer:** `AntigravityConnect.tsx` (new), `AntigravityAccountCard.tsx` (new), `AntigravitySettings.tsx` (rewritten), `SessionToolbar.tsx`, `ConnectionManager.tsx`, `AntigravityPanel.tsx`, `WorkspaceTerminal.tsx`, `styles/settings.css`. `AntigravityCliSetup.tsx` was deleted.

**Tests:** `tests/fixtures/fake-agy/` (new stand-in CLI), `tests/support/fakeAgy.ts`, `tests/unit/antigravityAccount.test.ts`, `tests/unit/antigravitySetup.test.ts` (rewritten), `tests/support/antigravityAccountJourney.ts` (rewritten to use the real main process), `tests/packaged/antigravity-live.spec.ts` (opt-in live). Existing tests were updated for new wording and the stricter auth rule.

## 7–13. Behavior by workflow

- **CLI missing.** Connect asks once for approval, then installs. The existing installer downloads the official manifest and checks SHA-512 and Authenticode, without replacing an existing file. Milo then rediscovers the CLI and **continues to sign-in on its own**. Declining, cancelling, failing or a parallel installation are each handled. A failed install triggers rediscovery before reporting.
- **CLI installed** (including outside PATH): no download, no approval, no restart. Milo goes straight to the next step. An incompatible version is reported with `agy update`. An explicitly chosen executable never silently falls back to another one.
- **Already signed in.** Milo does not read the CLI's stored sign-in on its own, because reading it means using it. For Milo's own use, the API-key and Enterprise routes authenticate explicitly each time, so no extra sign-in is needed.
- **Google sign-in (personal, for the CLI).** Clicking *Sign in with Google* runs `agy acp --login` in a neutral temporary folder inside a real Milo terminal. Milo detects the link the CLI printed and opens it in your system browser; it can be reopened. You choose an account, paste the code into the terminal and press Enter. **Exit code 0 means signed in.** Any other code, cancellation or the 15-minute timeout is reported honestly. A browser opening is never treated as success.
- **Gemini Enterprise (for Milo).** *Work account → Sign in with Google*: the CLI opens the browser itself. When it finishes, Milo loads models and returns you to the picker.
- **Sign out.** Confirmation states the shared-account effect and how many Enterprise conversations will stop. Milo then stops those sessions (history kept), calls ACP `logout`, and verifies with a fresh server (`-32000`). If a sign-in is still found, or the CLI doesn't support logout, you are told exactly that. Nothing else is touched: drafts, chats, projects, files, OpenCode and API keys stay as they were.
- **Change account.** Verified sign-out followed by a fresh sign-in. A failed sign-out never continues.

## 14–16. ACP, models, thinking

- The adapter is production-grade for the metadata path: initialize, explicit authentication, new/resume/load sessions, `set_config_option` with rollback, permission gating and cancellation. Prompt execution is gated, as before.
- Models, thinking levels and modes come only from the server's `configOptions`. Selecting a model sends that exact ID, which the end-to-end journey checks. When a model changes, the thinking level is re-read from the server rather than assumed.
- **Live, API key, packaged:** see §26.

## 17–19. Sessions, work preservation, errors

These are unchanged from v0.7.5 and still covered by existing unit tests: per-conversation runtime, connection, native session ID, workspace and options; reviewed handoff instead of silent context transfer; and error classification for authentication, permission, rate limit, quota, billing, network and runtime, with quota shown as Unknown unless reported. New in this release: sign-out and change account stop only Enterprise-backed sessions and leave their saved native IDs and history in place.

## 20. Edge-case matrix

| Case | Behavior | Test |
| --- | --- | --- |
| CLI missing / declined / cancelled / install error / parallel install | Ask once; cancel cleanly; report error; rediscover before failing | unit `antigravitySetup` |
| CLI installed; outside PATH; registry user/system PATH; spaces/Unicode/apostrophe path | Found and validated by running `--version`, `--help`, `acp --help` | unit `antigravityAccount` (real subprocess) |
| Folder named `agy.exe`; leftover file | Not accepted | unit |
| Configured path missing; incompatible version | Blocked, no installer, no fallback | unit |
| Duplicate Connect / sign-in clicks; stale cancel | Same operation returned; stale cancel ignored | unit |
| Sign-in success / bad code / cancel / timeout / browser fails to open | Exit 0 only = success; link stays in terminal | unit + desktop journey (success path) |
| Non-Google or HTTP link, credentials-in-URL, odd port | Never opened | unit |
| Sign-out declined / succeeds / sign-in persists / unsupported / CLI not installed | Nothing changed / verified / honest error / `/logout` guidance / no install offered | unit + journey (success) + real subprocess |
| Change account; failed sign-out | Sign-out, then sign-in; stops on failure | unit |
| Personal stored sign-in present while Milo connects | Never used: explicit route or refusal | unit (real subprocess) + journey log assertion |
| Enterprise route with personal sign-in stored | Browser Enterprise sign-in, never reuse | live probe + unit |
| Restart during or after setup | Status re-evaluated, nothing restored | desktop journey |
| Milo closes during sign-in | Terminal and installer cancelled | unit |
| Draft while connecting; picker restored after connect | Kept; picker reopens with models | desktop journey |
| Wrong / revoked / expired account, restricted organization | Reported by the CLI in the terminal (exit ≠ 0) or as `-32000` on connect → "sign in again" | unit (classification); not induced live |
| Shared sign-in affects other Antigravity apps | Stated in confirmation and Settings | journey (dialog text) |

Not applicable: parallel consumer accounts and account rotation. These are deliberately unsupported (FAQ), not missing.

## 21–25. Regression and test results

All runs below used the final v0.7.6 code.

| Suite | Result | What it exercises |
| --- | --- | --- |
| Type check (`tsc --noEmit`) | Pass | Whole project |
| Unit + integration (`pnpm test`) | **136 / 136** | Includes 10 new controller tests and 5 real-subprocess tests against the stand-in CLI |
| Electron desktop (`pnpm test:desktop`) | **39 / 39** | Includes the new account journey through the real main process |
| Electron development / Vite (`pnpm test:development`) | **25 / 25** | |
| Packaged app (`pnpm test:packaged`) | **29 / 29** | 27 regular, including the account journey against the packaged `Milo.exe`, plus 2 opt-in live tests |
| OpenCode integration (`pnpm test:opencode`) | **2 / 2** | Real installed OpenCode service with a local mock provider |

The new desktop/packaged account journey drives the real main process, real ConPTY and real ACP client against a stand-in `agy.exe` installed at Google's default path. It checks each of these steps in order:

1. The picker opens Connect in place.
2. The existing CLI is found without PATH, and no installer runs.
3. The personal-route terminal shows the CLI's link, which is opened once in the system browser (recorded) and only on Google's host.
4. Typing the code into the terminal produces exit 0, shown as "Signed in".
5. Work account: the CLI's browser step completes, the dialog closes, the picker reopens with models, and the exact model ID is sent.
6. The draft is kept.
7. No unauthenticated session is ever requested.
8. Sign-out shows the right confirmation and Enterprise-session count, and is verified.
9. After restart, nothing is restored and the status reads "Not checked yet".

Browser and terminal regressions (internal documentation, localhost previews, tabs, docking, splits, terminal I/O, OAuth routing to the external browser), themes and animation, zoom, sidebar, Monaco, Git and OpenCode Build/Plan are all covered by the passing suites above. No unrelated code was changed.

Two test defects were fixed along the way:

- `tests/packaged/connections.spec.ts` defaulted to an old `release/v0.7.2` build. It passed before only because `MILO_PACKAGED_EXE` was set.
- The account journey depended on the developer's ambient `GEMINI_API_KEY`. It is now hermetic.

## 26. Real provider results

All live checks used the real `agy.exe` 1.5.16 at `%LOCALAPPDATA%\agy\bin`. No model prompt was sent.

| Check | Result |
| --- | --- |
| Detection in the packaged app with `agy\bin` removed from PATH | Found, version 1.5.16, compatible |
| `agy acp --login` in Milo's terminal (packaged) | Real Google link (`https://accounts.google.com/o/oauth2/auth`, PKCE, Antigravity redirect) captured. Browser launch was recorded, not shown. Cancel → "Cancelled". Your stored sign-in entry was present before and after. |
| ACP `initialize` | Protocol 1; `auth.logout` advertised; five auth methods |
| `authenticate("oauth-business")` with a personal sign-in stored | CLI opened the browser for an Enterprise sign-in; did not reuse the personal token |
| Unauthenticated session with Milo's old isolation flags | **Ran as the consumer account.** This is the defect now closed in Milo. |
| API-key connection from the packaged picker | 8 models loaded: Gemini 3.1 Pro; Gemini 4 Neon, Carbon, Hydrogen and Argon; Gemini 3.8, 3.7 and 3.6 Flash. 0 prompts. The catalogue differs from the consumer one, confirming explicit key authentication. Draft kept. |
| Full personal sign-in, sign-out, change account | **Not run.** Each would change your real CLI sign-in. Needs your go-ahead (see below). |
| Enterprise sign-in to completion | **Blocked:** no Gemini Enterprise account available |
| Antigravity inference, streaming, tools, coding | **Blocked** by the AGENTS.md execution gate; needs a live verification run you authorize |

## 27. Evidence

Screenshots stay local (git-ignored) under `evidence/local/076/`: `account-desktop/` (dialog with the live sign-in terminal, Enterprise models in the picker, verified sign-out), `account-packaged/`, and `live/`.

## 28. Provider limitations

- Personal (consumer) Antigravity sign-in cannot be used by Milo for models or agents (Google FAQ). Milo can only help you sign the CLI in or out, and open the CLI in a terminal.
- The CLI has **one** Google sign-in per Windows user, shared with the Antigravity IDE and app. Enterprise sign-in from Milo replaces the personal one, and sign-out affects all of them.
- No documented sign-in status command and no account identity over ACP, so Milo shows only what it observed this session.
- Whether a later Enterprise `authenticate` reuses a saved Enterprise sign-in silently, without a browser, could not be tested (no Enterprise account).

## 29. Technical limitations

- Antigravity **prompt execution stays disabled** (AGENTS.md gate) until a live run verifies its tool restrictions. Streaming, tool calls, permissions and coding with Antigravity are therefore **Implemented (adapter) / Unit-tested / Blocked (live)**.
- The older five-step API-key wizard is still reachable from Account Management ("Set up Antigravity"). The picker no longer uses it.

## 30–32. Repository, commits, installer

- Repository: [vaishnavg121/milo](https://github.com/vaishnavg121/milo). Visibility confirmed **PRIVATE**, default branch `main`.
- `4af30d7` Find Antigravity CLI through the live Windows system PATH.
- `86dd72a` Rebuild Antigravity account setup around real CLI sign-in and sign-out. Pushed; the remote `main` SHA matched.
- A release commit with this report, the version bump, the changelog and the packaged-test path fix follows. Its push is verified the same way.
- Before each commit, the staged diff was scanned for API keys, OAuth tokens, private keys and your email. Nothing was found. Probe logs containing your email were deleted, and `evidence/local/` stays git-ignored.
- Installer: `release/Milo-Setup-0.7.6-x64.exe`, 153,670,657 bytes, SHA-256 `1376dc003f7fe7beac3eb228b9cd156157bc006c82b99c4e299f70e3c6960403`. It is an unsigned NSIS x64 per-user installer; product version 0.7.6.0. Not published as a GitHub release.

## 33. Feature status

| Feature | Status |
| --- | --- |
| Existing-CLI detection (PATH, user/system PATH, default folder) | Implemented · Unit-tested · Packaged-tested · Live-verified |
| Missing-CLI install → continue | Implemented · Unit-tested (fake installer); real installer unchanged from v0.7.5 (live-verified then) |
| CLI Google sign-in in Milo terminal | Implemented · Unit-tested · Desktop/Packaged-tested (stand-in CLI) · Live: real link captured and cancelled; full sign-in **needs you** |
| Enterprise Google sign-in for Milo | Implemented · Unit-tested · Desktop/Packaged-tested · Live: browser launch verified; completion **blocked** (no Enterprise account) |
| Personal sign-in used by Milo | **Unsupported** (Google ToS) |
| Sign out (ACP logout + verify) | Implemented · Unit-tested · Desktop/Packaged-tested · Live **pending your OK** (it signs out your CLI) |
| Change account | Implemented · Unit-tested · Live pending (same reason) |
| API-key model discovery in picker | Implemented · Unit-tested · Live-verified (packaged, 0 prompts) |
| Exact model / thinking applied to the session | Implemented · Desktop-tested (stand-in CLI) |
| Antigravity streaming, tools, coding | Implemented in adapter · **Blocked** by execution gate |
| OpenCode | Unchanged · regression suites (see §21) |

## How you use Milo 0.7.6

1. **Install.** Run `release\Milo-Setup-0.7.6-x64.exe`. Windows SmartScreen may warn because it is unsigned: choose *More info → Run anyway*. Your chats, projects and settings carry over.
2. **First launch.** Milo opens as before. OpenCode and your NVIDIA models work exactly as they did.
3. **Choose Antigravity.** Click the model chip under the message box (for example `OpenCode · … · High`), then click **Antigravity** at the top of the picker.
4. **Connect.** If Antigravity isn't connected yet, click **Connect Antigravity**. A small *Connect Antigravity* window opens on top of your chat. Your typed message stays where it is. The window says whether the CLI was found. If it wasn't, Milo asks once to install Google's official CLI, shows download progress and carries on by itself; it never re-downloads a CLI you already have.
5. **Pick how Milo should reach Antigravity:**
   - **Gemini API key (recommended).** Paste a key from Google AI Studio (*Get an API key* opens the page) and click **Connect**. If Milo already has a key, click **Use …**.
   - **Work account.** For Gemini Enterprise: click **Sign in with Google**. Antigravity CLI opens Google's page in your normal browser. Choose your work account and approve. Milo notices when it's done.
   - **Personal Google account.** Google's terms don't allow apps like Milo to use it, so Milo won't list its models. You can still click **Sign in with Google**: Milo runs the CLI's own sign-in in a terminal inside the window and opens Google's page in your browser. Choose your account, copy the code Google shows, paste it into that terminal and press Enter. Milo shows *Signed in* only when the CLI itself reports success. **Open Antigravity CLI** gives you the real CLI in a terminal to use directly.
6. **Choose the model and thinking level.** After connecting, the picker reopens with the models your connection actually offers. Click one. Then click **Thinking · …** and choose a level the model supports. The chip shows, for example, `Antigravity · Gemini 4 Hydrogen · Medium`.
7. **Conversations and coding.** Coding with Antigravity inside Milo is still switched off until its safety limits are verified on your CLI (see below). Use OpenCode for coding today. Your Antigravity choices are saved per conversation.
8. **Sign out or change account:** *Settings → AI & Agents → Antigravity → Google account in Antigravity CLI*.
   - **Sign Out:** Milo explains that the CLI shares one Google sign-in with Google's other Antigravity apps on this PC, and asks you to confirm. It then stops any work-account conversations (their history stays), signs out through the CLI and checks that the sign-out really happened.
   - **Change Google Account:** does the same, then opens a fresh Google sign-in.
   Nothing else is touched: chats, drafts, projects, files, OpenCode and API keys stay.
9. **API keys:** *Settings → Account Management* lists connections. You can add, rename, set a default, load models or remove one. Keys are stored encrypted for your Windows user.
10. **Limits and errors.** If a provider reports a rate limit or quota, Milo stops retrying, keeps your conversation and shows what was reported. Unknown reset times show as *Unknown*. *Review continuation* lets you carry the task to OpenCode or another connection after you approve what is shared. If sign-in fails, the message says what happened (for example "the CLI exited with code 1"); press **Sign in with Google** again.
11. **After a restart,** Milo re-checks the real state instead of trusting a saved "connected" flag.

## What needs your decision or participation

1. **Real sign-out / change-account test.** This signs your current CLI account out, including in Google's other Antigravity apps on this PC. Run it from Settings when convenient, or ask me to drive it while you sign back in.
2. **Personal sign-in to completion.** Needs you in the browser to paste the code.
3. **Live Antigravity execution check (to lift the AGENTS.md gate).** This needs one or more small prompts on a disposable project. It would use your Gemini API key, which may cost money depending on its billing tier, or a Gemini Enterprise account. I did not run it without your authorization.
4. **Manual acceptance on a clean Windows account** for the missing-CLI install path.
