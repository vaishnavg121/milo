# Milo v0.5.0 — OpenCode reliability audit and chat-first desktop

Status: **implemented; automated release verification recorded below; live NVIDIA inference remains unverified**. No paid, unknown-price, Google or Vertex inference was run. A configured NVIDIA model reporting zero input/output price timed out in both Milo and an equivalent native OpenCode CLI request. TLS validation remained enabled. This report separates metadata, mocked providers, real OpenCode protocol/tool execution and live inference.

## Gate A — complete metadata and bounded live audit

The disposable-project audit enumerated **239 provider integrations**, **8,830 discoverable model entries**, **103 native project catalogue entries**, **51 configured/enabled entries** (22 NVIDIA and 29 Google), and **Build / Plan** primary agents. Public metadata reported NVIDIA key authentication and Google environment authentication. A configured Vertex connection was not confirmed for this audit project; it was not assumed usable or tested. No credential value, raw configuration, secret-bearing credential-list endpoint or browser cookie was read.

[Every model's report](evidence/v0.5.0/model-audit.json) includes exact provider/selectable/API model IDs, authentication metadata, project eligibility, actual capabilities/variants, live-attempt/skip status, result and verification time where measured. The dated public catalogue remains separate from project metadata. Broader catalogue presence does not establish credentials or usability; disabled/unconfigured/unknown models remain distinguishable. The full public snapshot contains 8,943 models; filtering to installed integrations and overlaying project IDs explains the different combined count.

The user restricted live verification to configured models without monetary cost. The only live model tested was **NVIDIA `google/gemma-4-31b-it#none`**, whose native metadata reported $0 input and output price. Tests were sequential and bounded: one Milo/API Build prompt, one native CLI Plan comparison, then an exact native CLI Build comparison. Each allowed 60 seconds, with three prompt submissions in total and no paid fallback. Provider-internal retries/billing were not exposed; catalogue $0 is not a subscription quota or billing guarantee. Google, Vertex, all other configured choices and the broader catalogue were metadata-only.

| Request | Actual outcome |
| --- | --- |
| Milo/API, NVIDIA Gemma, Build, `none` | No first text or completed response within 60 seconds; `request_timeout`; auth still configured |
| Native standalone CLI, same model/variant, Plan | No output within 60 seconds; this first comparison differed in agent |
| Native standalone CLI, same model/variant, Build | No output within 60 seconds; equivalent agent/model/effort also timed out |

See [bounded comparison evidence](evidence/v0.5.0/free-nvidia-comparison.json). This establishes a timeout in both paths, not a NVIDIA-specific root cause or proof that every normal OpenCode project behaves the same. No successful live coding/follow-up or live NVIDIA response is claimed. Earlier `SELF_SIGNED_CERT_IN_CHAIN` remains a separately classified TLS problem, not a credential error; the latest timeouts did not establish a certificate cause.

A reproducible diagnostic false-negative was fixed: a completed nonempty response with the requested provider/model/agent/variant now counts as successful inference even if it does not echo an exact sentinel. Records include first-text/completion latency and available token/cost fields. Request deadlines are passed to the SDK, cancellation is distinct, and owned test sessions are interrupted/removed or the managed service is closed if cleanup cannot be confirmed. Tests may include OpenCode project instructions, but all tools are denied. No prompt is replayed after reconnect.

Settings → AI & Agents → Models & Diagnostics exposes the complete report with search/provider/status filters, project eligibility, actual variants, last inference attempt, last success, timings and errors. Its six health states are **VERIFIED** (success within 24 hours with current public connection facts), **CONFIGURED**, **SETUP_REQUIRED**, **UNAVAILABLE**, **ERROR** and **UNKNOWN**. Authentication remains a separate field. Historical verification is retained after failure or public account/config changes. Completed failures from ordinary agent runs also update health; rereading old history cannot overwrite a later result. Error diagnostics distinguish credentials, model access, rate/credits, TLS/network, local service failure, request/stream timeout and cancellation where the API provides enough evidence.

An explicit batch proposal lists selected models, per-model timeout and total time budget before consent. Main validates the entire batch before inference, refuses paid/unknown-price, unconfigured, disabled or non-text choices, rejects duplicates, runs sequentially and supports cancel. Ordinary `pnpm test:opencode` runs only protocol/local-mock tests. The separately gated `test:live-zero` requires `MILO_LIVE_ZERO_PRICE=1` and explicit authorization; it is not part of packaging.

## Gate B — actual session configuration

The composer orders **OpenCode runtime → inference provider/model → primary agent → supported reasoning variant**, with a detailed provider-filtered model browser. OpenCode and NVIDIA/Google are explicitly different layers. Project-available choices are prioritized; broader All/Favorites/Recent/Setup filters remain accessible. Clean rows use small accessible status indicators, with exact identifiers, capabilities and reported price in details. Pricing is not presented as subscription quota.

Build, Plan and dynamically discovered primary-capable custom agents use the actual backend. Subagents are excluded. Model, agent and effort remain independent in the same remote session. Agent-specific configured defaults are displayed as defaults; OpenCode v2 retains the explicit session model. Unsupported variants are rejected; a model change retains an effort only when the new model reports it. Default and the genuine `none` variant remain distinct. Response attribution persists the actual provider/model/agent/variant and is not relabeled after later switches.

| Model/configuration | Actual metadata or execution proof |
| --- | --- |
| NVIDIA `google/gemma-4-31b-it` | `none`, `thinking`; no fabricated Low/Medium/High |
| NVIDIA `google/diffusiongemma-26b-a4b-it` | `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max` from native metadata |
| Isolated custom HTTP fixture | Real OpenCode sent Low, Medium and High `reasoning_effort`/body markers and API alias `fixture-wire-id` |
| Custom primary fixture | Real custom-agent system configuration reached the actual HTTP request |
| Build fixture | Actual read/edit tools, two real Allow once replies, disposable file changed `before` to `after` |
| Plan fixture | Actual read approval; attempted edit denied by native Plan rules; file stayed `before` |
| Milo Chat permissions | Actual session API readback confirmed final deny-all, independent of Build/Plan and remote identity |

[Wire/tool evidence](evidence/v0.5.0/mock-provider-wire.json) uses the **real installed OpenCode runtime and a local HTTP mock**, not a real intelligent provider. No authorization headers were recorded. Existing permissions, cancellation, service authentication, crash recovery and same-ID database restart remain covered by [protocol evidence](evidence/v0.5.0/real-protocol.json).

Native Configure & Select keeps the previous model staged, launches official OpenCode authentication, refreshes the exact requested choice and preserves selection on cancellation. Supported public profiles remain separate identities; manage-profiles delegates to native auth. Human API-key/OAuth login and real account switching were not completed. No independent secret store, cookie extraction, account pool, Jev runtime or other coding agent was added.

## Gates C and D — simplified navigation and conversation

The sidebar now contains Milo, prominent New Chat, Projects, Search, collapsible Pinned, scrollable/date-grouped Recent Chats and Settings. Chat menus support rename, pin/unpin and native-confirmed delete; projects can be pinned without changing source directories. It collapses to an icon rail. Models/accounts/advanced controls live in Settings or contextual panels.

Home is a quiet entry point with New Conversation/Open Project/Open Workspace and an optional local-note composer. Conversations use one readable message column and a bottom composer, with Markdown/highlighted code, copy code/message/conversation, local export, streaming/tool/error states and accessible controls. Duplicate history columns, decorative dashboard cards, permanent developer navigation and the redundant Manual-mode pill were removed. The new unset appearance default is solid graphite, one accent, no glass or background animation. All saved Theme Studio/custom settings and multi-accent options are retained.

Milo **Chat / Work** is separate from OpenCode **Build / Plan / Custom**. Chat appends deny-all tool permissions in main/OpenCode and refuses pending grants; it is not merely hidden UI. Work retains effective native rules and explicit approvals. Switching modes does not submit a prompt or grant an operation. Work can use Plan. A compact contextual toolbar opens Files/Monaco, PowerShell, Browser and Git in the existing workspace dock. Hiding tools preserves buffers/terminal sessions and the current draft. A manually started terminal remains user-controlled and runs with normal Windows privileges.

The last valid view, drafts, selected interface mode and original session configuration persist. Reopening an agent conversation resumes its original ID once; later explicit disconnect is respected. Missing sessions are never replaced while claiming continuity. An empty existing chat can be connected while retaining its ID/project/draft; existing note history is rejected before remote creation. Sidebar metadata refreshes do not reset drafts or restore already-submitted text. Settings checkboxes now update immediately while saving, without stale theme responses overwriting unrelated preferences.

## Gate E — functional, bounded attachments

The + menu supports native files/images/PDFs/text/code/Markdown/JSON/CSV/DOCX/ZIP selection and safe folder references. Chips show name/type/size, preview and remove actions. Genuine file drop and PNG paste work; fabricated File names cannot grant arbitrary filesystem access. Nothing is forwarded until Send. Selected files become content-addressed immutable local snapshots, so editing the original after selection cannot silently change the pending payload. Repeated content is deduplicated.

Text is UTF-8 and bounded. DOCX converts main-document XML to plain text; embedded images/objects/macros and external relationships are not processed. ZIP files require explicit supported-entry selection; the raw archive is never submitted. ZIP checks reject traversal/absolute/drive paths, symlinks, duplicates, encryption, unsupported compression, malformed bounds, checksum mismatches and excessive entry/expanded size/ratio. No archive-named filesystem path is extracted. Folder references list bounded safe names only, not recursive file contents. Models must explicitly report image/PDF input support before those payloads are submitted.

Limits: 10 MiB per file; 2 MiB text/expanded entry; 12 items/20 MiB per draft; 200 archive entries, 8 MiB aggregate expansion and 100:1 ratio. Native input signatures and paste bounds are checked. Text/image previews are available; PDF preview is informational. Original files are never deleted by removing a chip. Message context references survive saving, provider reconciliation and restart. Local Markdown/JSON export creates no public cloud link.

Verification includes text, PNG, PDF signature/capability checks, DOCX conversion, selected ZIP contents, unsupported/oversized/binary/path/link/archive cases, native selection/preview/removal, file drop, PNG paste, synthetic-file rejection and restart history. Real OpenCode's local mock request contained the explicitly attached text and persisted its reference. Real provider image/PDF inference was not authorized; do not infer it from upload validation tests.

## Gate F — tools and Settings

Browser preview is an Electron WebContentsView in an isolated nonpersistent session, with sandbox/context isolation, no Node/preload/Milo bridge, denied permissions/downloads/popups and strict scheme checks. It supports HTTPS or HTTP loopback, URL entry, back/forward, reload, navigation errors and confirmed external opening. Native content is hidden for HTML modals; main-renderer failure/shutdown closes the owned preview. Real localhost tests confirmed that remote pages cannot see Node/Milo globals or invoke privileged IPC, and privileged schemes are rejected. Full browser automation is out of scope.

Existing Monaco, explorer, PowerShell/ConPTY, conflicts/unsaved edits, resizers, Git branch/status and change counts are retained. Read-only Git file diffs use validated paths, fixed arguments, disabled external diff/textconv and bounded output/time. No source-repository stage/commit/push is automatic. Editor/terminal font sizes and editor wrapping have real persistent Workspace settings.

Settings is grouped into **General** (Theme Studio/preferences/shortcuts), **AI & Agents** (model browser/provider setup/audit), **Workspace** (actual editor/terminal preferences and permission/tool information) and **Advanced** (local data/runtime facts). No fake upgrade, quota or promotional panel was added. Usage remains provider-reported; subscription remaining quota is not exposed.

## Gate G — release verification

**79 automated checks passed, with no failed, skipped or flaky checks:** 56 unit tests, 2 installed OpenCode protocol/local-mock tests, 12 native desktop journeys, 4 Vite development journeys and 5 packaged application journeys. TypeScript typecheck and the Windows NSIS build passed. All three UI result files were checked to be newer than the final packaged app.asar.

The existing installer guard refused to overwrite a detected installation/shortcut/test target. No prior software was removed and no installation, upgrade or uninstall is claimed. The packaged executable was tested independently in isolated data directories.

Final unsigned installer: **153,468,535 bytes**, SHA-256 `2acdddfea2fc560c51127478699eb252e88ecd29b994a0568ebcff8a79eecd13`. Full machine-readable results, runtime metadata and packaged-resource digests are in [verification.json](evidence/v0.5.0/verification.json).

The same native attachment/mode/export/restart and browser-isolation journeys run in development and packaged Windows builds, in addition to the original editor/PowerShell/Git/session/security regressions. Packaged tests use `milo://app` and the real executable without a Vite server. Screenshots were inspected for layout and smaller-window behavior; stored theme settings were tested across restart. The native binding remains node-pty 1.1.0 under Electron 45.2.3 / Node 24.22.2 / ABI 150 / Node-API 10. No source native rebuild is claimed.

Identity remains `dev.milo.desktop`, product Milo, normal data `%APPDATA%\Milo`, schema v3 and data-preserving uninstall. New metadata uses additive existing settings/contextRefs, preserving old databases, projects, chats and session IDs. Real migration/reopen tests remain in the unit suite. All execution tests use isolated Milo data and disposable repositories. Linked original repositories and normal user data were not reset.

Installer: `release/Milo-Setup-0.5.0-x64.exe`. Runnable application: complete `release/win-unpacked/` directory. These are **unsigned development artifacts**; no production updater or publication is enabled. The public catalogue extraResource is checked against its source digest. Installer/upgrade/uninstall results and artifact hashes are in [verification.json](evidence/v0.5.0/verification.json). The existing installation guard is never bypassed.

Screenshots: [Home](evidence/v0.5.0/ux/home.png), [Chat](evidence/v0.5.0/ux/chat.png), [Work](evidence/v0.5.0/ux/work.png), [native Model Selector](evidence/v0.5.0/desktop-agent/model-selector.png), [Diagnostics](evidence/v0.5.0/ux/diagnostics.png), [Browser](evidence/v0.5.0/ux/browser.png). Equivalent packaged evidence is under `evidence/v0.5.0/packaged-ux` and `packaged-agent`.

## Known limits and remaining manual review

- Successful live NVIDIA inference/coding/follow-up remains unverified. Both an API and an equivalent native Build request timed out; a specific external/network/certificate cause was not established. Other configured models were deliberately not invoked under the cost restriction.
- Real human OAuth/API-key sign-in, account switching and provider billing identity/quota need manual verification. Public profile IDs are not proof of the billing account used by a response.
- HTTP session get/switch/prompt are separate operations. Preflight rejects stale visible choices and moved remote directories, but another local client mutating the same session concurrently can still race. Avoid concurrent control.
- Attachments are plaintext local snapshots. This milestone has no retention/garbage-collection UI; removing a draft selection prevents sending but may leave an owned deduplicated copy. DOCX, folders, PDFs and ZIP support are deliberately bounded as described above. Large/archive-heavy documents may be rejected.
- Browser preview is basic isolated web content, not full browser automation. Ordinary HTTPS pages still run web scripts and make their own requests. Approved Work shell commands retain the Windows user's normal filesystem/network privileges; provider permissions are not an OS sandbox.
- The exact installed OpenCode/client 2.0.32 pair was verified. Current implementation relied on the installed generated types; BrowserOS neo's documentation connection was unavailable during this run. No claim is made about all future patches. Relevant references are the brief's [v2 models](https://dev.opencode.ai/v2/docs/models/), [agents](https://opencode.ai/docs/agents/) and [providers](https://opencode.ai/docs/cli/providers) pages, plus the installed SDK/Electron types.

## Exact manual test instructions

1. Launch the complete packaged folder's Milo.exe. Confirm Home has the simple sidebar and a quiet default; verify existing saved themes/conversations/projects remain present in a normal installation before any manual upgrade.
2. New Chat: choose a disposable folder for OpenCode, Connect, select an actually configured model/provider, Build/Plan and an actually reported effort, then explicitly Send. Chat must deny tools. Switch Work, approve only a harmless test edit, then switch Plan and inspect actual tool behavior. Keep the original remote ID and old response labels across changes/restart.
3. Under the current cost constraint, use metadata diagnostics freely but do not test paid/unknown-price providers. After restoring trusted native connectivity, explicitly approve one suitable configured zero-price probe. A new VERIFIED timestamp must come from a real response, not merely auth metadata.
4. In + attachments, preview/remove a text/image, select a DOCX and specific ZIP entry, drop a file and paste a PNG. Confirm unsupported model modalities give an error before submission. Verify names/references after restart and that unselected archive files are not submitted.
5. In Work, open/close Files, Terminal, Browser and Git. Confirm hidden terminals keep their state, Monaco retains unsaved buffers, localhost preview navigates without privileged access, and Git shows actual read-only diffs. Export locally; no public share link should be created.
6. In Settings, check all theme controls, editor/terminal preferences, model audit statuses/timings, explicit batch consent/cancel and local data location. Perform real provider sign-in only in the native OpenCode console, then refresh/select the originally requested model; cancel once to verify the previous model remains.

## Git delivery

Completed gates were committed on the intended existing `master` branch: audit `1ae8b8f`, real controls `d4d6465`, sidebar `a308d2f`, chat/work layout `e8e8ad3`, attachments `d23a0da`, and tools/diagnostics `126dac7`. Final verified release/source commit: **`4fdcabdeb00504afcd1833f3c3bd03e22cb1d81c`**. This subsequent documentation-only update records that exact source commit and the final artifact hashes; it does not change packaged runtime code. No remote is configured, so no push is claimed or attempted. Generated binaries, databases, normal user files, dependencies and raw local logs stay ignored. Work stops after packaging and verified commits for manual review.
