# Milo v0.6.1 · Daily-use chat and dockable workspace

Milo now uses a wider, readable conversation and a compact composer with its execution controls inside the input container. Work tools support movable tabs, two resizable panes, horizontal/vertical splits and temporary maximization. Existing OpenCode execution, data, permissions, attachments, Theme Studio and Dino Prompt identity remain in place.

## Conversation and composer

- Message and composer content can reach **980 CSS pixels**, with responsive side margins. The native maximized-window journey measures an actual 980-pixel message column.
- Messages use 16px text (15px at smaller widths), readable Markdown headings/lists, 14px code blocks and 12px secondary labels/timestamps. Navigation is 14px; work tabs are 13px. New editor and terminal defaults are 14px; existing explicit font-size preferences remain respected.
- The input starts at one line, grows to 160px and scrolls internally beyond that. Attachments, provider/model, primary agent, supported effort, connection indicator and Send/Stop share its bottom toolbar. The obsolete row above the messages is removed.
- Enter sends/saves when the existing Enter preference is enabled; Shift+Enter adds a newline and Ctrl+Enter always submits. Drafts remain persisted through navigation and mode changes. Agent and effort controls use themed, keyboard-accessible popovers; long model names truncate with a tooltip.
- Readiness remains a small colored indicator with accessible text. Exact IDs and diagnostics remain in the detailed picker and AI & Agents settings. Disconnect is available there; saved sessions resume through an explicit action, preserving their original ID without replaying a prompt.

## Reasoning variants

The installed first-party `@opencode/client@2.0.32` exposes `ModelInfo.variants` after native project/provider configuration has resolved. Milo uses those exact IDs. It does not infer selectable levels from a model name or inject reasoning instructions into prompts. Default sends no explicit variant and preserves the configured provider/model behavior. Switching models clears an unsupported variant to Default and shows a notification.

This follows the [official OpenCode model documentation](https://opencode.ai/docs/models), which describes variants as model-specific options and supports configuration overrides. The installed resolved catalogue is authoritative for this release. A reasoning toggle alone did not add `none` for the local compatible-provider fixture; an explicitly configured `none` variant did. No unsupported level was added to compensate.

Actual v2.0.32 service tests use an isolated localhost HTTP provider and synthetic credentials:

| Configured fixture | Resolved explicit IDs                     | Verified behavior                                                                                                             |
| ------------------ | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `effort-model`     | `low`, `medium`, `high`, `deep-review`    | Low/Medium/High and custom ID reach real native requests. Default retains the fixture's configured base body.                 |
| `plain-model`      | none                                      | Default only; request has no fabricated reasoning effort.                                                                     |
| `mixed-model`      | `medium`, `high`, `none`, `custom-budget` | Generated effort IDs coexist with explicit overrides. None/custom-budget reach the wire with their exact session attribution. |

UI fixtures additionally cover supported-list changes, Default-only choices, cancellation, reset feedback, Build/Plan and popup placement. Fixture models are not claims about NVIDIA or Google's current public offerings. Historical per-response model/agent/variant attribution remains unchanged. [Wire evidence](evidence/v0.6.1/mock-provider-wire.json).

## Dockable work tools

Tools open on demand. Each workspace has a structured tab/pane arrangement rather than a collection of hardcoded visibility flags. Files, individual file editors, independent terminal tabs, the isolated browser and read-only Git can be arranged in **two panes**.

- Drag the main Chat/Work separator or sidebar edge; separators also support keyboard resizing. Internal splits support both directions and draggable/keyboard dividers, with practical minimum sizes.
- Use a tab's actions for **Split Right**, **Split Down**, **Move to Other Pane**, **Move Left/Right**, **Maximize Pane** or **Close**. Drag tabs to reorder or move between panes.
- Maximize the work area or one pane temporarily, then restore the prior arrangement. Narrow or short windows use stacked/focused layouts; closing Tools returns to the conversation.
- Layout, ratio, open tabs and a bounded closed-tab history are stored per workspace through validated existing preferences. Sidebar and main divider sizes also persist.
- Monaco instances remain mounted after first use when tabs move or hide. The journey checks the same model URI and unsaved text before/after movement, saves through the existing conflict-aware path and confirms cancelled close preserves a dirty file.
- Terminals retain their real PIDs while hidden or moved. Closing a running terminal requires confirmation. Reopening a closed terminal tab starts no process and replays no command. Existing native limits still apply.
- The browser uses the existing single sandboxed native surface. Moving/hiding/reopening its tab preserves the in-process page; its address synchronizes with the retained page without overwriting an address being edited. Dialogs/popovers hide the native surface to prevent overlap. Browser page zoom stays independent of Milo zoom. Git remains read-only.

The full legacy workspace remains available with Ctrl+Shift+W. It shares the existing buffer service and operations; no new coding runtime, provider implementation or agent orchestration was introduced.

## Fonts, solid styling and zoom

The default uses solid neutral graphite, subtle separators and the existing restrained accent. No ambient animation or gradient is enabled by default. Saved Theme Studio palettes/effects remain available and are not reset. Settings retains its existing sections; General gains a small system-font preference (System UI, Segoe UI, Arial), with no bundled font dependency.

Application zoom uses Electron `webContents.setZoomFactor` and persists 80%, 90%, 100%, 110%, 125% or 150%. Ctrl+Plus, Ctrl+Minus, Ctrl+0 and Ctrl+wheel operate on Milo; an additional packaged native-input probe verifies 90%, reset, Ctrl+wheel to 110% and persisted state. The wheel handler leaves Monaco/terminal interactions to those tools. The embedded browser has a separate WebContents and is not unexpectedly zoomed with the application.

Readability checks exercise 100%, 125% and 150% **per-process Chromium device scales on Windows**, each at 80%, 100% and 150% app zoom. The viewport is approximately 900×640 DIPs; Windows frame rounding can add one or two pixels. The tests assert no horizontal overflow, no welcome/composer overlap, visible actions, one control group, multiline draft retention and reachable focused tools. The largest empty-composer height in the final desktop matrix is about 133 CSS pixels. Maximized-window journeys separately cover 125% app zoom, font selection and restart. Global Windows display settings were not changed; this is not a claim of testing three physical monitor configurations.

## New-chat/session clarity

The selected OpenCode session is workspace-global, while conversations have their own associations. Rendering now explicitly filters messages to the current chat and preserves that association. A regression fixture leaves an older response in the selected session, opens New Chat and confirms that the new conversation is empty.

A bound conversation could retain the database title `Untitled chat`, which the old UI displayed as New chat even when it had history. Bound conversations now use their actual first user line or an explicit OpenCode-conversation fallback. The original session mapping is retained. Local notes also derive new titles from the first nonempty line. Non-default user titles are never overwritten. No model call is used for naming. The existing synchronous creation/launch guards remain covered by the one-chat startup and one-chat-per-shortcut assertions.

## Before/after screenshots

| Area                    | v0.6.0                                                                  | v0.6.1                                                                                                                                                                |
| ----------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New chat/composer       | [Before](evidence/v0.6.0/new-chat.png)                                  | [Final packaged screen](evidence/v0.6.1/screens/new-chat.png)                                                                                                         |
| Readable conversation   | [Before](evidence/v0.6.0/conversation.png)                              | [980px column](evidence/v0.6.1/daily-packaged/full-width-chat.png)                                                                                                    |
| Work tools              | [Single focused tool](evidence/v0.6.0/packaged-ux/work-editor.png)      | [Two editors](evidence/v0.6.1/daily-packaged/split-editors.png), [Editor + Terminal](evidence/v0.6.1/daily-packaged/editor-terminal.png)                              |
| Browser/Git             | [Previous browser dock](evidence/v0.6.0/ux/browser.png)                 | [Native Browser + Git](evidence/v0.6.1/daily-packaged/browser-git.png)                                                                                                |
| Model controls          | [Top control row](evidence/v0.6.0/desktop-agent/opencode-connected.png) | [Integrated composer](evidence/v0.6.1/packaged-agent/opencode-connected.png), [effort popover — synthetic UI metadata](evidence/v0.6.1/packaged-ux/effort-picker.png) |
| Small/high-scale window | [Before](evidence/v0.6.0/small-125-percent.png)                         | [150% scale + 150% app zoom](evidence/v0.6.1/readability-packaged/scale-1.5-zoom-150.png)                                                                             |

Stage captures were checked during implementation; final release captures are linked above. Native Browser/Git capture uses `PrintWindow` against the test-owned HWND and verifies its process ID. It does not copy the desktop; renderer-only Electron screenshots omit the separate native browser surface.

## Verification and package

**104 automated checks passed**: **63 repository/unit**, **2 installed OpenCode protocol/local-wire**, **20 desktop**, **9 development**, and **10 packaged**. Final suite reports contain no failed, skipped or flaky checks. TypeScript and NSIS packaging passed. An additional packaged probe verified Ctrl+Plus/Minus/0, Ctrl+wheel and persisted zoom. Final packaged screenshot capture recorded no renderer errors.

The final package matches all **106** production files from the native-tested build byte for byte. Packaged tests ran after the final ASAR was built. Source catalogue and Dino ICO match their packaged resources. Full results and hashes are in [verification.json](evidence/v0.6.1/verification.json).

Installer: [Milo-Setup-0.6.1-x64.exe](release/Milo-Setup-0.6.1-x64.exe), **153,425,586 bytes**, SHA-256 `1f5769407da90632b18c76e47ca028ecf7bcbc90fbc61abe21d04369c55d62d5`. The complete [win-unpacked folder](release/win-unpacked/) can be run directly via Milo.exe; keep its files together.

The suites cover projects/chats, local SQLite, draft and attachment persistence, discovery, native Build/Plan/variants, exact session resume, mocked streaming/approvals/denial/stop, Monaco, native PowerShell, Git, browser isolation/geometry, themes, multi-tab/split behavior, actual separator dragging, zoom/font persistence and laptop-scale rendering. All use disposable workspaces and data roots.

No external provider inference or paid-model test was run. The verified NVIDIA coding baseline remains the prior v0.5.1 evidence. This milestone verifies native session/protocol compatibility and local mock-wire execution; it does not claim a new live NVIDIA coding run. Credentials remain in OpenCode, and no TLS bypass was used.

The normal app identity remains `dev.milo.desktop`, normal data remains `%APPDATA%\Milo`, and SQLite remains schema v3. Existing preferences are merged additively. There is no new updater or publishing configuration. Existing installed Milo and normal user data were not overwritten, opened as fixtures or uninstalled.

## Remaining limits and manual checklist

- Two tool panes are supported; arbitrary nested IDE layouts and multiple independent native browser tabs are outside this release. File buffers retain the existing twenty-file limit; the native terminal service retains its existing limits.
- Layout/tab placement survives restart. Running shells and unsaved editor contents are not silently recreated after exit; the existing close/discard protections remain in force. Browser documents are retained in-process, not automatically reloaded from the internet on app launch.
- The complete legacy workspace is denser than the new dock. Dense provider metadata stays in Settings. Known transient ResizeObserver loop notices can occur during rapid Monaco/terminal resizing; unexpected renderer errors fail the new journey checks. Large bundled Monaco chunks retain the existing build-size advisory.
- One intermediate development run hit a workspace/teardown timeout. Test cleanup now accepts only its own disposable fixture close confirmation so an earlier failure cannot be masked. The isolated traced journey and final full nine-test development suite passed; no product defect was reproduced from that timeout.
- The installer is unsigned. Physical installation, upgrade/uninstall and native account/OAuth interaction were not repeated. No release was published. The older Gemma-specific provider timeout remains unresolved.

Manual review:

1. Open the packaged app, check a new chat and an existing named conversation, then choose a configured model/agent and its actual effort choices.
2. If desired, deliberately submit one task using the known working NVIDIA model and normal approvals. No live request is needed merely to inspect this release.
3. Open two files and two terminals in a disposable workspace. Drag the main/internal dividers, move tabs, split right/down and maximize/restore. Confirm dirty edits and running shells survive hiding tools.
4. Try Browser + Git; verify the browser stays isolated and Git has no write actions. Close/reopen a tab.
5. Change font and app zoom, leave a draft, restart and inspect the restored conversation/layout. Explicitly resume the saved OpenCode session and confirm its original identity.

## Git delivery

Tested source commit: `d3f3ce0fe3fa0906de0f5e2b79936a89af0b7146` on the existing default branch `master`. Author: Venkatanaga Vaishnav Gadamsetty (`gvnagavaishnav@gmail.com`). This report and its verification evidence are recorded in a separate documentation commit after the source commit. The final delivery check verifies a clean working tree.

No Git remote is configured, so no push was performed and no repository was created. Release binaries remain ignored local artifacts. The packaged build is ready for manual review; the existing installation was not changed.
