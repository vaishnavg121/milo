# Milo desktop security

Milo 0.3 adds explicitly selected workspace files, local Monaco editing, user-controlled PowerShell, and read-only Git inspection. It does not run AI agents, generate or automatically execute commands, collect usage, authenticate accounts, or connect to Jev/providers.

Theme colors are validated six-digit hex values; bases, effects, and palettes are allowlisted; numeric effect and panel ranges are bounded. Existing SQLite schema/data/preferences remain intact. The typed invocation API gains strict workspace/terminal operations; no raw Node or filesystem object is exposed. Electron isolation and sandboxing remain enabled.

## Implemented guarantees

- Renderer `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, and `webviewTag: false` are set explicitly and verified in real Electron and packaged-app tests.
- Preload exposes two methods: typed operation invocation and a removable shortcut listener. Raw ipcRenderer, Electron events, Node, filesystem, and arbitrary channel access are not exposed.
- Every privileged invocation validates the owning webContents, exact main frame, trusted app/development URL, allowlisted operation, and strict payload schema. Arbitrary filesystem roots, unknown fields, role impersonation, malformed IDs, and oversized payloads are rejected. Manual terminal input requires a main-owned session UUID.
- Packaged resources use a restricted `milo://app` protocol. Resource paths remain within the renderer bundle; traversal, foreign hosts, Windows path separators/streams, and nulls are rejected. Source files use a separate workspace service and are never served as executable app resources.
- CSP limits scripts/assets to local app content, forbids object/frame/form execution, and permits no remote images. Production contains no localhost WebSocket allowance. The development allowance exists only for Vite HMR. No unsafe-eval or raw-HTML Markdown plugin is used.
- Unexpected navigation, redirects, popup creation, webview attachment, downloads, and permission requests are denied. External links are scheme-checked to ordinary HTTP/HTTPS, reject URL credentials, and require a native confirmation before opening the system browser.
- Project metadata linking retains its native chooser/one-use grant. Working Mode separately authorizes a native-picked workspace or main-owned recent workspace ID. The filesystem service validates relative segments, reserved Windows names/streams, canonical containment, and symlinks/junctions. Links must be opened explicitly as workspaces. UNC roots are rejected. Removing project metadata never deletes linked source.
- SQLite uses prepared statements, transactions, WAL, foreign keys, versioned migrations, and bounded search/activity results. No provider secrets are logged or stored. Errors avoid leaking SQL and low-level filesystem details.
- Native deletion dialogs default to cancellation. Deleting a chat removes its saved local notes. Removing a project preserves all filesystem contents and retains its chats in personal space.
- The NSIS installer defaults to per-user installation without elevation. A desktop shortcut is opt-in. Uninstall retains Milo user data and does not inspect or delete project directories. Only a shortcut recorded as created by this product is removed by the custom shortcut cleanup.
- Source control excludes databases, temporary application data, dependencies, build output, and release executables. Original brand assets, tests, and non-secret evidence are included.

These defaults follow Electron's [security recommendations](https://www.electronjs.org/docs/latest/tutorial/security). Sender checks, malicious Markdown, resource boundaries, payload rejection, project-file preservation, and packaged preferences are exercised by tests.

## Limits and future work

SQLite is plaintext and inherits the Windows account's filesystem permissions. Other programs running as that user can read or modify Milo data. There is no at-rest encryption, account authentication, cloud sync, or protection against an already-compromised Windows account. Do not put credentials in local notes. Code-copy writes selected text to the OS clipboard; Milo cannot read clipboard contents through its renderer bridge.

The current binaries are **unsigned development artifacts**. Code signing, hardened release fuses, signed update provenance, update rollback, and broader installer/upgrade testing belong to M1H. No automatic update channel or release publication is enabled. M1A has been tested on this Windows environment, not every hardware/DPI/multi-monitor combination.

Path checks are not an OS security sandbox against another process running as the same user. Rechecks reduce accidental races; they are not kernel-enforced isolation from adversarial directory/file replacement between checks and a rename. Atomic replacement does not preserve every custom ACL, alternate stream, or extended file attribute. Unsaved buffers are memory-only and may be lost after a crash; ordinary close/switch/discard paths ask for confirmation. Future agents/browser content require separate boundaries. Never load untrusted sites into the privileged application window.

## Workspace and terminal boundaries

- Folder reads are lazy and capped at 1,000 entries per directory; text is capped at 2 MiB. Binary/unsupported encodings are rejected; supported encodings are UTF-8 and BOM-marked UTF-16.
- Writes compare revisions, create an exclusive temporary sibling, flush, recheck the path/revision, and replace by rename. Conflicts require reload/compare/cancel or explicit overwrite of the compared revision. Read-only/failed writes produce errors. Save As creates a new workspace file and refuses existing destinations.
- Explorer deletion requires a cancel-default native confirmation and uses the Recycle Bin. Workspace-root deletion and `.git` mutations are rejected. Rename refuses an existing destination. Tests use disposable repositories and preservation sentinels.
- PowerShell starts on a user action without a profile or command argument. Up to four UUID sessions have bounded in-memory output and cleanup on close, workspace switch, renderer failure, and app shutdown. Sessions, commands, and output are not persisted by Milo. User-invoked programs may maintain their own history/logs.
- The shell runs with the Windows user's normal permissions, inherited command environment, and network access. Only its initial directory is scoped; manually entered commands can change directory or act elsewhere. It is not an AI execution API. xterm paste uses native browser handling; no clipboard-read IPC was added.
- Read-only Git uses fixed argument arrays, no shell, disabled optional locks/fsmonitor, and bounded output/timeouts. No automatic stage, commit, merge, reset, or push operation exists.
- Monaco workers/fonts and xterm are bundled locally. CSP adds only `worker-src 'self'`; no remote worker/CDN or unsafe-eval permission is introduced.

`MILO_TEST_DATA` is a process-launch override used by automated tests to isolate Electron userData; it is never accepted over IPC. Normal launches use Electron's standard `%APPDATA%\Milo` path. Development tooling and downloaded dependencies require their own maintenance and vulnerability review. M1A does not claim a full adversarial security audit.
