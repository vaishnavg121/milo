# Milo v0.10.8 adversarial QA and product hardening

## Executive summary

The audit reproduced and fixed eight failures across cancellation, execution mode, plugin authorization, diagnostic redaction and reviewed handoff persistence. In the most consequential cases, the old build could send a prompt after Stop, continue in stale Work mode, select a project plugin from the wrong folder or expose a synthetic credential in a tool result. All eight fixes passed four repeat runs using synthetic data and disposable projects.

**Auto Mode verdict. Not ready for supervised execution.** The core services are stronger and the decision preview remains non-executing. The audit still lacks live cross-runtime handoff and cancellation proof, durable native recovery and a trusted completion-verification boundary. The current release stays on Stage A as `0.11.0-stage-a.4`.

## Starting state and scope

The repository began clean on authorized private `main` at `97393a7a4668b9c56f8a5090e5edec347d96e0a0`, with package version `0.11.0-stage-a.3`. The Start menu shortcut pointed to the user's installed copy under Local Programs, product version `0.10.5.0`. The prior Stage A installer and current checkout refer to different builds from the installed copy. This audit builds an additional local installer and uses isolated test profiles, leaving the installed app and its application data in place.

Baseline type checking, native dependency verification, renderer/main build, 316 unit tests and four scoped Electron journeys passed. The investigation then used separate controlled scheduling, native status and protocol reads, disposable SQLite/Git fixtures, actual Electron launches and legacy SQLite profiles. For each reproduced issue the same assertion was first run uncorrected, then repeated after remediation. The [defect ledger](docs/testing/ADVERSARIAL_DEFECT_LEDGER.md) contains the individual reproductions and related checks. The [feature and interaction inventory](docs/testing/ADVERSARIAL_FEATURE_COVERAGE.md) identifies verified and uncovered paths.

## Corrections

| Severity | Verified fixes |
| --- | --- |
| P0, five | Prevent native submission after preflight Stop or a conversation mode change. Resolve project plugin grants from the conversation binding, and revalidate grants after async configuration. Redact configured synthetic credential values from plugin diagnostics and structured output. |
| P1, three | Reject cancelled or changed handoff previews, and persist route, pending context and the related timeline atomically. A recorded failure writing the history now leaves the prior route in place. |

The underlying state ownership and remaining technical debt are documented in the [architecture review](docs/architecture/ARCHITECTURE_HARDENING_REVIEW.md). Tool/provider failures simulated by fixtures are kept distinct from backend outages. Plugin diagnostics and results were tested with a synthetic value and local stdio or HTTP services. The audit did not read real account secrets or change subscriptions.

## Continuity, ownership and fallback

The directed fixture matrix ran all 20 pairs with Maximum, Smart, Incremental and Custom context. It recorded 64 valid queued transfers and 16 expected Antigravity destination refusals. The Codex → Claude Code → Codex Electron journey separately checked the text delivered through the wire to its stand-ins and reuse of the original session. In the corrected cancellation and failed-write tests, neither the target route nor the conversation timeline advanced. This matrix does not establish live provider acceptance.

Project, Side Chat, attachment, question and permission tests cover controlled separation and explicit approval. Twelve repeated UI cycles are exercised by the soak journey, with observed memory and restart outcomes recorded separately. The 32 seeded turn sequences exercised 8,192 state transitions, with the seed and event index recorded in any assertion. The v7 profile fixture migrated to v8 and preserved an explicit No Project binding, a reviewed queue and the original message over two opens. No schema revision was added.

## Native evidence and usage

Three short Study prompts ran through OpenCode 2.0.32 and the exact approved `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` model. The harness required configured zero-price input and output metadata. Turn three resumed the same native ID after reopening the disposable database and recalled the corrected fact. Observed completion times were 1,644, 5,105 and 1,424 ms. Cumulative OpenCode counters were 1,838 input, 21 output and 337 reasoning tokens, with reported cost `0`. This exhausted the three-prompt audit cap. The earlier milestone's four prompts are separate.

The installed OpenCode permission, authentication protocol, reconnect and SQLite reopen probe passed with zero model prompts. Native status reported Codex, Claude Code and Cursor signed in. Codex returned eight catalogue entries and OpenCode returned 41 enabled, configured models. The Cursor catalogue count was unavailable. The packaged Antigravity API-key catalogue returned eight model names with zero prompts. Live inference on Codex, Claude Code, Cursor and Antigravity was outside the verified no-cost or execution scope. No external reviewer model was run. The review used the before-fix replays, cross-layer assertions and explicit coverage gaps.

## UI, performance and resource evidence

The Settings route audit, typography tests, narrow layouts and repeated opening and closing of the picker, Workspace Hub and Side Chat exercised actual Electron windows. Curated screenshots in `artifacts/adversarial-qa/screenshots/` show the packaged Side Chat, completed fixture handoff, No Project Hub and Settings typography. They use disposable profiles and synthetic drafts. A process-count check accompanied the repeated UI transitions.

The 12-cycle journey passed in both builds and preserved the unsent draft after restart. Each sampled group of Electron processes contained four processes. The standalone working set moved from 733,408 KB at cycle 3 to 721,648 KB at cycle 12. The corresponding packaged snapshots were 831,644 KB and 863,716 KB. Packaged individual cycles took 272–1,001 ms, including Playwright actions and settling. The samples reflect a short interactive run. Long-duration heap, subprocess retention, native multi-runtime stress and sustained resource ceilings remain unmeasured.

## Release and evidence

The Windows x64 installer is `release/Milo-Setup-0.11.0-stage-a.4-x64.exe` (180,144,558 bytes). SHA-256 `99841440B32DBDA7997B39A53A0AF92D7E705F5073A240B798271523AF6E282F`. It uses the repository's unsigned NSIS configuration. The verified build commit is `cec4d175876bdcab823daa4689f0d46c490bd7fc`, verified on GitHub private `main` after push. All 234 compiled main, preload and renderer files examined in the ASAR match the compiled workspace output byte for byte. The installed app and Start menu shortcut still reference the user's `0.10.5.0` installation. The new installer was built and the corresponding packaged executable was launched in disposable profiles.

Final type checking, the native dependency check and all 326 unit tests passed. Five focused Electron journeys, the packaged handoff, the packaged Antigravity catalogue check and both short UI soaks passed. The broad packaged run recorded 33 passed, 3 failed, 4 opt-in skips and 3 worker teardown timeouts. The failed Antigravity missing-CLI, CLI runtime and Settings journeys all passed serially against the same executable. The broad desktop run recorded 70 passed, 6 failed and 2 opt-in skips. See the serial replay table for those outcomes.

| Desktop failure | Serial replay |
| --- | --- |
| OpenCode picker anchoring, Workspace Hub refresh, model readiness indicator and workspace error dismissal | All four passed in the initial serial replay. The original outcomes remain in `desktop-full.txt`. |
| Composer turn indicator and Codex account management | Both repeated at the transient Connect step. After updating setup to observe the picker and use the existing account's Manage action, both passed as part of a six-journey composer and picker run. The account, Stop, retry, error and continuation assertions stayed in place. |

All nine originally failing Electron test cases passed on serial replay or after test setup correction. No single complete Electron run was all green. The packaged parallel worker teardown timeouts did not recur in its three-test serial replay. The final source commit for reports and test setup follows the verified product commit and changes no packaged application code.

The machine-readable index is `artifacts/adversarial-qa/results.json`. This directory also holds the baseline and correction logs, package identity and hashes, structured runtime evidence, seeded and migration checks, suite runs and screenshots. It and the release binaries are Git-ignored.

## Repeat the checks

```powershell
& node_modules/.bin/tsc.CMD --noEmit
node --import tsx --test --test-concurrency=2 tests/unit/*.test.ts
Get-ChildItem Env:MILO_LIVE_* | Remove-Item
& node_modules/.bin/playwright.CMD test --workers=1
$env:MILO_PACKAGED_EXE = (Resolve-Path 'release/adversarial-qa/win-unpacked/Milo.exe').Path
& node_modules/.bin/playwright.CMD test -c playwright.packaged.config.ts --workers=1
& node_modules/.bin/playwright.CMD test adversarial-soak.spec.ts handoff.spec.ts --workers=1
```

To repeat the native OpenCode protocol and status probes with zero prompts, run the following from the repository. The separately opted-in Study probe requires the same explicit three-prompt and zero-price allowance.

```powershell
$env:MILO_RELIABILITY_INVENTORY = '1'
$env:MILO_RELIABILITY_OUTPUT = 'artifacts/adversarial-qa'
node --import tsx --test --test-concurrency=1 tests/live/runtimeInventory.test.ts tests/live/opencode.test.ts
$env:MILO_RELIABILITY_LIVE = '1'
$env:MILO_LIVE_MODEL = 'nvidia/nvidia/nemotron-3.5-lightning-30b-a3b'
node --import tsx --test --test-concurrency=1 --test-name-pattern='study continuity' tests/live/runtimeReliability.test.ts
```
