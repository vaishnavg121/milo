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

Native directory selection creates a short-lived UUID grant in main-process memory. Project mutations accept the grant token, never an arbitrary renderer-supplied path. The main process revalidates/canonicalizes the selected local directory and stores a reference. No project-directory file operations exist. Metadata removal leaves both project files and project chats intact.

## SQLite

Electron 45's embedded Node supports `node:sqlite`. The same built-in SQLite API runs repository tests under Node 24, avoiding a second native binary ABI/rebuild dependency. `DatabaseSync` suits this small, local metadata workload. WAL, foreign keys, a busy timeout, prepared statements, and explicit transactions protect related mutations.

Schema v1 has `projects`, `chats`, `messages`, `settings`, and bounded `activity`. The repository reads `PRAGMA user_version`; initial creation is transactional and repeatable. A newer unknown version is refused without downgrading or deleting data. Future versions append migrations rather than replacing databases. Chat deletion cascades to messages. Project deletion sets chat project references to null. Recent activity is capped at 500 rows. Search uses escaped parameterized SQLite LIKE queries and bounded category results; no embeddings or retrieval service is involved.

Messages already carry role, agent/model/account identity slots, streaming state, structured tool-event slots, and context-reference slots. M1A exposes only user-note creation; it cannot fabricate assistant or tool messages. No unused provider/session execution engine is installed.

## State and desktop behavior

One React context owns the persisted snapshot and application information; route and dialog state are local. Feature views own their drafts and loading/error states. The main process is authoritative. A new mutation refreshes the snapshot, with no duplicate database implementation in React. Markdown/highlighting is a lazy-loaded chunk, keeping home startup independent of the heavier rendering dependency.

Electron's userData path contains the database. Window dimensions, normal placement, maximized state, and preferences persist in SQLite. Restoration checks display work areas, handles disconnected monitors, and normalizes Windows frame bounds to prevent size drift. The OS single-instance lock focuses the existing window. Main shutdown closes SQLite; startup failures explain how to recover without deleting data. Development and production both keep context isolation, sandboxing, and Node-disabled renderer settings.

## M1B extension points

### UI refinement / 0.2

`src/shared/appearance.ts` defines versioned appearance/layout types, harmonious preset palettes, and contrast-aware accent resolution. The existing `preferences.update` IPC operation accepts optional strict `themeStudio`, `workspaceLayout`, and `chatHistoryCollapsed` fields. They live in the existing SQLite settings JSON; schema version 1, project/chat/message tables, and legacy preference keys remain intact. Old warm appearance maps to Sunset; other legacy defaults map to Aurora until customized.

The renderer's shared appearance hook applies root variables and attributes across every view, menu, and dialog. Token declarations are centralized in `styles/tokens.css`; component CSS has no literal color values. Theme preview updates immediately; serialized/coalesced persistence reports saving or failure explicitly. `window.state` retains its `maximized` field and adds read-only minimized/visible/focused flags. A 1.5-second fallback and visibility/focus events pause transform-only ambient animation even under Electron debugging, where document visibility alone is insufficient.

Working Mode persists panel proportions, Focus Mode, preview visibility, and selected project metadata. Pointer resizing updates local layout without database writes until release; keyboard changes and final layout saves use the existing preferences operation. Tools remain disabled and no filesystem, process, browser, or agent capabilities were added.

The Workspace route and project directory identity already exist. M1B can add a project-scoped capability layer for file access, editor persistence, bounded terminal lifecycle, isolated browser surfaces, and Git operations behind additional typed IPC operations. Keep privileged operations in main or dedicated supervised processes. Do not broaden the existing preload into unrestricted Node or shell access. Agent adapters begin later, after workspace boundaries are tested. Manual orchestration remains the default; no Jev dependency or Auto-mode runtime is present.
