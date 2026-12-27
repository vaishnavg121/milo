# Auto Mode design (v0.10.0)

Status of this document: **design input for the next milestone.** Every section says which parts exist today. Labels used throughout:

| Label | Meaning |
| --- | --- |
| **Implemented** | In the code on `main`. |
| **Tested** | Covered by unit or Electron tests (stand-in CLIs and network). |
| **Live-verified** | Exercised against a real runtime or provider (see the v0.10.0 report). |
| **Experimental** | Shipped behind an "Experimental" label; nothing acts on it. |
| **Proposed** | Not built. A design to discuss. |
| **Restricted** | A provider or safety rule blocks it. |

Nothing in Milo routes, delegates or executes automatically today. Auto Mode is **proposed**.

## 1. Milo today

```mermaid
flowchart LR
  subgraph Renderer["Renderer (React)"]
    Picker["Model picker\n(runtime tabs, readiness dots,\nprovider setup, handoff panel)"]
    Composer["Composer / conversation"]
    JevUI["Settings → Jev\n(Playground, Auto Mode preview)"]
  end
  Preload["Preload allowlist\n(typed IPC, zod schemas)"]
  subgraph Main["Main process"]
    Accounts["AccountHub\n(authoritative connection registry)"]
    CLI["CliRuntimeService\nCodex · Claude Code · Cursor"]
    OC["AgentService\nOpenCode"]
    AG["AntigravityService\n(gated)"]
    Handoff["HandoffService\n(context engine)"]
    Jev["JevService\n(decision evaluator)"]
    Repo[("SQLite\nconversations, runtime_sessions,\njev_journal")]
    Secrets["DPAPI secrets"]
  end
  Picker & Composer & JevUI --> Preload --> Main
  CLI --> Accounts
  Handoff --> Repo
  CLI & OC --> Repo
  Jev --> Repo
  Jev --> Secrets
  CLI --> Secrets
```

* One **canonical Milo conversation**; each runtime keeps its **own native session** for it (`runtime_sessions`, keyed by conversation and runtime). **Implemented, tested.**
* Runtimes: OpenCode (server SDK), Codex (`codex app-server`), Claude Code (`claude -p` stream-json with Milo's approval MCP tool), Cursor (official ACP, **Chat only** because its Agent-mode edits are not confined to the workspace), Antigravity (**restricted** until its tool restrictions are verified). Each CLI runs only on versions whose restriction checks passed; Milo tries new versions itself (`AgentVersions`).
* Jev is a **decision evaluator** (TypeSafe's Jev, via TypeSafe directly or Vercel AI Gateway). It scores supplied state against structured questions (yes/no "noul", choice, score) and returns probabilities. It writes no code, plans or summaries, and is not in the coding model list. **Implemented, tested; live verification in the v0.10.0 report.**

## 2. Manual Mode (today)

The user picks the runtime, model and effort in the picker; switching agents in a conversation goes through a **reviewed handoff** (§10–14); every edit or command needs the user's approval through the runtime's supported interface. Manual Mode does not need Jev and must keep working when Jev is disconnected, misconfigured or unavailable. **Implemented, tested.**

## 3. Proposed Auto Mode

Auto Mode would let Milo *propose* (and later, with explicit standing permission, *carry out*) the choices the user makes by hand today: which agent and model, whether to plan first, when to hand off, which context to send, when to ask for review, and what to do after a failure. **Proposed.**

Principles:

1. **Milo decides what is allowed; Jev only ranks what is allowed.** Hard constraints (installed, connected, gated, Chat-only, privacy, approvals) are deterministic and checked by Milo before Jev sees anything.
2. **Every automatic step is observable and reversible**: a decision record (inputs, eligible set, Jev probabilities, chosen action, who approved).
3. **Abstain by default** when evidence is weak (§21).
4. **No new trust**: Auto Mode gets no permission the user has not given in Manual Mode.

## 4. Jev's role

| Jev may | Jev may not |
| --- | --- |
| Return probabilities for questions Milo asks about state Milo supplies | Write code, plans, summaries or context packages |
| Rank **eligible** candidates | Make an ineligible candidate eligible |
| Say whether a context package looks sufficient | Read files, credentials or the network |
| Suggest a strategy, a reviewer, a recovery path | Start agents, approve actions, switch accounts |

Its answers are probabilities, not correctness. Milo validates every answer against the question schema and refuses invalid ones (`normalizeAnswers`, **implemented, tested**).

## 5. Generative coding agents

Codex, Claude Code, Cursor and OpenCode models do the generative work: planning documents, code, reviews, summaries. Auto Mode would choose *who* does a step; the step itself is always a generative agent's turn, under the same approvals as Manual Mode.

## 6. Runtime capability registry

`src/shared/autoMode.ts` → `RUNTIME_CAPABILITIES`: Chat, Work, images, native sessions, approval path, notes. **Implemented, tested.** Built from Milo's own integration, not from marketing claims (for example Cursor `work: false`).

Proposed additions: per-model context window (already learned per model from runtime reports, `cliRuntime.window/<runtime>/<model>`), tool-use reliability, typical latency and cost per turn from Milo's own history.

## 7. Model eligibility

`eligibleCandidates(task, facts)` is deterministic and lists every exclusion reason (not installed, not connected, gated, Chat-only for Work, no images, window too small, excluded by the user). **Implemented, tested** (`tests/unit/autoMode.test.ts`). Jev never overrides it.

## 8. Persistent connections

Sign-ins stay in each CLI; Milo stores only non-secret "last signed in" metadata and re-asks each CLI's own status interface after restart (single flight per runtime). The picker shows "Not checked yet" (never "signed out") until that answer arrives. API keys Milo manages stay in DPAPI and go only to their own child process. **Implemented, tested; live-verified for Codex and Cursor in 0.9.x.**

## 9. Task checkpoints

`ContextCheckpoint` schema v2 (`src/shared/handoff.ts`): objective and latest request, the user's instructions verbatim, Git state checked at preparation time, tool activity, possibly incomplete operations, reported results (labelled as claims), attachments listed, strategy and layers, compression accounting, redaction count. Built from recorded facts, never from an AI summary. **Implemented, tested.**

## 10–13. Context strategies

| Strategy | What is sent | Status |
| --- | --- | --- |
| **Maximum** (default for a new destination session) | Everything that fits `window × (1 − headroom)` (headroom 35%, configurable). Original wording first; if the whole conversation does not fit, the newest messages stay original within ~70% of the history budget, older ones are shortened visibly (marked "shortened", results kept), ~10% lists earlier requests, and the rest is counted. Repeated log lines are collapsed with a count. | Implemented, tested |
| **Smart** | Compact (≤16k by default): the user's words verbatim, the latest reply verbatim, other replies shortened to their first paragraph and reported results, repeated messages sent once. Deterministic: no AI request. | Implemented, tested |
| **Incremental** (suggested when returning to a synchronized session) | Only what the destination's own session has not seen since its sync marker; the native session is resumed. Without an earlier session it falls back to the whole conversation and says so. | Implemented, tested |
| **Custom** | The user picks layers A–G, individual messages, the budget and extra instructions. Leaving out messages that contain instructions, or layer A, raises a warning; excluded material is never added. | Implemented, tested |

Layers: **A** objective and instructions, **B** conversation, **C** checkpoint (tool activity, incomplete operations), **D** project (Git), **E** evidence (reported results, labelled unverified), **F** attachments (listed, kept in Milo), **G** native-session sync.

The budget comes from the destination model's context window as its runtime reported it (Codex `modelContextWindow`, Claude Code `modelUsage.contextWindow`, OpenCode model `limit.context`). Unknown windows use a conservative 32k and are labelled. Critical instructions are never cut to fit; an over-budget package warns instead.

## 14. Native session synchronization

```mermaid
sequenceDiagram
  actor U as User
  participant P as Handoff panel
  participant H as HandoffService
  participant R as Runtime (e.g. Codex)
  participant DB as SQLite
  U->>P: choose Codex in the picker
  P->>H: prepare(chat, Codex, strategy)
  H->>DB: messages, runtime_sessions.syncedAt, Git
  H-->>P: preview (text, budget, omissions, suggested strategy)
  U->>P: Continue (optionally edited)
  P->>H: approve(id, text)
  H->>H: re-check fingerprint (Git, unsaved buffers, last message)
  H->>DB: queue context (pending), record handoff (pending)
  U->>R: next message
  R-->>R: context + message in its own native session
  alt runtime accepted the turn (answer or tool work)
    R->>DB: delivered, syncedAt = now
  else refused before doing anything (auth, crash)
    R->>DB: context stays queued, syncedAt unchanged
  end
```

**Implemented, tested** (`tests/unit/handoffStrategies.test.ts`: refused turn keeps the context queued and the marker unchanged; the next message carries it once; no duplicate afterwards; queued context survives restart).

States today: prepared → approved (queued) → delivered (accepted). Proposed: an explicit "delivery uncertain" state when a runtime crashes after submission but before any output, surfaced in the conversation with a "re-send context" action.

## 15. Proposed automatic context selection

Jev template `context-strategy` (choice: maximum / smart / incremental / more_needed / no_handoff / insufficient) and `context-sufficiency` (six yes/no questions about a prepared package). **Experimental** in the Playground. Proposed rule: Incremental whenever a synchronized session exists (deterministic); otherwise Maximum unless the window is small, where Jev's sufficiency check on a Smart package decides whether Smart is enough.

## 16–18. Planning, decomposition, sequential and parallel work

**Proposed.** Jev's `planning` template answers whether a plan, a clarification or parallel parts are needed; a generative agent writes the plan. Parallel work would need separate Git worktrees per writer (Milo today allows one writer per workspace) and a merge step reviewed by the user.

## 19. Agent delegation

**Proposed.** Delegation = a handoff Milo prepares for a sub-task, with Custom context limited to that sub-task, approved under a standing user permission. Pending approvals never transfer between agents (**implemented**).

## 20. Execution monitoring

Today: the turn lifecycle (`turnLifecycle.ts`) reports working, quiet, stopping, stop confirmed or not confirmed; failures are classified (`ConnectionIssue`). **Implemented, tested.** Proposed: Jev `progress` template after each turn, using only recorded evidence (test output, diff stats), never the agent's own claim alone.

## 21. Review and verification

Proposed: deterministic checks first (tests, type check, build); Jev's `independent-review` template decides only whether a second agent's review is worth its cost. Jev's answer never replaces a failing test.

## 22. Recovery

Today: stopped or failed turns are listed as possibly incomplete in the next handoff, and the user chooses Stop and switch or Switch when finished while an agent works (**implemented**). Proposed: Jev `recovery` template (continue, wait, retry, clarify, other agent, verify, stop) with a retry budget.

## 23. Quota handling

Today: rate-limit and quota errors are classified with reset times where the provider gives them. Proposed: wait vs. hand off, never rotate consumer accounts (**restricted** by provider terms and by Milo's rules).

## 24. Cost and latency

Jev costs $0.042 per million input tokens on both routes (output free); Milo records usage, latency and cost per evaluation (reported cost on the Gateway, estimated from the published price on TypeSafe direct). Proposed budget: a per-task cap on Jev calls and a per-step latency budget.

## 25. Permission boundaries

Unchanged from Manual Mode: Codex sandbox with `untrusted` approvals, Claude Code with no setting sources and Milo's approval tool, Cursor Chat only, Antigravity gated, no dangerous flags. Auto Mode would add one thing only: a user-granted standing permission to *switch agents and send prepared context* within a task, revocable at any time.

## 26. Privacy

Jev receives only the state Milo sends, after secret redaction; requests over the provider's limit are refused before sending. The journal stores a SHA-256 and size of the state, not the state, unless the user ticks "Keep the state text". Handoff text never includes file contents, environment variables or credentials. Context goes to another provider only after the user approves it (and, in Auto Mode, only under the standing permission above).

## 27. Restart recovery

Today: conversations, runtime of each conversation, native sessions, sync markers, queued context and handoff history survive restart (**tested**). Proposed: the orchestration state machine (§29) persists each transition, and an interrupted step resumes from "needs user" rather than re-running.

## 28. Decision observability

Proposed: every Auto Mode decision is a journal entry linking the eligibility result, the Jev evaluation IDs (already journaled), the action and the approval. The Playground history and journal deletion are **implemented**.

## 29. Proposed orchestration state machine

```mermaid
stateDiagram-v2
  [*] --> Intake
  Intake --> Clarify: objective unclear
  Clarify --> Intake: user answers
  Intake --> Plan: plan needed
  Intake --> Select: no plan needed
  Plan --> Select
  Select --> NeedsUser: no eligible candidate / low confidence
  Select --> Handoff: switch needed
  Select --> Execute: current agent suits
  Handoff --> Execute: user (or standing permission) approves
  Execute --> Monitor
  Monitor --> Execute: progress, more work
  Monitor --> Recover: failure / stuck / quota
  Monitor --> Review: work claims completion
  Recover --> Select
  Recover --> NeedsUser
  Review --> Verify
  Verify --> Done: tests and checks pass
  Verify --> Execute: checks fail
  NeedsUser --> Select
  Done --> [*]
```

Each arrow is either deterministic (eligibility, tests) or a Jev evaluation that Milo validates; any invalid or low-margin answer goes to **NeedsUser**.

## 30. Recommended development sequence

1. Decision journal for Auto Mode (records only, no actions) and an "explain this suggestion" view.
2. Suggestions in Manual Mode: "Codex looks better suited for this; switch?" one click, still the user's choice.
3. Automatic Incremental sync when returning to an agent the user picked.
4. Plan-then-execute with one agent, user approval at each boundary.
5. Standing permission for agent switches within one task; delegation of sub-tasks.
6. Parallel work in worktrees, merged by the user.
7. Measure each stage against Manual Mode (see `AUTO_MODE_OPEN_DECISIONS.md`, "Measuring").

## Provider restrictions (current)

* Antigravity: personal Google sign-in is not allowed for third-party apps; coding stays blocked until restrictions are verified.
* Cursor: Agent-mode edits are not confined to the workspace → Chat only.
* Claude Code and Codex: subscription sign-ins stay in each CLI; Milo never reads their credentials.
* Jev on Vercel AI Gateway: 32k-token context per request (TypeSafe direct: 64k per request, 32k per question).
