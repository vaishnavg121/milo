# Milo v0.6.2 · Composer selection, context and docking

**Historical first implementation — superseded by [the picker/docking correction](MILO_V0.6.2_CORRECTION_REPORT.md). The local v0.6.2 installer has been rebuilt; use the correction report for its current hash and behavior.**

The v0.6.1 design remains the foundation. This release replaces ordinary centered model selection with one composer-anchored flow, adds a conservative context indicator, and extends the two-pane workspace with real edge docking. OpenCode 2.0.32, Dino branding, existing SQLite schema v3 and application identity remain unchanged.

## Selection flow

- Model, agent and effort chips open the same nonmodal popover at the relevant step. A connected model chip goes straight to searchable models, with provider selection one click away. OpenCode/runtime, provider, model, primary agent and effort steps retain pending choices when moving backward or forward.
- Changes remain local until **Apply selection**. Escape, outside click and Close discard pending changes. Draft text and attachments stay in their original composer. Focus returns to the trigger; keyboard focus, arrow navigation and reduced-motion behavior are covered.
- Disconnected selection opens the runtime step. Connect OpenCode uses the existing workspace/service implementation; failure offers Retry. Success continues to models without reopening the picker. Setup / Diagnostics opens existing Settings when supplied by the conversation. Detailed metadata/authentication stays behind an explicit details action; the normal picker has no centered modal or overlay.
- Providers and project eligibility come from OpenCode. Configured, Favorites, Recent and All models remain available. Search is debounced; models load incrementally in existing 60-entry API batches and render a bounded virtual window of at most fourteen rows, with scrolling rather than pagination.
- An unavailable entry offers **Configure & Select** through the existing native OpenCode authentication launcher, followed by explicit refresh and review. Credentials are never collected by the renderer. Configuration does not silently apply a selection or run an inference probe.
- Readiness separates configured authentication, project eligibility and dated inference evidence. A saved credential alone is never labeled Verified. The composer retains provider/model, agent and effort chips, with truncated names, full tooltips and runtime/connection status. There is no additional configuration row above the chat.

## Exact variants

Resolved native `ModelInfo.variants` remains authoritative; no SDK migration or prompt rewriting was introduced. Default sends no explicit variant and retains the configured OpenCode/provider behavior. Unsupported effort is cleared in the pending selection, explained there, and becomes Default only on Apply. Existing response attribution remains intact.

The real installed v2.0.32 service was exercised against an isolated localhost compatible-provider fixture with synthetic credentials:

| Fixture      | Resolved explicit variants        | Result                                                                                                                           |
| ------------ | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| effort-model | low, medium, high, deep-review    | Exact IDs and provider-specific request bodies verified, including custom deep-review. Default retains the configured base body. |
| mixed-model  | medium, high, none, custom-budget | Native generated levels coexist with custom overrides; None and custom-budget reach the wire.                                    |
| plain-model  | none                              | Default-only selection; no invented effort value.                                                                                |

The UI additionally covers None/Medium/custom-deep, a custom primary agent, model-switch invalidation, back navigation and cancellation. These fixture names are synthetic, not claims about current public provider offerings. [Native wire evidence](evidence/v0.6.2/mock-provider-wire.json). [Official model reference](https://opencode.ai/docs/models).

## Context provenance and limits

The installed HTTP SDK already provides resolved `ModelInfo.limit.context`, individual assistant-message `tokens`, completion timestamps, model attribution and compaction message status. Milo exposes only this bounded public metadata. It does not expose provider headers or raw provider-state objects.

The indicator uses the **last completed individual response**, with input + cache read + cache write + output as an approximate last-response footprint. Reasoning is displayed separately and is not added again. It never sums the conversation or uses cumulative `SessionInfo.tokens` as current context. The popup includes selected model, resolved window, reported token fields, timestamp, source and known compaction status.

This is deliberately labeled **Last** / approximate rather than an exact live measurement. Pending drafts, subsequent input, streaming and compaction may change the effective context. Newer user/assistant/compaction/model-switch messages mark the old footprint stale; disconnected/running sessions and a nonempty draft also show stale status. A different selected model hides the old percentage. Switching sessions starts from that session's own reconciled telemetry. Missing, invalid or all-zero counters show **Context unavailable**, never a fabricated zero measurement. Positive usage below one percent reads **<1%**.

The [ACP usage interface](https://opencode.ai/docs/cli/acp) was investigated. Its usage_update is a separate ACP transport; Milo retains its working HTTP SDK rather than migrating just for this indicator. It does not claim to consume ACP usage_update. [Compaction documentation](https://opencode.ai/docs/compaction) explains why earlier counts cannot be treated as exact after a summary. Compaction status here comes from available native message metadata, not an invented completion signal. If that metadata is absent, status remains Unknown.

The localhost wire test verifies actual native response metadata (2 input + 2 output, 4 last-response tokens) and an 8192-token resolved window. UI tests separately inject 24.2k / 128k, stale compaction, sub-one-percent, model-switch and unavailable fixtures. Historical totals of 999999 tokens in that UI fixture must not appear as context usage. Provider billing, subscription quota and rate limits remain separate. No inference request is made to update the indicator.

## Drag-and-drop workspace

The existing structured layout remains a bounded split tree: one horizontal/vertical root and at most two persistent pane groups. Existing v0.6.1 layouts without pane IDs load additively; groups acquire stable IDs without a database migration.

- Drag a tab to a pane center to group it, or to Left/Right/Top/Bottom to place it in a split. Visible labeled targets and a restrained preview show the pending drop. Headers show an insertion marker during reordering.
- Empty source groups collapse. Moving the only tab cannot destroy the final group. A drop requiring a third pane is rejected with an explanation; merge groups or move a group's last tab first. Existing tabs are never silently redistributed to simulate another split.
- **Undo docking** retains up to ten recent drag arrangements in-process. Opening/closing tabs or changing workspace clears incompatible undo history. It restores layout, not a closed process.
- Existing keyboard resizing and tab actions remain available; Split Left/Up add alternatives to Split Right/Down, Move to Other Pane and Move Left/Right. Main Chat/Work, sidebar and internal dividers retain independent sizing and persistence.
- Tab/content keys remain stable during movement. Real tests drag an unsaved Monaco file into another group, reorder it and undo while checking its exact model URI and text. They drag a real running PowerShell terminal to every edge and through center grouping while checking its original PID. Moving is distinct from closing; safe-close prompts and reopen-without-execution remain covered.
- The existing native browser is hidden while drop targets or composer popovers are open, avoiding native-surface overlap. Its page, sandbox and independent zoom remain intact. Git stays read-only. Multiple independent browser instances and arbitrary nested panes are not introduced.

Graphite surfaces, Dino identity and saved themes remain. Popovers use 16px corners, related controls use smaller matching radii, and transitions are 140ms with reduced-motion overrides. The Settings organization is unchanged.

## Screenshots

| Area            | v0.6.1 baseline                                                          | v0.6.2 packaged evidence                                                                                                                                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Picker          | [Centered selection](evidence/v0.6.1/packaged-ux/quick-model-picker.png) | [Runtime](evidence/v0.6.2/selection-packaged/runtime.png), [providers](evidence/v0.6.2/selection-packaged/providers.png), [models](evidence/v0.6.2/selection-packaged/models.png)                                                                                                                             |
| Agents / effort | [Separate effort popup](evidence/v0.6.1/packaged-ux/effort-picker.png)   | [Agent step](evidence/v0.6.2/selection-packaged/agents.png), [effort step](evidence/v0.6.2/selection-packaged/effort.png), [setup](evidence/v0.6.2/selection-packaged/configure.png)                                                                                                                          |
| Context         | Previously unavailable                                                   | [Context detail](evidence/v0.6.2/selection-packaged/context.png) · synthetic UI metadata                                                                                                                                                                                                                      |
| Docking         | [Two panes](evidence/v0.6.1/daily-packaged/editor-terminal.png)          | [Drop targets](evidence/v0.6.2/daily-packaged/drop-preview-right.png), [left](evidence/v0.6.2/daily-packaged/docking-left.png), [right](evidence/v0.6.2/daily-packaged/docking-right.png), [top](evidence/v0.6.2/daily-packaged/docking-top.png), [bottom](evidence/v0.6.2/daily-packaged/docking-bottom.png) |
| Retained tools  | [Browser/Git](evidence/v0.6.1/daily-packaged/browser-git.png)            | [Native Browser/Git](evidence/v0.6.2/daily-packaged/browser-git.png), [restored layout](evidence/v0.6.2/daily-packaged/restored-layout.png)                                                                                                                                                                   |

Native Browser/Git captures target only the test-owned HWND with process validation and PrintWindow; no desktop copying is used.

## Verification and package

**110 automated checks passed**: **66 repository/unit**, **2 installed OpenCode protocol/local-wire**, **21 native desktop**, **10 development**, and **11 packaged**. Final suite reports contain zero failures, skipped or flaky tests. TypeScript, production build and NSIS packaging pass. An additional packaged native-input probe verifies Ctrl+Plus/Minus/0, Ctrl+wheel and zoom persistence; final packaged screenshot capture records no renderer errors.

All **106 production files** match the native-tested build and final ASAR byte for byte. Packaged tests ran after the final ASAR was created. Packaged catalogue, seven-size Dino ICO and app identity checks pass. [Full verification and hashes](evidence/v0.6.2/verification.json).

Installer: [Milo-Setup-0.6.2-x64.exe](release/Milo-Setup-0.6.2-x64.exe), **153,429,609 bytes**, SHA-256 `9c57cc8edb886528d4ac2ac17d548c721339d822b5e94f40808f95b48b83d5fa`. The complete [win-unpacked folder](release/win-unpacked/) can run directly through Milo.exe; keep the folder intact.

The suites cover native service discovery, session create/resume and exact identity, per-response attribution, Build/Plan and approvals through a localhost fixture, mocked streaming/denial/cancellation, projects/chats/attachments, local notes, Monaco, PowerShell, Git, isolated browser, themes, draft/layout restoration, real divider dragging, all docking edges and reordering. Popup visibility is checked at 80%, 100%, 125% and 150% app zoom; reduced motion and a 900×640 window are covered. Existing readability matrices exercise 100%, 125% and 150% per-process Chromium device scale on Windows at zoom extremes. Global Windows scaling and three physical monitor configurations were not changed or claimed.

All automated work uses disposable directories and Milo data roots. The normal app remains `dev.milo.desktop`, normal data remains `%APPDATA%\Milo`, and schema v3 is unchanged. Dependencies, TLS verification, publishing settings and installer safeguards are preserved. The installed Milo was not overwritten or uninstalled. No public repository or release was created.

No paid, unknown-price or external provider inference was run. The earlier verified NVIDIA baseline remains historical v0.5.1 evidence; this release does not claim a new live NVIDIA coding run. Existing Gemma-specific provider troubleshooting remains outside this UI milestone.

## Remaining limits and manual review

- Context is a last-response estimate, not a provider-authoritative measurement of every currently effective token. Some providers omit counters; these remain Unknown. Compaction can invalidate counts until another response supplies usable metadata. Quotas and billing are not inferred.
- Two panes and one existing native browser surface remain the limits. A third-leaf edge drop is refused. Undo is in-process and bounded, not a persistent layout history.
- Existing terminal/file limits remain. Layout survives restart; running shells and unsaved editor contents are not silently recreated after exit. The existing close/discard protections remain in force.
- Native OAuth/account sign-in is verified through a synthetic launcher fixture; no real sign-in or external model probe is repeated. The installer is unsigned; physical installation/upgrade/uninstall is left for manual review. Existing large Monaco bundle advisories and transient ResizeObserver notices during resizing remain; unexpected errors fail journey assertions.

Manual checklist:

1. Open the packaged folder or review the installer. Inspect a new and an existing conversation without sending a prompt.
2. Open model, agent and effort chips; move backward, search, cancel and Apply. Check configured providers and exact supported variants. If disconnected, connect within the same flow.
3. Inspect Context before/after an intentionally authorized task if desired. Confirm Unknown/Last/stale labels rather than account quota claims.
4. In a disposable workspace, drag a dirty editor and a running terminal to center and each edge. Reorder tabs, undo, resize both dividers, close safely and restore the layout after restart.
5. Try zoom extremes and reduced motion, and check Browser/Git alongside the composer popup. Existing user data should remain available.

## Git delivery

Tested source commit: `46ed9bd3f260bed16278bcd1e4995149c4d73866` on the existing default branch `master`. Author: Venkatanaga Vaishnav Gadamsetty (`gvnagavaishnav@gmail.com`). This report and verification evidence are recorded in a separate documentation commit after that source commit. The final delivery check verifies a clean working tree.

No Git remote is configured, so no push was performed and no repository was created. Release binaries remain ignored local artifacts. The packaged build is ready for manual review; the existing installation was not changed.
