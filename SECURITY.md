# Milo desktop security

Milo organizes local notes and project metadata. The 0.2 UI milestone adds appearance and layout preferences, not execution privileges. It does not execute code, run agents/terminals, browse project files, collect usage, authenticate accounts, or store provider credentials.

Theme colors are validated six-digit hex values; bases, effects, and palettes are allowlisted; numeric effect and panel ranges are bounded. CSS strings, URLs, unknown fields, and path-like project IDs are rejected. Existing IPC operations and SQLite schema remain in place. The read-only window-state response additionally exposes visibility flags for animation pausing. The preload API and Electron security configuration are unchanged.

## Implemented guarantees

- Renderer `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, and `webviewTag: false` are set explicitly and verified in real Electron and packaged-app tests.
- Preload exposes two methods: typed operation invocation and a removable shortcut listener. Raw ipcRenderer, Electron events, Node, filesystem, and arbitrary channel access are not exposed.
- Every privileged invocation validates the owning webContents, exact main frame, trusted app/development URL, allowlisted operation, and strict payload schema. Arbitrary paths, unknown fields, role impersonation, shell commands, malformed IDs, and oversized content are rejected.
- Packaged resources use a restricted `milo://app` protocol. Canonical resource paths remain within the renderer bundle; traversal, foreign hosts, Windows path separators/streams, and nulls are rejected. No source browsing API exists.
- CSP limits scripts/assets to local app content, forbids object/frame/form execution, and permits no remote images. Production contains no localhost WebSocket allowance. The development allowance exists only for Vite HMR. No unsafe-eval or raw-HTML Markdown plugin is used.
- Unexpected navigation, redirects, popup creation, webview attachment, downloads, and permission requests are denied. External links are scheme-checked to ordinary HTTP/HTTPS, reject URL credentials, and require a native confirmation before opening the system browser.
- Directory access begins only with a native chooser. The main process canonicalizes an existing local directory, issues a one-use ten-minute grant, and stores only a reference. Renderer input cannot select arbitrary paths or access linked files. UNC network roots are rejected in this milestone.
- SQLite uses prepared statements, transactions, WAL, foreign keys, versioned migrations, and bounded search/activity results. No provider secrets are logged or stored. Errors avoid leaking SQL and low-level filesystem details.
- Native deletion dialogs default to cancellation. Deleting a chat removes its saved local notes. Removing a project preserves all filesystem contents and retains its chats in personal space.
- The NSIS installer defaults to per-user installation without elevation. A desktop shortcut is opt-in. Uninstall retains Milo user data and does not inspect or delete project directories. Only a shortcut recorded as created by this product is removed by the custom shortcut cleanup.
- Source control excludes databases, temporary application data, dependencies, build output, and release executables. Original brand assets, tests, and non-secret evidence are included.

These defaults follow Electron's [security recommendations](https://www.electronjs.org/docs/latest/tutorial/security). Sender checks, malicious Markdown, resource boundaries, payload rejection, project-file preservation, and packaged preferences are exercised by tests.

## Limits and future work

SQLite is plaintext and inherits the Windows account's filesystem permissions. Other programs running as that user can read or modify Milo data. There is no at-rest encryption, account authentication, cloud sync, or protection against an already-compromised Windows account. Do not put credentials in local notes. Code-copy writes selected text to the OS clipboard; Milo cannot read clipboard contents through its renderer bridge.

The current binaries are **unsigned development artifacts**. Code signing, hardened release fuses, signed update provenance, update rollback, and broader installer/upgrade testing belong to M1H. No automatic update channel or release publication is enabled. M1A has been tested on this Windows environment, not every hardware/DPI/multi-monitor combination.

Path validation and Git worktrees are not full security sandboxes. M1A has no worktree/agent execution surface. Future terminals, provider executables, code tools, and browser content need separately designed process, filesystem, environment, network, and permission boundaries. Never load untrusted sites into this privileged application window or expand preload to an unrestricted shell.

`MILO_TEST_DATA` is a process-launch override used by automated tests to isolate Electron userData; it is never accepted over IPC. Normal launches use Electron's standard `%APPDATA%\Milo` path. Development tooling and downloaded dependencies require their own maintenance and vulnerability review. M1A does not claim a full adversarial security audit.
