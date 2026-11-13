# Milo v0.7.1 Antigravity completion audit

Verification date: 13 November 2026. Baseline: `15fbc99`, Milo 0.7.0.

**Status: incomplete. Antigravity coding remains disabled. No v0.7.1 release installer was produced.** The installed CLI and approved API-key route now connect through Milo, but the authorized model returned service-unavailable errors instead of a successful answer. Live coding and native permission containment have not passed. The existing v0.7.0 release remains intact.

## Installed CLI and changes

The official CLI is installed at `%LOCALAPPDATA%\agy\bin\agy.exe`, version **1.5.7**, although it is absent from PATH. This supersedes the prior missing-CLI status: the old discovery did not check this location. Discovery now checks that installation directory, the standard home command directory and absolute PATH directories. The picker also offers a native executable chooser and a return to automatic discovery. An unavailable configured path never silently selects a different executable. The renderer cannot submit executable paths or arbitrary arguments.

A second Windows compatibility issue was verified and fixed: this CLI writes successful help output to stderr. Discovery now reads both output streams. It runs only version/help/ACP-help commands, without model prompts or login. The installed ACP help advertises isolated-profile and customization flags. The top-level `--settings` option is **not accepted by `agy acp`** on this version; Milo does not use it.

The existing adapter is retained, using ACP SDK **2.6.0**, protocol v1 and native stdio. Connection uses a Milo-owned profile beneath the app data directory, `--gemini-dir`, `--include-default-customizations=false` and `--disable-telemetry`. Its non-secret settings explicitly select `modelProvider: "gemini"`. The API key stays in the main/native process environment; it is never sent to the renderer or written into settings, conversations or evidence. Personal and terminal-login methods are rejected in main and the adapter. API-key metadata sessions are tagged separately; older untagged session IDs are preserved and cannot silently become API-key sessions.

The installed CLI was also observed resetting a resumed session's model to its default. Milo now persists acknowledged selections and restores the model before model-dependent thinking options. If a saved option cannot be restored, connection fails visibly while preserving the original session and choices; a default model is not accepted. A unit regression covers both dynamic option restoration and a model that is no longer offered.

Metadata profile settings deny documented file, command, unsandboxed, URL and MCP actions. That is a conservative discovery configuration, **not proof of native workspace or subagent containment**. Both Chat and Work still reject Antigravity prompts in the main process. The composer, context indicator and existing model-picker navigation are preserved.

## Authentication and account restrictions

Google's current [FAQ](https://antigravity.google/docs/faq) restricts third-party access using Antigravity consumer login, including consumer headless wrappers and account rotation, and identifies Gemini Enterprise or Google AI Studio API keys as alternatives for third-party coding agents. The [ACP documentation](https://antigravity.google/docs/ide/extensions/acp) describes native editor integration and the `gemini-api-key` authentication method. These documents do not justify enabling Milo consumer OAuth. That path remains disabled; no desktop credentials or cookies were accessed.

The user confirmed an approved configuration with `GEMINI_API_KEY` in the CLI environment, then explicitly confirmed **free-tier-only `gemini-3.8-flash`**. Testing was restricted to that exact model. No paid or unknown-cost fallback was requested. The [CLI authentication guide](https://antigravity.google/docs/install?tab=cli) requires the Gemini provider setting as well as the environment key; merely finding a nonempty environment variable does not establish authenticated inference. [Google's terms](https://antigravity.google/terms) and the user's organization/project authorization continue to apply. Milo does not represent an API-key acknowledgment as independent verification of account entitlements or billing configuration.

Approved enterprise configuration is another documented alternative, but this patch implements and tests only the user-selected Gemini API-key route. Enterprise/consumer credentials are not substituted if that route fails. [Gemini pricing](https://aistudio.google.com/docs/pricing) distinguishes free and paid tiers; the user's project confirmation was required before the two minimal prompt attempts. No claim is made that provider quota consumption was zero.

## Actual native protocol evidence

[Sanitized installed-runtime evidence](evidence/v0.7.1/antigravity-live-protocol.json) records the following, separately from synthetic tests:

| Capability | Actual result |
| --- | --- |
| CLI discovery | Passed: native 1.5.7, including stderr help handling. |
| Initialize | Passed: ACP v1, Antigravity ACP Server 1.5.7. |
| Authentication | Native `authenticate` acknowledged `gemini-api-key`; no consumer authentication request. Successful inference remains unverified. |
| New session | Passed in a disposable workspace. |
| Model/options discovery | Passed; native identifiers listed below. |
| Model and mode selection | Native configuration acknowledged `gemini-3.8-flash` and `plan`. No prompt used the default model. |
| Streaming | Native `session/update` notifications arrived and the SDK delivered API-error text chunks. No successful generated answer. |
| Cancellation | The bounded diagnostic sent native cancellation after 30 seconds; prompt returned `stopReason: cancelled`. |
| Session recovery | Native resume acknowledged after cancellation. The main service retained the original session through a fresh CLI process. The packaged picker then passed a full app restart with the same session, `gemini-3.8-flash` and `medium` restored. |
| Permissions/tool activity | No real coding tool activity or Allow/Deny round trip verified; fixture tests only. |
| Coding/continuation | Not run: prerequisite response failed and production execution remains blocked. |

Discovered model IDs: `gemini-4-argon`, `gemini-3.8-flash`, `gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-3.1-pro`. Discovery is not proof that all models are available, authorized or free. None of the other models was invoked.

The native configuration IDs are `model`, `thought_level` and `mode`. Initial thinking options were `low` and `high`; after selecting `gemini-3.8-flash`, the server supplied `low`, `medium` and `high`. Modes were `default`, `accept-edits` and `plan`. Milo renders the supplied options and does not invent effort levels. Despite the profile's plan preference, the native new-session metadata initially reported `default`, so the diagnostic explicitly selected `plan` before prompting.

The additional real packaged-app journey exercised the native executable chooser, connection, model selection, dynamically discovered thinking options and restart recovery, without a model prompt. Only the native dialog choice was automated; the ACP operations used the installed CLI and real main/preload/renderer path. [Journey facts](evidence/v0.7.1/antigravity-real-packaged/facts.json), [native models](evidence/v0.7.1/antigravity-real-packaged/native-models.png), [thinking options](evidence/v0.7.1/antigravity-real-packaged/native-thinking.png), [resumed metadata](evidence/v0.7.1/antigravity-real-packaged/resumed-metadata.png).

Two Milo prompt calls were made, each asking only for `OK` without tools. The first exceeded the adapter's 120-second deadline and ended with cancellation error `-32800`; this is not a successful answer. A single follow-up diagnostic captured native streamed **503 / UNAVAILABLE** errors indicating model demand, then cancelled at 30 seconds. It observed two native retry messages inside that one prompt; the CLI's complete internal retry count is not established. No further inference, model switching or provider workaround was attempted.

## Remaining execution blocker

The immediate inference blocker is the observed native/API service-unavailable response for the only approved free-tier model. Key validity and a successful answer cannot be inferred from metadata acknowledgment alone. A later authorized response test is still required when that model is available.

There is also an independent containment gate. Google's [permission documentation](https://antigravity.google/docs/permissions) describes inherited rules and default workspace access; ACP capability advertisement alone does not establish that every native file, shell or subagent action goes through Milo's permission handler. The [Windows sandbox documentation](https://antigravity.google/docs/sandbox) leaves some folders outside the user profile readable and notes platform requirements. A sandbox flag alone cannot establish Milo's opened-workspace boundary.

Consequently no Python calculator files were generated, no calculator tests were executed, no live edit/shell approval is claimed, and no production coding switch was enabled. Allow/Deny, protected paths, malformed protocol input and cancellation fixture tests remain useful regression coverage, but they are not reported as native coding evidence.

## Preservation and verification

No normal user profile or database was used as a test fixture. Tests use disposable data and repositories. No SQLite schema migration was introduced. OpenCode session IDs, conversations, projects, settings, themes, Chat/Work separation, editor, terminal, browser, Git and docking remain on their existing paths. Removing project metadata still does not remove source files. No Jev integration was added.

Final regression counts, candidate package identity and unchanged release hashes are recorded in [verification evidence](evidence/v0.7.1/verification.json). The unpacked test candidate remains version **0.7.0** in an ignored, separate directory. It is not a released v0.7.1 installer and does not replace the normal app or the existing release directory.

Final verification passed **183 regression tests**: 102 unit/protocol-fixture tests, 2 installed OpenCode protocol tests, 35 native desktop journeys, 21 development journeys and 23 packaged journeys. Type checking, production build and native dependency verification passed. All **106 compiled production files** match the tested candidate ASAR byte for byte. The final suite runs have no unexpected failures, skips or runner-reported flaky tests; the earlier Save failure below remains part of the audit history. Installed OpenCode tests use metadata and a localhost synthetic provider, not billed external inference. The real Antigravity picker/restart journey is additional metadata-only verification, separate from the 183-test count.

One packaged run failed the existing workspace Save-after-docking check: the disposable file still contained its original text. The unchanged standalone test then passed. The [earlier failure and isolated recheck](evidence/v0.7.1/packaged-prior-test-results.json) are retained alongside the final full-suite results. Editor code and assertions were not changed. The cause remains unconfirmed, and repeating Save after docking remains a manual check.

Git branch and author were verified: `master`, Venkatanaga Vaishnav Gadamsetty (`gvnagavaishnav@gmail.com`). No remote is configured, so no push was possible and no remote was invented. Verified source changes and the completion evidence are committed separately; the evidence records the tested source commit.

Source changes were committed as `8c5c902577ac4b171fd19c1be8f8e316d991b54d`. Full regression captures remain local; only curated protocol facts, result summaries, package identity, checksums and the real metadata-picker captures accompany this report in Git.

## Remaining manual checks

1. Start Milo with the approved API-key environment, open an explicit disposable workspace, and confirm installation detection or choose the official executable. Check native models and dynamic thinking options without invoking another model.
2. Once the exact approved free-tier model is available, verify a successful minimal response. Keep consumer sign-in disabled and obtain fresh cost authorization before changing models or billing tiers.
3. Audit installed-version file/shell/subagent containment, then verify native Allow/Deny, denied external paths, cancellation during tools, and recovery across process and app restarts. Do not weaken the production execution gate merely to make a test pass.
4. Only after those gates pass, enable reviewed execution and run the disposable Python calculator through creation, actual tests, explicit permissions, continuation and recovery. Complete durable turn/tool history before treating it as a working second coding runtime.
5. Recheck normal OpenCode continuation and personal preferences manually. Repeat editing and Save after repeated docking, tab moves and pane splits, including disk-content verification, because of the intermittent test failure recorded above.
6. Package v0.7.1 only after successful authorized execution and final packaged-app regression.
