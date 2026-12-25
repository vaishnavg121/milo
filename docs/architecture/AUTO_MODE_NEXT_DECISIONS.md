# Auto Mode: next decisions (after v0.10.3)

v0.10.3 added local telemetry, outcome evidence, an execution event log, workspace leases, project intelligence and read-only worktree facts. None of it acts on its own. This page lists the decisions those pieces make possible.

Each decision is listed with:
- the realistic alternatives;
- the evidence Milo already has for it;
- what the choice would cost.

**Nothing here is chosen.** Every item needs your decision before any code acts on it.

## 1. What counts as "done"

| Alternative | Evidence available | Cost |
| --- | --- | --- |
| A. You accept the result (today) | Everything is shown; nothing is decided automatically | You decide every time |
| B. `verified` outcome plus your acceptance | `OutcomeEvidence`, from reported exit codes after the last change | Needs the project to have a recognisable check |
| C. A user-confirmed verification command per project, run by the agent | Declared commands in the project profile (for example `Script "test"`) | One confirmation per project; the agent must run it under normal approvals |

Open questions:
- Should a `failed-check` turn ever be retried automatically?
- What does "done" mean in a project with no tests?

## 2. Routing from history

| Alternative | Evidence available | Cost |
| --- | --- | --- |
| A. No history: you pick, Jev may suggest | — | No learning |
| B. Show `evidence()` counts in the picker, as information only | Turns, completed, verified and median time per runtime and model, with sample size | Small samples mislead; the caveats must stay visible |
| C. A rule over history (for example, prefer the model with more verified turns in this folder) | The same data | Self-reinforcing. Needs a minimum sample, decay and your opt-in |

Facts that limit this today:
- OpenCode and Antigravity turns are not recorded.
- Telemetry can be off.
- Records expire with retention.

## 3. Parallel writers and worktrees

| Alternative | Evidence available | Cost |
| --- | --- | --- |
| A. One writer per folder (enforced since v0.10.3) | Leases | No parallel edits |
| B. Parallel read-only research next to one writer | Chat mode never takes a lease | Modest gains |
| C. A worktree per agent, created by Milo after you confirm, merged only by you | `worktrees()`: Git version, uncommitted changes, existing worktrees | Uncommitted changes are not in a new worktree. Merges need review. Disk use. Cleanup |

Prerequisites for C, none built yet:
- a create confirmation that names the branch and base commit;
- a merge view with conflicts;
- a cleanup policy;
- leases keyed per worktree.

## 4. Crash and interruption handling

| Alternative | Evidence available | Cost |
| --- | --- | --- |
| A. Report the interruption; you continue (today) | Lease recovery, `recovery.interrupted`, partial output | Manual |
| B. Offer one-click "check project state": Git changes plus the declared check, run under approvals | Git state, project profile | One more prompt |
| C. Resume automatically with an Incremental handoff | Native session IDs and the sync marker | Risk of repeating half-done operations. Not recommended without your confirmation per case |

## 5. Project memory scope

| Alternative | Evidence available | Cost |
| --- | --- | --- |
| A. Deterministic facts only (today) | Manifests and the listing, with provenance | No architecture-level understanding |
| B. Add facts you write ("pinned notes"), stored with your name as the source | — | Your effort; clearly labelled as yours, not the repository's |
| C. Agent-proposed facts, accepted by you, stored with the conversation as source | Execution events | Must never turn repository text into Milo policy; you review every one |

Built on 2026-12-25 at the user's request: A and B, and C with one difference. Facts and results that agents report are kept without a question, shown at once with Undo, and passed on as information only. Every lasting rule still needs the user's yes. See `AUTO_MODE.md`, Project notes and memory.

Rule that holds in every alternative: instruction files such as `AGENTS.md` stay data for the agents to read themselves. Their text never becomes Milo's own instructions or approvals.

## 6. Telemetry defaults

| Alternative | Cost |
| --- | --- |
| A. On, local, 30 days (today) | Records exist without a prompt (local only; visible, exportable and deletable) |
| B. Off until you turn it on | No history for routing unless enabled |
| C. Ask once on first work-mode turn | One prompt |

Also open: whether OpenCode turns should be instrumented next. That needs a single end-of-turn point in `agentService.ts`, which does not exist yet.

## 7. Jev and project facts

| Alternative | Cost |
| --- | --- |
| A. Jev never sees project facts (today) | Weaker classification |
| B. Include `jevProjectState(profile)` when you tick "include project facts" for an evaluation | Facts go to the Jev provider you configured; shown before sending |
| C. Always include for Auto Mode evaluations | Sends repository metadata on every evaluation; needs a standing consent |

## 8. Thresholds still undefined

None of these has a value yet:
- the minimum sample size before history may be shown in the picker;
- the Jev confidence and margin needed before a suggestion is shown, and before one could be acted on;
- the retry budget per task (turns, tokens, Jev calls);
- when Smart is acceptable instead of Maximum (window pressure only, or also cost).

## What exists to measure these decisions

| Need | Source |
| --- | --- |
| Outcomes, evidence, durations and approvals per turn | `executions` (Settings → AI & Agents → Performance) |
| Handoff strategy use and delivery | `handoff_metrics` |
| Who acted, when | `execution_events` |
| What the project declares | `project_profiles` (Settings → Workspace → Project intelligence) |
| Whether worktrees are viable here | `worktrees()` |
| Jev's own behaviour | `jev_journal` |
