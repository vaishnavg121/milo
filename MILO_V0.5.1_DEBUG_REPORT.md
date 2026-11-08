# Milo v0.5.1 — OpenCode debugging and live verification

Date: 2026-11-08. Status: **real NVIDIA inference and coding verified through packaged Milo v0.5.1**. The verified model is `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`, with the default variant. The application was not rewritten or redesigned.

## Findings and the actual correction

The earlier v0.5.0 probes tested `nvidia/google/gemma-4-31b-it#none`, not the Nemotron model the user has now independently confirmed works. Gemma's three bounded timeouts did not establish a general NVIDIA outage or a Milo integration failure. Gemma was not invoked again. Its specific timeout cause remains unresolved; it must not be generalized to other models.

Before changing runtime code, **unmodified v0.5.0 AgentService returned `OK`** using the exact user-specified Nemotron model, Plan, default variant, in 1,327 ms. The development renderer returned `OK` in 1,145 ms and the unmodified packaged application in 1,070 ms. Actual response attribution confirmed the provider/model/agent/variant. This disproved a universal Milo inference blocker for the working baseline.

A separate, reproducible **Test Connection diagnostic defect** was found: `session.retry.scheduled` was assigned to the final-error variable. The polling loop then stopped and interrupted the test instead of allowing native recovery. A focused regression failed against the old code (`CONNECTION_ERROR` instead of `VERIFIED`) and passed after the fix. That does **not** prove retries caused the earlier Gemma timeouts; no such claim is made.

The narrow correction counts retry events while continuing to observe the original request. Success still requires a completed, nonempty, correctly attributed response. Terminal provider errors, cancellation and the existing deadline still end the test. Milo adds no retry or replacement prompt. Deadline diagnostics now explicitly say the observation budget elapsed and the provider outcome was not established. Expanded diagnostics show observed native retry count. No timeout was increased.

The separately gated live harness previously selected models by catalogue order and accepted connection errors as valid test outcomes. It now requires an explicit `MILO_LIVE_MODEL`, verifies the exact enabled/configured NVIDIA identity and reported zero input/output price, preserves Default versus `none`, refuses unsupported variants and paid/unknown alternatives, submits one Plan prompt, and fails if live inference does not actually complete. It remains outside ordinary regression commands. Unit tests cover the selection and refusal rules; this newly rewritten opt-in harness was typechecked, but was not additionally invoked against the provider because equivalent live requests had already succeeded.

## CLI, service and model equivalence

Installed CLI, shared server, managed servers and pinned first-party client are **2.0.32**. Both services expose the same Nemotron selectable ID and API ID (`nvidia/nemotron-3.5-lightning-30b-a3b`), `@opencode/ai/providers/openai-compatible`, endpoint `https://integrate.api.nvidia.com/v1`, enabled state, zero-reported price and `none`/`thinking` variants. Default means no explicit variant; it is not relabeled `none`.

The shared service remained at `http://127.0.0.1:45278`, PID 42620 when inspected. Milo deliberately uses its own authenticated loopback process with a stdio lifetime lease; it does not attach to an unrelated shared process. Public info verifies the managed PID/version. Its authentication variables and `OPENCODE_CLIENT=Milo` differ by design; Electron test variables and Jev-named variables are excluded. Relevant environment **presence only** and configuration paths were compared. No credential list, raw config dump, key value, authorization header, cookie or full environment was exported. See [service comparison](evidence/v0.5.1/service-comparison.json).

All agent-run main/development/packaged baselines used the same disposable directory, `artifacts/local/v051-fixture`, with no model overrides. The later calculator work used the same directory after initializing a disposable Git repository. The user did not supply their CLI working directory or latency, so those are recorded as unknown rather than fabricated.

| Path | Evidence and outcome | Observed first text / completion |
| --- | --- | --- |
| Interactive OpenCode application/TUI | Not independently operated in this run; no desktop window was available | Not measured |
| Native CLI, normal shared service | User personally verified Plan/default with `Reply with exactly OK.` and received `OK` | Not supplied by user |
| Native CLI, `--standalone` | User personally verified the same model/agent/prompt and received `OK` | Not supplied by user |
| Unmodified Milo main service | Independently verified `OK`; `ses_e45dc1ae1ffeii0Ejei23n9EKL` | 1,327 / 1,327 ms |
| Development renderer | Independently verified `OK`; `ses_e45d8d4d3ffeT68scf53gUxv70` | 1,144 / 1,145 ms |
| Packaged v0.5.0 baseline | Independently verified `OK`; `ses_e45d8913effe0a0fXu6WL4kMFG` | 1,070 / 1,070 ms |
| Final packaged v0.5.1 | Real Build code update + tool approvals + Python execution, same remote session | 21,784 / 21,785 ms |
| Final packaged Plan follow-up | Actual response in the same session, no tools requested | 10,529 / 10,529 ms |

The shared/standalone success is user-reported evidence, not a fresh agent measurement. Those requests were not unnecessarily repeated. There was no reason to read a key or make a direct NVIDIA request after native and Milo inference succeeded. No second provider, Google/Vertex, Codex runtime, Jev key or additional coding agent was invoked.

## Lifecycle and timeout trace

[Main baseline trace](evidence/v0.5.1/main-baseline.json) records allowlisted HTTP routes/statuses, event labels, server timestamps, prompt acknowledgement and message reconciliation. Representative UTC times:

| Stage | Timestamp |
| --- | --- |
| Managed service ready | 07:51:17.017 |
| Session created, exact configuration confirmed | 07:51:17.214 |
| POST prompt began | 07:51:17.244 |
| Prompt accepted/reconciled | 07:51:17.321 |
| Native step started, server timestamp | 07:51:17.666 |
| Native text started, server timestamp | 07:51:18.252 |
| Native execution succeeded, server timestamp | 07:51:18.316 |
| Milo observed completed `OK` and idle | 07:51:18.541 |

This traces renderer submissions separately in the development and packaged evidence. No pending permissions or unobserved completion blocked the Plan smoke requests. Both event activity and durable session/message/active-state reconciliation agreed. The measured first-text times are polling/UI observations, not raw network packet latency.

The existing connection startup budget is 60 seconds, ordinary local HTTP default 15 seconds, event subscription has its own abort signal, and reconciliation polls every two seconds with event-triggered refreshes. Prompt submission is asynchronous; the local HTTP budget is not a provider completion deadline. Explicit connection tests retain their 45-second default and 90-second maximum. The earlier 60-second probes ended before the documented native default five-minute header deadline. They were censored observations, not proof of the provider's final outcome.

[Official provider guidance](https://opencode.ai/docs/providers#timeouts) describes five-minute header and fifteen-minute chunk defaults and native transport retries. No configured override was found in the public provider settings. [V2 troubleshooting](https://dev.opencode.ai/docs/troubleshooting/) guided shared-service health and public API inspection, and [CLI documentation](https://dev.opencode.ai/docs/cli/) confirms shared versus standalone lifecycles. BrowserOS neo was unreachable at its MCP endpoint, so these official pages were read through web search instead. TLS validation and global trust settings were never changed.

## Actual coding, approvals, denial and cancellation

The initial packaged Build task was the requested calculator with add/subtract/multiply/divide, unit tests, execution and explanation. The model first asked conversationally whether to proceed. That turn created **no files** and was not counted as coding success. An explicit same-session confirmation then produced `calculator.py` and `test_calculator.py`, with two real edit approvals and one real shell approval through Milo's permission dialog. Both write tools and `python -m unittest -v` completed. Four generated unit tests passed independently. See [initial coding evidence](evidence/v0.5.1/packaged/result.json) and [initial confirmation turn](evidence/v0.5.1/packaged/baseline-before-confirmation.json).

After packaging the patch, the **actual executable reported 0.5.1** and resumed that original session. It updated the calculator module documentation, added fractional multiplication and negative division tests, requested two edit approvals and one shell approval again, and ran the complete tests. Independent execution confirmed **six Python unit tests passed**. No test results were inferred from the model's explanation alone. The generated code and [independent test output](evidence/v0.5.1/final-packaged/independent-python.txt) are retained beside the [full live run](evidence/v0.5.1/final-packaged/result.json).

Milo displayed both actual modified files and line counts. Switching Build → Plan preserved the remote ID and previous response attribution; the follow-up explained division-by-zero behavior and test results. Restart resumed `ses_e45d8913effe0a0fXu6WL4kMFG` automatically without replaying the task. The [live screenshot](evidence/v0.5.1/final-packaged/calculator.png) shows the real model, Build/default configuration, version and modified-file display; [restart capture](evidence/v0.5.1/final-packaged/resumed.png) records continuity.

Final v0.5.1 negative checks used the same session: a requested `read calculator.py` was denied through Milo's real permission dialog, the tool recorded an error, and both file digests remained unchanged. A separate text request was stopped immediately through the real Stop button; OpenCode confirmed `interrupted`. Files again remained unchanged. [Negative-path evidence](evidence/v0.5.1/final-packaged/negative.json) records timestamps and digests. No destructive task or external-directory permission was granted. Earlier local protocol tests independently cover Plan edit denial, Chat deny-all, persistent attribution and failure recovery.

In total this investigation submitted **10 live prompts**, all to the one explicitly approved, configured NVIDIA model reporting zero input/output price: main baseline (1), development baseline (1), initial packaged baseline/task/confirmation/follow-up (4), final patch update/follow-up (2), denial/cancellation (2). There were no prompt retries by the harness, paid/unknown-price fallbacks or catalogue-wide inference. Native internal provider calls are not a billing audit; zero catalogue price does not prove remaining quota or a billing guarantee.

## Inventory, regression and release

[Metadata-only inventory](evidence/v0.5.1/metadata.json) enumerates all **8,830 discoverable entries**, including **51 configured entries** (22 NVIDIA, 29 Google). It was captured using a fresh isolated Milo repository: `CONFIGURED` there means public configuration presence, not inferred success. Actual live success and coding evidence apply only to the exact Nemotron identity above; other model results are not promoted. The full v0.5.0 inventory and historical failures remain preserved separately.

Final local verification: **82 automated checks passed** — 59 unit, 2 installed OpenCode protocol/local-HTTP-mock, 12 desktop, 4 development and 5 packaged journeys. No failed, skipped or flaky checks in those suites. TypeScript and NSIS packaging passed. These regression counts are separate from the 10 real live prompts and six generated calculator unit tests. Current screenshots/protocol records are archived under `evidence/v0.5.1/regression-suites`; the suites' historical v0.5.0 output locations were restored afterward.

The local mocks verify native wire variants, custom-agent configuration, permissions and tools; they do not count as NVIDIA inference. Existing local chats/projects/schema migrations, restart, Monaco, PowerShell/ConPTY, Git, attachments, themes and browser isolation all remained in the passing regression suites. Normal `%APPDATA%\Milo`, linked user repositories and the existing installation were not changed. Identity `dev.milo.desktop`, schema v3, permission boundaries and data-preserving uninstall remain unchanged.

Installer: **`release/Milo-Setup-0.5.1-x64.exe`**. Standalone application: the complete `release/win-unpacked` directory. Installer size: **153,468,800 bytes**; SHA-256 `e322b9a158aa7c7a2ca9851d54dce56250998d91963c2660854e1616bfa761d2`. Both are unsigned development artifacts; no publishing or production updater was enabled. The installer guard refused to overwrite a detected existing installation/shortcut/test target. No install/upgrade/uninstall is claimed, and no prior installation was removed. Machine-readable results, runtime versions and SHA-256 digests are in [verification.json](evidence/v0.5.1/verification.json).

## Reproduction and limits

1. Launch the complete packaged folder. Open a disposable Git directory, connect OpenCode and explicitly select **NVIDIA → Nemotron 3.5 Lightning 30B A3B**, Plan, Default. Confirm the exact `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` ID. Send `Reply with exactly OK.` once.
2. Enter Work, choose Build, and submit the calculator task. If the model asks conversationally, explicitly confirm. Review each real file/shell request; approve only the disposable calculator files and the intended Python command. Verify files on disk, independent `python -m unittest -v`, and Milo's modified files.
3. Switch Plan and follow up in the same session. Restart and check the original session ID. Deny one harmless read; cancel one harmless text request. Neither should modify the files or replace/replay the session.
4. For the separate one-prompt harness only after explicit authorization: set `MILO_LIVE_ZERO_PRICE=1` and `MILO_LIVE_MODEL=nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`, then run `pnpm test:live-zero`. Clear those variables afterward. Ordinary `pnpm test:opencode` performs no live provider inference.

Interactive TUI/desktop behavior was not independently remeasured; the user's successful shared and standalone commands are attributed above. Real human OAuth/API-key setup and account switching remain manual checks. The earlier Gemma-specific timeout is unresolved, and other models/providers remain untested under the cost restriction. No provider outage or universal model reliability is claimed. Existing concurrency and attachment-retention limitations from v0.5.0 still apply.

## Git delivery

Work began on clean `master` at `676e9ad`, with the configured repository author checked. No remote exists, so nothing was pushed. Final verified source commit: **`ed6d54a9bce51d8e8a5da6c6186a4cbeebdf2bf5`**. A subsequent documentation-only commit records this source identity and the final artifact hashes without changing packaged runtime code. Generated binaries, databases, dependencies and raw local logs remain ignored. The milestone ends with packaging and committed evidence for manual review.
