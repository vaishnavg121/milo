# Milo — pre-manual QA and hardening

Date: 2026-11-08. Starting version: **0.5.1**, clean `master` at **`7c9f755`**. Repository and configured author were checked before edits; no remote is configured. Result: **v0.5.2**, with five reproduced defects fixed and the existing design, OpenCode adapter, themes, data and application identity preserved.

No live inference requests were sent in this task. No user questions, human authentication, physical installation, upgrade, uninstall, shortcut removal or normal-user-data changes were performed.

## Defects reproduced and fixed

| Defect | Reproduction and cause | Small correction and regression |
| --- | --- | --- |
| Final draft text lost during navigation | In the original packaged 0.5.1, type into an existing note, immediately open Settings and return: the draft is empty. Unmount cancelled the pending 300 ms save. | Persist each committed edit through the existing validated draft operation. Verify immediate navigation and restart in desktop, development and packaged builds. No database/schema change. |
| Attachment menu inaccessible by expected keys | Escape left the menu open; focus did not enter its entries. | Focus the first entry, support arrows/Home/End, close on Escape/Tab/outside pointer, and return focus on Escape. Handlers are removed on close. The same regression runs in all three builds, including 20 open/close cycles per build and zero retained tracked document listeners. |
| Last sidebar chat menu clipped | With 25 synthetic chats in a 900×640 window, the last menu extended to y=682 below its scroll region ending at y=578. | Open upward when there is insufficient room below; support Escape dismissal. The test actually renames and pins the old conversation through that menu. |
| Browser preview misaligned at application zoom | The native child-view bounds failed to match the renderer surface at 125% zoom. CSS coordinates were passed directly as window DIPs. | Convert using the trusted host zoom factor, then retain host/title-bar clamping. Do not multiply by OS display scaling again. Native/development/packaged browser journeys verify alignment at 80%, 100% and 125%, alongside isolation and navigation checks. |
| New Chat setup hid its final action | At 900×640, only about 17.5% of Send remained visible even after wheel scrolling. The setup inherited `overflow:hidden`. | Let the setup-containing panel scroll and retain the form's natural height. A wheel-driven regression requires the whole action to be in the viewport. Connected conversation layout is unchanged. |

Failures were investigated rather than blindly rerun. The original packaged artifact independently reproduced the draft loss and keyboard-menu problems before replacement. The sidebar, zoom and setup tests failed before their corrections and passed afterward. A separate apparent scaled title-bar issue was a **test/capture artifact**: a right edge measured 720.00006 against a 720-pixel viewport. A one-pixel tolerance and native Electron screenshot capture resolved that check; no speculative title-bar code change was made. The one-off workspace probe initially used form filling on Monaco's edit context; it was corrected to the application's supported keyboard editing path.

## Automated results

**91 automated checks passed**, with no failed, skipped or flaky checks in the final suites: **59 unit**, **2 installed OpenCode protocol/local-mock**, **17 desktop**, **6 development**, and **7 packaged**. TypeScript typecheck and Windows NSIS packaging passed. All final UI result timestamps are later than the final app.asar build. The separate packaged dock-preservation probe also passed against the exact final ASAR digest.

The two OpenCode integration tests use the **real installed 2.0.32 runtime** with protocol checks and a local HTTP mock. They are not new live NVIDIA tests. The successful v0.5.1 Nemotron coding evidence remains in [the previous debug report](MILO_V0.5.1_DEBUG_REPORT.md); it was not repeated or relabeled as a fresh 0.5.2 provider result. The adapter/client version, model resolution, permissions and TLS settings were not changed.

No lint command/configuration is provided by the repository. TypeScript and formatting of changed TS/TSX files were checked; no new linter dependency was introduced.

## Actual UI, screenshots and navigation

The application was launched through Electron/Playwright with isolated data, not assessed solely from source. Visual review covered the following captures under `evidence/pre-manual`; the existing suites' captures are archived under `regression-suites` before their historical v0.5.0 output paths are restored.

| Area | Captures |
| --- | --- |
| New Chat and setup | [New Chat](evidence/pre-manual/new-chat.png), [small setup scrolled to Send](evidence/pre-manual/small-setup-scrolled.png) |
| Messages, composer, long title | [Small conversation](evidence/pre-manual/small-conversation.png), [packaged conversation](evidence/pre-manual/regression-suites/packaged-ux/chat.png) |
| Projects, pinned/recent navigation | [Project](evidence/pre-manual/regression-suites/regression/project.png), [reachable history menu](evidence/pre-manual/history-menu.png) |
| Model selector, Build/Plan and actual effort | [Native selector](evidence/pre-manual/regression-suites/desktop-agent/model-selector.png), [connected controls](evidence/pre-manual/regression-suites/desktop-agent/opencode-connected.png) |
| Provider configuration/error paths | [Synthetic provider UI](evidence/pre-manual/regression-suites/mock-ui/model-picker.png); its account/TLS/auth outcomes are mocked, not human login |
| Chat/Work and attachments | [Chat](evidence/pre-manual/regression-suites/ux/chat.png), [Work](evidence/pre-manual/regression-suites/ux/work.png), [attachment menu](evidence/pre-manual/attachment-menu.png) |
| Settings and preserved Theme Studio | [125% Settings](evidence/pre-manual/scaled-settings.png), [Theme Studio](evidence/pre-manual/regression-suites/themes/theme-studio.png) |
| Terminal, Files, Git and dock | [Workspace](evidence/pre-manual/panels/workspace-terminal-files.png), [Git diff](evidence/pre-manual/panels/git-diff.png), [Files dock](evidence/pre-manual/panels/dock-files.png), [Terminal dock](evidence/pre-manual/panels/dock-terminal.png), [Git dock](evidence/pre-manual/panels/dock-git.png) |
| Isolated Browser | [Browser shell](evidence/pre-manual/regression-suites/ux/browser.png), [actual child-view content](evidence/pre-manual/regression-suites/ux/browser-content.png), [zoom measurements](evidence/pre-manual/regression-suites/ux/browser-scaling.json) |

Window checks include normal desktop dimensions, **900×640 DIPs**, long conversation titles, collapsed/expanded sidebar and **125% application zoom on the host's 150% display scaling**. Browser geometry additionally checks 80%/100% zoom. Modal dialogs, scrollable details, the composer and window controls were inspected; physical multi-monitor changes remain manual acceptance work.

Existing journeys exercise new/open projects, project associations, new chats, recent navigation, rename, pin/unpin, search, native delete confirmation/cancel, Settings, Chat/Work, themes and restart. Pickers and confirmation responses point only to disposable fixtures; this is not a claim of human operation of Windows file dialogs. Existing messages/projects retain their source paths and associations. Removing project metadata does not delete source files.

## Models and connection diagnostics

The fresh [metadata-only inventory](evidence/pre-manual/metadata.json) contains **8,830 unique provider/model identities**, **51 configured entries** (22 NVIDIA, 29 Google), and **71 entries with reported variants**. Identity and variant arrays were checked for missing/duplicate values. Configured/unconfigured states remain distinct. Nemotron exposes actual `none` and `thinking` variants; Default remains separate. Unsupported effort choices are not invented.

This inventory comes from a fresh isolated Milo repository: 51 CONFIGURED and 8,779 SETUP_REQUIRED entries are metadata states, not inferred successful authentication or inference. It does not clear the normal installation's saved verification history. [Public service comparison](evidence/pre-manual/service-comparison.json) confirms installed/shared/managed server and client compatibility without credential values or raw config exports.

Deterministic tests cover model selection, cancel preserving the previous choice, setup-required indicators, native variants, Build/Plan/custom primary configuration, attribution, streaming/completion, approval/denial, cancellation, same-ID recovery, errors and Test Connection retry recovery/deadline classification. No catalogue-wide inference, paid/unknown-price request, Codex runtime, Jev key or extra agent integration was used.

## Attachments and workspace

Synthetic attachment tests cover text/code, PNG/image preview, PDF signature and modality checks, DOCX text preprocessing, explicitly selected ZIP entries, unsupported/binary/oversized inputs, removal, actual File-derived drop, PNG paste, fabricated File-path rejection and reopened history. ZIP cases include traversal, absolute/drive paths, symlinks, duplicates, encryption, unsupported compression, bounds/checksum errors and expansion/ratio limits. Originals remain untouched; staging does not transmit data. Local-mock wire evidence verifies transmission only after an explicit prompt. Real provider image/PDF ingestion was not invoked during QA.

Real workspace journeys verify explorer creation/rename/deletion in disposable repositories, Monaco edits, conflicts and unsaved-change confirmation, PowerShell/ConPTY input/output, Git status and bounded read-only diffs, resizers, workspace switching/reopening, local Monaco workers and shutdown. The packaged build runs via `milo://app` without a development server.

The separate [packaged dock probe](evidence/pre-manual/panels/verification.json) uses a synthetic Python file and harmless PowerShell output. It opens/closes Files, Terminal and Git **15 times**, retaining the unsaved Monaco buffer, conversation draft and original live terminal. The owned PowerShell PID is confirmed gone after application shutdown. The Git dialog displays the on-disk original while Monaco retains the unsaved buffer, as expected. There were no renderer errors in that probe.

## Reliability, security and performance

No main-process crash or unhandled renderer error was observed in the final passing runs. Native protocol tests confirm authenticated managed-service identity, duplicate connection reuse, crash reconnection and same-ID database restart; workspace tests check owned process shutdown. The repeated menu test verifies balanced document-handler cleanup. These are bounded checks, not an exhaustive long-duration leak/soak guarantee.

One isolated cold launch reached the ready interface in **873 ms** on this host. The early four-process working-set snapshot totals approximately **417.6 MiB**, including GPU and utility processes. This is a point measurement, not a controlled benchmark or evidence of long-term memory stability. Process-level figures and display scaling are retained in [performance-facts.json](evidence/pre-manual/performance-facts.json).

IPC sender/schema checks, denied privileged navigation, sandbox/context isolation, browser separation, no Node/Milo bridge in preview content, denied browser permissions/popups/downloads, workspace boundaries, Chat deny-all and Plan edit denial remain covered. No TLS bypass, trust-store change, global security weakening, production updater or secret store was introduced. Public evidence was reviewed for credential-shaped values; raw local logs, databases and release binaries remain ignored.

The patch adds no migration or storage schema changes: schema v3, `dev.milo.desktop`, `%APPDATA%\Milo`, source-project ownership, saved Theme Studio settings and data-preserving uninstall remain intact. All mutation/destructive tests used isolated Milo data and owned temporary directories. The installed user's application, shortcuts and settings were not modified.

## Release and remaining limits

Unsigned installer: [Milo-Setup-0.5.2-x64.exe](release/Milo-Setup-0.5.2-x64.exe), **153,469,121 bytes**, SHA-256 `14da543b73eac230432c548938256c7ed673cd5cbf854fc0d7ac884d9413ea37`. Runnable executable: [release/win-unpacked/Milo.exe](release/win-unpacked/Milo.exe); keep its entire directory together. Absolute paths are `C:\Users\gvnag\Documents\ChatGPT\Milo\release\Milo-Setup-0.5.2-x64.exe` and `C:\Users\gvnag\Documents\ChatGPT\Milo\release\win-unpacked\Milo.exe`. Full results and ASAR/catalogue digests are in [verification.json](evidence/pre-manual/verification.json).

The NSIS build and packaged executable were verified, but **physical installation, upgrade and uninstall were deliberately not run**. Existing installation guards remain unchanged and were not bypassed. No publication, updater activation or new remote was performed.

Remaining limits: human OAuth/API-key entry and billing-account identity are not automated; the earlier Gemma-specific timeout is unresolved and was not reprobed; no fresh live provider success is claimed for this patch. Attachment snapshots remain plaintext with no retention/garbage-collection UI. Browser preview is a basic isolated viewer. Existing HTTP session concurrency limitations remain. An empty, unsaved local-note conversation reopens on the OpenCode setup choice; selecting Local notes reveals its retained draft. That view-choice limitation is not data loss. Physical multi-monitor transitions and subjective typing/visual preferences require personal acceptance.

## Short manual acceptance checklist

- On your usual monitor(s), check text size, theme, keyboard/clipboard feel and resizing with your own preferences.
- In your normal account context, verify any required native OpenCode sign-in/account identity and one harmless task in a scratch project; review approval, Stop and restart behavior. Use only a model/request you authorize.
- When you choose to install/upgrade, review Windows' unsigned-app handling and confirm your existing chats/projects/themes remain present. Respect the installation guard; do not bypass it or uninstall merely to run this checklist.

## Git delivery

Final verified source commit: **`30bdafee5e4ec02dee075292092680de8f56f905`** on `master`. A documentation/evidence-only follow-up records its exact identity and artifact hashes and removes a redundant intermediate screenshot; packaged runtime code is unchanged. No remote is configured, so no push was attempted or claimed. The final tree is left clean for manual review.
