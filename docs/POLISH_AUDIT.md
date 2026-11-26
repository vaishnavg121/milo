# Polish audit: composer, model picker, accounts (Milo 0.8.1)

Date: 2026-11-26. Audit done before any fix.
- **Measured evidence:** `evidence/local/081/audit/` (git-ignored; screenshots and `composer-geometry.json`). The run uses `tests/desktop/polish-audit.spec.ts` with stand-in (STUB) CLIs.
- **Code references:** `file:function`.

## A1. The composer moves after Send

### Codex and Claude Code panel: measured, reproduced

**Steps**
1. Choose Codex, connect, pick a model.
2. Type a prompt and press Send.
3. A slow answer streams in.
4. The turn ends.

**Composer top edge, in pixels** (from `composer-geometry.json`):

| Zoom | Typed | Just sent | Streaming | Done |
| --- | --- | --- | --- | --- |
| 100% | 729 | 729 | 337 → 353 → 370 → 392 → 414 → 436 | 642 |
| 200% | 819 → 271 | 271 | 491 → 530 → … → 747 | 806 |

The composer jumps by about 400 px when streaming starts, creeps down as text arrives, and settles somewhere else when the turn ends. The history's `scrollTop` stays 0 throughout: nothing scrolls, so the whole column grows.

**Root cause:** `CliRuntimePanel.tsx` (`CliRuntimePanel`):
- History is rendered in an unstyled `div.agent-history` instead of Milo's scroll container `.agent-message-scroll` (`flex: 1; min-height: 0; overflow: auto`).
- `.conversation-welcome` is a sibling that appears and disappears with the turn state, so the composer's position follows the content height.
- No scroll anchoring and no "Jump to latest".
- The status line under the composer (the gate notice and errors) appears and disappears.
- Send and Stop have different widths.
- The model chip (`.model-chip`) grows with the model name.

### OpenCode: code inspection (the conversation composer was not measured)

`AgentPanel.tsx` (`OpenCodePanel`):
- History uses `.agent-message-scroll`, which is anchored correctly, but it is rendered conditionally. The welcome block and the setup composer are swapped for the session composer on first send, so two different `<form>`s occupy the bottom.
- The **Start ↔ Stop ↔ "Waiting for abort…"** button labels have different widths, which re-wraps `.composer-bottom` on narrow widths.

### Antigravity

`AntigravityPanel.tsx`: execution is gated, so no turn can start and the composer cannot move during a turn. The disabled Send keeps its place. Nothing to reproduce.

## A2. Progress indicator never stops

| Runtime | What shows "working" | Where it can stick | Root cause |
| --- | --- | --- | --- |
| Codex | Live card "Codex is working…" plus Stop, while `CliRuntimeState.turn === 'running'` | The app-server stays alive but sends no `turn/completed` (hang, lost stream). Or Stop's `turn/interrupt` succeeds but no completion follows. | `cliRuntimeService.ts:codexEvent` ends the turn only on `turn/completed`; there is no watchdog. `stop()` waits on `interrupt` but nothing ends the turn if no completion follows. |
| Claude Code | Same | `claude -p` hangs without exiting. | `ClaudeTurn` ends only on process exit; there is no idle watchdog. |
| OpenCode | "Waiting for abort…" (Stop button) and "Receiving from OpenCode…" on a streaming message | `agentService.ts:stop` throws (abort not confirmed within 15 s) and leaves `state = 'stopping'` until a later reconcile. A streaming message stays "streaming" if the event stream dies. | No terminal state after a failed or unconfirmed abort; no idle watchdog. |
| Antigravity | No turns (gated) | n/a | n/a |

## B. Model picker

| # | Finding | Where |
| --- | --- | --- |
| B1 | The Codex/Claude Code picker shows "Connect …" or "No matching models" while models load. There is no loading state, and no error with Retry when `model/list` fails (errors were swallowed with `.catch(() => [])`). | `CliRuntimePanel.tsx:CliPicker`, `cliRuntimeService.ts:state` |
| B2 | Recents read `preferences.cliRecent`, which is never written; there are no favorites; there is no per-runtime default for new chats. | `CliPicker`, `cliRuntimeService.ts:configure` |
| B3 | The runtime switch buttons (both pickers) are always enabled. Choosing an uninstalled or gated runtime only shows its state afterwards, with no reason or action in the picker. | `SessionToolbar.tsx`, `CliPicker` |
| B4 | No manual "Refresh models" for the new runtimes in Settings. Codex caches models until sign-in or out; Claude Code aliases are static. | `CliRuntimeSettings.tsx` |
| B5 | A changed model keeps an unsupported effort (it was silently dropped server-side, and the UI was not told). The effort list showed for models without efforts. | `cliRuntimeService.ts:configure` |
| B6 | No search across runtimes; each picker lists only its own runtime. | `SessionToolbar`, `CliPicker` |
| B7 | The chip grows with long names; there is no truncation or tooltip. | `.model-chip` |
| B8 | Switching runtime mid-conversation is refused with a message (good). The handoff exists via Review continuation, which offers Codex and Claude Code since 0.8.0. | `antigravityService.ts:select`, `ConnectionRecovery.tsx` |

## C. Account management

| # | Finding | Where |
| --- | --- | --- |
| C1 | **Three separate account UIs:** `AntigravityAccountCard`, `CliRuntimeSettings` (Codex, Claude Code) and `CliConnect`. Each loads status itself, so two panels can disagree until each is refreshed. | renderer |
| C2 | **No single status store.** `CliRuntimeService.accounts` holds evidence per route, but nothing pushes changes to the renderer, and views poll or refresh on their own. | `cliRuntimeService.ts`, `index.ts` |
| C3 | **Account states are incomplete.** "Checking" and "Session expired" are missing, and the Codex-reported email is dropped. Allowed if shown only from the official status interface. | `codexAppServer.ts:readAccount`, `claudeCodeRunner.ts:claudeAccount` |
| C4 | **Sign-out and change-account flows exist, but they are wired per runtime.** No route-specific cleanup message; the picker is not refreshed after sign-out. | `CliRuntimeSettings.tsx`, `AntigravityAccountCard.tsx` |
| C5 | **Routes are separate, as required.** Removing a key does not sign out, and signing out does not touch keys. Verified in code. | `cliRuntimeService.ts:saveKey/removeKey/logout` |

### Official sign-out and sign-in interfaces (verified on the installed versions, help text only)

| Runtime | Sign-out | Sign-in | Verification |
| --- | --- | --- | --- |
| Antigravity CLI 1.5.16 | ACP `logout` (advertised `agentCapabilities.auth.logout`) | `agy acp --login` (terminal) | A fresh ACP server must answer `-32000` |
| Codex CLI 0.172.0 | app-server `account/logout` (also `codex logout`) | app-server `account/login/start {type: chatgpt}` (browser) | `account/read` |
| Claude Code 2.1.332 | `claude auth logout` | `claude auth login` (`--claudeai` default, `--console`, `--sso`) | `claude auth status` |

## Related bugs found

1. The "+ Terminal ▾" profile menu calls `cliRuntime.status`, which starts a Codex app-server just to learn whether Codex is installed (`DockWorkspace.tsx`).
2. The Settings Codex rate limits refresh only on "Check again".
3. `CliRuntimePanel` shows "Context unknown" until the first token report, even after a completed turn where usage was reported (state is replaced by later polls). Kept as is; usage survives within the session.

## Timeouts (fix A2, 0.8.2)

Defined in `src/shared/turnLifecycle.ts`. Every runtime's turn goes through one state machine (`nextTurn`): running → stopping → complete / stopped / error. An ended turn ignores later signals, so nothing is saved twice and no indicator outlives its turn.

| Runtime | "No response from … yet" after | Stop confirmation window | What happens when Stop isn't confirmed |
| --- | --- | --- | --- |
| Codex | 60 s without output | 10 s | Milo ends the turn, marks it "did not confirm it stopped", and ignores later events for that turn id. A refused `turn/interrupt` ends it at once. |
| Claude Code | 60 s without output | 10 s | Milo ends the turn the same way (the process tree is already killed by `taskkill /T /F`). |
| OpenCode | 90 s without output | 15 s | The run is shown as still active, with the reason, and Stop can be pressed again. Milo cannot end OpenCode's server-side run itself. |
| Antigravity | 60 s (not reachable: turns are gated) | 10 s | n/a |

- The quiet notice never ends a turn: long thinking is normal. It is suppressed while an approval card waits for you, and it offers **Retry**, which stops the turn and sends the same message again. **Stop** stays on the main button.
- A process exit or crash while running always ends the turn as an error and saves the partial answer plus the reason.
- The test harness (`MILO_TEST_DATA` profiles only) can shorten these with `MILO_TEST_TURN_TIMING=<quietMs>,<stopMs>`.
