# Milo 0.10.0: Jev, context handoffs, model picker, Auto Mode foundation

Status words:

| Word | Meaning |
| --- | --- |
| **Implemented** | in the code on `main` |
| **Unit** | unit tests on Milo's real services and database (stand-in runtimes or network) |
| **Desktop** | Electron journey with stand-in CLIs or network |
| **Packaged** | journey against the packaged build (`release/win-unpacked`) |
| **Live** | run against your real runtimes or provider |
| **Experimental** | shipped with an "Experimental" label; nothing acts on it |
| **Proposed** | design only (`docs/architecture/`) |
| **Blocked** | stopped by a provider rule or a failed check |
| **Pending you** | needs your sign-in, key or machine |

## 1–5. Recovery

1. **Starting state:**
   - `main` at `3aca1ff` (0.9.1).
   - 16 modified and 8 untracked files, all from this v0.10.0 session; nothing older and nothing from you.
   - **The tree did not build.** `src/main/index.ts` called `handoffs.prepare(…, options)` and passed the destination a `chatId`, and `src/shared/handoff.ts` declared schema-v2 fields. But `src/main/handoffService.ts` was still the 0.9.1 version.
2. **Recovery:**
   - Saved a recovery point first (ignored by Git, no credentials): `evidence/local/0100/recovery/tracked.patch` (the tracked diff) and `untracked.tar` (the 8 new files).
   - No reset, clean or checkout was used.
3. **Preserved:** all Jev work (service, settings, Playground, journal, migration 7), the Auto Mode preview and registry, context-window learning, and delivery-on-acceptance.
4. **Root cause:** the handoff rewrite was written by a script whose shell heredoc broke on typographic apostrophes, so it never ran; the callers had already been changed.
5. **Repaired:**
   - `src/main/handoffService.ts` (completed, not stubbed);
   - shared types and validation for the new options;
   - updated handoff tests.

   The first commit, `d8e5922`, restored a working build.

## 6–11. Context engine

| Capability | Status |
| --- | --- |
| **Maximum** (default for a new destination session): everything that fits `window × (1 − 35% headroom)`, original wording first. If the conversation does not fit, the newest messages stay original within ~70% of the history budget. Older ones are shortened visibly ("· shortened", reported results kept), ~10% lists earlier requests, and the rest is counted. Repeated log lines are collapsed with a count. Single huge messages are cut with an explicit "[… N more characters not included]". | Implemented · Unit · Desktop · **Live** |
| **Smart:** your words and the latest reply verbatim, other replies shortened to their first paragraph plus reported results, repeated messages sent once. Deterministic, with no extra AI request. Default budget 16k. | Implemented · Unit · **Live** |
| **Incremental:** suggested automatically when the destination has a synchronized session; only what its session has not seen; native session resumed. Without one it falls back to the whole conversation and says so. | Implemented · Unit · Desktop · **Live** |
| **Custom:** layers A–G, individual messages, budget and extra instructions. Leaving out instruction-bearing messages or layer A raises a warning; excluded material is never added (see bug 1). | Implemented · Unit · **Live** |
| **Layers:** A objective and instructions · B conversation (attributed by runtime and model) · C checkpoint (tool activity, possibly incomplete operations) · D project (branch, last commit, changed files; sensitive files named only) · E evidence (reported results, labelled "claims, not re-verified by Milo") · F attachments (listed, kept in Milo) · G native-session sync. | Implemented · Unit |
| **Budget from real windows:** each runtime's reported window is remembered per model (Codex `modelContextWindow`, Claude Code `modelUsage.contextWindow`, OpenCode model `limit.context`). Live, Codex reported **475,000** tokens for `gpt-6.2-sol`. An unknown window uses a labelled, conservative 32k. Billed totals are never treated as occupancy. | Implemented · Unit · **Live** |
| **Critical instructions are never cut:** an over-budget package warns ("Nothing essential was cut…") and suggests another model or Custom. | Unit |
| **Delivery acknowledgement:** a handoff is *queued* on approval and becomes *delivered* only when the runtime accepts the turn (an answer or tool work). A turn refused before doing anything (authentication, crash) keeps the context queued and the sync marker unchanged; the next message carries it once, and never twice. Queued context survives restart. | Implemented · Unit |
| **Active work:** the handoff panel offers **Switch when finished** and **Stop and switch**. Stop uses the runtime's supported cancel, waits for confirmation (or says it was not confirmed), keeps the partial reply, and lists the turn as possibly incomplete. Pending approvals never move between agents. | Implemented · Unit · **Live** (stop) |
| **Project state rechecked at approval:** a changed Git state, unsaved buffers or a new message invalidate the preview ("Review the handoff again"). | Unit (0.9.1, kept) |

**Handoff panel** (inside the picker): source and destination, new or resumed session, strategy choice with "(suggested)", size against budget and window, warnings, Custom layers and message picks, the editable exact text under *Review context*, and what was shortened or left out.

## 12–15. Model picker and connections

| Capability | Status |
| --- | --- |
| **Readiness dot on every model row and runtime tab**, from the account registry and each runtime's own list. *Ready* (connected, model listed) is distinct from *verified* (this model answered in Milo), *pending* (alias not listed, or account not checked yet: "Not checked yet", never "signed out"), *sign-in needed*, *unavailable*, *restricted* and *not installed*. The tooltip lists installed / account / allowed / listed / answered. | Implemented · Unit · Desktop (incl. restart) |
| **Reconnect** for expired sessions; Connect / Install from the runtime row open that runtime's own flow (0.9.1). | Implemented · Desktop |
| **OpenCode providers from the picker:** *Connect a provider* lists providers with their state; Connect starts OpenCode's own `auth login` window (OAuth or API key typed into OpenCode, never into Milo), then *Done, refresh models* shows the real model count. | Implemented · Desktop (reachable); **live sign-in pending you** |
| **Settings return path:** links from the picker (for example "Learn why") open the right Settings section with **Back to conversation**, which reopens the picker with the draft intact (all pickers). | Implemented · Desktop |
| **Persistent authentication:** sign-ins stay in each CLI; after a restart the picker shows the earlier evidence and re-checks quietly; no second sign-in. | Unit · Desktop (restart) · Live (Codex, Cursor in 0.9.x and this run) |

## 16–19. Jev

| Capability | Status |
| --- | --- |
| Providers: **TypeSafe direct** (`https://api.typesafe.ai/v1/systemone`, models `jev-1.14.0`, `jev-1.13.0`, `jev-latest`, `jev-preview`; 64k per request) and **Vercel AI Gateway** (`https://ai-gateway.vercel.sh/typesafe/v1/systemone`, model `typesafe-ai/jev`; 32k per request; reports each request's cost). Same request and answer shapes (checked against both docs on 2026-11-27); Gateway-specific error shapes handled. **Pricing:** $0.042 per million input tokens on both, output free (TypeSafe) / not charged (Gateway listing). | Implemented · Unit |
| The key is sent only to the selected provider; changing provider removes it (a key belongs to one issuer). It is stored with DPAPI for your Windows user, never in the database or logs. | Unit · Desktop |
| Validation before sending; oversized requests refused before sending (never billed); answers validated against the questions (missing, extra, type, probability range and sums, unknown choice). Invalid answers are shown but flagged and **still counted in usage** (fix kept). | Unit |
| Retries only 429/529, at most twice, honouring `retry-after`; auth, billing, invalid and network errors are not retried. Cancellation before sending (including while the key is being decrypted; fix kept), during a request, and a 30 s timeout. | Unit |
| Journal: SHA-256 and size of the state, not the state, unless you tick "Keep the state text"; delete one or all. | Unit · Desktop |
| Playground: nine templates, question editor, request preview, Run/Cancel, probability and score bars, sanitized raw response, compare with previous, copy, history. | Desktop · Packaged |
| **Live:** connection test, each question type, multi-question, all nine templates, stability repeats, restart. | **Live, passed**: TypeSafe direct (the issuer you selected), `jev-1.14.0`; 17 evaluations all valid; 6,408 input tokens ≈ $0.00027; 0.95–1.09 s each; key and verification persisted across a restart. Findings in `docs/architecture/AUTO_MODE_OPEN_DECISIONS.md` (“Live Jev findings”). |

## 20–21. Live handoffs and runtimes

`tests/live/handoffStrategiesLive.test.ts` used real Codex 0.172.0 (`gpt-6.2-sol`, low effort) and Cursor 2026.11.22 (`default[]`, Ask mode) in a disposable Git project, with 7 prompts. **Passed:**

| Scenario | Result |
| --- | --- |
| 1 Maximum Codex → Cursor | From the context alone, Cursor gave the objective, the later correction ("store names lower-case"), both files, and "All 6 tests passed". 1,011 tokens of a 32k budget (Cursor reports no window), nothing shortened. |
| 4 Custom | The excluded "code word" message was not sent; Codex answered "no". |
| 5 Interrupted | Codex Stop confirmed; the partial reply was saved with "Stopped by you"; the next package listed it as possibly incomplete, and Cursor said so. |
| 6 Smaller budget | Smart with 40 padded log messages: 6.3k of 16k; the start-of-task rule "never go negative" survived and was quoted by Cursor. |
| 3 Incremental | Back to Codex: suggested strategy Incremental, same native thread, only the 42 new messages; README untouched. |

The **Codex → Cursor → Claude Code → Codex** and **→ Claude Code** legs are **pending you**: by standing rule, Claude Code turns are never run from inside this Claude Code session. The deterministic suite covers all 20 directed pairs (unit matrix).

**Model matrix** (`docs/MODEL_AVAILABILITY_MATRIX.md`, regenerated without inference):
- Codex: 10 reported.
- Claude Code: 5 documented aliases.
- Cursor: 49 reported.
- OpenCode: 35 configured.
- Antigravity: blocked.
- Live-verified (exact IDs):
  - Codex `gpt-6.2-sol`
  - Cursor `default[]`
  - Claude Code `haiku` (0.8.1, owner-run)
  - the OpenCode free NVIDIA model (`pnpm test:opencode`: 2/2 passed today)

## Bugs found and fixed in this release

1. **Custom context leaked an excluded message** as the "latest request" in layer A (found live). Layer A now comes only from the picked messages. Unit and live.
2. **Cursor dropped its own service connection** ("RetriableError … ECONNRESET") twice in a row before answering. Milo now retries once, only in read-only Ask mode before any tool ran, and shows a second failure. Unit and live.
3. **"Not checked yet" was shown as "Sign-in needed"** before a runtime's status was asked (found by the new journey).
4. **Readiness dots were stretched** by a flex rule, and the runtime tabs showed two marks.
5. **The Codex / Claude Code / Cursor picker did not reopen** after Settings.
6. **Maximum under-used its budget** (a 30-token per-message estimate). It now keeps 1,223 instead of 984 original messages out of 2,001.
7. **Gateway default model** corrected to the documented `typesafe-ai/jev`.

## 22–23. Edge cases and database

`tests/unit/edgeCases0100.test.ts`, `handoffStrategies.test.ts`, `readiness.test.ts`, `jev.test.ts`, `autoMode.test.ts`, plus the Electron journeys, cover these. Each item is case → expected → verification.

- **A. Build, migration and upgrade**
  - Populated schema-6 (0.9.1) database → 7, every row and connection metadata kept → unit.
  - Reopen unchanged → unit.
  - A newer database refused by an older app → existing.
- **B. Packing**
  - Fits whole → all verbatim.
  - Over budget → shortened and counted.
  - Smaller window → budget follows it.
  - Unknown window → labelled 32k.
  - Early and updated instructions → both kept; latest marked as winning.
  - Duplicates → sent once.
  - Huge message → explicit cut.
  - Log spam → collapsed.
  - Secrets → redacted in all strategies.
  - Git failure → warning, not fatal.
  - Over-budget instructions → warning, nothing cut.

  All unit.
- **C. Synchronization**
  - Previous session available → incremental.
  - None → falls back to the whole conversation.
  - Several intervening agents → each gets only the unseen part.
  - Refused delivery → stays queued, marker unchanged.
  - Duplicate → never injected twice.
  - Restart → queue persisted.

  All unit; live Incremental.
- **D. Active work**
  - Running turn → blocked with choices.
  - Blocked preview cannot be approved.
  - Stop confirmed → partial kept and listed.

  Unit and live.
- **E. Picker**
  - Readiness states.
  - Restart.
  - Return navigation with draft.
  - Provider setup reachable.
  - Duplicate clicks (0.8.2 journey).
  - 200% zoom (picker journey).

  All Desktop.
- **G. Jev**
  - Missing key, invalid key (401, Gateway shape), invalid model (422), malformed request (400), non-JSON response, missing answer, invalid probability, unexpected choice, rate limit, overload, billing (402), timeout path.
  - Cancellation before send, during key read and during the request; key replaced mid-request; restart; redaction; journal privacy.

  All unit.
- **H. Auto Mode preview**
  - Its source and Jev's are checked to call no execution operation.
  - The Jev service imports no other service.
  - Eligibility with none, one and several candidates.
  - Invalid Jev answers are not shown as recommendations.

  Unit · Desktop.

## 24. Security

- **Commits:** the staged diff of every commit was scanned for key, token and email patterns. Only the fake test values already used in 0.9.1 tests were found.
- **Jev:**
  - the key stays in DPAPI and goes only to the selected provider;
  - the state is redacted before sending;
  - nothing is persisted beyond a hash unless you choose.
- **OpenCode provider keys** go into OpenCode's own window.
- **Runtimes:** no runtime flags, sandboxes or approvals changed. Cursor stays Chat-only and Antigravity stays gated.

## 25. Performance (measured)

- **Context preparation**, 2,001 messages: **62–83 ms** for Maximum (105k-token package) and Smart (14k). Source: `evidence/local/0100/handoff-performance.json`.
- **Codex live turns:** about 20–60 s each.
- **Picker:** the readiness work adds no request (it reuses the account snapshot and catalog already loaded).
- **Startup and connection restore** are unchanged. No runtime starts at launch; only previously signed-in ones are re-checked after about 2 s.

## 26–28. Final test results

| Suite | Result |
| --- | --- |
| Type check | clean |
| Unit (`pnpm test`) | **226 passed, 0 failed** |
| Electron (`playwright test`) | **49 passed, 1 skipped** (8.4 min, final code) |
| Packaged (`playwright.packaged.config.ts`) | **29 passed, 4 skipped** (opt-in live Antigravity and Codex checks) |
| Live | handoff strategies (Codex, Cursor) **passed**; OpenCode **2/2**; Jev **17/17 valid** (TypeSafe direct) |

Skipped desktop test: `polish-audit.spec.ts` runs only with `MILO_POLISH_AUDIT=1` (a screenshot audit). It **passed** when run on purpose. One flaky case: `lifecycle.spec.ts` once received "Helloo" for a typed title (a doubled keystroke); it passed on two reruns and is unrelated to this release.

## 29. Screenshots

`evidence/local/0100/` (kept locally, not committed):
- `jev-desktop/playground.png`
- `jev-desktop/auto-mode-preview.png`
- `picker-readiness/before-answer.png`
- `picker-readiness/after-answer.png`
- `packaged-jev.png`

## 30–32. Remaining issues, provider limits, your actions

- **Pending you:**
  1. Configure your Jev key (Settings → AI & Agents → Jev), so the live Jev batch can run.
  2. Run the Claude Code handoff legs (Claude Code is never driven from this session).
  3. Install over 0.9.1.
  4. Optionally connect an OpenCode provider from the picker.
- **Provider limits:**
  - Cursor is Chat only (its Agent edits are not confined to the workspace).
  - Antigravity coding is blocked (personal sign-in is not allowed for third-party apps, and its restrictions are unverified).
  - Cursor reports no context window (a conservative budget is used).
  - The Jev Gateway allows 32k per request.
- **Not built (by design):** autonomous routing, delegation, rankings, thresholds. See `docs/architecture/AUTO_MODE_DESIGN.md` and `AUTO_MODE_OPEN_DECISIONS.md`.
- **Known gaps:**
  - There is no explicit "delivery uncertain" state yet, for a runtime that crashes after accepting input but before any output. Today such a turn keeps the context queued (safe, may resend once). Proposed in the design doc.
  - OpenCode's Stop-and-switch uses OpenCode's own stop without a confirmation timer.

## 33–35. Commits, push, installer

| Commit | Change |
| --- | --- |
| `d8e5922` | Add Jev evaluations and strategy-based context handoffs |
| `b927179` | Show connection readiness per model and connect OpenCode providers from the picker |
| `a133618` | Document the Auto Mode architecture and its open decisions |
| `a0aa75c` | Cover upgrade, Jev failures and non-executing preview with edge-case tests |
| `6267bbf` | Keep excluded messages out of Custom handoffs and return to the picker from Settings |
| `c14546e` | Pack more original messages into Maximum context |
| `d9e5425` | Retry Cursor once when it loses its own service connection |
| `a2922b0` | Refresh the model availability matrix with the 0.10.0 live runs |

- **Push:** each commit was pushed to `origin/main` with ordinary fast-forward pushes and verified by comparing `HEAD` with `origin/main`.
- **Installer:** `release\Milo-Setup-0.10.0-x64.exe`, 153,731,318 bytes, SHA-256 `957c33d6909a0000660196b814212b31c7c7a60476f19cb7941084e7477aa182`. It is not code-signed, as in earlier releases.
