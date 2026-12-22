# Auto Mode implementation readiness

## v0.10.8 adversarial audit on Stage A

**Not ready for supervised Auto Mode execution.** Keep existing Stage A decision evaluation and dry-run replay separate from execution. The audit verified shared execution behavior in fixtures and one live OpenCode Study route. It still lacks live cross-runtime evidence and durable native ownership reconciliation.

| Capability | Shared product owner | Current evidence and remaining gate |
| --- | --- | --- |
| Resolve runtime, account and model | `CliRuntimeService`, `AgentService`, runtime gates and account providers | Native runtime discovery and account status succeeded. One exact approved OpenCode model answered. Eligibility and actual inference remain separate. No automatic route fallback was validated. |
| Submit and authenticate | CLI preparation claim, per-runtime adapter and OpenCode send | Cancellation, duplicate refusal and stale mode are fixture tested. Live OpenCode accepted three Study prompts. No verified idempotency across uncertain provider acceptance. Keep automatic sends excluded. |
| Create or resume a native session | Runtime adapters and `Repository` native bindings | Live OpenCode retained its native session across reopen. Fixture exchange and restart passed for Codex and Claude Code. Provider session expiry and recovery remain runtime-specific. |
| Prepare, approve and deliver context | `HandoffService` and adapter-specific acceptance | Simulated destination change, cancellation and SQL failure are rejected without changing conversation history. All four strategies covered. No live cross-runtime acceptance or provider compaction proof. Read-only preparation is the verified boundary. |
| Authorize project access and ownership | `ConversationProjects`, `WorkspaceService`, `ExecutionLeases` | Fixtures hold Work ownership after uncertain cancellation and prevent competing writers. No durable provider fencing after a hard restart. No automatic takeover. |
| Select and use plugins | `PluginService`, runtime policies and human consent | Conversation project and disablement checked during config generation. Local MCP checks passed. Immediate native revocation and third-party write behavior remain unverified. |
| Observe execution, request human input, approve operations | Runtime adapters, pending request maps, `agentEvents` and execution events | Typed state and fixture question and permission answers. Simultaneous live cross-runtime requests and binding recovery not established. The user retains approval authority. |
| Stop and recover | Native adapter, CLI state machine and persisted interruption evidence | Seeded state transitions, preflight Stop, and fixture crash/restart checks. Live OpenCode managed reconnect verified without inference. Cross-runtime provider termination is unverified. |
| Verify completion and enforce budgets | Telemetry plus project and native evidence | Fixture distinguishes reported commands and outcomes. Readiness requires independent verification and explicit per-task usage limits. Model output, catalogue prices and adapter acceptance alone do not establish completion. |

The practical boundaries and remaining defects are recorded in the [architecture hardening review](ARCHITECTURE_HARDENING_REVIEW.md) and [defect ledger](../testing/ADVERSARIAL_DEFECT_LEDGER.md).

## Historical implementation assessment (v0.10.5)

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
| Cursor | Chat only (its Agent mode is used only where Work is verified; it calls plugin tools only in Agent mode) |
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

**Implemented in v0.10.3: the execution event log.** `src/shared/executionEvents.ts` defines an append-only, local, typed log per conversation (`execution_events` table). Its event types are:
- `execution.started` and `execution.finished` (outcome, evidence status, duration);
- `handoff.approved`;
- `lease.acquired`, `lease.released` and `lease.taken-over`;
- `recovery.interrupted`;
- `project.refreshed`.

It holds small facts only, never prompt or reply text. It is written today and read by nothing automatic. A future orchestrator reads it to know who did what, and when.

**Still proposed:** an `ExecutionSnapshot` service that combines the live state, the event log and the checkpoint into one read-only view per conversation.

## 4. Execution lifecycle and evidence

- **Turns:** a single state machine (`turnLifecycle.ts`). Stop is either confirmed or honestly reported as not confirmed. Partial output is kept and marked.
- **Evidence:**
  - command exit codes, file changes and diffs, exactly as runtimes report them;
  - Git state checked at handoff time.

  Agent claims are labelled as claims.
- **Outcome evidence (implemented in v0.10.3):** each finished Codex, Claude Code or Cursor turn gets one of four statuses (`src/shared/telemetry.ts`):

  | Status | Meaning |
  | --- | --- |
  | `verified` | A test, type check, build or lint command reported exit 0 after the last file change |
  | `failed-check` | Such a check reported a non-zero exit code after the last change |
  | `unverified` | No check ran after the change, the exit code was missing, or the turn stopped or failed |
  | `not-applicable` | No files changed and no checks ran |

  A check is recognised from the command text only, with a fixed list of patterns; unknown commands never count. Text like "tests pass" in a reply is never evidence. The project profile lists the declared commands (for example `Script "test"`) with their source. **Still proposed:** a user-confirmed verification command per project, which would replace pattern recognition for that project.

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
- **Crash recovery (implemented in v0.10.3):** a work-mode turn records a lease in the database once its conversation is saved. If Milo ends without an orderly quit (a crash or forced close), the next start finds the lease. It then adds "Interrupted: Milo closed unexpectedly while … was working" to that conversation, logs `recovery.interrupted`, and frees the folder. Nothing is replayed. An orderly quit saves running turns as interrupted (as before) and leaves no lease behind. Desktop-tested with a forced process-tree kill.
- **Proposed:** recovery decisions (wait, retry, switch, ask) through Jev's `recovery` template, under a retry budget.

## 10. Runtime limitations

- **Cursor:** no Work mode (its edits are not confined to the workspace); no structured questions.
- **OpenCode:** the client has no question endpoint in 2.0.32.
- **Claude Code:** its question path is implemented per its documentation, but the live check must be run by you outside this session. The TodoWrite shape is not in the current docs.
- **Antigravity:** blocked.
- **Codex:** `requestUserInput` is marked experimental, and whether Codex uses it in default (non-plan) mode depends on the model (see the v0.10.2 report's live results). Generated images are saved outside the workspace, so Milo names them but does not open them.

## 11. Infrastructure added in v0.10.3

| Piece | Where | What it gives Auto Mode | Limits |
| --- | --- | --- | --- |
| Execution telemetry | `telemetryService.ts`, `executions` table | Per-turn outcome, evidence, duration, first-event time, approvals asked/approved/declined, questions, files changed, commands, tokens as reported | Codex, Claude Code and Cursor only (OpenCode and Antigravity turns are not recorded yet). Local only, on by default, retention 7/30/90/365 days, export and delete in Settings → AI & Agents → Performance. Deleting a conversation deletes its records |
| Handoff metrics | `handoff_metrics` table | Strategy, estimate vs budget and its source, omissions, edits, time from approval to delivery, first-turn outcome | Delivery is counted only when the destination accepted the turn |
| Historical evidence | `TelemetryService.evidence(query)` | Counts and medians with sample size and caveats, filtered by workspace, runtime, model and period | Deliberately no score, ranking or rule. Fewer than 10 matching turns is flagged as too few |
| Workspace ownership | `executionLeases.ts` | At most one work-mode writer per folder, across Codex, Claude Code, Cursor and OpenCode; the holder may continue; a finished turn frees the folder | Leases refuse and report; they never stop, start or queue anything |
| Project intelligence | `projectIntelService.ts`, `project_profiles` table | Facts about the open folder with provenance (source file, SHA-256, declared vs detected): languages, package manager, frameworks, declared scripts, test folders, CI, config, instruction files present | Built only on Refresh. Uses Git's own file list (respects `.gitignore`) or a bounded walk. Never reads credentials, `.env`, dependencies or build output. Instruction files are noted, never copied. Freshness re-hashes the sources |
| Profile in handoffs | layer D | Maximum: the full profile. Smart: key facts. Incremental: only if it changed since that session received it. Custom: with layer D. Marked as repository data, not instructions, and flagged when out of date | Never built during a handoff |
| Jev interface | `jevProjectState(profile)` | Facts only, marked `untrusted-repository-data` | Not sent anywhere yet; a future Jev request would include it only when you choose to |
| Worktree facts | `ProjectIntelService.worktrees()` | Git version, whether the folder is a linked worktree, the worktree list, uncommitted changes, plain notes | Read-only: Milo creates, merges and deletes no worktree |

## 12. Added in v0.10.4 (manually controlled; not orchestration)

| Piece | Where | What it gives Auto Mode | Limits |
| --- | --- | --- | --- |
| Side Chat | `sideChatService.ts`, `SideChatPanel.tsx` | A second, independent agent conversation linked to a main one: its own native session, model and history, with the main conversation's context from the context engine (Follow, Snapshot, Custom, Independent). This is the mechanism a future "reviewer" or "planner" role would use | Started by you; never by Milo. Runs only in each runtime's read-only mode (Codex read-only sandbox, Claude Code read-only tools and plan mode, Cursor declined permissions). Codex, Claude Code and Cursor only: OpenCode keeps one active session per folder here. Nothing it says reaches the main conversation unless you send it |
| Workspace Hub | `hubService.ts`, `WorkspaceHub.tsx` | One read-only view of agents (main and side), what is waiting for the user, Git state, open tools and the last reported check, with "files changed since" stated | Read-only; refreshes only while open (Git at most every 20 s) |
| Typography | `shared/typography.ts`, `fonts.ts` | — | Installed fonts only; nothing downloaded |

## 13. Added in v0.10.5 (plugins; manually controlled; not orchestration)

| Piece | Where | What it gives Auto Mode | Limits |
| --- | --- | --- | --- |
| Plugin registry and MCP client | `pluginService.ts`, `shared/plugins.ts` | Tools installed once and handed to Codex, Claude Code and Cursor per conversation through their own interfaces; discovered tools, health, authentication readiness and call statistics | New plugins reach no agent until you allow them; each tool that changes something asks you; OpenCode and Antigravity not connected |
| Capability registry | `plugins.capabilities` | Per plugin: capabilities, allowed runtimes, tools with read-only/destructive flags, auth readiness, health, scope, Side Chat tools, calls (total, failed, median ms). No values or tokens | Facts only |
| Capability-aware eligibility | `eligibleCandidates(task, facts, plugins)` with `needsCapabilities` | A runtime is eligible for a task that needs, for example, documentation lookup only where a ready, signed-in plugin with that capability is allowed for it; every missing capability is named | Deterministic; starts nothing |
| Side Chat as a read-only helper with tools | `sideChatTools` | A side agent can use documentation or search tools you confirmed read-only | Never a plugin that can change files, run commands, change repositories or databases, send messages, drive a browser or deploy |
| Typography and font library | `fontLibrary.ts` | — | — |

Jev may later recommend plugins from these facts. Milo alone decides which tools an agent receives and every permission. Jev has no path to install a plugin, grant a permission or read a credential. See `PLUGIN_AND_MCP_ARCHITECTURE.md`.

## 14. Added in v0.10.6 (general tasks and conversation projects; not orchestration)

| Piece | Where | What it gives Auto Mode | Limits |
| --- | --- | --- | --- |
| Task kinds | `TaskKind`, `TASK_KINDS`, `requirementsFor` in `shared/autoMode.ts` | General question, study, research, document, finance, coding help, project work, tool use, each with whether it needs Work mode, a project, and plugin capabilities it may benefit from | Descriptions only; nothing is classified, picked or installed |
| Project-aware eligibility | `TaskRequirements.project` | Project work without a project, or with a missing folder, names the reason. OpenCode needs a project folder | Deterministic; starts nothing |
| Conversation projects | `main/conversationProjects.ts` | Each conversation’s own folder (or none), isolated folders for no project, changes refused while an agent works, native sessions never moved | The tools (files, editor, terminals, OpenCode) still show one folder at a time |
| Project-scoped Hub | `hubService.ts` `scope`, `hub.diff` | Git facts for the conversation’s own repository: subfolder, nested repositories, conflicts, merge/rebase in progress, detached HEAD | Read-only except the confirmed branch switch |
| Universal Side Chat | `SideChatService` with `documents` | Main-conversation documents (text and read-only copies of PDFs and images) in the side context; general suggestions without a project | Advisory; changes nothing |
| Plugin sources | `pluginRegistry.ts`, `suggestPlugins` | Live registry listings (community) and grounded hints | Never installed or enabled automatically; Jev has no path to either |

## 15. Decisions for the next discussion (alternatives only; nothing chosen)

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

**Not decided:** routing rules, confidence thresholds and any automatic action. `AUTO_MODE_NEXT_DECISIONS.md` lists the decisions v0.10.3's infrastructure makes possible, with the evidence each one would use.
