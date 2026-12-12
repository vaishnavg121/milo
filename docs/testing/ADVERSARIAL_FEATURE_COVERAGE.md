# Adversarial feature coverage

The checks below distinguish native observations, fixture execution through the real application, and gaps requiring further evidence. The largest deterministic cross-runtime matrix is a review and queue test. Stub adapters separately exercise native wire calls, which is a stronger boundary than asserting the presence of a chip or dialog.

| Surface and entry point | Owner, persistence and test evidence | Status for this audit |
| --- | --- | --- |
| Home, Build with Milo, recent chats and library | `Home`, `Chat`, `Library`, `Repository` with chats, messages, drafts, pins and search. Desktop UX, lifecycle and app journeys. | Fixture coverage |
| Main and Side Chat composer, plain text and local notes | `Chat`, `SideChatPanel`, `CliRuntimePanel`, `Repository`, attachment references and drafts. Recent history, drafts and reply attribution checked across restart and switch. | Fixture coverage and live Study via OpenCode adapter |
| Model picker, accounts and connections | Shared picker, `accountHub`, `cliRuntimeService`, `agentService`, `modelCatalogue` and runtime-native authentication. DPAPI for saved applicable keys, isolated native credentials for CLI sign-in. | Native discovery and bounded inference on one route. Model removals, variant and error handling exercised with fixtures. |
| OpenCode | `agentService`, `opencodeConnection`, native session and persisted `agent_sessions`. Plan and Work routes. | Actual Plan inference, native resume, local permission protocol and managed reconnect. Live Work not repeated in this audit. |
| Codex and Claude Code | `cliRuntimeService` and their separate native adapters. `runtime_sessions`, normalized events, manual approvals and native questions. | Read-only native status plus fixture turns. Live inference blocked by the approved no-cost scope. |
| Cursor | `cursorAcp` and CLI runtime store. Ask works where gated, Work stays gated. No catalogue count returned in this audit's native probe. | Native account status and fixture Ask. Live inference deferred. |
| Antigravity | Native discovery, isolated profiles, API-key catalogue and separate sessions. | Installed CLI detected. Live editing and inference unsupported in enabled product paths. |
| Handoff picker | `HandoffPanel`, `HandoffService`, SQLite queue, history and native sync markers. | All 80 ordered pair-strategy cells retested. 64 queue checks and 16 expected Antigravity destination refusals. Live cross-runtime transfer not run. |
| Side Chat context and Ask Side Chat | `SideChatService`, `HandoffService`, linked parent, per-side settings, shared message rendering. Independent drafts and resume. | Desktop fixture, including read-only use during main execution. Full live document and math continuity not run. |
| Attachments and artifacts | `attachments.ts`, `AttachmentPicker` and shared history renderer. Local copies, referenced IDs, text and image capability rules. | Unit and desktop file-type, rendering and persistence fixtures. Live multimodal transfer and broader generated plots, PDFs and office files not run. |
| Runtime tools, native questions and permission cards | `CliRuntimeService`, `agentService`, `approvalMcp` and renderer cards. In-memory requests tied to a turn and persisted reported events. | Fixture cases cover scoped questions, stops, denied requests and accepted replies. Multi-provider simultaneous live questions not run. |
| Projects and No Project | `ProjectPicker`, `ConversationProjects`, SQLite links and workspace history. | Fixed and retested for plugin and CLI scope. Project Alpha/Beta fixtures, inherited Side Chat binding and no-project Git view. |
| Workspace Hub and Git | `WorkspaceHub`, `HubService`, `workspace`, `projectIntelService`, native Git and labelled existing resources. | Fixture branch, dirty status, tabs, running agents, no-project view and narrow layout. Full nested-repo, merge and worktree UI combinations not run. |
| File tree and editor | `DockWorkspace`, `workspaceState`, Monaco, workspace file revisions and tab restores. | Disposable file edits and packaged disk assertions. Existing unit fixtures cover encoding, revision conflict and path boundaries. |
| Terminal and browser | `terminal.ts` and `browserPreview.ts` with isolated Electron views, ConPTY and local preview routes. | Desktop and packaged fixture journeys. No external browser sign-in tests. |
| Docking, resizing, sidebar and zoom | `DockWorkspace`, window bounds, theme preferences and keyboard controls. | Full suites plus repeated short UI exercise. Layout tests include narrow sizes and 200% application zoom. |
| Plugin directory, setup and diagnostics | `Plugins`, `PluginService`, local registry, official MCP client and credential store. | Local stdio, Streamable HTTP and OAuth fixtures. Fixed project grant, stale disablement and known credential redaction. Live external MCP installs and provider write tools not run. |
| Settings navigation, sections and focus | `Settings`, section components and SQLite preferences. | Every registered Settings route covered by the desktop audit. Broad audit and targeted journey logs show actual runner outcomes. |
| Fonts, theme and motion | `fontLibrary`, `fonts`, `ThemeStudio` and typography views. System rendering, bundled fonts and saved preferences. | Desktop typography and theme tests. No redistribution of installed proprietary fonts. Exhaustive independent Windows scaling across monitors not run. |
| Diagnostics, telemetry and verification panel | `applicationLogs`, `telemetryService` and typed local execution events. | Fixture tests for attributable events and reported verification evidence. Trusted artifact verification needed before orchestration. |
| Recovery, project intelligence and worktree management | `recoveryService`, `executionLeases`, `projectIntelService`, `worktrees`, Git and SQLite. | Disposable reopen/migration fixtures and crash journey. Provider-side recovery after a hard OS restart not established. |
| Jev Playground, preview and Auto Mode Lab | Existing decision/evaluation surfaces and deterministic replay. | Fixtures exercise non-executing previews, valid and invalid proposed actions. Production automatic execution remains outside this audit's enabled scope. |

## Feature interactions

| Brief scenario | Coverage |
| --- | --- |
| Study across agents | Live repeated Study and resume in OpenCode. Separate fixture cross-runtime checkpoint and Side Chat checks. Full live combined journey not run. |
| Coding with independent review | Stub Codex → Claude → Codex handoff, permission and MCP journeys. The full live Codex, Claude and OpenCode coding chain was outside the no-cost scope. |
| Project switching | Fixture projects, per-conversation Git/Hub separation, No Project and scoped plugin grant. Full independent live concurrent Work not run. |
| Interrupted handoff | Controlled cancellation during review, failed timeline write and changed destination window. Separate SQLite reopen verified reviewed queue and history remain consistent. |
| Interrupted plugin | Local MCP error, auth, timeout/cancellation and revoke-during-configuration fixtures. Live third-party revocation not run. |
| UI stress | Settings audit, typography, real window resizing, Hub and Side Chat layout, and repeated transitions with a disposable draft. Use recorded working-set samples as observations. |
| Simultaneous native interactions | Fixture native request, independent Side Chat and Work ownership coverage. Full reverse-order response across two live agents not run. |
