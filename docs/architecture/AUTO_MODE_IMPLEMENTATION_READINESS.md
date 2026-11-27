# Auto Mode implementation readiness (v0.10.2)

Purpose: the facts for the next discussion, before any Auto Mode logic is written. Everything marked **implemented** exists on `main`; everything marked **proposed** does not. Nothing in Milo routes, delegates or executes automatically.

## 1. Jev today

- **Connection:** an optional decision evaluator (TypeSafe direct or Vercel AI Gateway) with a DPAPI-stored key, validation, bounded retries, cancellation and usage accounting.
- **Playground and journal:** a Playground with nine templates, and a private journal that keeps a hash unless you choose to keep the text. **Implemented, live-verified** (17 evaluations, all valid, about 1 s each).
- **Auto Mode preview:** shows deterministic eligibility, and asks Jev only when you click. **Implemented, experimental, non-executing.**
- **Live findings:** clear tasks classify confidently; complexity scores are stable to about ±0.04 across runs; strategy choice can be low-margin (top probability 0.42), so abstention will matter. See `AUTO_MODE_OPEN_DECISIONS.md`.

## 2. Runtimes

| Runtime | State in Milo |
| --- | --- |
| Codex | Chat and Work |
| Claude Code | Chat and Work |
| Cursor | Chat only |
| OpenCode | Chat and Work |
| Antigravity | Blocked |

Per-runtime details are in `docs/NATIVE_CAPABILITY_MATRIX.md`. Gates: `VERIFIED_EXECUTION` per CLI version, and `WORK_BLOCKED` for Cursor.

## 3. Normalized event architecture (implemented)

`src/shared/agentEvents.ts`, schema 1. It records:
- reasoning summaries;
- commands, with their exit code;
- file changes, with paths and diff;
- tools;
- plans, as steps;
- questions, with the decision;
- images, by path;
- notices.

The events come only from documented runtime events. Fields a runtime does not report stay absent. They are stored with each message, so history, handoffs and future orchestration read the same data.

`executionSummary(events)` gives what an orchestrator needs without reading prose:
- changed files;
- commands and how many failed;
- decisions;
- the latest plan and its progress;
- images.

Live turn state, per conversation and runtime (implemented):

| Signal | Field |
| --- | --- |
| Lifecycle | `turn` (idle, running, stopping, complete, stopped, error) |
| What the status row says | `notice` |
| Waiting for permission | `approvals[]` |
| Waiting for user input | `questions[]` |
| Classified failure (auth, quota, rate limit, network, runtime) | `issue` |
| Usage and context window | `usage` |
| Reported limits | `rateLimits` |

**Proposed:** an `ExecutionSnapshot` service that combines these with the checkpoint into one read-only view per conversation.

## 4. Execution lifecycle and evidence

- **Turns:** a single state machine (`turnLifecycle.ts`). Stop is either confirmed or honestly reported as not confirmed. Partial output is kept and marked.
- **Evidence:**
  - command exit codes, file changes and diffs, exactly as runtimes report them;
  - Git state checked at handoff time.

  Agent claims are labelled as claims.
- **Not yet:** automatic test detection (which command was "the tests"). It is **proposed** as an explicit, user-confirmed "verification command" per project, not inferred.

## 5. Context transfer (implemented)

- **Strategies:** Maximum (default), Smart, Incremental (suggested when returning) and Custom, built from layers A–G.
- **Budget:** taken from each runtime's reported context window, with headroom.
- **Delivery:** counts only once the runtime accepts the turn.
- **v0.10.2 additions:** handoffs also carry the decisions you made when an agent asked, the latest plan, commands with exit codes, changed files and images by path. Secret answers never travel, and permission grants never transfer.

## 6. Permission boundaries (implemented, unchanged)

- **Per-action approvals.** Codex runs with a sandbox and `untrusted` approvals. Claude Code goes through Milo's approval tool and a path check. Cursor runs in Chat (Ask) mode only. OpenCode uses provider-backed permissions.
- **No approval carries between runtimes.** No dangerous flags are used.
- **Jev cannot grant or answer anything:** questions and approvals go only to the runtime and request that asked, from the user.

## 7. Supported agent questions

| Runtime | Question support |
| --- | --- |
| Codex | `requestUserInput`: single choice with descriptions, an optional "other" answer, secret answers |
| Claude Code | `AskUserQuestion`: 1–4 questions, 2–4 options, multi-select, typed answers |
| Cursor, OpenCode | none exposed to Milo |

Questions are cancelled by Stop or timeout, never answered automatically, and never restored as answerable after a restart.

## 8. Planning and progress

| Runtime | Plan source |
| --- | --- |
| Codex | `turn/plan/updated` |
| Cursor | ACP `plan` |
| Claude Code | TodoWrite's own list, when it has that exact shape |

Plans show as one checklist that updates in place, with no fabricated percentages.

## 9. Errors and recovery

- **Classification:** issues are classified (authentication, quota with reset times, rate limit, network, runtime).
- **Cursor:** its own retriable connection errors are retried once in Ask mode.
- **Expired sessions:** offer Reconnect. A refused handoff keeps the context queued.
- **Proposed:** recovery decisions (wait, retry, switch, ask) through Jev's `recovery` template, under a retry budget.

## 10. Runtime limitations

- **Cursor:** no Work mode (its edits are not confined to the workspace); no structured questions.
- **OpenCode:** the client has no question endpoint in 2.0.32.
- **Claude Code:** its question path is implemented per its documentation, but the live check must be run by you outside this session. The TodoWrite shape is not in the current docs.
- **Antigravity:** blocked.
- **Codex:** `requestUserInput` is marked experimental, and whether Codex uses it in default (non-plan) mode depends on the model (see the v0.10.2 report's live results). Generated images are saved outside the workspace, so Milo names them but does not open them.

## 11. Decisions for the next discussion (alternatives only; nothing chosen)

| Topic | Realistic alternatives |
| --- | --- |
| Agent and model selection | (a) user picks, Jev suggests; (b) deterministic eligibility, then Jev ranks; (c) fixed per task type |
| Reasoning effort | default; Jev complexity band; escalate after a failed verification |
| Plan vs direct | always plan; plan when Jev `planning.needs_plan` is high with margin; user toggle |
| Decomposition | none; agent-written list approved by the user; Jev-gated |
| Single vs multi-agent | one owner, with delegation to sub-tasks; sequential handoffs only |
| Parallel vs sequential | sequential; parallel read-only research; worktree-parallel writers (needs merge review) |
| Context strategy | deterministic rule (Incremental if synchronized, else Maximum); Jev sufficiency check when the window forces Smart |
| Independent review | always for risky changes; Jev `independent-review`; never automatic |
| Verification | user-declared verification command; agent-reported evidence only; Jev `progress` on evidence |
| Recovery | wait for reset; switch to an eligible agent; ask; retry budget |
| Completion | tests pass and the user accepts; Jev `progress.more_work` low and verified high; user-only |
| User approvals | per action (today); standing per task for switches and context transfer only |
| Cost and quota | per-task token and Jev budgets; prefer Incremental; never rotate accounts |

**Not decided:** routing rules, confidence thresholds and any automatic action.
