# Milo desktop architecture

Milo is one Electron application, with a React/TypeScript renderer built by electron-vite. It has no web/backend service pair. `milo://app/index.html` serves packaged assets from a restricted custom protocol. Development uses electron-vite's local renderer server; the packaged executable never depends on it.

## Boundaries

| Area | Responsibility |
| --- | --- |
| `src/main/index.ts` | Application/window lifecycle, app menu, native dialogs, grants, sender-validated IPC dispatch |
| `src/main/database.ts` | Transactional SQLite repository, schema migrations, persisted search, activity and settings |
| `src/main/policy.ts` | URL/resource boundaries, canonical directory metadata, safe window restoration |
| `src/preload/index.ts` | Frozen, narrow operation API and removable app-shortcut subscription |
| `src/shared/` | Shared operation/input/output/message contracts and strict Zod validators |
| `src/renderer/src/` | View state, reusable UI, shell, feature views and token-based styling |
| `resources/`, `scripts/brand.mjs` | Original SVG brand sources, reproducible PNG/ICO resources, NSIS customization |
| `tests/unit`, `tests/desktop`, `tests/packaged` | Repository/policy tests and real Electron journeys |

The renderer cannot import Node, SQLite, Electron, or filesystem APIs. Requests cross a single fixed channel with an operation allowlist; every operation has a shared typed contract and a strict runtime schema. The main process validates both the exact main frame and its URL before processing any payload. Errors return a discriminated result, never a raw Electron event or IPC object.

Native directory selection creates a short-lived UUID grant for project metadata. Project mutations accept the grant token, never an arbitrary renderer-supplied path. Metadata removal leaves both project files and project chats intact. Separately, Working Mode's native Open Folder grants filesystem access to an explicitly selected workspace. Workspace operations accept only its main-owned UUID and validated relative paths.

## SQLite

Electron 45's embedded Node supports `node:sqlite`. The same built-in SQLite API runs repository tests under Node 24, avoiding a second native binary ABI/rebuild dependency. `DatabaseSync` suits this small, local metadata workload. WAL, foreign keys, a busy timeout, prepared statements, and explicit transactions protect related mutations.

Schema v1 has `projects`, `chats`, `messages`, `settings`, and bounded `activity`. The repository reads `PRAGMA user_version`; initial creation is transactional and repeatable. A newer unknown version is refused without downgrading or deleting data. Future versions append migrations rather than replacing databases. Chat deletion cascades to messages. Project deletion sets chat project references to null. Recent activity is capped at 500 rows. Search uses escaped parameterized SQLite LIKE queries and bounded category results; no embeddings or retrieval service is involved.

Messages already carry role, agent/model/account identity slots, streaming state, structured tool-event slots, and context-reference slots. M1A exposes only user-note creation; it cannot fabricate assistant or tool messages. v0.4 binds provider-backed chats to additive session mappings; local note IPC cannot fabricate assistant/tool messages or write notes into a bound agent chat.

## State and desktop behavior

One React context owns the persisted snapshot and application information; route and dialog state are local. Feature views own their drafts and loading/error states. The main process is authoritative. A new mutation refreshes the snapshot, with no duplicate database implementation in React. Markdown/highlighting is a lazy-loaded chunk, keeping home startup independent of the heavier rendering dependency.

Electron's userData path contains the database. Window dimensions, normal placement, maximized state, and preferences persist in SQLite. Restoration checks display work areas, handles disconnected monitors, and normalizes Windows frame bounds to prevent size drift. The OS single-instance lock focuses the existing window. Main shutdown closes SQLite; startup failures explain how to recover without deleting data. Development and production both keep context isolation, sandboxing, and Node-disabled renderer settings.

## Workspace / 0.3

`src/main/workspace.ts` owns workspace selection/recents, lazy bounded directory reads, text decoding, safe writes, revisions, mutations, and read-only Git subprocesses. Every path segment is checked for traversal, alternate streams, reserved Windows names, symlinks/junctions, and canonical containment. Writes use an exclusive temporary sibling, flush, a second revision check, and replacement rename. Existing files are never silently replaced by Save As. Deletion requires a native cancel-default confirmation and uses the Windows Recycle Bin. Git metadata mutations and deleting the workspace root are rejected.

`src/main/terminal.ts` owns up to four UUID-addressed node-pty sessions. PowerShell starts with a validated workspace-relative CWD and no profile/command argument. Only user input reaches the session. Each session has bounded in-memory output and cursor-based reads; the renderer polls asynchronously and renders with xterm.js. Resize, close, restart, exit, switch-workspace, renderer failure, and shutdown have explicit lifecycle handling. No shell state or output is stored in SQLite. Shells run with the user's Windows permissions and are not filesystem sandboxes.

`src/shared/workspace.ts` and strict schemas extend the existing sender-validated invocation API; no raw filesystem, child-process, or Electron APIs reach the renderer. `workspace.v1` stores recents, the active workspace, tab paths, and active file in existing SQLite settings; schema version 1 and all prior data/preferences remain unchanged. Layout gains optional visibility flags, retaining old proportions and Focus Mode.

Working Mode remains mounted across navigation to preserve independent unsaved buffers and shell sessions. Monaco models retain their undo/view state while switching tabs. React never pushes ordinary keystroke state back into a model; only explicit reloads replace content. A bounded poll detects external changes; saving checks content revisions again. Side-by-side read-only Monaco views compare disk and buffer, with reload, cancel, or explicit overwrite of the compared revision. Native discard and window-close confirmation protect unsaved buffers. On application restart, disk files restore into clean tabs and missing files produce warnings; unsaved drafts are not persisted.

Monaco and its five workers are compiled locally with Vite, loaded lazily with code assets from `milo://app`; CSP allows only same-origin workers. xterm consumes existing appearance tokens. The bundled node-pty 1.1 Windows Node-API binary is checked under the actual Electron runtime by `scripts/verify-native.cjs`. node-pty runtime/native/helper files are unpacked outside ASAR. An optional source-rebuild command is available for environments with C++ tools.

### Preserved UI refinement / 0.2

`src/shared/appearance.ts` defines versioned appearance/layout types, harmonious preset palettes, and contrast-aware accent resolution. The existing `preferences.update` IPC operation accepts optional strict `themeStudio`, `workspaceLayout`, and `chatHistoryCollapsed` fields. They live in the existing SQLite settings JSON; schema version 1, project/chat/message tables, and legacy preference keys remain intact. Old warm appearance maps to Sunset; other legacy defaults map to Aurora until customized.

The renderer's shared appearance hook applies root variables and attributes across every view, menu, and dialog. Token declarations are centralized in `styles/tokens.css`; component CSS has no literal color values. Theme preview updates immediately; serialized/coalesced persistence reports saving or failure explicitly. `window.state` retains its `maximized` field and adds read-only minimized/visible/focused flags. A 1.5-second fallback and visibility/focus events pause transform-only ambient animation even under Electron debugging, where document visibility alone is insufficient.

Working Mode persists panel proportions, Focus Mode, preview visibility, and optional panel visibility flags. Pointer resizing updates local layout without database writes until release; keyboard changes and final layout saves use the existing preferences operation. The 0.3 filesystem/editor/terminal replace the former disabled foundations; browser and agents remain unavailable.

Future browser and agent integrations require separately isolated content/process boundaries, explicit authorization, and bounded lifecycle. Keep privileged operations in main or dedicated supervised processes. Do not broaden preload to raw Node or expose terminal sessions to untrusted content. Manual operation remains the default; no Jev dependency or Auto-mode runtime is present.

## OpenCode / 0.4

`opencodeConnection.ts` detects a native CLI and manages one owned, authenticated v2 loopback process using its documented stdio lease and JSON `{url}` packet. A random server password lives only in main memory and the supported startup environment; stdio mode strips that password before provider tools launch. Port zero avoids fixed-port conflicts. Health verifies API version, owned PID and anonymous rejection. Redirects and non-owned origins are refused. Shutdown closes only the owned lease/process.

`agentService.ts` hydrates the workspace location before discovering catalogues, validates explicit choices, preserves configured deny rules, applies session approvals, normalizes messages/tools, consumes SDK SSE and reconciles canonical snapshots. Coalescing (120ms), fallback polling (2s), stable remote-derived message IDs, a 2,000-ID event window, 50 visible activities, 500 stored activities/session and throttled token writes bound traffic/storage. Reconnect has three bounded attempts; no prompt is replayed. Resume always uses the stored remote ID and original canonical directory. UI snapshots use a revision cursor and never contain credentials/provider settings. Only 200 recent remote messages are reconciled per snapshot; earlier locally saved history remains in SQLite.

Schema v2 adds `agent_sessions` and `agent_events`, preserving v1 projects/chats/messages/preferences. The mapping stores local project/chat/workspace, provider/model/agent and original remote session IDs, directory, state, timestamps, event cursor and reported usage. `AgentRepository` upserts real provider messages into existing chat/search storage. Chat deletion cancels/disconnects the selected session before deleting its local mapping; OpenCode retains its own session. Bound chats cannot be reassociated with another project.

A shared renderer AgentProvider polls normalized state and portals actual pending permissions into the global dialog layer. AgentPanel is reused in Working Mode, Chats and Agents; ConversationMessage renders both notes and agent history. Filesystem/tool/session changes refresh explorer and Git; the existing independent disk revision poll protects Monaco buffers. No renderer HTTP connection to OpenCode exists. Service connection readiness means discovery succeeded, not that provider authentication/model transport has completed successfully.


## OpenCode session controls / 0.4.1

The exact-version HTTP adapter uses typed `provider.list`, `model.list`, `agent.list`, `integration.list`, `session.switchAgent` and `session.switchModel`. Safe integration connection metadata supplies auth/profile facts. `AgentInfo.permissions` already contains effective global and agent rules; raw `config.get` and credential APIs are not needed. SDK configuration/model/agent/integration/credential change events mark the catalogue for refresh. Model lists are eventually consistent, so discovery waits up to five seconds for the explicitly requested model. It never substitutes another.

`modelCatalogue.ts` projects a whitelisted public models.dev snapshot plus authoritative project metadata. The broader snapshot has a source/date, is limited to installed integrations, and has no inferred variants or credentials. Main pages at most 60 results; ordinary snapshots carry only project models. Public metadata refresh has a fixed HTTPS URL, redirect refusal, 20-second timeout, size/count bounds and a persisted last-good cache. Favorites and the 100 most recent model choices persist separately. Authentication metadata, project enablement, and inference results remain separate. Public connection changes invalidate current inference readiness while retaining historical verification time.

Schema v3 adds nullable session variant and message execution columns plus per-prompt submissions, preserving v1/v2 data. Typed switch operations are followed by canonical session readbacks. A failed switch reconciles actual settings and effective permissions or disables submission until reconnect. The original remote ID remains unchanged. OpenCode's literal default variant is normalized to null; the genuine `none` variant remains distinct. Model/mode/effort are validated together before inference. Expected visible configuration accompanies prompt IPC; a mismatch refreshes actual settings and requires review. Native HTTP submission is not atomic with configuration: external clients should not mutate the same session concurrently.

Assistant execution attribution comes from provider messages; user submission configuration is keyed by the prompt ID returned by OpenCode. Historical response configuration is immutable after saving. Reported profile ID at submission is advisory public metadata, not a claim about the billing account used for a response. No reasoning content is persisted.

`nativeAuth.ts` hands off to `opencode auth login <integration> --standalone` or `auth switch <integration> --standalone` in a separate user-owned console. Integration IDs are validated, executable/directory come from main, and console input/output is never captured. No native credential-list endpoint is used because its return type contains raw values. Explicit model tests own a separate tools-denied session; they confirm the requested configuration, support cancellation, record classified results, then interrupt/delete that test session or close only the managed service if cleanup cannot be confirmed.

ACP was evaluated through the installed CLI's help and official protocol/config documentation. It offers model/effort/mode config options, but replacing the existing exact-version HTTP transport would add a second lifecycle/protocol without providing a needed capability. No ACP inference or transport implementation is claimed.


## Chat-first desktop / 0.5.0

The current renderer keeps one conversation view and a persistent mounted workspace. A contextual Work dock reveals the existing Monaco/explorer/terminal/Git/browser panels; hiding it preserves buffers and terminal processes. Sidebar history is the existing SQLite conversation/project data, with pin/date grouping and native-confirmed deletion. The new neutral default only affects unset appearance defaults; saved Theme Studio JSON is not rewritten.

The corrected v0.6.2 dock stores an optional bounded split tree in the existing per-workspace layout preferences, supporting up to four groups while reading older layouts additively. Dragging changes only a temporary layout; release persists it, and cancellation restores the committed layout. Tool content stays keyed by tab identity outside the pane headers so moving it preserves editor models, terminal processes and the existing isolated browser surface. The composer configuration uses one anchored sequential popover; pending choices remain local until the final effort choice uses the existing validated configuration operation.

Validated `ui.route`, `chat.mode` and `chat.draft` operations persist view/mode/draft metadata in existing settings. No schema reset or new table migration is required: schema v3, all prior session mappings and message formats remain compatible. Deleted saved destinations fall back to Home. Restoring an agent chat resumes its original ID once; explicit later disconnect is respected. Empty-chat binding preserves its original chat/project identity, and existing note history is rejected before remote creation. Chat mode appends a final deny-all provider rule and cannot grant a pending tool request. Work mode retains the actual effective primary-agent permission order, with native grants converted to requests.

AttachmentService receives paths only from native selection or preload's `webUtils.getPathForFile` for genuine user-granted File objects. Renderer operations accept IDs, not arbitrary file paths. Selected files become immutable, content-addressed local snapshots. Draft and message references live in existing settings/contextRefs, including after provider reconciliation/restart. Main validates reported model input modalities before building typed OpenCode `session.prompt.files` URIs; staged files are not sent. ZIP processing reads a bounded central directory and inflates selected entries into bounded buffers, never archive-named paths. DOCX reads only main-document XML as plain text, without executing external entities/relationships/macros. Folder references list bounded safe names without reading file contents.

BrowserPreview owns an Electron WebContentsView in a separate nonpersistent session, with sandbox/context isolation, no Node/preload/bridge, denied permissions/downloads/popups, navigation scheme checks and clamped view bounds. Renderer geometry updates hide native content while an HTML modal is open. Closing/hiding a panel does not grant remote content access to the privileged renderer; shutdown closes the owned view. Runtime uses the installed Electron 45 public interfaces; QA additionally inspects preferences and confirms remote-page IPC rejection.

The full metadata audit is paginated in Settings. Public profile/account metadata never includes raw credentials. Sequential verification validates all proposed models before the first test and enforces explicit consent, known configured/project eligibility, zero reported prices, count limits, cancellation and time budgets. Timing records distinguish first text and completion; error diagnostics distinguish provider failure classes from local-service failure and request/stream deadlines. A completed, nonempty, correctly attributed response is successful inference even if it does not echo an exact sentinel. Old historical success cannot overwrite a later failed test. Ordinary protocol regression tests use real OpenCode with a loopback HTTP mock and no paid provider.

## Current browser, setup and motion services / 0.7.1

`urlRouting.ts` classifies and validates application links; the main `openApplicationUrl` dispatcher handles internal, explicitly external and OAuth destinations. `BrowserPreview` owns up to eight independent sandboxed WebContentsViews, with per-tab navigation, zoom, lifecycle and safe restoration metadata. The existing dock tree stores browser tab IDs and keeps native content mounted across pane changes. The bounded `ToolLaunches` queue lets main request a generic browser or terminal tab through validated `tools.take`, without exposing raw launch arguments or native sessions to a web page.

`AntigravityCredentials` owns approved API-key input and Windows-encrypted persistence. `AntigravityService.inspect` creates a temporary metadata adapter without rebinding an existing conversation. `antigravityCli.ts` reads native model identifiers and prepares a user-controlled interactive terminal command; it does not wrap headless execution or parse inference as ACP. Consumer authentication is disabled, credentials remain in main/native processes, and supervised agent execution remains blocked. Session/configuration IDs are separate from OpenCode. These internal browser/terminal operations can support later integrations without a plugin loader, credential sharing or speculative orchestration.

Theme Studio and the app now share the same three accent-colored composited background layers. Speed maps to 18/8/3.5-second Slow/Normal/Fast cycles; preset geometry and intensity apply immediately. Content does not animate. Hidden/minimized windows pause the native animation timeline; visible unfocused windows keep moving. Solid, explicit motion-off and reduced motion remain static. Existing saved theme values, schema and application identity are preserved.


## Isolated connections and reviewed handoff / 0.7.2

`ConnectionProfiles` stores additive metadata in existing SQLite settings without a migration. The legacy Gemini key and session mapping retain their original paths. New profiles use UUID-scoped encrypted keys and CLI homes; profile selection and credential generations are pinned to native sessions, independently from OpenCode. Discovery additionally reads the Windows user PATH so a running app can detect a newly installed CLI.

`AntigravityInstaller` owns fixed-origin manifest/download/hash/signature/version verification, cancellation and staging cleanup. Renderer requests expose state and consent initiation, not arbitrary URLs or executable commands. `ConnectionManager` is the optional setup and profile UI inside existing settings. Exact ACP option values come from metadata; an authenticated metadata-ready profile cannot bypass the main execution gate.

`RecoveryService` inspects the current repository, bounded message/tool history, pending draft and native activity. Main owns expiring checkpoint IDs and file fingerprints. After explicit review and unchanged-state verification it retains the source chat and creates a separate local OpenCode conversation draft. It never rotates credentials, grants permissions, transfers native session IDs or sends the handoff automatically. `ConnectionRecovery` presents provider classifications with unknown retry/reset values when not reported. Native runtime failures are sanitized before crossing IPC.

`windowsSecrets.ts` uses Windows DPAPI CurrentUser for newly saved credentials, independent of Chromium profile-key persistence. Native helper arguments are fixed; secret bytes travel only through main-owned process streams. Existing Electron safeStorage ciphertext remains readable through its legacy async loader and is never silently replaced when decryption fails.
