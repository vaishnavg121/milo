# Windows packaging and verification

The current local validation milestone is **0.7.3**. The installer is available at `release/Milo-Setup-0.7.3-x64.exe`. See [the completion report](MILO_V0.7.3_AUTHENTICATION_PICKER_REPORT.md) for results and Antigravity execution blockers. Antigravity supports setup and session metadata. Antigravity chat and coding remain disabled. Identity, schema v3, normal data path and uninstall preservation remain unchanged. Older milestone sections below are historical records.

## Build

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd exec install-electron --no
pnpm.cmd brand
pnpm.cmd build
pnpm.cmd exec electron-builder --win nsis --x64 '--config.directories.output=release/v0.7.3'
$env:MILO_PACKAGED_EXE = Join-Path (Get-Location) "release/v0.7.3/win-unpacked/Milo.exe"
pnpm.cmd test:packaged
```

`pnpm package` regenerates original brand assets, compiles main/preload/renderer, and runs electron-builder for Windows x64 NSIS. It uses the already-downloaded Electron distribution. NSIS and compression tools are downloaded on first packaging use and cached by electron-builder.

Artifacts:

- `release/v0.7.3/Milo-Setup-0.7.3-x64.exe` — local validation installer; Antigravity coding remains disabled.
- `release/v0.7.3/win-unpacked/Milo.exe` — runnable packaged application; retain its complete directory.
- `release/v0.7.3/Milo-Setup-0.7.3-x64.exe.blockmap` — packaging metadata, not an enabled update service.

This output override preserves earlier release directories. The verified installer is also available directly in the release folder. Do not run the historical installer-smoke procedure below against an existing personal installation; upgrade/uninstall was not tested for this candidate.

The installer has Milo identity/icons, a normal uninstall registration, a Start Menu shortcut, and an opt-in desktop-shortcut page. It does not request administrative elevation. Its custom shortcut cleanup records ownership before removing a shortcut. Installer/uninstaller identity uses the same original seven-resolution ICO. The packaged app loads its bundled `milo://app` resources, never a Vite server.

These artifacts are **unsigned** development builds. No signing certificate was requested or used. Release signing, hardened fuses, signed update provenance, production channels, upgrade/rollback coverage, and distribution belong to M1H. `publish: null` is configured, and no auto-updater is installed or claimed to be active.

## Native terminal binaries

node-pty 1.1.0 ships Windows x64 Node-API ConPTY binaries. `pnpm native:verify` loads the actual binding under Electron (ABI 150 / Node-API 10 here) and checks its bundled ConPTY DLL. Sessions explicitly use that DLL to handle rapid close/shutdown reliably. `pnpm build` requires this check; initial dependency installation may defer it if Electron's separate runtime download is still missing. node-pty runtime files, binaries, DLLs, and helpers are unpacked outside ASAR. Monaco workers and fonts are compiled as local renderer assets. The packaged journey exercises actual editing, worker startup, PowerShell I/O, resizing, child-process cleanup, and immediate shutdown without a dev server.

An optional `pnpm native:rebuild` uses @electron/rebuild for the installed Electron version. A forced source build was attempted here and failed because Visual Studio C++ tools were absent; the bundled Node-API prebuild loads successfully. A source build is unnecessary for this matching prebuild. Other platforms/architectures may need the Microsoft C++ build tools, Windows SDK, and Python. Do not claim a source rebuild succeeded on this machine.

## Automated installer smoke test

The guarded harness refuses to overwrite an existing Milo installation, Start Menu/desktop shortcut, or non-fresh target. It installs for the current user into this repository's `artifacts/local/installer-Milo`, checks HKCU uninstall registration and the shortcut's exact executable target, and creates preservation sentinels.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\installer-smoke.ps1 -Stage Install
$env:MILO_PACKAGED_EXE = Join-Path (Get-Location) 'artifacts\local\installer-Milo\Milo.exe'
pnpm.cmd test:packaged
Remove-Item Env:\MILO_PACKAGED_EXE
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\installer-smoke.ps1 -Stage Uninstall
```

Uninstall checks exact ownership before launching the uninstaller. It verifies executable/registration/Start Menu removal and preservation of both a standard Milo userData sentinel and an outside-install source sentinel. It then removes only its own userData sentinel, leaving the data directory/database intact. Current reports use `evidence/v<version>/installer-smoke.json`; historical M1A evidence remains in `evidence/installer-smoke.json`. Source-file preservation on actual project metadata removal is separately tested with real linked project directories in unit and desktop tests.

For v0.3.0, the installer smoke command was attempted and refused before installation because the existing Start Menu `Milo.lnk` was present. It was not removed or overwritten, and no existing installation was uninstalled. The report distinguishes this untested install/upgrade path from successful NSIS construction and packaged-executable verification.

The installer smoke test was executed for M1A (0.1.0), including the installed executable's persistence test and cleanup. For the UI refinement milestone (0.2.0), NSIS packaging and the unpacked packaged application's persistence/theme restart test passed; installation/uninstallation was not repeated. The harness now reads the version from package.json. The interactive optional desktop-checkbox click path was compiled but not clicked by automation; silent installation verified the unchecked default in M1A. Installer/upgrade behavior across other Windows accounts, long/unicode paths, external displays, high-contrast mode, signing trust, and OS versions remains release-hardening work. No claim is made that those combinations were tested.

## User data and uninstall

Normal data is `%APPDATA%\Milo`; uninstall preserves it by default (`deleteAppDataOnUninstall: false`). Linked repositories are never installation-owned and are never passed to any removal operation. To back up data, close Milo and copy its userData directory. Do not delete that directory unless you intentionally want to remove your local conversations and settings.

No release was published. Local executable artifacts are ignored by Git; build sources, original assets, configuration, and validation evidence are committed. The milestone report records the exact artifact digest and Git delivery status.

## OpenCode v0.4 packaging

The packaged app includes the pinned first-party v2 HTTP client but does not bundle, install, update or modify OpenCode itself. OpenCode v2.0.x must be on PATH before Milo starts. The packaged UI tests connect to the actual installed CLI, discover models, create an empty real session and resume the same ID, with no model request. Full live coding remains partial because provider TLS transport reports a certificate-chain error. The installer/shortcut guard is retained; existing Milo software must never be removed merely to force this test. See the v0.4 report for actual package/guard results.

## OpenCode controls / 0.4.1

The package includes `resources/opencode-catalog.json` as a public extraResource. Main resolves it relative to `process.resourcesPath` in a packaged app, so browsing discovery does not depend on the checkout. Existing ASAR isolation, local Monaco workers, node-pty unpacking, application identity and data preservation remain unchanged. The separately installed OpenCode CLI and its authentication data are never bundled.

The v0.4.1 package journeys verify real session model/mode/variant changes and resume via the exact typed backend, along with bundled editor, terminal, persistence and security regressions. No Vite server is needed. These are session/protocol tests, not proof of successful NVIDIA inference. The current detailed results and installer digest are in `MILO_V0.4.1_REPORT.md` and `evidence/v0.4.1/verification.json`.

## Desktop simplification / 0.5.0

The release installer is `release/Milo-Setup-0.5.0-x64.exe`; run `release/win-unpacked/Milo.exe` with its complete directory for the unpacked application. Identity, normal data path, per-user assisted NSIS settings, shortcut ownership guards and data-preserving uninstall are unchanged. No updater or publishing channel was activated.

The v0.5.0 release suites run conversation/mode/attachment/drop/paste/export/restart and isolated-browser checks in native, Vite development and packaged Windows builds. Packaged verification also runs the existing local Monaco/ConPTY/Git and real OpenCode session-selection journeys. The public catalogue remains a verified extraResource; OpenCode itself and its credentials are not bundled. The current exact results/digests and installer guard outcome are in `MILO_V0.5.0_REPORT.md` and `evidence/v0.5.0/verification.json`.

`pnpm test:opencode` is now a repeatable installed-service and local-mock test, with no live provider inference. `test:live-zero` requires `MILO_LIVE_ZERO_PRICE=1`; it is a separate explicitly approved probe, not a normal packaging step. This release's NVIDIA timeout evidence does not constitute successful live coding. Native authentication/account switching still requires human account verification.

## OpenCode reliability patch / 0.5.1

The current installer is `release/Milo-Setup-0.5.1-x64.exe`. Real NVIDIA coding, approvals, Python tests, Build/Plan switching, denial, cancellation and same-ID recovery were verified in the final packaged executable using the exact Nemotron baseline. See `MILO_V0.5.1_DEBUG_REPORT.md` and `evidence/v0.5.1/verification.json` for scope, results and hashes. No installer identity, schema, normal data path, updater or uninstall setting changed. The existing-install guard still refused overwrite. The optional live harness now also requires an explicitly approved `MILO_LIVE_MODEL` and refuses catalogue-order selection or an incomplete response.

## Pre-manual hardening / 0.5.2

The latest installer is `release/Milo-Setup-0.5.2-x64.exe`; the complete `release/win-unpacked` folder remains the directly runnable build. This patch fixes reproduced draft-navigation, menu accessibility/clipping, setup scrolling and native preview zoom defects. No new live inference, physical installation, upgrade or uninstall was performed during this QA pass. Identity, schema, user-data path, installer guards and updater settings remain unchanged. Current results and artifact digests are in `MILO_PRE_MANUAL_QA_REPORT.md` and `evidence/pre-manual/verification.json`.

## Daily-use refinement / 0.6.1

The 0.6.1 package includes a 980px conversation column, integrated compact composer, themed agent/variant controls, two-pane tool tabs, persistent split/sidebar layout and native application zoom. The per-workspace dock model and font/zoom fields are additive preferences; SQLite remains schema v3. Existing OpenCode/terminal/browser security boundaries and Dino identity remain unchanged. Final checks and hashes are in `MILO_V0.6.1_UX_REPORT.md` and `evidence/v0.6.1/verification.json`. No existing installation was overwritten or uninstalled.

## v0.6.2 interaction verification

Normal selection uses a composer-anchored popover; detailed diagnostics remain available on explicit request. Context estimates use resolved native limits and individual response token metadata, never cumulative session totals. Real edge dragging, center grouping and Undo are checked with running PowerShell and retained Monaco buffers. All automated runs use disposable roots; the installer is packaged without changing the installed Milo.

## v0.6.3 Settings verification

All six Settings sections are checked in native, development and packaged builds across laptop/desktop widths and 80–150% app zoom. Data/log folder operations accept fixed enum targets only. Structured logs exclude prompts, credentials and raw provider output. Preference additions preserve schema v3 and existing user data. Installer generation and all UI tests use disposable data roots; the installed Milo is not modified.

## v0.6.4 UI and lifecycle verification

The sequential picker orders configured providers/models first. New Chat uses separate bounded drafts; first submission atomically persists the titled conversation and message. Native zoom and Settings share 80–200% persisted application zoom. See MILO_V0.6.5_REFINEMENT_REPORT.md for final screenshots, regression results and package hashes.

Milo v0.6.5 opens configured model choices directly, visualizes last-known context, coordinates palette surfaces and effects, and adds persistent expanded/collapsed/hover sidebar modes. See the refinement report for verification and limits.
