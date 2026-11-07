# Milo desktop security

Milo 0.4 retains explicitly selected workspace files, Monaco editing, user-controlled PowerShell and read-only Git. It adds one OpenCode coding agent, explicit prompts, provider-backed tool approvals and provider-reported session usage. No other runtime agent, account pooling or orchestration is enabled.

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

Path checks are not an OS security sandbox against another process running as the same user. Rechecks reduce accidental races; they are not kernel-enforced isolation from adversarial directory/file replacement between checks and a rename. Atomic replacement does not preserve every custom ACL, alternate stream, or extended file attribute. Unsaved buffers are memory-only and may be lost after a crash; ordinary close/switch/discard paths ask for confirmation. OpenCode adds the boundaries below; future browser content needs separate isolation. Never load untrusted sites into the privileged application window.

## Workspace and terminal boundaries

- Folder reads are lazy and capped at 1,000 entries per directory; text is capped at 2 MiB. Binary/unsupported encodings are rejected; supported encodings are UTF-8 and BOM-marked UTF-16.
- Writes compare revisions, create an exclusive temporary sibling, flush, recheck the path/revision, and replace by rename. Conflicts require reload/compare/cancel or explicit overwrite of the compared revision. Read-only/failed writes produce errors. Save As creates a new workspace file and refuses existing destinations.
- Explorer deletion requires a cancel-default native confirmation and uses the Recycle Bin. Workspace-root deletion and `.git` mutations are rejected. Rename refuses an existing destination. Tests use disposable repositories and preservation sentinels.
- PowerShell starts on a user action without a profile or command argument. Up to four UUID sessions have bounded in-memory output and cleanup on close, workspace switch, renderer failure, and app shutdown. Sessions, commands, and output are not persisted by Milo. User-invoked programs may maintain their own history/logs.
- The shell runs with the Windows user's normal permissions, inherited command environment, and network access. Only its initial directory is scoped; manually entered commands can change directory or act elsewhere. It is not an AI execution API. xterm paste uses native browser handling; no clipboard-read IPC was added.
- Read-only Git uses fixed argument arrays, no shell, disabled optional locks/fsmonitor, and bounded output/timeouts. No automatic stage, commit, merge, reset, or push operation exists.
- Monaco workers/fonts and xterm are bundled locally. CSP adds only `worker-src 'self'`; no remote worker/CDN or unsafe-eval permission is introduced.

`MILO_TEST_DATA` is a process-launch override used by automated tests to isolate Electron userData; it is never accepted over IPC. Normal launches use Electron's standard `%APPDATA%\Milo` path. Development tooling and downloaded dependencies require their own maintenance and vulnerability review. M1A does not claim a full adversarial security audit.

## OpenCode / 0.4

OpenCode is the only runtime agent. Nine strict IPC operations expose discovery/state, connect/disconnect, explicit create/resume, prompt, interrupt and pending-permission replies. They expose no arbitrary URL, executable, HTTP proxy, credential or shell-execution parameter. The existing owning-webContents/main-frame/URL checks cover these operations. OpenCode authentication stays in main; provider secrets remain OpenCode-managed. Raw service stderr/configuration is never relayed or persisted. Credential-like error/tool strings are redacted defensively; arbitrary user/code content is not a secret vault.

The owned service binds 127.0.0.1 on a dynamic port, requires a random password, rejects anonymous health requests, verifies its PID/version and rejects redirects or origin changes. Milo never attaches to or kills another user's OpenCode server. TLS validation remains enabled. A certificate trust error is surfaced and requires proper host/provider trust configuration, never a silent validation bypass.

Session rules deny unsupported tools/subagents and external_directory, ask for read/glob/grep/edit/shell and retain existing configured/agent deny rules. Read/edit approval targets are canonical-checked against the one active workspace, excluding traversal, links, `.git` and `.env` paths. Broad or shell persistent patterns are not approvable; only provider-supplied exact read/edit paths may be remembered after an explicit checkbox selection. The main process re-reads the actual pending request before replying through OpenCode. Closing the dialog denies it. No settings weakening or auto-approval is performed globally.

**Provider permissions are not an operating-system sandbox.** An explicitly approved shell command has the Windows user's normal filesystem/network privileges; code or tools can attempt indirect access or launch children. Do not approve untrusted commands. Recent-project visibility supplies no agent context or implicit access grant. Strong per-task OS isolation and a hostile-tool audit remain future work. Other same-user processes can inspect memory/environment or access OpenCode data, as with ordinary local developer tools.

Events/history/activity are bounded in transit and activity storage; code/conversations persist as plaintext in the existing local database. The managed server's process lease closes on normal shutdown; stop remains unconfirmed while the actual API reports execution active. Reconnect restores the original session without replaying prompts. This release's mock and protocol tests do not prove live model/tool correctness: provider TLS prevented the required live coding task on this host.


## Provider discovery and configuration / 0.4.1

New strict IPC operations expose bounded public catalogue search, favorite updates, discovery refresh, validated same-session configuration, native authentication handoff and explicit test/cancel. They accept no provider URL, raw configuration, executable or credential. Public connection/profile labels and IDs are not secrets; the credential-list API is deliberately never called because its type includes raw values. Provider settings/headers/body and environment values are never projected. The inherited environment remains available to OpenCode for its native environment/credential-chain support; Milo does not inspect those credential values. Jev variables and server-password variables are removed from the native-auth handoff environment.

Native auth is a user-controlled console, so Milo cannot observe sign-in completion or cancel credentials already saved there. Cancel only cancels staged model selection. User-initiated refresh confirms the exact requested project model. Multiple accounts remain owned and selected by OpenCode; no merging, secret export, automatic credential rotation or account pooling is added.

Main checks the actual remote session directory before prompts, permission grants, configuration changes and history reconciliation. Changed remote model/mode/effort is surfaced before sending a stale prompt. Unsupported settings and unconfigured/disabled/unavailable choices are rejected without fallback. These checks reduce accidental cross-session execution; the separate get/switch/prompt operations cannot prevent every race with another local client. Native permissions and normal Windows-user privileges remain the boundary described above.

Connection tests require explicit consent, deny every tool, use an owned temporary session and preserve the original conversation. Cancelling before submission prevents inference; cancellation after submission may still incur provider usage. Error projection classifies bounded message/cause codes into static safe diagnostics, preserving TLS versus authentication versus quota distinctions. No TLS relaxation, insecure HTTPS agent, global certificate override or secret store was introduced. The latest NVIDIA request timed out; successful real OpenCode tool/variant execution was verified against a local HTTP mock, not a successful live NVIDIA model.


## Chat, attachments and preview / 0.5.0

Chat mode is enforced by a final deny-all rule in OpenCode, including after resume, model/agent switches and prompt preflight. Main also refuses pending tool grants in Chat. Entering Work is explicit, preserves identity and does not submit a prompt or auto-approve tools. Work approvals and manually started terminals retain the Windows-user limitations already described above.

Attachment IPC accepts native grants or stored UUIDs. The drop bridge derives paths from actual File objects in preload; fabricated file names/paths cannot grant filesystem access. PNG paste has strict base64/type/size checks. Files have a 10 MiB cap, UTF-8 text a 2 MiB cap, drafts 12 items/20 MiB. Symlink/canonical-path mismatches are rejected. Sensitive environment-file and Git metadata names are filtered. Folder references do not recursively read contents. ZIP directories are limited to 200 entries, 2 MiB per expanded entry, 8 MiB total and a 100:1 ratio; traversal/absolute/drive paths, duplicates, symlinks, encryption, unsupported compression, malformed bounds and checksum mismatches are rejected. Nothing is extracted into a workspace. DOCX preprocessing ignores embedded media/objects and rejects unsafe XML declarations. The selected model must report image/PDF support before submission.

Attachment snapshots and references are plaintext in the existing per-user data directory and are deduplicated. Removing a chip removes the draft selection and prevents its submission; it never deletes the original user file. This milestone does not provide an attachment storage retention/garbage-collection UI. Conversation export is a native-confirmed local Markdown/JSON save; no cloud/public sharing link is created. User-selected note/file content is not a secret vault.

Preview content uses an isolated nonpersistent Electron session and has no preload, Node, filesystem bridge or privileged IPC identity. Only HTTPS and HTTP loopback navigation is accepted; embedded credentials and file/application/javascript schemes are blocked. Permissions, downloads and popups are denied. TLS verification is not relaxed. Remote pages still make ordinary web requests and can run web scripts; the toolbar shows the actual location and external opening uses the existing confirmation. No browser automation or cookie extraction was added.

Read-only Git diffs use fixed argument arrays, path validation, disabled external diff/textconv, time/output bounds and no mutation commands. The configured-model audit uses public SDK metadata only. No raw config/credential endpoint, provider key, account pooling, Jev runtime or automatic paid fallback was added. Live tests were restricted to a configured NVIDIA entry reporting zero input/output price; all other providers stayed metadata-only under the user's cost constraint.
