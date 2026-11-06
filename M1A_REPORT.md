# Milo M1A delivery report

**Version:** 0.1.0 · **Date:** 6 November 2026 · **Platform:** Windows x64

M1A is implemented, packaged, and verified locally. Milo opens as a genuine Electron desktop application. No AI provider or coding agent is connected, and no M1B or later execution features were implemented. This is a tested desktop foundation, not a claim of M1H release hardening.

## Delivered functionality

- Original folded-M SVG identity, wordmark treatment, light/dark variants, nine PNG sizes, seven-resolution Windows ICO, window/executable/installer/shortcut branding, and a restrained welcome entrance animation. Assets regenerate with `pnpm brand`.
- A polished home screen, quick actions, recent conversations/projects, responsive sidebar with collapse/expand and tooltips, native-styled title bar, and consistent tokens/components. Motion respects both the Windows preference and Milo's reduced-motion setting.
- Chats: create, rename, pin/unpin, open, delete with a cancellation-default native confirmation, associate/reassociate with projects, and preserve messages/metadata across restarts.
- Local notes with Markdown, fenced code, syntax highlighting, code copy, timestamps, a keyboard-friendly composer, and explicit disclosure that AI requires a future integration. The application never fabricates assistant responses.
- Projects: name/description, optional native-picked directory, reopen an existing linked project, edit/rename, overview/activity, project chats, and metadata removal. Removal preserves actual files and moves retained conversations into personal space.
- Persisted global SQLite search across chat titles, saved note content, project names, and descriptions, including categorized results and arrow/Enter navigation.
- Settings for two dark appearance variants, system/reduced motion, Enter-to-save behavior, compact navigation, exact data path, runtime/build information, and truthful integration readiness.
- Electron main/preload/renderer separation, shared typed contracts, strict validated IPC, transactional SQLite repositories and migration v1, single-instance behavior, persistent window placement/dimensions/maximized state, error boundaries, and startup failure messages.
- A Windows x64 NSIS installer with per-user registration, Start Menu identity, opt-in desktop shortcut, normal uninstallation, and preservation of Milo user data and linked files. No release publication or fake updater is enabled.

The existing repository at `C:\Users\gvnag\Documents\ChatGPT\Milo` was reused. Next.js/FastAPI were removed from the active application. The previous Jev Forge milestone remains in Git history and `docs/history/JEV_FORGE_M1_REPORT.md`; ignored legacy data was preserved.

## Desktop startup

Run the built application directly:

```powershell
.\release\win-unpacked\Milo.exe
```

Keep that entire directory together. Alternatively, run `release\Milo-Setup-0.1.0-x64.exe` to install Milo for your Windows account. Neither build requires a development server or a separately installed Node/Python runtime on the destination machine.

Development from this checkout:

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd exec install-electron --no
pnpm.cmd brand
pnpm.cmd dev
```

Node 24.9+ and pinned pnpm 10.32.1 are required for development. Initial downloads require internet; local application use does not. `pnpm build` followed by `pnpm start` launches the compiled desktop app. Close the app normally; Ctrl+C stops development tooling. Verification windows and the temporary test installation were closed/removed after testing.

Normal data is `%APPDATA%\Milo\milo.sqlite3`, plus WAL sidecars and Electron local state. Settings displays the exact runtime directory. `MILO_TEST_DATA` is a process-only test override; it is not exposed over IPC. No provider credentials are stored.

## Actual validation

| Check | Result and evidence |
| --- | --- |
| TypeScript | Passed, `evidence/m1a-typecheck.txt`. |
| Repository/policy tests | **12 passed, 0 failed, 0 skipped**, `evidence/m1a-unit-tests.txt`. Covers migrations, future-schema refusal, transaction rollback, CRUD, project-file preservation, persisted search, settings/window records, input rejection, URL/resource policies, and offscreen restoration. |
| Native desktop journeys | **3 passed, 0 failed, 0 skipped**, `evidence/m1a-desktop-tests.txt`. Real Electron windows exercise the full project/chat flow, Markdown/highlighting/copy, rename/pin/delete, association, search, settings and exact window-size restoration after restart, single-instance behavior, malicious content, IPC rejection, and minimize/maximize/restore. |
| Production build | Passed for main, sandbox-compatible CJS preload, and renderer; `evidence/m1a-build.txt`. Markdown/highlighting loads separately from the home bundle. |
| Development startup | `pnpm dev` opened the native window and its home content was inspected with Windows computer-use tooling. Vite's React refresh scripts use a development-only CSP nonce; production does not include that nonce or its localhost WebSocket allowance. Native Ctrl+K was also exercised. |
| Packaging | NSIS EXE built successfully; `evidence/m1a-packaging.txt`. Executable metadata identifies Milo 0.1.0. |
| Packaged executable | **1 passed**, `evidence/m1a-packaged-tests.txt`. Runs `release/win-unpacked/Milo.exe` on `milo://app/index.html`, verifies `app.isPackaged`, saves notes/preferences, restarts, verifies retained data/security, and closes through the app control. No Vite server is involved. |
| Actual installed executable | **1 passed**, `evidence/m1a-installed-tests.txt`, using the executable produced by the final installer in the isolated test directory. |
| Installer/uninstaller | Both exited **0**. HKCU registration, exact Start Menu shortcut target, unchecked desktop-shortcut default, executable removal, registration/shortcut removal, standard Milo user-data preservation, and source-sentinel preservation passed. See `evidence/installer-smoke.json`. |
| Git/content audit | Staged diff check passed. Generated databases, dependencies, caches, compiled output, temporary installations and release binaries are ignored. Credential-pattern scan found no embedded keys. |

The machine-readable summary is `evidence/validation-summary.json`; packaged security/identity is `evidence/packaged-identity.json`. Native dialogs are mocked only in deterministic Electron journey tests; the NSIS installation and uninstallation were actually run for the current Windows account. The installer harness refuses to overwrite an existing Milo installation and verifies the exact test target before uninstalling.

Commands:

```powershell
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd build
pnpm.cmd test:desktop
pnpm.cmd package
pnpm.cmd test:packaged
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\installer-smoke.ps1 -Stage Install
$env:MILO_PACKAGED_EXE = Join-Path (Get-Location) 'artifacts\local\installer-Milo\Milo.exe'
pnpm.cmd test:packaged
Remove-Item Env:\MILO_PACKAGED_EXE
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\installer-smoke.ps1 -Stage Uninstall
```

Validation fixed a SQLite escape-character error, Windows frame normalization during restoration, NSIS include ordering, and development CSP/React-refresh compatibility. Desktop tests wait for the actual native window to become visible before checking restored bounds, rather than racing DOM rendering against Electron's ready-to-show event. Final results above contain no failed checks.

## Installer artifact

Path: **`C:\Users\gvnag\Documents\ChatGPT\Milo\release\Milo-Setup-0.1.0-x64.exe`**

Size: **125,991,290 bytes**

SHA-256: `70576e49d918bdfd7671d111f2c381e4a85ea50f33e07a825769258957c17a3d`

The artifact is an **unsigned development build**. Signing and production release trust remain M1H work. The final installer was installed, its installed application was tested, and that test installation was uninstalled. The reusable unpacked build and installer remain in the ignored `release/` directory.

## Screenshots

![Milo home](evidence/screenshots/home.png)

Additional captures: [conversation](evidence/screenshots/conversation.png), [project overview](evidence/screenshots/project.png), [compact 900×640 window](evidence/screenshots/compact.png), and [packaged application](evidence/screenshots/packaged.png). These use synthetic test data. The native window was also visually inspected independently with Windows tooling.

## Known limits and remaining manual checks

- No providers, models, accounts, agent execution, terminal/editor/browser/Git workspace, Jev, or Auto mode. Future navigation explains the relevant milestone instead of simulating a connected feature.
- The interactive optional desktop-shortcut checkbox was compiled but not clicked by automation. Silent installation verified its unchecked default. Broader installer UX, upgrades/rollback, signing trust, high-contrast mode, and additional DPI/multi-monitor/Windows combinations require M1H testing.
- Local SQLite is plaintext under the Windows account's permissions. M1A does not isolate future agent processes or claim an adversarial security audit. Path restrictions are not full OS sandboxing.
- Search is bounded SQLite substring search, not an indexed semantic retrieval system. Notes do not stream, and unsaved composer drafts are not durable messages.
- Sidebar collapse is implemented; freeform sidebar resizing is not. The tested minimum native window is 900×640. Further accessibility and hardware/scaling coverage remains appropriate before broad distribution.
- Tooling reports upstream deprecated transitive packaging packages and a harmless test-runner color-environment warning. They did not prevent the recorded builds or tests.

## Git delivery

Implementation commit: **`2793b1f6efd6fa33896d7e98b67d9ac3d6a42696`** — `Build Milo M1A native desktop foundation`.

Branch: **master**, the inherited default/current branch. The configured author email matches the email returned by the authenticated GitHub profile. This report is committed as a follow-up documentation commit; `git log -2 --oneline` shows both delivery commits.

Push status: **not pushed — no remote is configured**. No public repository was created, no release was published, and no force push was attempted. To connect the intended private repository later:

```powershell
git remote add origin <YOUR_PRIVATE_REPOSITORY_URL>
git push -u origin master
```

## Recommended M1B scope

After the manual M1A walkthrough, add the project-scoped working space: permission-bounded file explorer, Monaco editor with safe save behavior, supervised terminal lifecycle/cancellation, isolated browser surface, and Git status/diffs. Keep those capabilities behind new validated IPC operations and test filesystem/process boundaries independently. Do not add coding-agent execution or Jev in M1B. No M1B work was started in this run.
