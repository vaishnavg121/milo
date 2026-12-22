# Milo v0.7.1 — terminal setup, browser tabs and visible theme motion

Verification: 13–15 November 2026. Starting source: `d3d5600`; original v0.7.0 release: `15fbc99`.

**Antigravity agent integration remains incomplete.** This milestone delivers a local v0.7.1 validation build with genuine terminal setup, default internal browser routing, dockable browser tabs and visibly faster themes. Antigravity metadata selection works, but successful live inference, native permission containment and real coding have not passed. Both Chat and Work therefore continue to reject Antigravity execution in main. OpenCode remains the enabled coding runtime.

## Status by evidence level

| Area | Implemented and verified scope | Limitation |
| --- | --- | --- |
| CLI discovery | Absolute executable selection; PATH, `%LOCALAPPDATA%\agy\bin`, supported home location and cached discovery; version/help/ACP-help checks | Missing/invalid paths produce setup/error states, never a substitute executable |
| Authentication | Approved API-key environment/profile; genuine hidden PowerShell key entry; Windows-encrypted storage; restart reload | Acknowledgment does not prove working inference or billing entitlement; consumer sign-in disabled |
| Model picker | Existing sequential single-chip flow; actual ACP models, native modes and model-dependent thinking; acknowledged values persisted separately from OpenCode | Metadata availability does not establish permission/cost to invoke every model |
| Native terminal | Real PowerShell/node-pty/xterm; hidden-session output, resize, ANSI, paste, cancellation and multiple tabs | Manual commands use normal Windows permissions; shells are not restored/replayed after restart |
| Native Antigravity TUI | Real first-run theme selector rendered and accepted keyboard input; Ctrl+C returned to PowerShell | Its built-in sample code preview is **not** a generated coding result |
| Browser | Default internal ordinary links, multiple native views, navigation, stop, errors, zoom, copy, close/reopen, safe restoration and docking | Auth uses the system browser; sensitive permissions/downloads denied |
| Theme motion | Actual three-layer transforms, 18/8/3.5-second cycles; intensity, preset geometry, preview equivalence, hidden-window pause and reduced motion | Timings are desktop observations, not a cross-hardware performance guarantee |
| ACP stream/tools/permissions | Adapter and UI fixture coverage for chunks, completion, errors, approval/denial and cancellation | Native successful answer, real coding tool calls and native Allow/Deny remain unverified |
| Coding and durable history | Production execution gate retained | Calculator, actual tests, continuation and durable native turn/tool history remain unfinished |

## CLI discovery and genuine setup

The existing adapter was retained. Main owns discovery and subprocess arguments; the renderer can choose an executable only through a validated native picker. Successful CLI help can arrive on stderr, so discovery combines both streams. Explicit invalid paths fail visibly. A detected path is cached independently from a user override; no username is hardcoded. Ordinary discovery invokes no model prompt and does not install or update the CLI.

This audit observed installed CLI 1.5.7 initially and ACP server 1.5.8 in the later bounded native probe. The CLI's own update behavior was observed during investigation; Milo now sets the officially documented `AGY_CLI_DISABLE_AUTO_UPDATE=true` for its CLI launches. No installer/update command was issued. The final packaged native terminal and metadata picker both confirmed **1.5.8**.

Settings → AI & Agents exposes installation/path/authentication status, Connect, Configure API key in Terminal, Open Setup Terminal, Test Connection, Refresh Models, Browse executable and troubleshooting. Connection testing is explicitly metadata-only. Inspection uses a temporary adapter and cannot overwrite an existing conversation's session.

Setup creates a named dock tab backed by the existing main-owned PowerShell/ConPTY service, preserving the draft. Key entry uses `Read-Host -AsSecureString`; a one-use authenticated named pipe transfers it to main. Windows `safeStorage` encrypts the owned key file. Neither key nor token is put into SQLite, projects, model prompts, subprocess arguments or evidence. Empty/cancelled/failed setup preserves the prior key. Main injects the key only into native Antigravity processes, without mutating OpenCode's global environment. Regression tests use a synthetic key, never a real credential.

Native CLI preparation is user controlled: it translates the acknowledged ACP model/thinking combination only when that exact combination exists in the actual CLI model listing. On this installation the CLI lists effort-qualified IDs such as `gemini-3.8-flash-low`, while ACP uses separate `model` and `thought_level` values. No alias is invented. The command uses a documented settings-file path because inline JSON was reproduced failing through Windows native argument quoting. Prepare native CLI places the command in the terminal **without pressing Enter**. Manual CLI use is distinct from supervised Milo ACP execution and has normal Windows permissions.

## Authentication restrictions and supported scope

Google's [Antigravity FAQ](https://antigravity.google/docs/faq) restricts third-party consumer-login usage and consumer headless wrapping/account rotation, while identifying Gemini API-key or approved enterprise access as alternatives. The [official ACP documentation](https://antigravity.google/docs/ide/extensions/acp) and [CLI ACP guide](https://antigravity.google/docs/cli/acp) describe the native interface. Milo keeps consumer Google sign-in disabled. It neither extracts desktop credentials/cookies nor implements account rotation or headless inference wrapping.

The user approved an API key already supplied through `GEMINI_API_KEY`, then explicitly confirmed free-tier-only usage for **`gemini-3.8-flash`**. That is the only model used for the bounded live response probe. Other discovered entries were not invoked; no paid/unknown-cost fallback was used. The implementation also supports secure native key configuration. Enterprise access was not implemented or tested in this milestone.

[Google's OAuth policy](https://developers.google.com/identity/protocols/oauth2/policies) excludes developer-controlled embedded user agents. OAuth/auth destinations therefore use an approved system-browser route. This routing exception does not enable prohibited consumer Antigravity sign-in. Opening a browser is never treated as completed authentication. API-key acknowledgment remains separate from successful inference and the user's project/account entitlement.

## Actual ACP and model evidence

The adapter uses pinned `@agentclientprotocol/sdk` **2.6.0**, JSON-RPC over native stdio, ACP **v1**, a separate owned Gemini-provider profile, disabled default customizations and conservative tool deny rules. Credentials and session IDs remain separate from OpenCode.

The earlier native metadata commands `models` and `agents` exited successfully: models returned 14 effort-qualified identifiers; agents returned no entries. The final 1.5.8 ACP session listed seven model IDs: `gemini-4-carbon`, `gemini-4-hydrogen`, `gemini-4-argon`, `gemini-3.8-flash`, `gemini-3.7-flash`, `gemini-3.6-flash` and `gemini-3.1-pro`. The catalogue changed between observations; it is never treated as a fixed list or proof of inference entitlement. That empty result is preserved rather than replaced with fabricated agents. ACP advertised actual configuration IDs `model`, `thought_level` and `mode`; native modes included `default`, `accept-edits` and `plan`. Gemini 3.8 Flash exposed `low`, `medium` and `high`. Other models can expose fewer choices. The picker displays the currently returned values and preserves identifiers when configuring ACP; it never sends OpenCode variants or effort prompts to Antigravity.

The earlier audit reproduced the CLI resetting a resumed model to its default. Milo restores the saved model first, then the model-dependent thinking/mode values, and fails visibly if they are no longer offered. No replacement session/default model is silently accepted. Real packaged metadata selection and restart are recorded separately from synthetic protocol tests in the final evidence below.

### Live response result — failed, not a coding success

One additional approved minimal prompt was sent in this continuation on 13 November UTC / 14 November IST: “Reply with exactly OK. Do not use tools.” The native server acknowledged `gemini-3.8-flash`, `plan` and thinking configurations. No assistant answer arrived within the 30-second diagnostic budget. Native cancellation returned `stopReason: cancelled`; native resume was acknowledged. The probe records `success: false`. No further model request followed.

The preceding audit had two minimal calls: a 120-second timeout and a bounded diagnostic with native streamed **503 / UNAVAILABLE** errors. These are historical failures, not additional requests made by the regression suites. Metadata updates and cancellation are real protocol evidence; they do not establish successful text streaming/completion. The provider's internal retry/quota behavior is not independently established.

No calculator files were created by Antigravity, no calculator tests ran, and no native coding/continuation/Allow-Deny result is claimed. Fixtures verify adapter behavior only. The installed [permissions](https://antigravity.google/docs/permissions) and [Windows sandbox](https://antigravity.google/docs/sandbox) documentation does not establish that every file/shell/subagent action is constrained to Milo's opened workspace or mediated by its approvals. In particular, Windows sandbox readability outside the user profile is broader than Milo's required boundary. A capability flag or conservative profile is insufficient proof. Execution remains disabled for both Chat and Work until those independent gates pass.

## Browser implementation and security

The existing `WebContentsView` architecture now owns up to eight independent browser tabs in Milo's dock. The central main URL dispatcher routes ordinary application links internally by default, preserves the conversation/draft, and supports the user's external-link preference. It does not change Windows defaults. HTTPS and localhost HTTP are supported; other plain HTTP requires confirmation. Privileged schemes, embedded credentials and control characters are rejected before OS handoff.

Tabs support address entry, title, loading, history, reload/stop, useful network errors, page zoom separate from app zoom, URL copy, explicit external opening, close/reopen and safe restoration. Browser tab identities participate in existing splits. Opening a workspace preserves existing browser tabs. Only safe address/title/zoom metadata is persisted; query strings/fragments/auth addresses and cookies are not restored.

Each native page uses a separate memory-only session with sandbox/context isolation and web security enabled, Node disabled and no privileged preload. Camera/microphone/notifications/device/display-capture requests and downloads are denied. Popups are prevented and require an explicit validated new-tab action. Auth navigation is blocked in both frames and network routing; permitted authentication opens externally. Remote content fails the main IPC identity check and cannot access file, terminal or agent operations. TLS validation stays enabled.

Native-view regression tests use a real localhost server for rendering, interactivity, history, loading/stop, popup handling, network failure, invalid URLs, permission/download denial, multiple tabs, restoration, editor/browser splits and PowerShell. OAuth routing is verified with a substituted OS handoff, **not live OAuth sign-in**. The supplementary packaged HTTPS journey uses an actual public documentation page and captures the owned native window, including browser content.

## Themes, readability and performance

The actual ambient layers now travel farther, with richer selected-accent gradients and distinct aurora/waves/mesh/radial geometry. Slow is 18 seconds, Normal 8 and Fast 3.5 per complete cycle. Only three transform layers move; text/code/control geometry stays still. Theme Studio uses the same layers, gradients, animation names and durations as the app, rather than an unrelated preview effect. Existing saved colors, intensity and speed values remain compatible.

Tests sample real elapsed time and pixel changes, with screenshots separated by 1.8 seconds; they do not advance a fake clock. Intensity 15 versus 85 and four preset/palette combinations produce visible pixel differences. Solid has zero ambient animations and temporally separated identical captures. Windows reduced motion and explicit preferences suppress animation and explain the static preview. A native minimized-window test caught Chromium's pending pause still advancing; the corrected handler freezes the timeline and restores it only for eligible animations. Visible unfocused windows keep moving.

The final evidence records progress ratios, changed-pixel fractions and 60 observed animation frames in each build mode. These small samples are observations on this machine, not broad performance or accessibility certification. Readability is inspected in actual captures and existing zoom/small-window journeys; all theme surfaces retain their shared tokens.

## Preservation, regression history and reusable services

Normal user data was never used as a test fixture. All checks use disposable data/workspaces. Application identity, normal data path, SQLite schema v3, project-source preservation, conversations, settings, customized themes, OpenCode IDs/history, Chat/Work boundaries, editor, terminal, Git and docking remain on their existing paths. No existing installation was uninstalled or upgraded for testing. Installer/uninstall preservation settings remain unchanged. No Jev, marketplace, arbitrary plugin loader, credential pool or orchestrator was added.

The existing main-owned terminal service, central URL dispatcher and bounded generic tool-launch queue can support later integrations without coupling remote pages to native sessions. They do not grant untrusted content execution access. API-key setup does not merge authentication stores or convert a bound OpenCode conversation.

The first full desktop run had three failures: an ambiguous status locator after adding a second runtime, a stale six-second Fast expectation, and a reproduced docking defect. The first two checks were corrected to their intended controls/new requirement. Event tracing proved a no-button native mouse move could replace a held drag's layout preview. The handler now accepts only the held primary pointer, and the existing docking journey explicitly verifies that such a hover cannot alter the proposed layout. The original failed summary is retained, rather than hidden by final results.

The prior audit's intermittent Save-after-docking failure also remains historical evidence; its root cause was not established and this release does not claim to have solved it. Manual Save-after-repeated-docking remains an acceptance check. The new pointer fix addresses the separately reproduced preview/drop defect.

## Remaining manual acceptance

1. Run the validation package with normal personal data after backup; confirm existing chats/projects/theme/custom settings and OpenCode continuation.
2. Open an explicit disposable workspace, check Antigravity setup/path, and inspect the native model/thinking choices. Use only an approved key/project and exact cost-authorized model.
3. Recheck terminal TUI setup and custom keyboard/clipboard behavior on the user's display. The genuine CLI's first-run preferences remain interactive.
4. Read HTTPS docs and local development pages in multiple browser tabs; move/split them with editor/terminal, close/reopen and restart. Test permitted external OAuth separately; consumer Antigravity login stays disabled.
5. Observe Normal/Fast themes, intensity and presets; confirm Solid/reduced motion remain static, and check contrast with the user's custom palette.
6. Repeat editing and Save after tab moves/splits/docking, then verify disk contents.
7. Before enabling Antigravity prompts: obtain a successful authorized minimal response, prove installed-version workspace/tool/subagent restrictions and real Allow/Deny/cancellation, finish durable turn/tool history, then test the disposable Python calculator, real tests, same-session continuation and app/process recovery. No paid/unknown-cost fallback without fresh approval.

Physical installer upgrade/uninstall, signing, cross-account/display/OS coverage and enterprise authentication are not claimed as verified. Full Antigravity integration acceptance remains blocked; this local validation package is not evidence that the coding gate is complete.


## Final regression and packaged evidence

**194 unique regression checks passed** in the final runs: 106 unit/protocol tests, 2 installed OpenCode checks, 37 desktop journeys, 24 development journeys and 25 packaged journeys. There were no failures, skipped or runner-reported flaky tests in those final runs. The first failed desktop run and the older Save failure remain disclosed above. Type checking, production compilation, native binding verification and reproducible branding passed. Ordinary regressions use real local services/native tools plus explicitly labeled fixtures; they do not establish new billed-provider inference.

The additional real HTTPS and native Antigravity metadata/restart journeys are separate from the 194-test count. The packaged app loaded `milo://app`, version 0.7.1, with sandbox/context isolation enabled and Node integration disabled. All **106 compiled production files** matched the packaged ASAR byte for byte; ACP SDK 2.6.0 was confirmed inside it. The existing v0.7.0 installer, executable and archive retained their original SHA-256 values.

- [Verification, per-build facts, hashes and regression history](evidence/v0.7.1-complete/verification.json)
- [Compiled-file manifest](evidence/v0.7.1-complete/tested-build.json)
- [Desktop results](evidence/v0.7.1-complete/desktop-test-results.json), [development results](evidence/v0.7.1-complete/development-test-results.json), [packaged results](evidence/v0.7.1-complete/packaged-test-results.json)
- [Failed bounded native response probe](evidence/v0.7.1-complete/antigravity-bounded-probe.json), [native metadata command results](evidence/v0.7.1-complete/native-cli-capabilities.json)
- [Real packaged model, thinking, mode and same-session restart facts](evidence/v0.7.1-complete/antigravity-picker-facts.json)
- [Actual native TUI facts](evidence/v0.7.1-complete/native-tui-facts.json), [first-run TUI capture](evidence/v0.7.1-complete/native-tui.png)
- [Packaged setup terminal](evidence/v0.7.1-complete/setup-terminal.png), [real HTTPS native-window capture](evidence/v0.7.1-complete/https-documentation.png)
- [Native model choices](evidence/v0.7.1-complete/native-models.png), [thinking choices](evidence/v0.7.1-complete/native-thinking.png), [restored selection](evidence/v0.7.1-complete/resumed-metadata.png)

Packaged motion captures: [Normal at start](evidence/v0.7.1-complete/normal-0.png), [Normal after 1.8 seconds](evidence/v0.7.1-complete/normal-1800.png), [Fast at start](evidence/v0.7.1-complete/fast-0.png), [Fast after 1.8 seconds](evidence/v0.7.1-complete/fast-1800.png); [intensity 15](evidence/v0.7.1-complete/intensity-15.png) and [85](evidence/v0.7.1-complete/intensity-85.png); [waves](evidence/v0.7.1-complete/preset-waves.png) and [mesh](evidence/v0.7.1-complete/preset-mesh.png). Full captures remain ignored locally. Only selected sanitized facts/captures accompany this report; no database, key file, provider token or release binary is committed.

The packaged observations measured Fast progressing **2.27× Normal**, and Normal **2.27× Slow**. Sixty observed frames averaged about **5.99 ms**, with a 6.3 ms maximum on this display. These figures are a brief observation, not a general frame-rate guarantee. Pixel-change measurements, intensity/preset comparisons, static Solid equality and accessibility/restart checks are recorded for desktop, development and packaged runs in the verification file.

## Local package and Git delivery

Local unsigned validation installer: `release/v0.7.1/Milo-Setup-0.7.1-x64.exe` (153,648,688 bytes). Installer SHA-256:

`3664360b51d99764281848ba5ddf3795d092cc9e01bca60265cdea27e1fdf1ee`

Runnable package: `release/v0.7.1/win-unpacked/Milo.exe`; retain that entire folder. No installer was executed or personal installation replaced. This is a validation build with an explicit incomplete Antigravity execution gate, not a claim of successful second-agent integration. The initial short-form output override failed to parse; the documented quoted `--config.directories.output` form built successfully into the separate directory. No old release output was overwritten.

Verified source commits in this continuation:

| Commit | Verified change |
| --- | --- |
| `9b8b4e8` | Native setup terminal and encrypted API-key configuration |
| `c34fc61` | Secure internal browser tabs and default application-link routing |
| `e9d8060` | Native CLI settings-file preparation and real capability-specific model mapping |
| `4fdd498` | Visible theme motion, accessibility and expanded native interaction checks |
| `63f4812` | Traced docking preview defect and primary-pointer fix |
| `fdf276b` | v0.7.1 validation version and documented execution gate |

The build evidence identifies tested source `fdf276b`; later changes are report/evidence/documentation only. The completion report and selected evidence are committed separately. Branch: **master**. Author: **Venkatanaga Vaishnav Gadamsetty** (`gvnagavaishnav@gmail.com`). There is **no configured Git remote**, so no default remote branch could be verified, no push was attempted, and no remote was invented. No force-push or public publishing occurred.
