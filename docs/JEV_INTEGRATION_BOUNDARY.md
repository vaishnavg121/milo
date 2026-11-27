# Jev integration boundary

> v0.10.0: Jev is connected as an optional **decision evaluator** (Settings → AI & Agents → Jev, `src/main/jevService.ts`). It is used only in the Playground and the experimental Auto Mode preview; nothing routes automatically. See `docs/architecture/AUTO_MODE_DESIGN.md`.

Jev will be Milo's evaluator and router: it will recommend an agent, prepare a handoff and watch progress. It will **not** be another coding model. This page lists the interfaces it can use today, and the rules it may not cross. **Nothing here calls Jev, and nothing routes automatically.**

## What Jev may read

| Need | Interface (main process) | Notes |
| --- | --- | --- |
| Runtimes and readiness | `AccountHub.snapshot()` (IPC `accounts.status`) | Per runtime and route: installed, version, `state` (unchecked, checking, signed-in, signed-out, expired, error), `runtimeBlocked`, `busy`. Evidence only. |
| What a runtime may do | `CliRuntimeService.gate(runtime)` | `executionEnabled` (Chat) and `workEnabled` (Work), each with its reason. Cursor: Chat only. Antigravity: gated. |
| Models and effort | `CliRuntimeService.catalog()` / `models(runtime, route)`; OpenCode `AgentService` catalogue | Exact model IDs and efforts as each runtime reports them (Cursor: `fixedEffort`). Read-only lists; nothing starts. |
| Conversation and task state | `Repository.chat(id)` (messages with runtime and model attribution, handoff events); `Repository.runtimeSessions(id)` | One row per runtime used in the conversation: native session ID, route, model, effort, `syncedAt`. |
| Execution status | `CliRuntimeService.state(runtime, chatId)` | Turn phase, notice (working, quiet, stopping), approvals waiting, last issue (classified). `busy(chatId)` says whether a switch is possible now. |
| Context checkpoint | `HandoffService.prepare(chatId, workspaceId, destination, options)` | Strategy (maximum, smart, incremental, custom), layers A–G, budget from the destination's reported window. Returns a `ContextCheckpoint` (schema v2, `src/shared/handoff.ts`) and the exact text that would be sent, with an estimated size, budget and omissions. Preparing shares nothing. |
| Handoff history | setting `handoff.history/<chatId>` (`HandoffRecord[]`) | From, to, incremental, resumed, estimated size, pending or delivered. |

## What Jev may do, only through the user

| Action | Interface | Rule |
| --- | --- | --- |
| Recommend a runtime and model | (new, read-only) | A suggestion shown to the user. Never applied by itself. |
| Hand off | `HandoffService.approve(id, text)` | **Only from the user's click** in the handoff panel. Re-checks the project and conversation and refuses a stale preview. Jev may prepare and explain; the user approves. |
| Start work | `CliRuntimeService.send` / OpenCode `prompt` | Only with a message the user sent. A handoff never starts work by itself. |
| Stop | `CliRuntimeService.stop(chatId)` | Allowed on the user's request. Stop is confirmed or honestly timed out (`turnLifecycle.ts`). |

## Lines Jev must never cross

- **Credentials:** Jev never reads, copies or forwards them. Provider sign-ins stay in each CLI. API keys stay in DPAPI and go only to their own child process.
- **Accounts:** no automatic account, connection or billing change, and no rotation of consumer accounts to get around limits.
- **Approvals:** never approves on the user's behalf, and approvals never carry from one agent to another.
- **Gates:** never bypasses a gate (`VERIFIED_EXECUTION`, `WORK_BLOCKED`) or a provider restriction (Antigravity personal sign-in).
- **Content:** never sends anything the user has not reviewed to another provider. Handoff text is redacted (`secretRedaction.ts`) and contains no file contents or environment.
