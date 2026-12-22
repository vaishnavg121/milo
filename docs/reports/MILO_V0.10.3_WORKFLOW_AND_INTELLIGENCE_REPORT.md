# Milo 0.10.3: workflow reliability, project intelligence and pre-Auto Mode infrastructure

Status words used throughout:

| Word | Meaning |
| --- | --- |
| **Implemented** | on `main` |
| **Unit-tested** | Node tests against Milo's real services, a real database and disposable folders or Git repositories |
| **Fixture-tested** | deterministic stand-in runtime (stub Codex / Claude Code / OpenCode) emitting documented event types |
| **Desktop-tested** | the real Electron app driven by Playwright (development build) |
| **Packaged-tested** | the packaged `Milo.exe` driven by Playwright |
| **Live-verified** | a real runtime with your existing connection |
| **Manual pending** | needs you; nothing here claims you tested it |
| **Unsupported** | the runtime's interface does not expose it |
| **Blocked** | Milo restriction or provider rule |

Nothing in this milestone acts on its own. Auto Mode remains non-executing. No new runtime was added, and Jev is unchanged.

## 1. Initial repository state

| Item | State |
| --- | --- |
| Branch | `main` at `064284a` (Release Milo 0.10.2), in sync with `origin/main` |
| Database | schema 7 |
| Uncommitted work at start | the first part of the OpenCode fix, carried over from the previous session (12 files: `agentService.ts`, `opencodeConnection.ts`, the picker components, `shared/agent.ts`, tests) |
| Baseline | type check clean; 236 unit tests passed (0.10.2 report) |

## 2. OpenCode redirect: root cause

Two defects combined:

1. **"Not checked" was reported as "not installed".**
   - Before Milo's first OpenCode inspection, `OpenCodeConnection.installation` defaulted to `{ installed: false }`, and `agent.state` passed it through.
   - Every fresh session therefore reported OpenCode as not installed until something triggered an inspection.
   - The picker's **Connect OpenCode** then took the first-time-setup branch, `setup('opencode')`, which opens Settings → AI & Agents.
   - The runtime row said "Not installed → Install".
2. **Unconnected providers were not in the quick picker.**
   - The picker listed only models from signed-in providers.
   - To reach a new provider, the only path was "Browse other models", which also opens Settings.

Earlier fixes changed the inline provider panel, but neither of these entry points. So the redirect persisted.

## 3. The fix (implemented, unit- and desktop-tested)

| Change | Where |
| --- | --- |
| Installation is tri-state: `true`, `false`, or `null` (not checked yet). The first `agent.state` starts one single-flight background inspection. Only a real "not found" is `false` | `opencodeConnection.ts`, `agentService.ts`, `shared/agent.ts` |
| While checking, the picker says "Checking OpenCode…" and the runtime row "Checking…". **Connect OpenCode** then connects in place (`agent.connect`) and never opens Settings | `SessionToolbar.tsx`, `RuntimeSwitch.tsx`, `AgentPanel.tsx`, `ModelDiagnostics.tsx` |
| A "Needs sign-in" group in the picker lists providers OpenCode knows but you have not connected. It is searchable by provider and by model name. **Connect** opens that provider's sign-in inline: API key, browser sign-in, or OpenCode's own window | `SessionToolbar.tsx`, `ProviderSetup.tsx` (`initialProvider`) |
| "Browse other models" became an explicit **Advanced settings** | `SessionToolbar.tsx` |
| Settings stays the destination only for a genuine first-time setup (OpenCode not found) | — |

The cases from the brief:

| Case | Behaviour |
| --- | --- |
| A. First-time setup | Settings (OpenCode genuinely missing) |
| B. Installed and configured | picker only |
| C. API-key provider | inline key panel |
| D. Browser or CLI sign-in | inline browser sign-in with status polling, or OpenCode's window as a fallback |
| E. Existing valid connection | listed as models, never asked again |
| F. Expired or invalid | the provider shows under "Needs sign-in", and the error stays in the picker |

## 4. Automated proof that provider connections stay in the picker

The fix was committed and pushed before any other work, in `a678ce4`.

**Unit test** (`tests/unit/opencodeControls.test.ts`): a not-yet-checked installation is never reported as `installed: false`.

**Desktop tests** (`tests/desktop/opencode-connect.spec.ts`): three journeys against a stand-in OpenCode, with the real renderer, IPC validation and navigation. Each journey asserts the backend calls made, not just the buttons on screen.

1. **Not checked yet.**
   - The picker says "Checking OpenCode…", never "Not installed".
   - Connect OpenCode calls `agent.connect` exactly once.
   - The Settings page never appears.
2. **Initialized.**
   - "Needs sign-in" lists the unconnected providers but not the connected one.
   - Search finds a provider by a model name.
   - Connect opens the key panel; Cancel returns to the list.
   - A rejected key shows its error in place.
   - A double click while busy sends one request.
   - The retry succeeds ("NVIDIA is connected").
   - A second provider then connects by browser sign-in.
   - Backend calls are exactly `key:nvidia, key:nvidia, oauth:start:google, oauth:status:google`.
   - Settings was never shown, and the terminal was never opened.
   - **Advanced settings** opens Settings only on request, and the way back keeps the typed draft.
3. **Genuinely not installed.** The picker sends first-time setup to its Settings section (Case A).

Screenshots: `artifacts/v0.10.3-verification/oc-01-needs-sign-in.png`, `oc-02-key-failed.png`, `oc-03-connected.png`.

How the brief's 20 regression scenarios are covered:

| Covered by | Scenarios |
| --- | --- |
| The journeys above | 1, 2, 3, 5, 6, 7, 8, 10, 12, 13, 18, 20 |
| Earlier suites that still pass (`seamless`, `picker-readiness`, `models`, `agent-ui`, `opencode-connect`) | 11 (restart with connections), 15 (previous model kept), 16 (closing the picker), 17 (older conversation) |
| Not automated | 4 (expired provider auth: no stand-in for OpenCode's expiry signal), 9 (model discovery failing after sign-in), 14 (attachments during setup), 19 (project change mid-connection) |

The four uncovered scenarios are on the manual checklist (section 29) where they matter.

## 5. Application audit findings

**Automated audit** (`tests/desktop/app-audit.spec.ts`; report in `artifacts/v0.10.3-verification/audit.json`). It tours:
- home, with and without a folder;
- the picker, for OpenCode and Codex;
- a conversation after a rich reply;
- every Settings section;
- Settings at 900×700.

On each screen it records renderer errors, unlabelled controls and fields, duplicate ids, controls outside the window, and page overflow. It then calls **every one of the 146 allowed IPC operations** with five invalid payloads: a 70 kB string, a number, an array, an unknown key, and a `__proto__` payload with a traversal id.

The visual audit (`ui-audit.spec.ts`) re-measured layout at 1440, 1024, 125% and 150% zoom, in dark and light themes.

| Severity | Finding | Status |
| --- | --- | --- |
| **Critical** | OpenCode provider connection redirected to Settings (sections 2–4) | **Fixed**, `a678ce4` |
| **High** | Found by the new journeys before release: a work-mode send from a brand-new conversation failed with "The local operation could not be completed". The new lease row referenced a conversation that is still an unsaved draft until its first message | **Fixed before commit**: the lease is held in memory first and recorded once the conversation is saved. Covered by `workflow-0103.spec.ts` |
| **Medium** (pre-existing since 0.10.2) | Small KaTeX fonts were inlined by Vite as `data:` URLs, which the CSP (`font-src 'self'`) correctly blocks, so some math glyphs fell back to other fonts. Found as a renderer console error by the audit | **Fixed** by keeping fonts as files (`electron.vite.config.ts`). The CSP was not loosened. Re-audited twice; packaged check in section 23 |
| **Medium** (new UI) | The new Performance table scrolled horizontally inside Settings at 1440 px | **Fixed**: grouped columns; no overflow at 1440, 1024 or 125% zoom |
| Minor (test harness) | Under full-suite load, three older journeys and one new one timed out once each (Send not yet enabled; model list still loading). All passed when re-run, and in the next full run | Waits lengthened in the new journey; recorded, not an app defect |
| Clean | IPC: 730 invalid calls, **0 accepted**, no prototype pollution, the app still working afterwards. No unlabelled controls, duplicate ids or overflow on any audited screen | — |

## 6. Fixed workflow defects

| Defect | Fix |
| --- | --- |
| OpenCode reported "not installed" before checking | Tri-state installation |
| Picker → Settings for provider sign-in | "Needs sign-in" group with inline connect |
| KaTeX fonts blocked by the CSP | Fonts kept as files |
| Draft-conversation lease failure (pre-release) | Lease recorded only after the conversation is saved |

## 7. Native runtime capability matrix

`docs/NATIVE_CAPABILITY_MATRIX.md` was updated to v0.10.3. New rows:
- local telemetry and outcome evidence: Codex, Claude Code and Cursor M F; OpenCode not recorded yet;
- the one-writer-per-folder lease: Codex, Claude Code and OpenCode;
- crash interruption reporting.

No runtime interface changed in this milestone. The live columns are as verified in 0.10.2, plus a live Cursor Chat turn: its service has recovered (section 25).

## 8. Rich response verification

Unchanged code paths, re-verified:
- **Fixture-tested and desktop-tested:** `native-experience.spec.ts`, and the new rich-reply journey (table, Mermaid, failed command with exit code, diff, image).
- **Packaged-tested:** the 0.10.2 `native.spec.ts`, plus the new packaged check that math fonts load under the CSP (section 23).
- **Survival across restart, reopening and handoffs:** rich replies are stored with their normalized events (schema 1), so reopening and restarting render the same events. Handoffs carry them as listed in the 0.10.2 report. Nothing in 0.10.3 changed message storage.

## 9. Interactive question verification

No change since 0.10.2. Codex `requestUserInput` and Claude Code `AskUserQuestion` are fixture-tested, desktop-tested and packaged-tested. Answers go only to the asking request.

- **New:** each question is now also recorded as an `input.requested` execution event, and the time spent waiting for your answer is measured (`waiting.inputMs`).
- **Live:** Codex did not use structured questions in the 0.10.2 live run. The Claude Code live check is still **manual pending**.

## 10. Permission handling verification

No approval semantics changed. Approvals are still per action, with the runtime-specific choices; nothing is approved automatically, and no approval carries between runtimes.

- **New:** each request is recorded as a `permission.requested` event. The counts of approvals asked, approved by you and declined by you are recorded, along with the time spent waiting for you. Approvals that time out, or that Stop declines, are not counted as yours.
- **Leases:** they add one more refusal. A second conversation cannot start a work-mode turn in a folder another agent is working in.

## 11. Execution telemetry architecture (implemented, unit-, fixture-, desktop- and packaged-tested)

**Where it lives:**
- `src/shared/telemetry.ts`: types and pure rules;
- `src/main/telemetryService.ts`: storage;
- `executions`, `handoff_metrics` and `execution_events` tables (migration 8).

**Hook:** the single end of a turn in `cliRuntimeService.finish()` → `endTurn()`. Telemetry failures are caught, and never affect a turn.

**Recorded per turn**, only as reported or measured:

| Field | Value |
| --- | --- |
| Identity | ids, runtime, exact model id (or `null` for the runtime's default), effort, mode, route |
| Times | start, end, duration, time to the runtime's first event |
| Outcome | `complete`, `stopped`, `stop-unconfirmed`, `error`, `refused` (failed before any work) or `interrupted` (Milo closed) |
| Error | the error kind |
| Tools | tool and command counts, and failures (non-zero exit codes) |
| Files changed | count |
| Approvals | asked, approved by you, declined by you; waiting time for permissions and for your answers |
| Tokens | as last reported by the runtime, with that source named |
| Handoff | the handoff this turn delivered |
| Evidence | the outcome evidence (below) |

**Outcome evidence** (`outcomeEvidence()`):

| Status | When |
| --- | --- |
| `verified` | A test, type-check, build or lint command reported exit 0 **after the last file change** |
| `failed-check` | Such a check reported a non-zero exit code after the last change |
| `unverified` | No check after the change, a missing exit code, or a stopped or failed turn |
| `not-applicable` | No change and no check |

A check is recognised only from the command text, with a fixed list of patterns; unknown commands never count. Assistant text such as "tests pass" is never evidence. A stopped turn is never "verified".

**Explicitly unavailable, stored as `null` and never estimated:** per-tool durations and cost. **Not yet recorded:** OpenCode and Antigravity turns, because OpenCode has no single end-of-turn point in `agentService.ts` yet.

## 12. Historical performance metrics (implemented)

**Settings → AI & Agents → Performance** (`PerformanceSettings.tsx`):
- per runtime and model: turns; completed, stopped and errors; verified and check-failed; median time (and median time to first event); reported tokens with how many turns reported them; tool failures; last completed;
- handoff totals by strategy, with the median time from approval to delivery;
- recent turns, with each evidence reason and the time spent waiting for you;
- filters by runtime, outcome, period and "only the open folder".

The view states that it describes past turns and does not rank models. `TelemetryService.evidence(query)` is the interface for future routing. It returns counts and medians with sample size and caveats (a sample under 10 is flagged as too few), and deliberately no score, rank or rule. A unit test asserts that no such field exists.

**Privacy controls:**
- recording on or off;
- retention of 7, 30, 90 or 365 days, pruned automatically;
- **Export…**: sanitized aggregates only, with no conversation ids, folders, commands or reasons;
- **Delete records…**, with a confirmation.

Deleting a conversation deletes its records (foreign keys with cascade).

## 13. Handoff telemetry (implemented, unit- and desktop-tested)

**Recorded on approval:**
- source and destination runtime;
- strategy;
- the estimate, the budget and where the budget came from;
- the number of omissions;
- whether you edited the text.

**Updated when the destination accepts its first turn:** status `delivered`, the time from approval to delivery, and that turn's outcome. A refused first turn leaves the handoff `pending`.

The desktop journey shows "1 approved, 1 delivered".

**Not recorded:** "repeated work", because there is no reliable evidence for it, and semantic correctness.

## 14. Project intelligence architecture (implemented, unit-, desktop- and packaged-tested)

**Where it lives:**
- `src/shared/projectIntel.ts`: types and pure parsers;
- `src/main/projectIntelService.ts`: discovery and storage;
- the `project_profiles` table, keyed by a hash of the folder path;
- your notes and exclusions, stored separately in settings and kept across rebuilds.

**How facts are found** (deterministic, no AI call, nothing sent anywhere):
- **The file list:** Git's own list (`ls-files --cached --others --exclude-standard`, which respects `.gitignore`) when the folder is a repository's top folder. Otherwise a bounded walk: depth 8, up to 20,000 files, links and junctions never followed.
- **Never read or listed:**
  - 40 dependency, cache and build directories (`node_modules`, `dist`, `target`, `.venv`, …);
  - credential and private-config files: `.env*`, keys and certificates, `id_rsa*`, `.npmrc`, `.netrc`, names containing secret, credential, token or password, `.ssh` and similar.
- **Manifests read**, at most 512 KiB each, at the root and one level down:
  - `package.json`: package manager, frameworks, script names and commands (redacted), entry point, workspaces, Node version;
  - `pyproject.toml` and `requirements.txt`: tool, Python version, frameworks, pytest, ruff, mypy;
  - `Makefile`: target names;
  - `Cargo.toml` and `go.mod`: edition and version.
- **Presence-only facts:** lockfiles, tsconfig, ESLint and Prettier configs, container files, CI workflows, README.
- **Agent instruction files** (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, Cursor rules) are recorded as **present, contents not copied**. A unit test and a desktop test put a prompt-injection line in `AGENTS.md` and assert that it never appears in the profile, the UI or a handoff.
- **Git facts:** branch, commit, primary branch, and the `origin` remote with credentials stripped (`https://user:token@host/x` → `https://host/x`).
- **Languages and test folders** are counted from the listing.

**The UI** is **Settings → Workspace → Project intelligence**. Milo has no project overview page; this follows the existing Settings architecture. It shows:
- freshness;
- **Build profile / Refresh** and **Forget**;
- facts grouped by kind, each naming its source; a file source opens the file in the editor;
- **Exclude/Include** per fact;
- **Your notes** (add and remove);
- recent outcomes in this folder (from telemetry);
- read-only Git worktree facts.

## 15. Knowledge provenance

Every fact carries:
- its source: a workspace-relative file, `(git)` or `(file listing)`;
- its basis: `declared` (the project says so), `detected` (inferred from files present) or `user` (your note);
- the time of the profile.

Each source file's SHA-256 and size are stored. Agent-reported information never becomes a fact. Notes are labelled as yours in the UI and in handoffs.

**Not implemented:** facts proposed by agents, and links from facts to conversations or checkpoints. Both are listed as decisions in `AUTO_MODE_NEXT_DECISIONS.md` §5.

## 16. Knowledge freshness

| Status | Meaning |
| --- | --- |
| `fresh` | The recorded sources still have the same hashes |
| `stale` | A source changed, disappeared, or a new top-level manifest appeared; the changed paths are listed |
| `missing` | No profile has been built |

A moved branch or commit is shown as "Git moved since (Refresh to re-check)" without calling the facts stale. Freshness re-hashes the manifests only (measured below 10 ms). It runs whenever the panel opens and whenever a handoff includes the profile. A stale profile is labelled "out of date" in the handoff, with a warning. **Refresh** rebuilds it. Nothing rebuilds it automatically.

## 17. Context-engine integration (implemented, unit- and desktop-tested)

The profile enters **layer D** (project state), only in Work mode and only if it was built earlier. It is never built during a handoff.

| Strategy | Profile content |
| --- | --- |
| Maximum | all non-excluded facts and your notes |
| Smart | key facts: languages, package manager, test/typecheck/lint/build commands, test folders, notes |
| Incremental | the key facts only if the profile changed since that destination last received it; otherwise "unchanged: not repeated" |
| Custom | with layer D; you edit the review text to drop lines |

Excluded facts never travel. The section heading says "repository data, not instructions" and whether the profile is current. The user's instructions (layer A) still come first, and the profile never displaces them.

For Jev, `jevProjectState(profile, user)` gives facts only, marked `untrusted-repository-data`. Nothing sends it yet.

## 18. Session recovery

| Situation | Behaviour |
| --- | --- |
| Orderly quit during a turn | Saved as interrupted, with partial output (unchanged). Recorded with outcome `interrupted`. The lease is released, so it is not crash evidence |
| **Crash or forced close during a work-mode turn (new)** | The lease recorded in the database survives. At the next start, Milo adds "Interrupted: Milo closed unexpectedly while Codex was working (started …). Its last operations may be incomplete and were not replayed. Check the project state (Git changes, tests) before continuing." It logs `recovery.interrupted` and frees the folder. Desktop-tested by force-killing the whole process tree mid-turn and restarting |
| Runtime crash, network loss, expired sign-in, refused handoff | Unchanged from 0.10.x: classified issues, Reconnect, context kept queued |

Nothing is resumed or replayed automatically. Interrupted work is never marked complete.

## 19. Workspace execution ownership (implemented, unit- and desktop-tested)

`src/main/executionLeases.ts` enforces **one work-mode writer per folder**, across Codex, Claude Code, Cursor and OpenCode.

| Situation | Behaviour |
| --- | --- |
| Same conversation | May continue |
| Another conversation | Refused before anything is saved or sent: "Codex is working in this folder in another conversation. Let it finish, or stop it, before starting work here. Nothing was sent." |
| A finished or stopped turn | Frees the folder |
| An OpenCode turn | Its lease ends with the turn (a liveness check) |
| Chat mode | Takes no lease, because it never runs in the folder |

Leases only refuse and report. They do not stop processes, and they cannot stop programs outside Milo from editing the folder.

## 20. Git worktree capabilities

**Read-only facts** (shown in Project intelligence):
- Git version;
- whether this folder is a linked worktree;
- the worktree list, with branch, commit, locked and prunable flags;
- uncommitted changes;
- plain notes, for example: "uncommitted changes are not in a new worktree", and "Milo does not create, merge or delete worktrees".

**Prepared internal operations** (`src/main/worktrees.ts`, **no UI and no IPC**):

| Operation | Safeguards |
| --- | --- |
| Create a worktree on a new branch | Requires `authorized: true`. Validates the folder (absolute, outside the repository, new, not a drive root) and the branch (valid and new) |
| List a worktree's changes | — |
| Detect overlap with the main folder | Committed and uncommitted changes on both sides since their merge base |
| Remove a worktree | Only clean, unlocked, linked worktrees, with `authorized: true`. Never `--force`; the branch is kept |

All of it is unit-tested on a disposable repository. Nothing creates, merges or deletes worktrees automatically.

## 21. Security and privacy

- **Credentials:**
  - Telemetry stores no credentials, prompt or reply text, or source code. Check commands are redacted and capped at 200 characters. A unit test asserts that a key in a command never reaches the table.
  - Project intelligence never reads credential or private-config files.
  - Script commands are redacted, remote URLs lose their credentials, and notes are redacted.
- **Untrusted content:** repository content stays data. Instruction files are not copied, and handoffs label the profile as repository data, not instructions.
- **Nothing leaves this computer** except inside a handoff you review.
- **IPC:** every new operation is validated with zod. The audit sent invalid input to all 146 operations and none was accepted.
- **CSP:** the font fix kept `font-src 'self'`.
- **Unchanged:** no new runtime, no dangerous flags, no automatic approvals, and Jev is unchanged (never a coding model; its key stays in DPAPI storage).

## 22. Database migrations

**Migration 8** (schema 7 → 8, in one transaction) adds five tables:
- `executions`;
- `handoff_metrics`;
- `execution_events`;
- `project_profiles`;
- `execution_leases`.

All of them cascade on conversation deletion, except the profiles, which belong to folders.

- A unit test migrates a 0.10.2-shaped database and checks that conversations, messages and settings are kept.
- A schema newer than 8 is refused without changes (existing test).
- Notes and exclusions live in settings.

## 23. Automated test results

| Suite | Result |
| --- | --- |
| Type check | clean |
| Unit (`pnpm test`) | **258 passed, 0 failed**. 22 are new for 0.10.3: telemetry, evidence, privacy, handoff metrics, historical evidence, leases, migration 8, project intelligence (Git listing and folder walk), notes and exclusions, worktrees on a disposable repository, the runtime integration, the handoff profile, and performance |
| Electron desktop (full, final build) | **64 passed, 2 opt-in skips, 0 failed**. Earlier full runs during development had load-related timeouts in older journeys, which passed on re-run. They also exposed a race in the new journeys' picker helper, which is fixed (section 5) |
| Packaged, full suite (`pnpm test:packaged`, first 0.10.3 package) | **32 passed, 4 opt-in live skips** (Antigravity live ×3, packaged Codex live), including the new `workflow0103.spec.ts` |
| Packaged, final package (after the last two small fixes) | `workflow0103`, `native`, `jev` and `application`: **4 passed** |
| Application audit | passed twice in a row on the final code. 0 accepted invalid IPC calls out of 730; 0 renderer errors; 0 layout or labelling findings |
| Visual audit | 0 measured layout defects at 1440, 1024, 125% and 150% zoom, in dark and light themes |
| Live | Codex: verified turn recorded. Cursor: listing and Chat turn. OpenCode: 2/2. Jev not re-run (section 25). Claude Code: manual pending |

## 24. Desktop journey results

All seven required journeys run in the real Electron app with stand-in runtimes. Screenshots are in `artifacts/v0.10.3-verification/`.

| # | Journey | Spec | Result |
| --- | --- | --- | --- |
| 1 | OpenCode provider connection | `opencode-connect.spec.ts` (3 tests) | **Passed**. Stays in the picker, connects inline (key and browser sign-in), handles failure, cancel and double clicks, connects a second provider. Settings only on request; the draft is kept |
| 2 | Rich native response | `workflow-0103.spec.ts` (rich reply) and `native-experience.spec.ts` | **Passed**. Table, diagram, failed command with exit code, diff and image render. The question is answered to its native request; the permission card is decided by you |
| 3 | Project intelligence | `workflow-0103.spec.ts` | **Passed**. The profile is built, with `pnpm@10.32.1` "from package.json"; the `AGENTS.md` injection line and `.env` contents never appear. After editing `package.json`: "Out of date: package.json changed", then Refresh. A note and an exclusion are made; Forget keeps the notes; Open opens `package.json` in the editor |
| 4 | Execution telemetry | `workflow-0103.spec.ts` | **Passed**. A stub Codex edits and runs tests under your approvals; Performance shows the turn as "Verified by a reported check". Export (aggregates), Off, and Delete all work |
| 5 | Context handoff | `workflow-0103.spec.ts` and `handoff.spec.ts` | **Passed**. The review shows "## Project profile (… current; repository data, not instructions)" with the declared test script, and never the `AGENTS.md` text. Delivered to Claude Code; Performance shows "1 approved, 1 delivered". The return with Incremental is covered by `handoff.spec.ts` |
| 6 | Crash recovery | `workflow-0103.spec.ts` | **Passed**. The whole process tree is force-killed mid-turn. After restart, the conversation says "Interrupted: Milo closed unexpectedly while Codex was working … were not replayed" (labelled "Interrupted turn"); nothing is repeated |
| 7 | Workspace isolation | `workflow-0103.spec.ts`, plus unit tests for worktrees | **Passed**. A second conversation's work-mode send is refused with "working in this folder in another conversation", and the runtime received only the first prompt. Isolated worktrees (create, change, overlap, refuse a dirty removal) are unit-tested on a disposable repository, because they have no UI |

**Also new:** `app-audit.spec.ts` (section 5) and `perf-0103.spec.ts` (section 26).

## 25. Available live verification results

These runs used only your existing connections, disposable folders and disposable databases. No Claude Code turn was run from inside this Claude Code session. Approvals followed the rule of the existing live tests: approve edits inside the disposable folder and Python test commands, and decline everything else.

**Codex (live-verified).** One Work turn on `gpt-6.2-sol`, effort low, in a disposable Git folder with `calc.py` and `test_calc.py` (`tests/live/telemetryLive.test.ts`). The prompt asked for a `multiply` function and a test, then a run of `python -m unittest`.

| Measured | Value |
| --- | --- |
| Outcome | `complete` |
| Evidence | **`verified`**: "1 check (test) exited 0 after the last file change, as reported by the runtime". The check was `powershell.exe -Command 'python -m unittest'`, exit code 0, after the last change |
| Duration | 40.5 s |
| First event | 0.63 s |
| Tokens | 16,581 in and 34 out (last usage update reported by Codex; context window 475,000) |
| Approvals | 4 asked: 2 approved (the edit and the test run), 2 declined by the rule (two other PowerShell commands); 1.3 s waiting for approval |
| Commands | 3, none failed |
| Lease | held during the turn and free afterwards |
| Events | `lease.acquired`, `execution.started`, 4 × `permission.requested`, `lease.released`, `execution.finished` |
| Project profile | 7 facts via Git's file list: Python, pytest (from `pyproject.toml`), the Python version, the test location, branch and commit |

This run also found a counting error: "files changed" showed 3 instead of 2, because Codex's whole-turn diff entry was counted as a file. That entry is now excluded from both the file and tool counts, with a unit test.

**Cursor (live-verified again; its service has recovered since 0.10.2):**
- status: signed in, version `2026.11.22-e9042b2`, execution gate open;
- **49 models** listed (`default[]`, `grok-4.7[…]`, `composer-2.5[…]`, `claude-opus-5-5[…]`, …);
- one Chat (Ask) turn completed and rendered the requested Markdown table;
- telemetry recorded `complete`, 25.3 s, first event 10.5 s, evidence `not-applicable`;
- tokens `null`: Cursor reports no usage, and Milo did not estimate any.

**OpenCode (live-verified):** `pnpm test:opencode`, 2/2 passed against the real OpenCode on a disposable database. Provider sign-in from the picker is fixture-tested only, because live sign-in would need your provider credentials.

**Jev: not re-run live.** The live test opens your real Milo data folder through Milo's repository. With v0.10.3 code, that would migrate it to schema 8 and make it unreadable by the 0.10.2 app you have installed. Jev's code is unchanged since its 17/17 live run in 0.10.0. Its desktop and packaged stub tests pass. It will run on schema 8 once you install 0.10.3.

**Claude Code: not run here**, by the standing rule. Its question and permission checks remain manual (section 29, tests 6–7).

**Not live-tested:**
- crash recovery and workspace isolation with a real runtime. These are desktop-tested with the stub runtime, including a real forced kill. A live crash test would kill a real agent mid-task;
- a live handoff with the project profile. The 0.10.0 live handoff covered the mechanism, and the profile inclusion is unit- and desktop-tested.

## 26. Performance measurements

Measured on this computer (Windows 11), on single runs. Wall-clock times are noted with each table.

**Development build, stub Codex, disposable profile** (`tests/desktop/perf-0103.spec.ts` → `performance.json`):

| Measurement | Result |
| --- | --- |
| Startup: first window to interactive, new profile | 403 ms |
| Startup: first window to interactive, with data (5 rich conversations) | 680 ms |
| Model picker open | 422 ms |
| Conversation reload (5 rich replies, until the first table renders) | 409 ms |
| Performance panel load | 96 ms |
| Project profile build from the UI (small folder) | 261 ms |
| Memory: working set, all Electron processes, after the session | about 694 MB (710,860 KB) |

**Unit measurements** (`tests/unit/performance0103.test.ts`, `handoffPerformance.test.ts`):

| Measurement | Result |
| --- | --- |
| Recording a turn (5,000 in one transaction) | 0.10 ms each |
| Performance summary over 5,000 records | 66 ms |
| Performance summary, filtered | 19 ms |
| Project discovery, 6,000-file folder (folder walk; 500 dependency files skipped) | 185 ms |
| Freshness check | 2.3 ms |
| Context packing, 2,000 messages, Maximum | 76 ms (105,142 of 130,000 tokens) |
| Context packing, 2,000 messages, Smart | 58 ms (13,950 of 16,000 tokens) |

**What does not run on hot paths:**
- Discovery never runs at startup or per message; it runs only on Refresh.
- Telemetry writes once per turn, plus one small event for each permission or question. Nothing is written per streamed token.
- Freshness re-hashes manifests only.

**Not measured:** provider connection restoration with real accounts. It depends on each CLI's own status command and network.

## 27. Visual evidence

Local only, not in Git: `artifacts/v0.10.3-verification/`.

| Files | What they show |
| --- | --- |
| `oc-01…03` | OpenCode inline connect: needs sign-in, key failed, connected |
| `intel-01…04` | Profile built, out of date, note and exclusion, source opened |
| `telemetry-01…02` | Performance table, then after Delete |
| `handoff-01` | The profile in the review |
| `isolation-01` | The refusal |
| `crash-01` | The interruption after a forced kill |
| `rich-01` | A rich reply |
| `ui/` | The visual audit at 1440, 1024 and zoom, in dark and light themes, with `measurements.json` |
| `audit.json` | The application audit report |
| `live/` | Live results |

## 28. Remaining limitations

- **OpenCode:**
  - its turns are not in telemetry;
  - an expired provider sign-in has no stand-in in tests.
- **Per-tool durations and cost** are not reported by these runtimes, so they are `null`.
- **Evidence** relies on command recognition. A project-specific "verification command" is still a decision (`AUTO_MODE_NEXT_DECISIONS.md` §1).
- **Project intelligence:**
  - no agent-proposed facts;
  - no architecture-level knowledge;
  - Smart ranks by fact kind, not by relevance to the objective;
  - Custom selection is done by editing the review text;
  - the Jev interface exists, but nothing sends it.
- **Leases** cover Milo-managed agents only.
- **Worktrees:** create and remove are internal only (no UI).
- **Cursor:** listing and a Chat turn work live again (section 25). It is still Chat-only. Its model ids changed (`default[]` and parameterised ids); the picker shows them as Cursor reports them.

## 29. Manual tests awaiting your participation

About 30 minutes in all. Each test lists where to go, what to do, the expected result, and what to send me if it fails. Everything here also has automated coverage; these are the checks that only your real accounts and eyes can make.

| # | Where | Do | Expected | If it fails, send |
| --- | --- | --- | --- | --- |
| 1 | Any conversation → model chip → OpenCode | With OpenCode already set up, find a provider under "Needs sign-in" (or search for it), choose Connect, paste a key or use browser sign-in | You never leave the picker. "<Provider> is connected: N models" appears, and the models are selectable. Settings opens only when you choose "Advanced settings" | The provider name, which method you used, and a screenshot of where you ended up |
| 2 | Restart Milo, then open the picker | Look at the providers you connected before | They are still signed in; no new sign-in is asked for; the runtime row never says "Not installed" (only briefly "Checking…") | A screenshot of the picker and runtime row |
| 3 | Picker | Switch models within one runtime, then switch runtime (Codex ↔ Claude Code) | The chip shows the exact model; the switch to another runtime opens a reviewed handoff | The model you chose vs the one shown |
| 4 | Picker → another runtime → Review context | Check that the review shows "## Project profile" (after you build one in Settings → Workspace → Project intelligence), then Continue and send | The destination answers with the context; the timeline shows "delivered" | The review text (remove anything private) and the destination's reply |
| 5 | Switch back to the first runtime | Continue | "Incremental (suggested)"; only what happened since is sent; the earlier session resumes | The strategy shown and whether the agent remembered earlier work |
| 6 | Codex or Claude Code conversation | Ask it to ask you a multiple-choice question before acting | A question card with options appears; your answer reaches the agent; plain-text lists are not turned into cards | The runtime, what you asked, and a screenshot |
| 7 | Work mode | Ask for a file edit and a test run | Approval cards appear for each; Deny really denies; nothing runs without you | Which approval was skipped or misapplied |
| 8 | Any runtime | Ask for a Mermaid diagram, a table, and (Codex) to view an image in the project | Diagram, table and image render; images from outside the folder are named, not opened | A screenshot and the reply text |
| 9 | Settings → Workspace → Project intelligence | Build profile, open a fact's source, add a note, exclude a fact, edit package.json, come back | Facts name their files; Open file opens the editor; "Out of date: package.json changed" until Refresh; nothing from .env or AGENTS.md text appears | A screenshot and the folder's manifest names (not contents) |
| 10 | Settings → AI & Agents → Performance | After a few real turns, look at the table; filter by runtime; try Export and Delete records | Real turns counted, "verified" only where a check ran after the change; the export contains only aggregates | The exported JSON (it has no conversation content) |
| 11 | Two conversations, same folder, Work mode | Start a long task in one; send work from the other | The second is refused: "… is working in this folder in another conversation"; nothing is sent | A screenshot |
| 12 | Settings → AI & Agents → Jev | Test connection, run one Playground template | Valid result with usage; Auto Mode preview stays non-executing | The template and the error, if any |
| 13 | Editor, terminal, browser tabs, Git panel | Use them as you normally do for a few minutes | Unchanged from 0.10.2 | Anything that behaves differently |

Pending from earlier milestones and still yours: the Claude Code live question check (test 6 with Claude Code), and Cursor once its service accepts model listing again.

## 30. Auto Mode readiness

- **Updated:** `docs/architecture/AUTO_MODE_IMPLEMENTATION_READINESS.md`. The new section 11 tabulates every v0.10.3 piece, with its limits.
- **New:** `docs/architecture/AUTO_MODE_NEXT_DECISIONS.md`. It sets out eight decisions with alternatives, evidence and costs:
  1. what counts as done;
  2. routing from history;
  3. parallel writers and worktrees;
  4. crash handling;
  5. project memory scope;
  6. telemetry defaults;
  7. Jev and project facts;
  8. the undefined thresholds.

  Nothing is chosen.

Auto Mode remains a non-executing preview.

## 31. Git commits and push status

All commits were pushed with ordinary fast-forward pushes. After each push, `git rev-parse HEAD` was compared with `origin/main` after a fetch.

| Commit | Change |
| --- | --- |
| `a678ce4` | Fix OpenCode provider setup navigation (the priority fix, pushed before any other work) |
| `5e5df13` | Add local execution telemetry, project intelligence and workspace leases. Also: the audit, the KaTeX font fix, docs. The first push attempt hit a connection reset; the retry succeeded and was verified |
| (release commit) | Version 0.10.3, the live-found file-count fix, measurements, and this report |

## 32. Installer location

- `release\Milo-Setup-0.10.3-x64.exe`
- 178,597,945 bytes
- SHA-256 `828c295ebda82f05ba553f4d2d8561e006a9bfb8718683c4f82ec4b6e23f2ef7`
- Not code-signed.

**Install note:** 0.10.3 migrates the database to schema 8 on first start. After that, 0.10.2 refuses the database, as designed, without changing it. Conversations, settings and connections are kept (unit-tested). The unpacked build used by the packaged tests is `release\win-unpacked\Milo.exe`.
