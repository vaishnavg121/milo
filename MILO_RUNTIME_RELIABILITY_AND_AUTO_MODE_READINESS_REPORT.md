# Milo runtime reliability and Auto Mode readiness

**December 12, 2026 · Runtime reliability milestone on `0.11.0-stage-a.3`**

**Verdict. Not ready for supervised Auto Mode execution.** The exact approved OpenCode route passed four live requests across separate Study and Work fixtures. The local handoff controller covered 80 directed pair and strategy combinations, and a Codex → Claude Code → Codex journey checked transport through stub CLIs. A representative live cross-runtime handoff, live cancellation and recovery across runtimes, and independent verification after a hard crash remain release gates for Auto Mode. Keep Stage A decision replay and manually authorized execution within their existing capability gates.

## Starting state and package

The workspace began clean on `main`, tracking the official private `vaishnavg121/milo` repository at `ee224395e2e3d8578cd0a6c6a46c0c014bb90dba`. The source version was `0.11.0-stage-a.1`. Existing Stage A code was retained. The installed Start menu shortcut resolved to Milo in the current user's Local Programs directory at product version `0.10.5.0`. No Milo shortcut was found in the user's Desktop shell folder. The audit used separate disposable data for live probes and Electron, and left the installed app, its shortcut and its data in place.

The Windows x64 NSIS installer is `release/Milo-Setup-0.11.0-stage-a.3-x64.exe` (180,141,946 bytes). Its SHA-256 is `D965C432F72F96DF01E652C7ECEDD7AC307B472E8D8FB4080ED00CA70E605686`. The root release file and build output have matching hashes. The packager uses the repository's unsigned Windows configuration. Electron verification targets its corresponding `release/runtime-reliability-stage-a.3/win-unpacked/Milo.exe`, with `app.isPackaged` and version checks. The installer was built separately from the installed copy.

## Live runtime evidence

| Check | Evidence |
| --- | --- |
| OpenCode 2.0.32, Study | Three successive prompts on `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`. Milo observed responses in 1,663 ms, 1,975 ms and 1,331 ms. All three attributed to the exact configured model. Turns two and three recalled the original synthetic code and the corrected count of six. |
| Native continuity | Before the third prompt the harness disconnected, closed SQLite, recreated the workspace and agent services, reopened SQLite and resumed the same native session ID. |
| OpenCode 2.0.32, Work | One prompt on the same model in an empty disposable Git repository. The provider requested an edit. The harness used Milo's native permission reply to authorize one exact `calculator.py` write and would reject other requests. Git showed only the expected file and four independent Python assertions passed. The runtime completed in 4,701 ms. |
| Local protocol recovery | An additional no-inference probe ran the installed OpenCode server, rejected and allowed local protocol edit requests, confirmed external-directory denial, killed its own managed child and verified reconnect to the same native ID. It repeated resume after reopening SQLite. Permission requests in this probe were injected through the SDK. |
| Cost and performance | Four explicit model prompts across the production adapter probes. No fallback or retry. The pricing gate required the exact configured NVIDIA route and zero input/output prices. Saved OpenCode session metadata reported cost `0` for both fixtures. Cumulative counters were Study 1,185 input, 14 output and 176 reasoning tokens, and Work 3,371 input, 63 output, 144 reasoning and 2,112 cache-read tokens. Reported elapsed times are local observations at polling boundaries. Backend round trips and streaming cadence were not measured. [NVIDIA model endpoint](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b/build) |

The no-inference native inventory confirmed sign-in for Codex, Claude Code and Cursor. Native catalogue queries returned 8 Codex and 57 Cursor entries. OpenCode reported 41 configured, enabled entries in the disposable workspace. The packaged Antigravity probe used the approved Gemini API-key route, authenticated and offered eight models, including the Gemini 3.8 Flash display name, with the composer draft preserved. The Antigravity Work gate stayed closed. Live inference on Codex, Claude Code and Cursor lacked clearance for a known no-cost test route. No interactive sign-in flow was started. See [runtime-specific limitations](docs/testing/KNOWN_RUNTIME_LIMITATIONS.md).

## Defects reproduced and corrected

| Defect | Root cause and protection |
| --- | --- |
| A Work chat set to No Project could disclose Git metadata from the active tools folder | The renderer-supplied workspace ID was accepted by handoff capture. Main now resolves the authoritative conversation binding and the canonical workspace root. The same capture check covers Side Chat. The regression supplied an unrelated repo with a sensitive filename and expected zero Git payload. |
| Reviewed context could outlive a project rebind or a native session replacement | Preview state lacked important scope and runtime evidence. Approval now rechecks scope and availability. Rebinding clears pending context, old sync markers and affected Side Chat snapshots. A runtime row's native-identity, authorization-route or directory change resets its sync cursor. |
| A reviewed project profile could count as already seen before runtime delivery | Approval used to record it. Milo now advances the marker on eligible delivery and carries a profile receipt candidate only when the reviewed text is unchanged. The fixture checks the unseen state before delivery and the unchanged omission after delivery. |
| OpenCode could accept two concurrent submissions or submit after the user stopped delayed preparation | Submission ownership was acquired after async native preflight. Milo now claims preparation before awaiting preflight, rejects a competing prompt, and handles Stop locally before submitting a still-preparing prompt. The regression controlled the preflight with a barrier. |
| CLI Work released its lease and marked context accepted on an unconfirmed Stop | The generic terminal path treated Stop like completion. It now preserves the reviewed queue on stopped turns and keeps the Work lease when native termination is uncertain. The Claude Code fixture proves a competing writer is denied and release waits for the original process exit. The Codex fixture rejects a stale turn ID and releases on the matching terminal event. |
| An async CLI setup could dispatch a prompt after Stop | CLI startup showed a running turn while native setup could still be in flight. A per-turn dispatch guard tracks the boundary before sending. Stop before that boundary settles immediately, and stale setup cannot launch a turn later. The regression blocks approval registration and found Claude Code started after Stop on the old implementation. |

## Coverage and limits

| Area | Verification and remaining evidence |
| --- | --- |
| Same-runtime model and effort controls | Existing model and picker fixtures exercise supported selections and unavailable models. No live model change. |
| Pair and strategy coverage | All 20 directed pairs × Maximum, Smart, Incremental and Custom. 64 reviewed queues and 16 Antigravity destination refusals. See [the switching matrix](docs/testing/RUNTIME_SWITCHING_MATRIX.md). |
| Context, correction and compression | Fixtures cover duplicate filtering, oversized-context warnings and selected layers. The real study verifies correction and same-runtime recall. Live near-limit submissions and provider compression remain unverified. See [the context results](docs/testing/CONTEXT_INTEGRITY_TEST_RESULTS.md). |
| Multi-hop and return | Stub CLIs verify the actual payload text, Codex → Claude Code → Codex, incremental return to the original thread, and a restart. Live multi-hop and cross-runtime restore remain open. |
| Files, attachments and tools | The calculator is an end-to-end live Work write with independent file, Git and test checks. Attachment parsing, path checks and native-question handling have fixture coverage. Live multimodal transfer, natural provider questions and permission isolation between concurrent live agents remain open. |
| Side Chat, plugin and MCP | Electron fixtures cover separate sessions, read-only Side Chat, project isolation, plugin sources and concurrent stub turns. There was no live external MCP tool, plugin reconnect or plugin-driven handoff. |
| Disconnect, cancellation and restart | The installed OpenCode process reconnect probe and database reopen passed. Stub tests cover refused and late stops and retained Work ownership. A transport failure can leave an unconfirmed run held until reconciled. Hard-crash orphan detection and full durable lease fencing across restart remain unverified. |
| Authentication, quotas and stress | One working no-cost route proved. Five repeats of the three new cancellation cases passed. One desktop fixture recorded 467 ms for first interactive startup, 146 ms for the picker, 696 ms for conversation reload and 915,060 KB aggregate working set. This was a single development-build run with stub Codex. No live invalid-credential, exhausted-quota, long-running soak or high-concurrency inference was run. |
| Auto Mode execution contract | The typed manual surfaces and decision gates are mapped in [the execution contract](docs/architecture/AUTO_MODE_EXECUTION_CONTRACT.md). Stage A replay and the scripted manual handoff are deterministic tests. A unified callable orchestration dispatcher and real cross-runtime orchestration remain outstanding. |

## Regression runs and Git

The starting tree passed type checking and 309 unit tests. The final source passed type checking and 316 unit tests. The first post-fix unit run used the restricted Windows runner and hit junction and process-launch restrictions. It also exposed an older fixture that advanced sync without simulating delivery. The fixture now exercises both sides of the approval and delivery boundary. Running with normal Windows permissions resolved the environment failures. There is no repository lint command.

Seven targeted Electron journeys passed on the final standalone build, including the earlier failing cancellation indicator case. The switch-and-return and separately opted-in Antigravity API-key catalogue journeys both passed in the final packaged app. The packaged fixture separately verified OpenCode startup without a development server and local persistence across restart. Visual checks used the packaged switch, return and No Project screenshots in `artifacts/runtime-reliability-verification/screenshots/`.

| Broader run | Recorded result and follow-up |
| --- | --- |
| Desktop, 78 tests | 74 passed, 2 failed and 2 opt-in audits skipped. This run spanned the `.2` to `.3` rebuild. The cancellation-copy failure passed on `.3` after the earlier message wording was restored. The Codex account-picker click timed out once and passed in isolation. |
| Intermediate packaged `.2`, 40 tests | 32 passed, 4 failed and 4 live entries skipped. Three failed version assertions expected `.3` after the source changed. The other failed journey timed out. All four passed in the final `.3` run. |
| Final packaged `.3`, 40 tests | 33 passed, 3 failed and 4 live entries skipped on the first run. Two parallel worker teardowns exceeded their limit. The fake Antigravity CLI and draft persistence failures passed serially. The docking test initially left the original on-disk text. Scoping the fixture to the visible `a.py` pane and asserting the dirty text before clicking that pane's Save produced the expected on-disk text. The `.2` and `.3` packaged renderer assets have identical aggregate hashes. |

The broad-run failures and rerun outcomes remain in the evidence separately. No single full Electron invocation was clean.

GitHub `main` was verified at `e49f8d2` (bind reviewed context to the conversation project), `fd4e3f0` (guard prompt submission and uncertain workspace stops) and `ed1d442` (prevent cancelled runtime setup from submitting prompts) immediately after each push. Commits use the existing configured owner identity.

## Reproduction

Run from the repository root. The deterministic suites use disposable data and opt out of live inference.

```powershell
$env:MILO_RELIABILITY_ARTIFACTS = '1'
& node_modules/.bin/tsc.CMD --noEmit
node --import tsx --test --test-concurrency=2 tests/unit/*.test.ts
& node_modules/.bin/playwright.CMD test composer-stability.spec.ts handoff.spec.ts projects-0106.spec.ts sidechat-0105.spec.ts jev.spec.ts auto-lab.spec.ts --workers=2
& node_modules/.bin/playwright.CMD test --workers=1
$env:MILO_PACKAGED_EXE = (Resolve-Path 'release/runtime-reliability-stage-a.3/win-unpacked/Milo.exe').Path
Get-ChildItem Env:MILO_LIVE_* | Remove-Item
& node_modules/.bin/playwright.CMD test -c playwright.packaged.config.ts --workers=1
& node_modules/.bin/playwright.CMD test handoff.spec.ts --workers=1
```

The live reruns require the exact approved, configured zero-price NVIDIA model. The local protocol test does not submit a prompt. The Study test submits three prompts. The separately opted-in calculator test submits one.

```powershell
node --import tsx --test --test-concurrency=1 tests/live/opencode.test.ts
$env:MILO_RELIABILITY_INVENTORY = '1'
node --import tsx --test --test-concurrency=1 tests/live/runtimeInventory.test.ts
$env:MILO_RELIABILITY_LIVE = '1'
$env:MILO_LIVE_MODEL = 'nvidia/nvidia/nemotron-3.5-lightning-30b-a3b'
node --import tsx --test --test-concurrency=1 --test-name-pattern='study continuity' tests/live/runtimeReliability.test.ts
$env:MILO_RELIABILITY_WORK = '1'
node --import tsx --test --test-concurrency=1 --test-name-pattern='calculator writes' tests/live/runtimeReliability.test.ts
```

The Antigravity catalogue-only rerun requires the existing approved `GEMINI_API_KEY` in the test environment and the packaged executable setting above. The grep filter selects the zero-prompt API-key test.

```powershell
$env:MILO_LIVE_ANTIGRAVITY = '1'
& node_modules/.bin/playwright.CMD test -c playwright.packaged.config.ts antigravity-live.spec.ts --grep 'API-key connection loads its own models' --workers=1 --reporter=list
```

Machine-readable evidence and screenshots are written locally in `artifacts/runtime-reliability-verification/`. Open `readiness.json` for the coverage totals, exclusions and artifact names. The repository contains the harnesses and reports. The evidence and release binaries are ignored by Git.
