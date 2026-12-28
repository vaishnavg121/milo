# Windows packaging and verification

Milo is packaged for Windows x64. Early previews are published on the [releases page](https://github.com/vaishnavg121/milo/releases). Their installers are built locally from source, as described here.

## Build

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd exec install-electron --no
pnpm.cmd brand
pnpm.cmd build
pnpm.cmd exec electron-builder --win nsis --x64
$env:MILO_PACKAGED_EXE = Join-Path (Get-Location) "release/win-unpacked/Milo.exe"
pnpm.cmd test:packaged
```

`pnpm package` regenerates original brand assets, compiles main/preload/renderer, and runs electron-builder for Windows x64 NSIS. It uses the already-downloaded Electron distribution. NSIS and compression tools are downloaded on first packaging use and cached by electron-builder.

Artifacts:

- `release/Milo-Setup-<version>-x64.exe` is the local validation installer.
- `release/win-unpacked/Milo.exe` is the runnable packaged application. Retain its complete directory.
- `release/Milo-Setup-<version>-x64.exe.blockmap` is packaging metadata.

Do not run the installer smoke procedure below against an existing personal installation.

The installer has Milo identity/icons, a normal uninstall registration, a Start Menu shortcut, and a page with a desktop shortcut that can be unticked, and a last page that offers to open Milo. It does not request administrative elevation. Its custom shortcut cleanup records ownership before removing a shortcut. Installer/uninstaller identity uses the same original seven-resolution ICO. The packaged app loads its bundled `milo://app` resources, never a Vite server.

These artifacts are **unsigned** development builds. No signing certificate was requested or used. Release signing, hardened fuses, signed update provenance, production channels, upgrade/rollback coverage, and distribution belong to M1H. `publish: null` is configured, and no auto-updater is installed or claimed to be active.

## File readers

`src/main/files` reads attached documents in an Electron utility process of its own (`out/main/fileReader.js`). It uses pdfjs-dist, `@napi-rs/canvas` (a native module, unpacked outside ASAR), tesseract.js with its English data, `@e965/xlsx`, word-extractor, utif2 and heic-decode. heic-decode contains libheif (LGPL-3.0), unmodified and replaceable; its licence file ships in the package. `electron-builder.yml` leaves out the parts that never run. tesseract.js loads the `tesseract-core*.js` files WITHOUT `-lstm` in Node, so keep those: without them Milo cannot read words in pictures, and only in the packaged app.

To check a package, run `tests/desktop/files.spec.ts` against its executable.

## Voice typing

`src/main/media/process.ts` (`out/main/speech.js`) speaks with the same package in a process of its own. The Kokoro model (Apache-2.0) is downloaded by the user and is not in the installer.

`src/main/voice` turns speech into text in an Electron utility process of its own (`out/main/voice.js`) with sherpa-onnx-node (Apache-2.0). Its platform package (`sherpa-onnx-win-x64`) holds a native module and the DLLs it needs, so all of it is unpacked outside ASAR. The speech model, NVIDIA Parakeet TDT 0.6B v2 (CC BY 4.0), is not in the installer: Milo downloads it when the user asks for it, from one fixed revision, and compares every file with its checksum (`model.ts`). It lives in `voice` in the user data folder.

`tests/desktop/voice.spec.ts` uses a stand-in for the download and the words. With `MILO_VOICE_MODEL` (the model's folder) and `MILO_VOICE_SOUND` (a 48 kHz WAV file of speech) it runs the real recognizer. Run that against a package too, because a missing DLL shows only there.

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

Uninstall checks exact ownership before launching the uninstaller. It verifies executable/registration/Start Menu removal and preservation of both a standard Milo userData sentinel and an outside-install source sentinel. It then removes only its own userData sentinel, leaving the data directory/database intact. Current reports use `evidence/v<version>/installer-smoke.json`. Source-file preservation on actual project metadata removal is separately tested with real linked project directories in unit and desktop tests.

For v0.3.0, the installer smoke command was attempted and refused before installation because the existing Start Menu `Milo.lnk` was present. It was not removed or overwritten, and no existing installation was uninstalled. The report distinguishes this untested install/upgrade path from successful NSIS construction and packaged-executable verification.

The installer smoke test was executed for M1A (0.1.0), including the installed executable's persistence test and cleanup. For the UI refinement milestone (0.2.0), NSIS packaging and the unpacked packaged application's persistence/theme restart test passed; installation/uninstallation was not repeated. The harness now reads the version from package.json. The interactive optional desktop-checkbox click path was compiled but not clicked by automation; silent installation verified the unchecked default in M1A. Installer/upgrade behavior across other Windows accounts, long/unicode paths, external displays, high-contrast mode, signing trust, and OS versions remains release-hardening work. No claim is made that those combinations were tested.

## User data and uninstall

Normal data is `%APPDATA%\Milo`; uninstall preserves it by default (`deleteAppDataOnUninstall: false`). Linked repositories are never installation-owned and are never passed to any removal operation. To back up data, close Milo and copy its userData directory. Do not delete that directory unless you intentionally want to remove your local conversations and settings.

No release was published. Local executables and test captures are ignored by Git.
