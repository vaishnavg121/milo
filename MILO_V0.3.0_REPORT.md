# Milo v0.3.0 — functional development workspace

Verified on Windows on **7 November 2026**. Working Mode now opens real local folders, edits files with bundled Monaco, runs user-controlled PowerShell through xterm.js/node-pty, and displays read-only Git status. Home, chats, projects, search, Theme Studio, motion preferences, and existing persistence remain available. No AI agents or Jev integration were added; no API key was requested, inspected, or used.

## Implemented functionality

- Native **Open Folder**, ten recent workspace paths, active path display, lazy expansion, refresh, file-type icons, and optional visibility of generated/Git directories. Directory reads stop at 1,000 entries. Inaccessible/missing paths produce errors; symlinks/junctions are displayed without following them.
- Real file/folder creation and rename. Deletion requires a native cancel-default confirmation and moves the selected item to the Recycle Bin. Workspace-root deletion and `.git` mutations are blocked. Existing project metadata removal still preserves source files and conversations.
- Locally bundled **Monaco 0.57.0**: independent file models/tabs, highlighting, line numbers/current line, find/replace, undo/redo, dirty indicators, Ctrl+S, close/discard confirmation, and Save As to a new file inside the workspace. Language support includes the requested JS/TS, Python, C/C++, Java, JSON, HTML/CSS, Markdown, YAML, and shell/PowerShell syntax.
- UTF-8, UTF-8 BOM, and BOM-marked UTF-16 LE/BE, with basic LF/CRLF preservation and a 2 MiB bound. External edits are detected and saving rechecks revisions. Reload, side-by-side read-only comparison, cancel, and explicit overwrite of the compared disk revision are available. Missing files retain their buffers and can be rescued with Save As.
- Real **PowerShell/ConPTY** sessions with streaming ANSI output, manual input, resize, copy/paste, clear, restart, close, exit/error state, workspace-relative initial CWD selection, and up to four terminal tabs. Start is explicit; no profile, previous command, or previous shell restarts automatically.
- Read-only **Git** repository path, branch, modified/untracked summary, and refresh. New repositories, detached HEAD, non-Git folders, and missing Git are handled. No automatic stage/commit/merge/reset/push feature exists.
- Existing resizers and Focus Mode, plus explorer/assistant/terminal visibility toggles and layout reset. Workspace context, existing tab paths, active file, layout, and preferences restore after restart. Navigation within Milo retains unsaved buffers and running shells.

## Architecture and data preservation

`src/main/workspace.ts` owns canonical workspace roots, relative-path validation, lazy filesystem operations, encoding, revision checks, safe saves, and fixed-argument Git inspection. Saves use an exclusive temporary sibling, flush, a second revision/path check, and replacement rename. `src/main/terminal.ts` owns UUID sessions, bounded in-memory output, lifecycle, listeners, and cleanup. Renderer requests cross the existing strict, sender-validated IPC channel; no raw Node/filesystem/process object is exposed.

Workspace recents/tabs use the additive `workspace.v1` key in existing SQLite settings. Layout gains optional visibility flags. **Database implementation and schema version 1 are unchanged**; no reset/migration or existing preference replacement was required. Application ID remains `dev.milo.desktop`, identity remains Milo, and normal data remains `%APPDATA%\Milo`. Automated mutation tests use disposable repositories/data, not personal projects.

Monaco's five workers and fonts are compiled locally; CSP adds only same-origin workers. Editor/terminal colors consume Milo tokens and opaque code surfaces. Existing sandbox, context isolation, Node-disabled renderer, exact-frame checks, navigation policy, and installer identity remain intact. Details: [architecture](ARCHITECTURE.md), [security](SECURITY.md), [packaging](PACKAGING.md).

## Executed validation

| Command/check | Final result |
| --- | --- |
| `pnpm typecheck` | Passed |
| `pnpm test` | **22 passed**, zero failed/skipped |
| `pnpm test:desktop` | **6 passed**, zero failed/skipped/flaky |
| `pnpm test:development` | **1 passed**, real Vite renderer and native Electron |
| `pnpm package` | Production build and Windows x64 NSIS completed |
| `pnpm test:packaged` | **2 passed**, zero failed/skipped/flaky |
| Staged diff review | `git diff --cached --check` passed |

The shared development/desktop/packaged journey uses actual disposable files and a Git repository. It opens folders/files, retains dirty buffers across tabs/navigation, declines discard/window-close, edits/saves, uses find/replace and undo/redo, saves a copy, handles external conflicts/reload/explicit overwrite, creates/renames/deletes with cancellation and confirmation, inspects Git, runs `node --version`, `python --version`, `pnpm --version`, and `git status --short`, resizes/restarts/closes shells, and verifies shell **and child-process PIDs** disappear. Immediate application shutdown after starting a session is checked, then restart confirms tabs/layout/theme without restored shells. Packaged tests assert local worker URLs and no HTTP(S) resource requests.

Additional unit/native coverage includes traversal/alternate streams/reserved names/junctions, outside-source preservation, binary/oversized files, encoding/EOL preservation, actual read-only write failure, external deletion and buffer recovery, recent-folder refresh, legacy preferences, SQLite preservation, Git untracked/unborn/detached/missing behavior, and all v0.2 regression journeys. Actual 900 × 640 and light/dark layouts were captured and visually inspected.

Evidence: [machine-readable summary](evidence/v0.3.0/validation-summary.json), [typecheck](evidence/v0.3.0/typecheck.txt), [unit tests](evidence/v0.3.0/unit-tests.txt), [desktop](evidence/v0.3.0/desktop-tests.txt), [development](evidence/v0.3.0/development-tests.txt), [packaged](evidence/v0.3.0/packaged-tests.txt), [packaging](evidence/v0.3.0/packaging.txt), [packaged security/identity](evidence/v0.3.0/packaged-identity.json). The packaging transcript omits one repetitive dependency-reference line. Remaining build notices concern large local editor chunks, unsigned binaries, the intentionally skipped source rebuild, and test color-environment settings.

## Native dependency and release evidence

Runtime dependencies added: Monaco **0.57.0**, xterm **6.0.0**, fit addon **0.11.0**, node-pty **1.1.0**. @electron/rebuild **4.2.1** supplies an optional source rebuild command. A forced source build was attempted and failed because Visual Studio C++ tools are absent. The matching bundled Windows x64 **Node-API** prebuild and ConPTY DLL are verified under Electron **45.2.3**, Node **24.22.2**, ABI **150**, Node-API **10**; no compiler is needed for this verified prebuild. node-pty native/runtime/helper files are unpacked outside ASAR. Both development and packaged shells were exercised successfully.

The final implementation uses the bundled ConPTY DLL after rapid-close/shutdown testing exposed a problem with the OS-default path. Editor models only reload on explicit actions, preventing fast typing from being rewound by React renders. Comparison uses two read-only Monaco views to avoid asynchronous diff jobs surviving rapid development-modal disposal. The final journeys pass with those repairs.

- Installer: **`release/Milo-Setup-0.3.0-x64.exe`**, **147,032,262 bytes**.
- SHA-256: **`0cbfc0a16343e4d7a006bd9bd094b7090f00e148a8aefefe91b177f768483be1`**.
- Runnable packaged app: **`release/win-unpacked/Milo.exe`**; retain its complete directory.
- Installer/app remain unsigned development artifacts. No updater or release publishing was activated.

**Installer installation/upgrade/uninstallation is not claimed as passed.** The guarded smoke command was attempted and refused before installation because the existing Start Menu `Milo.lnk` was present. That shortcut was left untouched; no prior installation was uninstalled and the smoke attempt made no user-data changes. NSIS creation and the actual unpacked packaged executable are independently verified. Historical M1A installer tests remain historical.

## Actual screenshots

| View | Capture |
| --- | --- |
| Packaged editor, explorer, Git and running PowerShell | [Working terminal](evidence/v0.3.0/packaged/terminal-running.png) |
| Packaged workspace | [Dark](evidence/v0.3.0/packaged/workspace.png) · [Light](evidence/v0.3.0/packaged/workspace-light.png) |
| Minimum logical window after restart | [900 × 640](evidence/v0.3.0/workspace-compact.png) |
| Theme Studio / retained Home and Chat | [Theme Studio](evidence/v0.3.0/themes/theme-studio.png) · [Home](evidence/v0.3.0/regression/home.png) · [Chat](evidence/v0.3.0/regression/conversation.png) |

## Run development and manually test

Use Windows, Node.js 24.9+, and the pinned pnpm 10.32.1:

```powershell
cd C:\Users\gvnag\Documents\ChatGPT\Milo
pnpm.cmd install --frozen-lockfile
pnpm.cmd exec install-electron --no
pnpm.cmd native:verify
pnpm.cmd brand
pnpm.cmd dev
```

To test the packaged app directly, run `C:\Users\gvnag\Documents\ChatGPT\Milo\release\win-unpacked\Milo.exe`. No development server is required. Git, Node, Python, and pnpm commands depend on separately installed tools available to PowerShell.

1. Create a disposable folder with a small source file and optionally run `git init` there.
2. Open **Workspace → Open Folder** and select it. Expand a folder and open source files.
3. Type, switch tabs, and navigate Home → Workspace. Confirm your unsaved buffer remains. Close a dirty tab and choose **Keep editing**.
4. Use Ctrl+F / Ctrl+H to find/replace and Ctrl+Z / Ctrl+Y for undo/redo. Press Ctrl+S and verify the actual file. Use Save As for a new workspace copy.
5. Change an open file externally. Try Save and review disk/local comparison. Cancel, reload, or explicitly overwrite the compared version.
6. Select a directory/file, use New File/New Folder/Rename, then Delete. Decline once and verify it remains; confirm only for disposable content and check the Recycle Bin.
7. Click **Start PowerShell**. Run the version/status commands above, resize the terminal, copy/paste, clear, restart, and close its tab. Set a relative directory to start another shell there.
8. Click **Refresh Git status** and check branch/path/changed files. Open a non-Git folder to review its honest status.
9. Toggle explorer/assistant/terminal, resize separators, try Focus Mode and Reset Layout. Test Aurora/Forest/Oceanic/custom and reduced motion in Settings.
10. Save your work, close Milo, and reopen. Check workspace paths, existing tabs, active file, theme and layout. No previous shell or command should restart. Recheck Home/Chat/Projects/Search.

## Known limitations and next scope

No critical failure remains in the executed final journeys; this is not a claim of exhaustive OS/hardware testing. Editor files are bounded to 2 MiB and twenty tabs; unsupported/binary encodings, UNC roots, link traversal, case-only renames, moving files between directories, and advanced language-server/debugger features are outside this milestone. Save As requires a new path inside the active workspace. Comparison is side by side, without computed diff markers. Folder/Git refresh is manual; open-file external-change checks poll. Unsaved drafts are memory-only and not crash-recovered.

The terminal has the user's ordinary Windows permissions and can change directory; it is not a filesystem sandbox. Revision/path rechecks are not kernel-enforced protection against a malicious same-user process racing file replacement. Atomic saves do not preserve every custom ACL/alternate stream/extended attribute. See SECURITY.md. Broader installer upgrades, signing trust, high-contrast/multi-monitor QA, and GPU benchmarking remain unverified. Browser and assistant panels remain honestly unavailable; no agent or Jev call occurs.

Recommended v0.4 scope after personal testing: crash-safe draft recovery, watcher/paging improvements, ACL-aware saves, installer upgrade/signing verification, and a separately reviewed first agent-adapter contract with explicit permissions/streaming/cancellation. Keep automated execution and Jev orchestration separate until those boundaries are validated.

## Git delivery

Implementation/validation commit: **`3347d18c93fdfd04aa1583e59c94a4980ac88419`** on the existing default branch **`master`**. This report is added in a following documentation commit. Author identity was verified before coding. No remote is configured, so nothing was pushed, published, or force-pushed. Runtime databases, caches, dependencies, build output and release binaries remain ignored; committed PNGs/logs are the requested validation evidence.
