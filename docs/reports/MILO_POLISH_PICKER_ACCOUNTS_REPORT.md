# Milo 0.8.2: composer, model picker and accounts

This pass fixed three things that made Milo feel unfinished:
- the message box jumped around while an answer streamed in;
- "working…" indicators could stay on forever;
- the model picker and sign-in screens differed from runtime to runtime.

The audit came first (`docs/POLISH_AUDIT.md`, commit `e69162a`), then the fixes, then the tests. Connections to the runtimes work as before. The security rules are unchanged.

## 1. What was wrong, and why

| # | Problem | Root cause (file: function) | Fixed in |
| --- | --- | --- | --- |
| A1 | In Codex and Claude Code chats, the message box moved up by about 400 px when an answer started, crept down as text arrived, and ended somewhere else. At 200% zoom it moved from 819 to 271 to 806 px. | `CliRuntimePanel.tsx`: the history was an unstyled `div.agent-history`, not the scrolling container. The welcome text sat outside it and came and went with the turn. Status lines appeared and disappeared. Send and Stop had different widths. | `c4b6303` |
| A1 | OpenCode: Start, Stop and "Waiting for abort…" had different widths. The setup and session message boxes were two different forms. | `AgentPanel.tsx`: `OpenCodePanel` | `c4b6303` |
| A2 | Codex: "working" could stay on if Codex never sent `turn/completed`, including after a Stop that was not confirmed. | `cliRuntimeService.ts`: `codexEvent` and `stop` had no watchdog and no stop timeout. | `c4b6303` |
| A2 | Claude Code: a hung `claude -p` meant "working" forever. | `ClaudeTurn` ended only when the process exited. | `c4b6303` |
| A2 | OpenCode: after an abort that was not confirmed, "Waiting for abort…" stayed up. "Receiving from OpenCode…" stayed on a message after its run had ended. | `agentService.ts`: `stop` left `state = 'stopping'`; `reconcile` kept `streaming` messages. | `c4b6303` |
| B | The Codex and Claude Code picker had no loading, error or Retry state, because `model/list` errors were swallowed. | `cliRuntimeService.ts`: `state`, and `CliPicker` | `c7269db` |
| B | Recents were never written, and there were no favorites and no per-runtime default. | `CliPicker`, `configure` | `c7269db` |
| B | Changing the model kept a thinking level that model does not offer. | `configure` | `c7269db` |
| B | Runtimes that cannot run gave no reason in the picker. | `SessionToolbar`, `CliPicker` | `c7269db` |
| B | Choosing a model with Enter moved to the thinking-level step but lost keyboard focus, so Escape stopped working. Found by the new journey. | `CliPicker` (no focus effect) | `c7269db` |
| C | There were three separate account screens with no shared status, so two views could disagree. No "Checking", no "Session expired", and the email the CLI reports was dropped. | renderer; `CliRuntimeService.accounts` was never pushed | `c7269db` |
| Related | The "+ Terminal" menu started a Codex app-server just to learn whether Codex is installed. | `DockWorkspace.tsx` | `c7269db` |

## 2. What changed

### Composer (A1)

- The history scrolls in its own frame. The message box keeps its exact position and size from typing to the end of the turn: **0 px movement at 100% and at 200% zoom** (it was up to about 400 px).
- New output keeps the view at the bottom. If you scroll up, Milo leaves you there and shows **Jump to latest**, or **Approval needed · Jump to latest**.
- Send and Stop share one footprint. The status line under the box is always reserved. The model chip truncates, with the full text as a tooltip.
- These changes apply to the Codex, Claude Code, OpenCode and Antigravity panels.

### Progress indicator (A2)

`src/shared/turnLifecycle.ts` is one state machine for every runtime: running, stopping, then complete, stopped or error. A turn ends exactly once; anything the runtime sends later is ignored.

| Runtime | "No response from … yet" after | Stop confirmation window |
| --- | --- | --- |
| Codex | 60 s without output | 10 s |
| Claude Code | 60 s without output | 10 s |
| OpenCode | 90 s without output | 15 s |
| Antigravity | 60 s (turns are still gated) | 10 s |

- The quiet notice offers **Retry**: it stops the turn and sends the same message again. It never ends a turn by itself, and it stays hidden while an approval waits for you.
- If Stop is not confirmed in time, Milo ends the turn and says so: "did not confirm it stopped; Milo ignored any later output". OpenCode instead shows that the run is still active and lets you press Stop again.
- A crash or process exit always ends the turn with a classified error. Milo saves the partial answer together with the reason.

### Model picker (B)

- **Per runtime and route:**
  - Codex lists the models its `model/list` reports for that route.
  - Claude Code lists its documented aliases, marked "not verified yet" until one has run.
- **Loading, error and Retry:** "Loading Codex models…" while the list loads. If it fails, the reason and **Retry**. The conversation never waits for the list.
- **The chip shows what will run.** With no choice made, it shows the runtime's own default, for example "Codex · Default (Stub Model) · Default (Low)". A model the runtime no longer offers shows "(unavailable)", and Send refuses it with the reason.
- **Thinking level:**
  - The options come from the chosen model.
  - Changing model resets the level to that model's default.
  - A level the model does not offer is dropped, never replaced.
- **What Milo remembers, all of it across restarts:**
  - your choice for each conversation;
  - a default for each runtime (your last choice, used by new chats);
  - favorites (★) and recents.

  Favorites and recents are pruned when the runtime's own list no longer has a model.
- **Runtime row:** every runtime stays selectable. One that cannot run says why in one line, with one action:
  - "Not installed" → Install;
  - "Signed out" or "Session expired" → Connect;
  - "Blocked for this version" or "Coding not available yet" → Learn why.
- **Automatic refresh** after sign-in, sign-out, a key change, a different account or an upgrade. **Refresh models** in Settings for each runtime.
- **Switching runtime mid-conversation** is still refused. The picker now offers **Review continuation**, which is the existing handoff.
- **Search across runtimes:** typing in either picker also lists matching models from the other runtimes, under "Other runtimes · switches runtime". It uses cached lists only; nothing starts.
- **Keyboard and accessibility:**
  - Search, ↓ into the list, ↑/↓/Home/End, Enter to choose. Each step takes the focus. Escape first clears the search, then closes the picker and returns focus to the chip.
  - Focus stays inside the picker; it has screen-reader labels and honours reduced motion.
  - At 200% zoom the picker fits on screen with no sideways scrolling.

### Accounts (C)

- **One status in main** (`src/main/accountHub.ts`), pushed to every view through `milo:accounts`. The Connect dialogs, Settings and the picker footer ("Signed in · ChatGPT Plus · … · Manage") always agree.
- **States come only from evidence:**

  | State | Comes from |
  | --- | --- |
  | Not checked yet | nothing asked yet in this app session |
  | Checking | a status read in progress |
  | Signed in | the CLI's own status, showing account type, plus email only when that status reports it |
  | Signed out | the CLI's own status |
  | Session expired | a run was refused as unauthenticated after the status said signed in; Milo never guesses from a timestamp |
  | Error | the status read failed |

- **One shared `AccountPanel`** offers Sign in, Change account, Sign out, Add, Replace, Use or Remove API key, Open CLI, and Check again.
  - **Sign-out:** a warning dialog → the CLI's official sign-out → a fresh status read as proof.
  - **Change account:** a guided three-step flow, then the CLI's own sign-in.
  - **Antigravity:** the same panel drives its existing flows.
- **After sign-out:**
  - that route's cached models are dropped;
  - running conversations on that route stop, with the note "Stopped because you signed out of Codex. The conversation is kept.";
  - API keys stay.
- **Claude Code:** when its sign-in terminal closes, Milo asks `claude auth status` again by itself.
- **Double clicks:** a second click while an account action runs does nothing.
- **Unchanged:** routes stay separate and the security rules are the same. Milo still never reads credential files, Credential Manager or tokens.

## 3. Tests

| Kind | Result | What it covers |
| --- | --- | --- |
| Unit | **173/173** | 17 new: the turn lifecycle (pure, and through the real service: completed, crash, confirmed and unconfirmed Stop, late output, no double save); account mapping and the hub; IPC schemas; sign-out (stops runs with a note, keeps keys, verified, double click); change account; expired; route separation; model loading, failure and Retry; refresh on account change; effort reset and validation; per-chat choice, runtime default, favorites and recents with pruning, stale model refused. |
| Electron journeys | **desktop 44 passed** (1 opt-in audit skipped); **packaged 6/6** (Codex/Claude Code, Antigravity ×3, connections, OpenCode) | New: `composer-stability` (box within 1 px at 100% and 200%, Send/Stop footprint, bottom anchoring; crash, quiet notice, Retry, unconfirmed Stop, Jump to latest) and `picker-accounts` (loading, error and Retry, chip shows the default, keyboard only, favorites, recents, search across runtimes, 200% zoom, one status everywhere, sign-out confirmed and verified, change account, API key, double click). All use labelled STUB runtimes. |
| Live (real CLIs) | **pass** | `tests/live/polishLive.test.ts`, `evidence/local/082/live/polish-live.json`, emails scrubbed. **Codex 0.172.0:** signed in (ChatGPT Plus); 10 models with its own default; 2 prompts: a short turn ended as complete with no notice left; Stop during a turn was confirmed by Codex, not the fallback. **Claude Code 2.1.332:** signed in (Claude Pro), status read only; its aliases are listed. |

### Live, stub or waiting for you

| Item | Live | Stub | Waiting for you |
| --- | --- | --- | --- |
| Codex status, model list, turn end, confirmed Stop | ✓ | ✓ | |
| Claude Code status read | ✓ | ✓ | |
| Claude Code turn lifecycle (indicator, Stop) | | ✓ | ✓ checklist 3 (Milo must not launch Claude Code turns from inside a Claude Code session) |
| Sign-out and change account: Codex | | ✓ | ✓ checklist 1 |
| Sign-out and change account: Antigravity | | ✓ (existing journey) | ✓ checklist 2 |
| Sign-out: Claude Code | | ✓ | ✓ checklist 3 (never run from this session: it would sign out the agent doing the work) |

## 4. Checklists for you

Run these only when you are at the machine and ready to sign back in. Each takes about 2 minutes.

**1. Codex: sign out and change account**
1. Settings → AI & Agents → Codex. The account line reads "Signed in · ChatGPT Plus · (your email)".
2. Open a Codex chat and send "Count slowly to 100". While it runs, go back to Settings and click **Sign out**, then confirm.
   - Expected: the chat stops with "Stopped because you signed out of Codex. The conversation is kept."
   - Expected: Settings reads "Signed out. Codex confirmed that no account is signed in."
   - Expected: the chat's model picker footer also reads "Signed out".
3. Click **Sign in with ChatGPT**. Your browser opens OpenAI's page. Sign in. Within a few seconds, Settings and the picker both read "Signed in".
4. Click **Change account** → **Continue** → confirm. Sign in with the other account (or the same one). The account line updates.

**2. Antigravity: sign out and change account**
1. Settings → AI & Agents → Antigravity → **Sign out** → confirm. Expected: "Signed out. Antigravity CLI confirmed…".
2. **Sign in with Google**. The sign-in opens as a Work terminal tab; follow it. Expected: "Signed in".
3. **Change account** → confirm. The CLI's own sign-in opens again.

**3. Claude Code: run outside any Claude Code session**
1. Close every Claude Code window or terminal. Start Milo from the Start menu.
2. In a Claude Code chat, send "Count slowly to 100", then press **Stop**. Expected: "Stopping…", then the turn ends with "_Stopped by you._" and Send is back within 10 s.
3. Settings → AI & Agents → Claude Code → **Sign out** → confirm.
   - Expected: "Signed out. Claude Code confirmed…".
   - Expected: the picker footer reads "Signed out".
4. **Sign in with your Claude account**. Finish in the "Claude Code sign-in" terminal tab. Expected: Milo shows "Signed in · Claude Pro · (your email)" by itself, without you clicking anything.

## 5. Limitations

- **Antigravity:** it has no status command, so Milo shows only what happened in this app session ("Not checked yet" after a restart). Coding with Antigravity stays gated, as before.
- **"Session expired"** appears only after a run is refused. Milo does not predict expiry.
- **Retry** sends the message again without its attachments (OpenCode).
- **OpenCode** keeps its own per-provider sign-in. The shared account panel covers Antigravity, Codex and Claude Code.
- **The recovery dialog** still opens by itself when a connection issue appears (existing behaviour).
- **Search across runtimes** lists Codex models only once Codex has listed them in this app session.

## 6. Release

- **Commits:**
  - `e69162a`: audit;
  - `c4b6303`: A1/A2;
  - `c7269db`: B and C together, because the picker footer and runtime notes depend on the shared account status;
  - the 0.8.2 release commit with this report.

  Each commit was pushed to `main` and its remote SHA verified. The repository stays private.
- **Installer:** `release\Milo-Setup-0.8.2-x64.exe`, unsigned NSIS x64, not committed. 153,699,847 bytes, SHA-256 `2d1907b675276c1cb7956f0363493f0324c2ce899290ce38ab609ccf5b28276a`.

## 7. In plain words

- **The message box stays still.** Scroll up while an answer is coming in and Milo leaves you there; a "Jump to latest" button brings you back.
- **"Working" means working.** If a runtime goes quiet for a minute, Milo says so and offers Retry. If Stop isn't confirmed, Milo ends the turn and tells you honestly.
- **The model button shows what will run.** Pick a model and then a thinking level. Star the ones you like. Search finds models in every runtime. If a runtime can't run, the picker says why and what to do.
- **One account view, everywhere.** "Signed in · ChatGPT Plus · you@…" is the same in the picker, the Connect dialog and Settings. Sign out asks first, then checks with the CLI that it really happened. Change account walks you through it. Your conversations are always kept.
