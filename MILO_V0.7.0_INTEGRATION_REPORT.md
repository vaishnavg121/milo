# Milo v0.7.0 integration report

Verification date: 13 November 2026. Repository: `C:\Users\gvnag\Documents\ChatGPT\Milo`.

**Release status: UI fixes implemented and verified; Antigravity metadata integration included, but a complete second coding runtime is not available.** The separate official `agy` CLI is missing on this machine. Antigravity prompting is also blocked in Electron main until native workspace, tool and subagent restrictions can be established. Neither a mock response nor an unavailable live test is reported as a successful real coding test.

## Gate results

| Gate | Result |
| --- | --- |
| 1 — Provider/model picker | Passed in native and packaged app before animation work; committed `c3b79ef`. |
| 2 — Ambient animations | Passed real elapsed-time, Fast/Normal, Solid, reduced-motion and restart checks in native and packaged app before Antigravity work; committed `5ccb788`. |
| 3 — CLI/ACP foundation | Adapter and deterministic protocol tests implemented, `a0c4775`. Installed CLI compatibility cannot be verified: CLI absent. |
| 4 — Authentication/models/sessions | Native operations, exact discovered options, runtime picker and separate session persistence implemented, `4294b7f`. Live account authentication and models unverified. |
| 5 — Permissions/real Work | Fail-closed restrictions and protocol permission handling tested, `38c5de7`. **Real Antigravity Work execution is blocked, not passed.** |
| 6 — Regression/package | Final verification and artifact details are recorded below and in the machine-readable evidence. |

## Picker repairs and visual evidence

The literal trailing `⌄` was removed from the composer component, without adding another indicator. The entire text chip retains its click target, pointer, hover and focus outline. Provider rows now contain a title and subtitle in a nonshrinking column layout, with padding, readable line heights and a visible gap. This fixes the actual flex compression that merged rows. Search uses the full available width, and scrolling stays inside the anchored popover.

The model-first flow keeps the current model, deduplicates it from the list, supports ready/favorite/recent filters, and offers Browse providers. Readiness groups precede favorite/recent ordering; configured does not mean inference verified. Search supports Escape clear, arrows and Enter; lists support arrows/Home/End. A keyboard regression also checks the final loaded row when the current model is excluded. Compatible model changes apply directly; incompatible agent/effort choices use one screen at a time. Closing/Escape cancels staged changes. Only actual OpenCode variants are submitted, including provider Default and models without variants.

Before: [preserved v0.6.5 provider screenshot](evidence/v0.6.5/selection-packaged/providers.png).

After: [packaged providers/search](evidence/v0.7.0/selection-packaged/providers.png), [model list](evidence/v0.7.0/selection-packaged/models.png), [composer without trailing glyph](evidence/v0.7.0/selection-packaged/combined-chip.png), [selection/cancellation facts](evidence/v0.7.0/selection-packaged/selection-verification.json).

Provider geometry is measured in Arial and Segoe UI at 80%, 100%, 125%, 150% and 200% native application zoom. All ten combinations require a fully visible popup, search width within 16px of the body, rows at least 54px high, and subtitles below titles. [Packaged measurements](evidence/v0.7.0/selection-packaged/provider-geometry.json). Gate screenshots were inspected as actual Electron captures; the final suites regenerate evidence from v0.7.0.

## Theme animation repair

The previous timing formula produced 105-second movement at the saved default speed and 40 seconds at maximum speed. The compatible slider mapping now produces 30-second Slow, 12-second Normal and 6-second Fast movement. The control shows its actual movement duration. Color phase offsets scale with duration, and enabled effects have stronger opacity. Palette, background style and motion remain independent; existing saved colors and slider values are retained. Solid remains the default and has no running ambient animations.

Animation uses compositor-friendly transforms. The preview shares the duration, intensity, accents and motion policy. Existing hidden/inactive window pausing and Windows/application reduced motion remain in force, with static effects when motion is disabled. Existing theme, glass, palette, custom accent and sidebar tests continue to run.

The real-time test starts Normal and Fast at an equal phase, then allows frames to advance through actual elapsed time; it does not seek the captured end frames. The evidence includes wall timestamps, animation times, durations and transforms. Fast must advance over 1.7 times Normal's cycle fraction. Solid captures are pixel-identical, its animation count is zero, reduced motion disables animation, and Mesh/Fast survives restart. These checks run in the packaged application.

[Packaged timing facts](evidence/v0.7.0/ambient-packaged/facts.json): [Normal start](evidence/v0.7.0/ambient-packaged/normal-0.png), [Normal later](evidence/v0.7.0/ambient-packaged/normal-1800.png), [Fast start](evidence/v0.7.0/ambient-packaged/fast-0.png), [Fast later](evidence/v0.7.0/ambient-packaged/fast-1800.png), [Solid start](evidence/v0.7.0/ambient-packaged/solid-0.png), [Solid later](evidence/v0.7.0/ambient-packaged/solid-900.png).

## Antigravity preflight and sources

`Get-Command agy` and `where.exe agy` found no command. Public launcher locations, including `.local/bin`, npm launchers and the installed desktop-app launcher directories, did not supply `agy`. Both Antigravity desktop applications are present, but the IDE launcher is not the separate agent CLI. Consequently CLI path/version, installed ACP compatibility, account authentication, available account models and thinking levels are **unverified**. The five requested CLI commands were not executed against an invented executable. No installer, login, private endpoint, cookie or token extraction was used. [Preflight evidence](evidence/v0.7.0/antigravity-preflight.json).

Google documents `agy acp` as an editor-launched JSON-RPC stdio server. Its guide describes ACP v1, native authentication, account model/thinking options, sessions and permission requests; inherited permission rules can allow actions without a prompt. This is why receiving ACP permission requests alone cannot establish Milo's required execution boundary. Sources: [Google ACP overview](https://antigravity.google/docs/cli/acp/), [Google editor ACP guide](https://antigravity.google/docs/ide/extensions/acp).

The [headless documentation](https://antigravity.google/docs/cli/headless/) and [CLI reference](https://antigravity.google/docs/cli/reference) were reviewed. No headless execution or skip-permissions fallback was added. Setup opens the [official CLI installation/authentication guide](https://antigravity.google/docs/install?tab=cli). BrowserOS tools were unavailable in this session; official pages were read through the available web reader.

## Implemented native boundary

The dedicated adapter uses the official `@agentclientprotocol/sdk` **2.6.0 stable v1** entry point, not its experimental v2 interface. [Official library reference](https://agentclientprotocol.com/libraries/typescript). OpenCode's service was retained. CLI discovery executes only fixed read-only commands, with bounded time/output. Electron main owns an absolute executable launch with fixed `acp` arguments, `shell: false`, hidden native windows, bounded protocol frames, request deadlines and process cleanup. Stderr is drained without retaining credentials or raw protocol logs.

Initialization negotiates v1 and capabilities. Native file/terminal services, extra directories, MCP servers and terminal-auth execution are not advertised. Unsupported versions fail closed. Unknown authentication methods and session option values are rejected. Only advertised authentication methods are forwarded; their native process owns browser authorization or environment credentials. Milo does not copy OpenCode keys, accept cookies, store tokens in SQLite, or invent account profiles. Terminal-only sign-in remains an official CLI setup step, rather than executing arbitrary server-supplied arguments.

Validated preload operations cover runtime selection, detection, state, connect, authentication, configuration, cancel, permission replies and disconnect. Renderer inputs cannot supply an executable, command arguments, token, raw protocol method, arbitrary native session ID or skip-permissions flag. Credentials and subprocess streams are not exposed to web content.

## Models, thinking, runtime UX and sessions

Antigravity appears alongside OpenCode inside the existing single popover. Opening its setup screen does not change the active runtime; Use Antigravity is explicit. It has native setup state and an official guide, not fabricated models. Active native select options become single selection screens with search and the existing top Back arrow. The exact runtime option IDs and values are retained; OpenCode Build/Plan and variants are not copied into Antigravity. Changes stage locally and apply on confirmation. The adapter validates current options and attempts rollback on a partial native configuration failure; unsuccessful rollback closes the connection.

[Actual missing-CLI packaged UI](evidence/v0.7.0/antigravity-packaged/antigravity-not-installed.png) and [runtime/draft/restart facts](evidence/v0.7.0/antigravity-packaged/facts.json). [Synthetic connected-model UI](evidence/v0.7.0/antigravity-fixture-packaged/synthetic-models.png) and [exact-ID/cancellation facts](evidence/v0.7.0/antigravity-fixture-packaged/facts.json) use explicitly synthetic models and sign-in, not a Google account. The fixture caught and verified a focus fix so Escape cancels a staged choice after a screen transition.

Native Antigravity IDs are stored under a separate `antigravity.session/<chat>` record with workspace identity/path. OpenCode IDs remain in their original table and are never substituted. Reconnect uses negotiated native resume, or load when supported, and does not replay user prompts. Historical replay from load is suppressed to avoid duplicating already displayed history. Missing/unsupported resume produces an error instead of silently creating a session. Existing conversations retain their original runtime and project; changing a bound conversation requires a new chat. Cross-runtime history transfer is not supported.

## Streaming, permissions, usage and Work limitations

The adapter handles text chunks, thought/progress chunks, tool updates, output text, plans and exact file diffs. It waits for the native prompt result before reporting turn completion. Permission requests are real SDK request/reply promises with exact once/deny option IDs. Unknown, outside-session, discovery-time, unsupported, protected-file and outside-root requests fail closed; resource validation also checks existing ancestors for junction escapes. Cancel abandons pending approvals and terminates a noncooperating active turn. Process shutdown, oversized frames and protocol errors have synthetic subprocess coverage.

**Those protocol fixtures do not establish real Antigravity coding support.** The production `antigravity.prompt` operation always rejects in main, in both Chat and Work. A server's own tools may inherit preapproved permissions, and no installed interface was available to prove workspace-only execution or subagent denial. There is no UI-only bypass, dangerous skip flag, automatic approval, paid fallback, or hidden prompt replay.

Antigravity live streaming, durable executed-turn/tool history, edit refresh, command execution, unsaved-buffer conflict behavior and real permission UI remain unverified and unavailable as a production coding workflow. Native session metadata is persistent; no assistant history is fabricated. The existing Files, Monaco, Terminal, Browser, Git and dock are reused and remain available for manual/OpenCode use. No second editor, terminal or Jev routing was added.

Usage/context remains **Unavailable** for Antigravity. Milo does not substitute OpenCode's last response, cumulative usage, subscription quota, API credits or estimated price. No real Antigravity inference or calculator coding test was run: the CLI is missing, costs are unknown, and execution restrictions are not verified.

## Regression, artifacts and Git

Final verification passed **175 tests**: 94 repository/protocol-fixture tests, 2 installed OpenCode protocol tests, 35 native desktop journeys, 21 development journeys and 23 packaged journeys. Type checking, production build, native dependency verification and NSIS packaging also passed. All final suites report zero unexpected failures, flaky results, skipped tests or runner errors. The [machine-readable verification](evidence/v0.7.0/verification.json) is the authoritative record of suite counts, packaged identity, source/ASAR matching, native protocol coverage and release hashes.

Installed OpenCode **2.0.32** regression covers connection reuse, NVIDIA discovery, local-service authentication enforcement, provider-backed Allow/Deny, denied external directories, crash reconnect and same-session database restart. [Real protocol facts](evidence/v0.7.0/real-protocol.json). Its variant/streaming/approved-edit tests use an isolated localhost synthetic provider, not billed NVIDIA/Google inference: [wire evidence](evidence/v0.7.0/mock-provider-wire.json). The user's previously verified NVIDIA model remains the historical live baseline; this release did not repeat unnecessary external inference.

Application identity remains `dev.milo.desktop`; SQLite schema remains version 3. Changes are additive settings/metadata and preserve project sources, chats, OpenCode sessions, themes and layouts. Generated databases, logs and release binaries remain ignored. Packaging does not install, uninstall or overwrite the normal installed app, and testing uses disposable profiles/repositories.

Git began clean on `master`, author Venkatanaga Vaishnav Gadamsetty (`gvnagavaishnav@gmail.com`), baseline `86f281f`. Gate commits are listed above. No remote is configured, so nothing was pushed and no repository was created. The release source commit is recorded with the final results below; the accompanying evidence is committed separately.

## Manual review checklist

1. Open the v0.7.0 unpacked app or installer intentionally; retain the existing user data. Check one model chip without a trailing arrow, provider rows, full-width search, Back, keyboard navigation and cancel at your preferred font/zoom.
2. Select Aurora/Mesh, enable motion, compare Normal/Fast, then Solid. Check reduced motion and restart persistence.
3. In a new chat, open Change runtime → Antigravity. Verify the honest setup state, draft retention and unavailable context. Install/sign in through the official CLI only if desired, then recheck detection and account options.
4. Do not expect Antigravity Send or coding to work in this release. Enabling it requires a follow-up installed-version boundary audit, authorized zero/included-cost inference, and an independently verified disposable coding task with resume and permissions.
5. Verify your normal OpenCode model, Chat/Work and existing conversation continuation, then Files, editor, terminal, Git, docking and Settings.


## Final release evidence

The release source commit is `a3e20a056c2c2b486e2125885e34d7bd9edf4aea`. This source was built and tested before the evidence commit. All **106** native-tested production files match the packaged ASAR byte for byte. Packaged metadata reports Milo **0.7.0**, sandbox enabled, context isolation enabled and Node integration disabled. The packaged ACP library is **2.6.0**. Catalogue and seven-size dinosaur icon resources match their sources.

A supplementary packaged check used real installed OpenCode metadata, with **239 providers**, including connected Google and NVIDIA, without sending a prompt. It measured every provider row in both fonts at every supported zoom; minimum row height was **61.47px**, with no title/subtitle overlap. [Real provider screenshot](evidence/v0.7.0/real-providers-packaged/providers-top.png), [end of scroll](evidence/v0.7.0/real-providers-packaged/providers-bottom.png), [all measurements](evidence/v0.7.0/real-providers-packaged/facts.json).

The final animation capture measured Fast at **1.92×** Normal's elapsed cycle fraction. Pixel checks found movement in the actual main background for both settings, while Solid had **zero changed pixels**. [Pixel evidence](evidence/v0.7.0/ambient-packaged/pixel-comparison.json). [Final narrow-window capture](evidence/v0.7.0/screens/small-125-percent.png) and [final visual errors/identity](evidence/v0.7.0/screens/visual-errors.json) record the additional visual review; no renderer errors occurred.

An initial development run timed out in the newly added fixture because it replaced native handlers before the renderer was ready. The fixture now waits for the visible composer; the complete final 21-test development run passed. This was corrected in the test harness, without changing the production runtime behavior. The final package was tested afterward. A source/evidence credential-pattern scan returned no matches.

The Windows installer is an unsigned development artifact, built without installing it or modifying the normal installed release. Git remains on `master`; no remote is configured and no push was attempted. The following artifact hashes are also stored in the verification JSON.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `release/Milo-Setup-0.7.0-x64.exe` | 153,637,104 | `f319418bf4a84ed558de132af6708dc5193fa3694b8019042a8e18e6f817f786` |
| `release/win-unpacked/Milo.exe` | 249,832,448 | `32c5e32c03b3325328c05a50a97f46a014dbb781c707833e2e6bfc9df651461b` |
| `release/win-unpacked/resources/app.asar` | 219,866,316 | `d9dc8794efba2d7dbf6def33bef1eb4175fff8411f7bf48fb8c025241f57d5cd` |
| `release/win-unpacked/resources/opencode-catalog.json` | 1,798,762 | `2bc06971ab9f7ab6fffffcfb217c01f962248d1189d1492be24bdc47b2f0c92b` |
