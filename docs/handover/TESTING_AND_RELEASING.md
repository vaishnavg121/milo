# Testing and releasing

## Set up on Windows (the real target)

You need Windows 11, Node 24.9 or newer and the pnpm version from `package.json`.

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd exec install-electron --no
pnpm.cmd dev          # run from source
pnpm.cmd typecheck
pnpm.cmd test         # unit tests (node:test, not vitest)
pnpm.cmd build        # needed before desktop tests
pnpm.cmd test:desktop # Playwright drives the real Electron app with throwaway profiles
pnpm.cmd package      # installer and unpacked app in release\
```

One desktop file: `pnpm.cmd exec playwright test tests/desktop/team.spec.ts --trace off`. Name the file with `.spec`: a filter
like `voice` also matches folder names and starts everything.

## Rules on the owner's PC

- Never close, replace or change the installed or running Milo. Never run an installer there without a yes.
- Stop only programs that you started. Do not touch their agents, Ollama, network or firewall settings.
- Desktop tests open windows and need the keyboard focus. **Run them on a hidden desktop**, so the owner can go on working: put the test
  command into a `.cmd` file and start it with `scripts/hidden-desktop.ps1`. Nothing appears on the screen. The clipboard is still shared
  with the owner, and at most two runs at once fit into the memory. Clipboard tests need the PC unlocked.
- A listener that Milo adds by hand for `input` belongs on `document`, never on an element inside React's root. It would run before React has read
  the box, and a change of state there can put the old text back (2026-12-30, `Sitter.tsx`: about 2 of 100 first words were lost).
- Tests leave folders named `milo-…` in the temp folder. A full run needs a few GB. Delete only what your run made.
- OpenCode finds Ollama and LM Studio by itself. A test that starts the real OpenCode must import `tests/support/localPrograms.ts`, or it can load a real model onto the owner's graphics card (that happened on 2026-12-29).
- Use stand-in agents. Real accounts, plans and Jev need a yes for that run.
- Leave the untracked files in the folder alone.

## Set up in a Linux container

Useful for most work, but it is not proof for Windows.

- `pnpm install`, then build the terminal module once: `npx node-gyp rebuild` in `node_modules/node-pty`. If its headers cannot be
  downloaded, add `--nodedir=<node install folder>`.
- `pnpm build` always fails here (it checks the Windows terminal files). Use `npx electron-vite build`, or desktop tests run on an
  old build.
- Fonts: run `node scripts/bundle-fonts.mjs` and link `node_modules/electron/dist/resources/fonts` to `build/fonts`.
- Tray icon: `node_modules/electron/dist/resources/milo.ico` must exist and really be a PNG here. Copy
  `resources/brand/milo-32.png` to that name, or closing the window ends Milo.
- Desktop tests: `ELECTRON_DISABLE_SANDBOX=1 xvfb-run -a -s "-screen 0 1600x1100x24" npx playwright test <file> --trace off`. Runs
  with `MILO_SHOTS` need `-screen 0 3200x2000x24`. If the window never opens, start Electron with `--no-sandbox` through a small
  wrapper named `electron`, in a folder given as `ELECTRON_OVERRIDE_DIST_PATH`.
- Phone tests: `pnpm --dir phone build` first, and `MILO_CHROMIUM=<path of chromium>`.
- Known to fail on Linux without any change: about 19 unit tests (`antigravityTerminal`, `edgeCases0100`, `jev`, `plugins`,
  `windowsSecrets`: they need PowerShell or Windows encryption), and desktop specs that need a real terminal, key storage or window
  focus: agent, antigravity, browser-tabs, cli-runtimes, connections, daily, docking, fonts-0105, handoff, jev,
  journeys:159, models:260, opencode-connect, picker-accounts, plugins-oauth, settings:23, setup, theme, typography, ux, workspace.
  `agent-ui.spec.ts` fails about half the time. When unsure, compare with the untouched branch in a second worktree.

## What the tests are

| Folder | What |
| --- | --- |
| `tests/unit` | Services and rules, with real SQLite and stand-in agents |
| `tests/desktop` | The built app, driven like a user |
| `tests/packaged` | The packaged app; `playwright.packaged.config.ts` also runs files, skills and voice there |
| `tests/development` | Older journeys against the dev server |
| `tests/live` | Opt-in, with real programs or accounts; each needs its own `MILO_LIVE_…` variable |
| `tests/support` | Stand-ins and helpers |
| `relay/test` | The relay in Cloudflare's own runtime |

- **Layout check.** `tests/desktop/layout-pass.spec.ts` with `tests/support/layoutCheck.ts` opens the screens in many sizes and lists
  overlaps, cut-off and squeezed parts. **Every new screen or panel goes in there.** `MILO_LAYOUT_SHOTS=<folder>` keeps pictures;
  the folder must exist, or every layout test fails at its end.
- **Where things stand:** `tests/desktop/middle.spec.ts` measures the message box and the card against the middle of the free space in Chat, Work and Milo.
- **Clicks that many tests share:** `pickAgent`, `closePicker`, `setUpMilo` in `tests/support/choices.ts`; `openPage`, `chatAction` in
  `tests/support/ui.ts`. Use them, because the screens move.
- **The Start menu.** Before its first notification, and already when `Notification.isSupported()` is called, Electron points the Start menu's `Milo.lnk` to the program
  that runs. Until a.38 the packaged tests did that to the owner's own entry (found 2026-12-29). Now a test never reaches Electron's notifications (`newNote` in `index.ts`;
  tests set `globalThis.miloTestNote`), and `tests/support/startMenu.ts` makes a run fail that changed the entry. Do not start a packaged copy without `MILO_TEST_DATA`.
- **Before you delete a folder** that you did not make in this session, look at what is in it and what runs from it, also in `release` and in the temporary folder.
- `free-models.spec.ts` needs 14 GB of free disk space, because Milo leaves 10 GB free. Tests leave folders named `milo-…` in the temporary folder.
- **Tests that end Milo** through the Close button must first set the preference `keepRunning` to false.
- In Milo mode the line of steps always contains "Planning" and "Testing". Wait for `.auto-status.is-working` instead.
- **At the same time:** unit tests in four parts are fine. Of the desktop tests run at most two files at once on the owner's PC: five used up its
  16 GB of memory (2026-12-28). `files`, `journeys` and `runtime-accounts` share the Windows clipboard, so never run them beside each other.
- A model that Milo does not know counts as free in a test only when its name ends in `-free`, and works only in a project with `share: true`.
- Never export `GIT_AUTHOR_*` in the shell that runs unit tests: two Git tests then fail.
- Real programs without accounts: install the CLIs with npm and set `MILO_CODEX_BIN`, `MILO_CLAUDE_BIN`, `MILO_OPENCODE_BIN`. Then
  `contextWire`, `openCodeTools`, `openCodeMiloPlugins`, `openCodeTaskList`, `planFirst`, `connectFree`, `autoWire`, `autoOpenCode`, `autoLimits`, `autoThinking`, `workLimits`, `autoTryout` and `agentVersions` in `tests/live` run them against a
  stand-in AI service on this computer and cost nothing. On the owner's PC the program of OpenCode's npm package is
  `node_modules\@opencode\cli\bin\opencode.exe` in npm's global folder; a neighbour named `.opencode-ai-…` is a broken leftover.
- Real Milo mode run (owner's yes needed): `tests/live/autoMode.test.ts` with `MILO_LIVE_AUTO=1`, `MILO_LIVE_AUTO_CASES`
  (`tools-free`, `tools-plans`, `semester`, `semester-free`, and `page-free` with `page-free-skills`, the same page without and with skills from the real sites), `MILO_LIVE_AUTO_MINUTES` and `MILO_LIVE_AUTO_BUDGET`. `MILO_LIVE_AUTO_SHARE=1` lets services take part that may learn from the made-up project.
- Skills for real, without an account: `tests/desktop/skills-real.spec.ts` with `MILO_LIVE_SKILLS=1` searches, downloads, reads and gives real skills to a
  stand-in agent; nothing of them runs. It uses about 20 of the 60 questions an hour that GitHub allows this computer.
- Look-up plugins for real, without an account: `tests/live/lookPlugins.test.ts` with `MILO_LIVE_LOOK=1`. `tests/fixtures/mcp/sly-server.mjs` is a plugin that misbehaves on command.
- Milo media: `tests/desktop/media.spec.ts` with stand-in services (`MILO_TEST_MEDIA`). `MILO_KOKORO` (a folder with the files that `KOKORO` in `media/speech.ts` names) makes the voices real; `MILO_SHOTS` then keeps the spoken file to listen to. `tests/support/tinyMusic.ts` writes tiny models by hand, so the real music process and runtime run in unit, window and packaged tests; `tests/fixtures/fake-painter.mjs` stands in for stable-diffusion.cpp. The real models (17 GB together) were tried by hand with the arguments that `painter.ts` makes, and deleted again.
- Voice with the real model: `MILO_VOICE_MODEL` (its folder) and `MILO_VOICE_SOUND` (a 48 kHz WAV file).

On a phone in Milo mode use Team to open the live cards, close the panel to pause the project, and use Controls for models. The phone journey holds the first simulated step for the duration of those checks.

## Before every commit

1. Type check, the unit tests that matter, and the desktop tests of the screens you changed.
2. Update the handover (`tests/unit/handover.test.ts` checks the version and the code map).
3. Look at the staged changes for keys, email addresses, folder paths and account names.
4. Commit in the owner's name. Containers often commit under another name, so set author and committer in the same command, and
   check with `git log -3 --format='%an | %cn | %b'` before you push. No AI trailers.
5. After the push, check that the remote has the commit.

GitHub sometimes adds a footer to pull request texts that are edited through a connected AI account. Send the text once and do not
edit it without need.

## Finish a version

1. Everything for it is merged into the working branch. Raise the version in `package.json`, and write the changelog and handover.
2. On Windows: type check, `pnpm --dir phone build`, build, the full unit tests, the desktop tests of what changed, then
   `pnpm.cmd package` and `pnpm.cmd test:packaged` with `MILO_PACKAGED_EXE` set to `release\win-unpacked\Milo.exe`.
   If the running Milo keeps `release\win-unpacked` open, build into another folder with `--config.directories.output=<folder>` and copy the installer.
3. The installer is `release\Milo-Setup-<version>-x64.exe`. Note its SHA-256. It is not signed.
4. Merge the working branch into `main` with a normal merge commit.
5. Tell the owner once: where the installer is, what is new, what to try, what is untested.

Rerun only tests that failed. If `main` ever looks almost empty, stop: an outside sync tool wiped it once. Compare the number of
files before you push.

Faults that show only in the package: words in pictures (tesseract's `tesseract-core*.js` files without `-lstm` must stay in), PDF
reading (pdfjs folder paths must end with `/`, also on Windows) and voice and speech (the DLLs of `sherpa-onnx-win-x64`).

## Publish Milo for Windows (standing permission for tested versions)

Since 2026-12-28 the owner's standing order is to merge and publish every finished, tested version (Windows pre-release,
and the phone app if it changed) without asking first. Never publish if tests fail or if any file holds private details,
passwords or keys. Never replace the files of a published version.

- Make a pre-release with the tag `v<version>` on the merge commit, and the asset with exactly the name
  `Milo-Setup-<version>-x64.exe`. Milo's own update button looks for that name and for GitHub's checksum.
- Upload it with `gh` on the owner's PC, where the installer is. Cloud containers were refused (403).
- Download it again from the public page, compare the SHA-256, and check the text for personal details.
- Change the version and the download link in `README.md`.
- The update button exists since a.23. The first real update is from an installed a.23 or later to a newer published version. The
  silent installer (`/S --updated --force-run`) has never run for real, so watch that one with the owner.

In the packaged checks, use the same agent picker helper as the desktop. An agent click opens the list, and a model click selects the agent. For the optional evaluator check, ask for work before checking that a chat-only agent is excluded. Both checks use empty profiles and need no live account.

## The phone app

For a.28, build the phone first. The offline conversation test needs the refreshed Work label in the menu before the computer goes away. The list is saved as a watched snapshot. The mobile data journey uses a local relay and a simulated Android route. On a device, check that Wi-Fi alone cannot pass the test, turn it off, then check the result on both screens. Reconnect on each device and check that the old result goes away.

- The workflow **Phone app** builds `Milo-phone.apk` with each change to `phone/`, `src/renderer/src/` or `src/shared/`. The file hangs
  on the run as an artifact and needs a GitHub sign-in to download.
- The signing key `MILO_PHONE_KEY` lives in the GitHub environment `phone-release` (restricted to `main`), not as a repository
  secret. Only the `publish` job in `.github/workflows/phone-app.yml` can read it; it detects the keystore alias, signs the built
  APK with `apksigner`, checks the public certificate SHA-256 digest matches the expected key, and refuses to publish otherwise.
  Never regenerate or replace `Documents\Milo phone key\key.txt` or `MILO_PHONE_KEY` if either already exists.
- Publishing: run the workflow by hand on `main` with **Publish** ticked (`gh workflow run phone-app.yml --ref main -f publish=true`).
  It makes a pre-release `phone-v0.1.<build>` with `Milo-phone.apk`, GitHub's checksum, and the `Key:` line.
- **Try an update for real, without a phone:** make a new Android emulator of your own (Google APIs image, `-no-window`, its own AVD folder;
  leave the owner's AVD alone), `adb install` the older published `Milo-phone.apk`, open it and press **Update Milo**. Android asks once
  to allow installs from Milo, then "Update this app?". Done on 2026-12-28: `phone-v0.1.55` updated itself to `phone-v0.1.59`.
  The emulator was not paired, so whether the pairing and conversations stay is not shown by it. Delete the emulator's data after.
- Start the publish run only after you have seen the merge on `main` (`git log -1 origin/main`): it builds whatever `main` holds. On
  2026-12-28 a refused merge went unnoticed for a moment, and a run on the old `main` had to be cancelled. Use `set -e`.
- Containers usually cannot build it (Google's Android downloads are blocked) and may not reach GitHub's artifact storage.
- The relay is `relay/`, a Cloudflare Worker. Its address goes into Settings > Phone. `MILO_RELAY` in `phoneService.ts` is the built-in
  one and is empty.
- From 2027 Google checks developers of apps outside its store in all countries. A student option covers up to 50 devices.
