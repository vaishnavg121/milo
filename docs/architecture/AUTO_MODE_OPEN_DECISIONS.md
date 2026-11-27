# Auto Mode: open decisions

Input for the next planning discussion. Nothing here is decided. Each topic gives the decision, realistic alternatives, trade-offs, limits, an experiment, and a **preliminary** recommendation. Live Jev findings are at the end.

Shorthand: **D** = deterministic rule in Milo, **J** = Jev evaluation (probabilities over Milo-supplied state), **G** = a generative agent's turn.

---

### 1. Runtime-first or model-first selection
* **Alternatives:** (a) pick a runtime, then its model; (b) pick from one flat list of (runtime, model) pairs; (c) runtime by task type, model by complexity.
* **For / against:** (a) matches how sessions, approvals and sign-ins work, but can hide a better model elsewhere; (b) is simplest to rank, but mixes sessions and permission models; (c) is easy to explain, but needs two decisions.
* **Limits:** native sessions are per runtime; switching runtime means a handoff, switching model inside one usually does not.
* **Experiment:** on 30 sanitized tasks, compare Jev's `agent-suitability` ranking over runtimes against rankings over (runtime, model) pairs, both against the user's own choice.
* **Preliminary:** (c), with runtime switches costed as a handoff.

### 2. Select once, or evaluate at several boundaries
* **Alternatives:** once at intake; at intake plus after a plan; at every turn.
* **For / against:** once is cheap and predictable but cannot recover; every turn churns context and cost.
* **Experiment:** count how often a `recovery` or `progress` evaluation would have changed the agent on recorded conversations.
* **Preliminary:** intake, after a plan, and on failure or stall only.

### 3. Choosing planning models · 4. Choosing implementation models
* **Alternatives:** the same agent plans and implements; the strongest reasoning model plans, a faster one implements; the user designates both.
* **For / against:** same agent keeps context native; split saves cost but needs a handoff of the plan (Smart context fits plans well).
* **Experiment:** plan with A, implement with B on 10 tasks vs. A for both; measure rework and test failures.
* **Preliminary:** same agent by default; split only when the window or quota demands it.

### 5. Reasoning-effort selection
* **Alternatives:** fixed per model; by Jev `task-complexity` score; escalate on failure.
* **Limits:** Cursor fixes effort per model; Claude Code and Codex expose levels.
* **Preliminary:** default effort; escalate one level after a failed verification (D), not from a complexity score alone.

### 6. Task complexity evaluation
* **Alternatives:** J score on a written rubric (template `task-complexity`); D heuristics (files touched, diff size); both.
* **Limits:** Jev sees only the objective text up front, not the code.
* **Experiment:** correlate the J score with actual diff size and turns needed.
* **Preliminary:** J at intake, corrected by D after the first turn.

### 7. Task decomposition
* **Alternatives:** none (one agent, many turns); G writes a task list, D tracks it; J decides only whether to decompose (`planning.parallel_parts`).
* **Preliminary:** G decomposes when J says parts are independent with high margin; the user approves the list.

### 8. Agent specialization
* **Alternatives:** static strengths table; learned from Milo history; none.
* **Limits:** marketing claims are not evidence; Milo has few outcomes yet.
* **Preliminary:** none at first; record outcomes (§29) and revisit.

### 9. Maintaining task ownership
* **Alternatives:** one owner agent that delegates; ownership moves with each handoff.
* **Preliminary:** one owner per task; delegated sub-tasks return a result the owner integrates. Keeps the canonical conversation coherent.

### 10. Sequential or parallel work
* **Alternatives:** sequential only; parallel in separate Git worktrees; parallel read-only research with a single writer.
* **Limits:** Milo allows one writer per workspace today; conflicting writes are a data-loss risk.
* **Preliminary:** sequential, plus parallel read-only research; worktree-parallel writing later.

### 11. Context strategy selection · 12. Maximum versus Smart
* **Alternatives:** always Maximum; Incremental when possible (D) else Maximum; J `context-strategy`.
* **Findings so far:** Maximum fits most conversations whole in 128k+ windows; Smart is useful for small windows and very long logs.
* **Experiment:** for 20 handoffs, ask J `context-sufficiency` on both packages and compare the destination's first-turn behaviour (repeated work, questions asked).
* **Preliminary:** D rule (Incremental if synchronized, else Maximum), with J sufficiency as a check only when the window forces Smart.

### 13. Incremental synchronization
* **Decision:** when to resend instead of increment (stale marker, compaction in the destination, long gaps).
* **Limits:** runtimes do not report when they compact their own sessions.
* **Preliminary:** Incremental, plus a full Maximum refresh if the last sync is older than a threshold or the destination reported a context reset.

### 14. Evaluating context completeness · 15. Dynamic retrieval of more context
* **Alternatives:** J `context-sufficiency` before each handoff; let the destination ask for more; give the destination read access to Milo's conversation store.
* **Limits:** Jev sees only the package; it cannot fetch more.
* **Preliminary:** J check on the package; if `evidence_missing` is high, Milo adds layer E and retries once. No direct store access for agents.

### 16. Context-window budgeting
* **Decision:** headroom size, and whether to subtract the destination's current session occupancy.
* **Limits:** only Codex and Claude Code report their window, and only after a turn; occupancy is reported inconsistently, and cumulative billed tokens are not occupancy.
* **Preliminary:** keep 35% headroom; subtract reported occupancy where available; never treat billed totals as occupancy.

### 17. Avoiding unnecessary transfers
* **Preliminary:** D (same runtime, synchronized → no handoff), and J `context-strategy.no_handoff` as a second opinion only.

### 18. Independent review · 19. Completion evaluation · 20. Deterministic tests versus Jev assessments
* **Alternatives:** review always; review by J `independent-review`; tests only.
* **Preliminary:** tests and checks first (D); a failing check always wins over J; J decides only whether a second agent's review is worth it for risky changes.

### 21. Confidence and uncertainty · 22. Abstention
* **Limits:** Jev's probabilities are calibrated to its own training, not to Milo's outcomes; "confidence" fields differ by question type.
* **Alternatives:** fixed thresholds; margin between top two options; calibration from Milo history.
* **Preliminary:** margin-based abstention (for example top-1 minus top-2 < 0.2 → ask the user), no universal threshold until calibrated on Milo data.

### 23. Retry limits · 24. Stop conditions
* **Preliminary:** at most two automatic retries per step, one agent switch per failure, stop on repeated identical failures, on any destructive-looking command, or when cost or time budgets are reached.

### 25. Quota recovery
* **Alternatives:** wait for the reported reset; hand off to another connected agent; ask.
* **Restricted:** no rotation of consumer accounts.
* **Preliminary:** ask, offering "wait until <reset>" or "continue with <eligible agent>".

### 26. Cost optimization
* **Preliminary:** budget per task (tokens and Jev calls); prefer Incremental; Jev evaluations are cheap ($0.042 per million input tokens) relative to coding turns, so the main lever is avoiding unnecessary coding turns and handoffs.

### 27. Permission policies
* **Alternatives:** per action (today); standing per task; standing per project.
* **Preliminary:** standing per task for agent switches and context transfer only; edits and commands keep their per-action approvals.

### 28. Git worktree coordination
* **Preliminary:** one worktree per parallel writer, created and merged only with the user's approval; never stash, reset or discard user changes.

### 29. Restart recovery · 30. Learning from outcomes
* **Preliminary:** persist each orchestration transition; on restart resume at "needs user". Record outcomes (tests passed, rework, user overrides) linked to decisions, and use them for calibration, not for automatic policy changes.

### 31. Measuring Auto Mode against Manual Mode
* **Metrics:** task success (tests pass, user accepts), user interventions, repeated work after handoffs, cost, time, and how often the user overrides a suggestion.
* **Experiment:** the same 20 sanitized tasks in Manual and suggestion-only Auto Mode.
* **Preliminary:** ship suggestions first and measure overrides before any automatic action.

---

## Live Jev findings

Live run on 2026-11-27, TypeSafe direct, `jev-1.14.0`: 17 evaluations, every answer valid, 6,408 input tokens (≈ $0.00027), about 0.95–1.09 s each. Sanitized example states only; nothing acted on the answers. Raw results: `evidence/local/0100/jev-live/jev-live-results.json` (local).

| Template | Answer | What it suggests for these decisions |
| --- | --- | --- |
| Question types (noul, choice, score, multi) | 0.98 yes; `feature` at 1.00; score 1.00 with 0.94 confidence; the same answers when asked together | Several questions over one shared state cost about the same as one (426 vs. 310–365 tokens): batch the questions at each boundary (§2). |
| task-classification (500 after cookie expiry) | `debugging` 0.96 | Clear objectives classify confidently. |
| task-complexity (dark-mode toggle) | score 1.88 / 1.81 / 1.89 over three runs, top level "Moderate" 0.80 / 0.74 / 0.81 | Not deterministic, but stable within ±0.04: fine as a soft signal, not a hard threshold (§6, §21). |
| agent-suitability (read-only security review; Codex Chat+Work vs. Cursor Chat-only) | `cursor` 0.85, `codex` 0.13 | It weighs the stated capabilities. Rankings must stay over Milo's eligible set only (§7). |
| planning ("Make the app faster.") | plan 0.78, clarification 0.87, parallel parts 0.72 | Vague objectives are flagged: a "clarify first" boundary looks worthwhile (§7). |
| context-sufficiency (a deliberately thin package) | enough to continue 0.34, evidence missing 0.76, done vs. remaining 0.45 | Useful as a pre-handoff check that could trigger adding layer E (§14). |
| context-strategy (Codex → Claude Code, window unknown) | `smart` 0.42, `maximum` 0.21, incremental 0.16; **confidence 0.30** | Low margin: exactly the case for abstention, keeping the deterministic rule (Incremental if synchronized, else Maximum) (§11, §22). |
| progress (agent claims success, evidence shows 2 failures) | verified 0.02, more work 0.96 | Agrees with evidence over claims: supports "tests first, Jev second" (§18–20). |
| independent-review (payment retry rewrite, 6 files) | 0.88 | Plausible trigger for a second agent on risky changes (§18). |
| recovery (usage limit, reset in 2 h, Claude Code connected) | `other_agent` 0.59, `continue` 0.25, `wait` 0.14; confidence 0.52 | A suggestion to show the user, not an action (§25). |

Other findings:
* `/v1/models` lists only the aliases (`jev-latest`, `jev-preview`); the versioned `jev-1.14.0` is accepted and echoed back. Milo pins the versioned ID so results stay comparable.
* Provider "confidence" and the top probability differ (for example 0.77 vs. 0.85, 0.30 vs. 0.42); thresholds should use one consistently (§21).
* The key, verification and usage survived a restart of Milo's service.
