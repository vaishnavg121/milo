# Milo handover: start here

This file is for an agent that takes over Milo without having seen any earlier conversation. If the owner told you
"go to the file and see the handover", this is that file, and the next section is your prompt.

## Your prompt

> You are taking over Milo, a Windows desktop app that runs several coding agents in one place. You are its developer
> now. The owner decides what Milo should be, tests it by hand and speaks plainly and briefly. You design, build, test,
> commit and explain. Do not ask the owner to repeat what is written here.
>
> 1. Read this whole file, then [AGENTS.md](AGENTS.md) (rules that always hold) and
>    [docs/handover/DECISIONS.md](docs/handover/DECISIONS.md) (what the owner decided).
> 2. Look at the real state before you trust the "Where things stand" section: `git fetch`, `git status`,
>    `git log --oneline -15` for `main` and for the working branch named below, open pull requests, and
>    [CHANGELOG.md](CHANGELOG.md). If this file and the code disagree, the code is right. Correct this file.
> 3. Read the private part of this handover, if you can reach the owner's PC (see "The private part").
> 4. Before you change a feature, read its section in [docs/handover/FEATURES.md](docs/handover/FEATURES.md) and find
>    its files in [docs/handover/CODE_MAP.md](docs/handover/CODE_MAP.md). Before you run tests, read
>    [docs/handover/TESTING_AND_RELEASING.md](docs/handover/TESTING_AND_RELEASING.md); it holds the traps that already
>    cost hours.
> 5. Tell the owner in a few plain sentences where Milo stands, what you will do next, and what only they can do. Then go
>    on with the first open item under "What is next". Do not start over, and do not redo work that is listed as done.
> 6. After every feature, change, fix, merge, push, installer and release, update this handover in the same commit (see
>    "Keep this up to date"). This is a standing order from the owner.

## What you need access to

| What | Why | If it is missing |
| --- | --- | --- |
| This repository, with write access | Code, pull requests, merges | Ask the owner to connect GitHub to the new account. |
| The project folder on the owner's Windows PC | Windows tests, installers, the private part | Ask the owner to connect the PC and allow Milo's project folder. Linux alone cannot check Milo fully. |
| The owner's signed-in agents (Codex, Claude Code and so on) | Only for real runs | Never needed for ordinary work. Ask before you spend any of their plan. |

A new account does not have the earlier chats, notes, shared files or artifact links of the old one. Everything that
matters from them is here or in the private part.

## The private part

This repository is public. Private details are therefore not in it: the owner's own words, notes about their PC and
accounts, old conversations. They are in the folder **`private-handover/`** inside the Milo project folder on the owner's
PC. Start with its `README.md`. Git ignores that folder. Never commit it, never copy from it into the repository, a pull
request or a public page. Neither part holds a password or key; they only say where those are kept.

The folder also exists only there, so a copy on another disk is worth having. If you cannot reach the PC, you can still work on the code with what is in this repository.

## What Milo is

Milo is an installed Windows 11 app (Electron, React, TypeScript). It drives the official command-line tools of the
agents the user already has, with the user's own accounts: OpenCode, Codex and Claude Code for chatting and working,
Cursor for chatting only, Antigravity only for setup. Around them it has shared conversations, projects, files, an
editor, terminals, a browser, Git and GitHub, plugins, skills and a memory. A conversation can move from one agent to
another without losing its context.

There are three modes. **Chat** answers and changes nothing. **Work** edits files and runs commands with approvals.
**Milo mode** (called Auto Mode in the code) takes a project from a description to a tested product with several agents.
Milo the dinosaur is its mascot and leads that mode. An Android app controls the same Milo from a phone.

The owner's goal is a polished daily tool that gives the best possible result for the least plan usage, also with free
models.

## Where things stand

Last updated: 2026-12-29, version in `package.json`: **0.11.0-stage-a.42**. The newest published installer is a.42 (`v0.11.0-stage-a.42`), the newest phone app `phone-v0.1.93`.

| | State |
| --- | --- |
| `main` | 0.11.0-stage-a.42 (PR 54). |
| Working branch | `claude/project-thread-s4hyun`, equal to `main`. Next: `claude/skills-v2` (a.43). |
| a.42 | The model window on the phone in the same steps as on the computer: see FEATURES.md, the phone. Published on `main` (PR 54, tag `v0.11.0-stage-a.42`). It needs the new phone app (row "Phone app"). **Installer:** `Milo-Setup-0.11.0-stage-a.42-x64.exe` (225,662,280 bytes, unsigned, SHA-256 `AF41F22DFC67BAE5CA00F093FC6D13C4B24DC144C5E3D6858452F8108C70E720`), in `release` on the owner's PC, never run by an agent. **Windows:** type checks, 791 unit tests (790 passed, 1 skipped), all phone tests and those of the model window, the free models and the accounts (16 passed; the others passed in full for a.41 the same day and were not repeated), the packaged tests (47 passed, 5 opt-in ones skipped), and the opt-in phone test with the real OpenCode 2.0.32 in a store of its own (`MILO_OPENCODE_BIN`; it lists models and sends nothing). **Not tested:** a real phone, a second real account, a message to a free model from a phone, the self-updates. |
| a.41 | All free services connected in one place (the owner's request of 2026-12-29): see FEATURES.md 11, Connect all. Published on `main` (PR 53, tag `v0.11.0-stage-a.41`, target `f4dd7de`; downloaded again from the public page, same SHA-256). **Installer:** `Milo-Setup-0.11.0-stage-a.41-x64.exe` (225,662,103 bytes, unsigned, SHA-256 `4E906DEE277301A802F6B0CD8EA2F676BDF3B630F42B9230BBCCABA9BBBDE378`), in `release` on the owner's PC, never run by an agent. **Windows:** type checks, 789 unit tests (788 passed, 1 skipped), all desktop test files (159 passed, 4 opt-in ones skipped; `workspace.spec` failed once at saving a file in the editor while two test runs shared the PC, then passed four times), the packaged tests (47 passed, 5 opt-in ones skipped), and `tests/live/connectFree.test.ts` with the real OpenCode 2.0.32, a key store of its own and made-up keys. That the services refuse a made-up key was tried for real. **Not tested:** real keys, OpenRouter's sign-in with a real account, NVIDIA's answer to a real key (the check sends an empty message), the Windows self-update. |
| a.40 | The whole plan at the start (the owner's request of 2026-12-29): see FEATURES.md 2, live task list. Codex since 0.152 and Claude Code with new models keep their list of steps off, so Milo switches it on for its own conversations. Published on `main` (PR 52, tag `v0.11.0-stage-a.40`, target `6a78441`; downloaded again from the public page, same SHA-256). **Installer:** `Milo-Setup-0.11.0-stage-a.40-x64.exe` (225,655,223 bytes, unsigned, SHA-256 `CD0389CA9249C2E817C0F825A2AD47F7AF10264A45778C913570E61286E775FF`), in `release` on the owner's PC, never run by an agent. **Windows:** type checks, 777 unit tests (776 passed, 1 skipped), all desktop test files (148 passed, 13 opt-in ones skipped), the packaged tests (47 passed, 5 opt-in ones skipped), and `tests/live/planFirst.test.ts` with the real programs (Claude Code 2.1.332, Codex 0.172.0, OpenCode 2.0.32) and a stand-in service. Six real free models of OpenCode did a small task in a throwaway folder: all six wrote the whole plan first (two ran out of the time of the test before they were done), four asked a small question made no list. **Not tested:** real Codex, Claude and Cursor models with it (their plans were not touched), Cursor's program with the note, the Windows self-update. |
| a.39 | The model window in steps, "Free models" with a button of their own, a folder that Milo makes, and side by side for agents called one after another (the owner's requests of 2026-12-29): see FEATURES.md 2, 7, 11 and 14. Published on `main` (PR 51, tag `v0.11.0-stage-a.39`, target `2059412`; downloaded again from the public page, same SHA-256). **Installer:** `Milo-Setup-0.11.0-stage-a.39-x64.exe` (225,653,624 bytes, unsigned, SHA-256 `FFF140BC6DF53C64728378107270730D059D6E617137BD01492152C9D1980DB0`), in `release` on the owner's PC, never run by an agent. **Windows with stand-ins:** type checks, builds, 770 unit tests (1 skipped, 768 passed; two of `phoneService` that listen on the network failed in one of three runs and passed in another, no cause looked for, that code did not change), all desktop test files (141 passed, 13 opt-in ones skipped, 7 failed and passed when run again: one showed a real fault, that nobody could choose the account that was left after the conversation's own was removed; five still knew the old picker; `setup` lost its clipboard to a test beside it), and the packaged tests (46 passed, 5 opt-in ones skipped, `antigravity` read a file of its stand-in while it was written and passed when run again). One desktop test ran with the installed OpenCode, without a request to a model. **Not tested:** the new window with real accounts, a real free model called from it, the Windows self-update. The phone has its older picker. |
| a.38 | Files of any type, on the computer and from the phone (the owner's request of 2026-12-29): see FEATURES.md 12. Published on `main` (PR 50, tag `v0.11.0-stage-a.38`, target `ab9cf23`; downloaded again from the public page, same SHA-256). It needs the phone app `phone-v0.1.93`. **Installer:** `Milo-Setup-0.11.0-stage-a.38-x64.exe` (225,652,325 bytes, unsigned, SHA-256 `F4125FFC7DD5364656D51FE59C603CD8EAEC43F03A298D9C90F84B6C96127A83`), in `release` on the owner's PC, never run by an agent. **Windows with stand-ins:** type checks, builds, 768 unit tests (1 skipped), all desktop test files (152 passed, 4 opt-in ones skipped, 3 failed and passed when run again: `free-models` because the disk had less than 14 GB free, one of `work-tools` and one of `workspace` under load), and all packaged tests with nothing beside them (47 passed, 5 opt-in ones skipped; `readability` first failed while deleting its own temporary folder, `EBUSY` on a file of Chromium; that deletion is tried again now, and the file passed). `files` and `media`, which had failed at 03:40 on 2026-12-29 beside the unit tests, passed. **Not tested:** a real agent looking at a program or an archive, a real phone, the Windows self-update. |
| a.37 | Version 1 of the skill section, "skills that work for real". Published on `main` (PR 49, tag `v0.11.0-stage-a.37`, target `a637322`; downloaded again from the public page, same SHA-256). What GitHub says about repositories is kept for a day in `skills/looked`, its limit is respected and named, and a repository that is gone gives way to the next (`skillService.ts`). **Installer:** `Milo-Setup-0.11.0-stage-a.37-x64.exe` (225,647,401 bytes, unsigned, SHA-256 `6BBE6CABB2DFB092B83E91E06193FE346828A568D000FCB827AEB448E923E5FE`), in `release` on the owner's PC, never run by an agent. **Windows with stand-ins:** type checks, builds, 767 unit tests (1 skipped), all desktop test files (152 passed, 4 opt-in ones skipped, 2 failed: one of `auto-mode` and one of `layout-pass`, both under load; both files passed when run alone, no cause looked for), and 46 packaged tests (5 opt-in ones skipped). **For real:** `skills-real.spec.ts` found, downloaded and read 16 skills from skills.sh, Skills Directory and GitHub in the real window; nothing of them was run. **Not tested:** a real agent working with a real skill (Version 3), the Windows self-update. |
| a.36 | Published on `main` (PR 48, tag `v0.11.0-stage-a.36`, target `343605d`; downloaded again from the public page, same SHA-256). The changes to the look: no gradients, 18 presets with one, two or three tones, switches that squash and stretch, a highlight that glides, and Milo's logo from the phone app as the icon, in the colours of the theme. See FEATURES.md 21. **Installer:** `Milo-Setup-0.11.0-stage-a.36-x64.exe` (225,646,204 bytes, unsigned, SHA-256 `EFBB0ADDE6939D5A76A6DF7DC05F65E25E06D2C1E8AC507EE45651C8EDA14DEC`), in `release` on the owner's PC, never run by an agent. **Windows with stand-ins:** type checks, builds, 765 unit tests (1 skipped; one of `updater` failed under load and passed alone), all desktop test files (150 passed, 3 opt-in ones skipped, 4 failed: `plugins-0105` found that Milo did not open when Windows cannot name the Desktop folder, which is fixed; two of `phone` and one of `workspace` passed when run again, no cause looked for), and 46 packaged tests (5 opt-in ones skipped). **Not tested:** the change of the real shortcuts in the Start menu and on the taskbar (only with stand-ins), a real phone. |
| a.35 | Published on `main` (PR 47, tag `v0.11.0-stage-a.35`, target `24518a6`; downloaded again from the public page, same SHA-256). Version 5 of the free models plan, "video, music, 3D and downloads that are asked for": see FEATURES.md 17. Milo asks inside the project for a model that is missing (voice, music, pictures, video), with its size. **Installer:** `Milo-Setup-0.11.0-stage-a.35-x64.exe` (225,620,074 bytes, unsigned, SHA-256 `9221905D4A9DA5C80E7B0B4E594D0C5CA03F4075D247AE4D0F743002B93E75B4`), in `release` on the owner's PC, never run by an agent. **Windows with stand-ins:** type checks, builds, 762 unit tests (1 skipped), all desktop test files (150 passed, 3 opt-in ones skipped, 3 failed: `media` paused before the first bytes had arrived, which was a fault of the test and is corrected; one of `auto-mode` and one of `fonts-0105` passed when run again, no cause looked for), and 47 packaged tests (5 opt-in ones skipped). **Real programs with a stand-in AI service:** `openCodeMiloPlugins`, `openCodeTools`, `autoWire` (Claude Code 2.1.332, Codex 0.172.0). **For real on the owner's PC (RTX 4060 Laptop, 8 GB):** music of 30 s in 18 s and of 120 s in 55 s, a picture in 30 s, 3 s of video in 68 s and 5 s in 126 s; all test models deleted again. A video of 1 s looked poor. **Not tested:** nobody listened to the music; a real Cloudflare or NVIDIA key; installing FFmpeg from Milo; the Audacity, Blender and DaVinci Resolve plugins; other graphics cards; real models using the tools; a real phone; the Windows self-update. |
| a.34 | Published on `main` (PR 46, tag `v0.11.0-stage-a.34`, target `4bbcc59`; downloaded again from the public page, same SHA-256). Version 4 of the free models plan, "pictures, voice and sound": see FEATURES.md 17 (Milo media). **Installer:** `Milo-Setup-0.11.0-stage-a.34-x64.exe` (217,854,337 bytes, unsigned, SHA-256 `5E1E981D09FEBB9E16D2F4A29EF12C2BB9027B681023842F03EF020FA4148C31`), in `release` on the owner's PC, never run by an agent. **Windows with stand-ins:** type checks, builds, 753 unit tests (1 skipped), all desktop test files (142 passed, 3 opt-in ones skipped, 8 failed: five tests did not expect the new plugin or settings row, two found a number on the chosen tab of the Plugins page with too little contrast, one of `auto-mode` and one of `picker-accounts` only under load; everything is corrected and passed when run again), and 44 packaged tests (5 opt-in ones skipped). **For real:** the Kokoro voices, also in the packaged app; FFmpeg 9.0.1; Codex 0.172.0, Claude Code 2.1.332 (`autoWire`) and OpenCode 2.0.32 (`openCodeMiloPlugins`, `openCodeTools`) with a stand-in AI service. That run showed that a media tool ran in Work without the question; fixed before the release. **Not tested:** a real Cloudflare or NVIDIA key or picture, installing FFmpeg from Milo, the Audacity plugin, real models using the tools, a real phone, the Windows self-update. |
| a.33 | Published on `main` (PR 45, tag `v0.11.0-stage-a.33`, target `383e58e`; downloaded again from the public page, same SHA-256). Version 3 of the free models plan, "plugins in Milo mode": see FEATURES.md 17. **Installer:** `Milo-Setup-0.11.0-stage-a.33-x64.exe` (217,833,832 bytes, unsigned, SHA-256 `331B8F1CBB4E9712207708E016E3A279D80BEA380A410A50375D92FD2FA759A4`), in `release` on the owner's PC, never run by an agent. **Windows with stand-ins:** type checks, builds, 742 unit tests (1 skipped), all desktop test files (145 passed, 3 opt-in ones skipped, 3 failed: `ambient`, one of `auto-mode` and one of `phone`, all while two ran at once; each file passed when run again, no cause looked for), and 42 packaged tests (5 opt-in ones skipped). **Real programs with a stand-in AI service:** `autoWire` (Claude Code 2.1.332, Codex 0.172.0), `openCodeMiloPlugins`, `openCodeTools`, `autoOpenCode`, `autoLimits`, `workLimits`, `openCodeTaskList`, `autoThinking`, `contextWire` except its Codex test (see "known to be missing"). `agentVersions` was not run. **For real:** Context7, DeepWiki and Microsoft Learn through the gate. **Not tested:** real models choosing plugins, Playwright and Chrome DevTools, plugins with an account, Codex's real web search, the new wording for checks with real models, a real phone, the Windows self-update. |
| a.32 | Published on `main` (PR 44, tag `v0.11.0-stage-a.32`, target `35917b7`; downloaded again from the public page, same SHA-256). Version 2 of the free models plan, "free models everywhere": "When a limit is reached" in Work on PC and phone (`workLimits.ts`), free models grouped by service in Chat, a switch for each service with Agnes and FreeAI new and off (Mistral left out: its free mode has no use through a key), a daily look at which free models still exist (`freeWatch.ts`). And the nine faults that the first real runs with free models only showed (see HISTORY.md), the worst: a finished OpenCode answer could be lost in Milo mode. **Installer:** `Milo-Setup-0.11.0-stage-a.32-x64.exe` (217,820,821 bytes, unsigned, SHA-256 `BCF0E39E2CD90BB5F2D296AC3D9BE1594D12C3D7392419F8734FA6AD7798AA81`), in `release` on the owner's PC, never run by an agent. **Windows with stand-ins:** type checks, builds, 729 unit tests (1 skipped), all desktop test files (145 tests passed, 3 opt-in ones skipped; `redesign` counted the settings rows of before and is corrected; `opencode-connect` lost a typed draft once under heavy load and passed six times afterwards, not explained; the files around Milo mode, limits and free models again after the last fixes), 42 packaged tests (5 opt-in ones skipped; on the final build one could not remove its test folder because Windows held a file, and passed five times afterwards). With the real OpenCode 2.0.32 against a stand-in AI service: `workLimits`, `autoLimits`, `autoThinking`, `autoOpenCode`, `openCodeTaskList`. **Real free models:** six runs of a small made-up project with NVIDIA and Google keys and sharing allowed (`tests/live/autoMode.test.ts`, `tools-free`). The first four got no plan, and each showed what is fixed now. In the sixth a free model planned four steps after 16 minutes (its service broke off once), three free models built at the same time, and the lead checked the results and sent one back for a repair, which was done. It ended after 62 minutes with "ready to try", but one file did not export its function (HISTORY.md, "What real runs of Milo mode taught"). **Not tested:** a real plan or free service at its limit in Work, Agnes and FreeAI with a real key, real plans, a real Jev key, a real phone, the Windows self-update. |
| a.31 | Published on `main` (PR 42, tag `v0.11.0-stage-a.31`, target `af8c34f`; downloaded again from the public page, same SHA-256). Version 1 of the free models plan, "coding that does not stop". A used-up limit rests the whole free service (`freeRests.ts`) and the next allowed model goes on in the same files; each project has two choices (which models work, who picks) and starts private; points for each kind of work and a harder test (`workModels.ts`, `autoScores.ts`); a free model judges while the plans rest, and Codex or Claude looks at the hard steps again. **Installer:** `Milo-Setup-0.11.0-stage-a.31-x64.exe` (217,809,453 bytes, unsigned, SHA-256 `42A1940FEB21F7EDF12F619EC34C07281B439782A869E8C4CCD586498CE5D7F1`), in `release` on the owner's PC, never run by an agent. **Windows with stand-ins:** type checks, builds, 710 unit tests (1 skipped), all 82 desktop test files (142 tests; 3 opt-in ones skipped; one test of `auto-mode` looked for the picker in its old place and is corrected, another passed when run again), and 42 packaged tests (5 opt-in ones skipped). The whole path also with the real OpenCode 2.0.32 against a stand-in AI service (`tests/live/autoLimits.test.ts`: a private project sends nothing, and after a daily limit the next service goes on within seconds). **Not tested:** real free services and their real limits, real plans at their limit, a real Jev key, a real phone, the Windows self-update. |
| a.29 | Published on `main` (PR 38, tag `v0.11.0-stage-a.29`, target `40fed58`). Live task list across Chat, Work, Milo mode, side-by-side `@` agents, desktop and phone for Codex (`turn/plan/updated`), Claude Code (`TodoWrite` and `TaskCreate`/`TaskUpdate`), OpenCode, and Cursor ACP (`plan`), plus grouped plain-word action fallback when no plan exists. Honest settling on stop/fail, saved `startedAt`/`endedAt`, auto-fold when finished, reduced-motion safe. **Installer:** `release\Milo-Setup-0.11.0-stage-a.29-x64.exe` (217,790,326 bytes, unsigned, SHA-256 `B97AC1D11739B1DB76A60A65BAF14E70CD8C746F3A97967EFEBC2A3B3603B96D`, re-downloaded from public page and verified). **Windows with stand-ins:** desktop & phone type checks, 688 unit tests passed (0 failed, 1 skipped), desktop & phone builds, `task-list.spec.ts` (1/1 with light/dark screenshots inspected), `layout-pass` (7/7), `phone` (8/8), `team` (3/3), `auto-mode` (3/3 across runs; parallel agents test passed after increasing stub delay from 6s to 15s), and packaged smoke test (`application.spec.ts`, 1/1). **Not tested:** live plans on real Codex, Claude Code and Cursor accounts; the real Windows self-update. **Found later:** its list hardly worked for OpenCode, hid pictures, notices and questions, and broke `chat-layout.spec.ts` and `native-experience.spec.ts`, which had not been run. Fixed in a.30. |
| a.30 | Published on `main` (PR 40, tag `v0.11.0-stage-a.30`, target `8f2261b`; downloaded again from the public page, same SHA-256). Fixes the five faults that a check of a.29 found in the task list and adds the missing tests. OpenCode's many messages for one reply share one list (`replySteps`), its actions have plain names, a stop is not a failure, nothing is hidden in a closed row, and a continued Claude Code session keeps its task names. **Installer:** `release\Milo-Setup-0.11.0-stage-a.30-x64.exe` (217,789,291 bytes, unsigned, SHA-256 `2CE0AF564C254AAA91A31A0D223CB5FF629B9E9CA9D7277F35BF0B2D6020DD40`), never run by an agent. **Windows with stand-ins:** type checks, builds, 693 unit tests (1 skipped), all 7 layout tests, `task-list`, `team`, `chat-layout`, `native-experience`, `agent-ui`, `phone`, `auto-mode` and the other window tests with a conversation, and 42 packaged tests (5 opt-in ones skipped). OpenCode's list also with the real OpenCode 2.0.32 against a stand-in AI service (`tests/live/openCodeTaskList.test.ts`). **Not tested:** the lists of real Codex, Claude Code and Cursor accounts; a real phone; the Windows self-update. |
| a.24 | Done. Installer built and on the owner's PC, not published. Windows: 644 unit tests passed; 46 of 47 desktop tests passed, and the one failure was an outdated test, corrected in `4b2d2b1` and not run again there; packaged tests passed. |
| a.25 | Complete, replaced by a.26, not published: agents called with @ and the side-by-side cards (PR 28), this handover (PR 29), the seven fixes from an outside review (PR 30), and a fix for finding the computer again when Windows refuses a UDP port (`7b4875f`). Its installer (from `7b4875f`, SHA-256 starts `60BA45C6`) is in `release` on the owner's PC. |
| a.26 | Complete: the phone app's second round (PR 31, 32), and words written while a message is sent no longer keep the sent text in the box. **Installer:** built from `bef9445`, in `release` on the owner's PC (SHA-256 starts `BA0D63E7`), never run by an agent, not published. Later commits change only the phone app, tests and documents. **Windows, `bef9445`, stand-in agents:** type checks, builds, 673 of 675 unit tests (1 skipped; 1 waited too short a time and is corrected), the file rules for phones, and 26 window spec files: 55 passed, 1 skipped, 1 failed. That one (`phone.spec.ts`) looked for a deleted chat too early; the corrected test passed on Linux only. **Linux:** the phone tests with PR 32. **Not tested:** real agents, a real phone, the installer, an update from an earlier version. |
| a.27 | Complete: the user chooses who picks the agents in Milo mode, Jev or Milo (PR 33). **Installer:** built from `f7be494`, in `release` on the owner's PC (SHA-256 starts `A7650FF4`), never run by an agent, not published. **Windows, stand-in agents and a fake key:** type checks, builds, 676 unit tests (1 skipped), and the packaged, jev, jev-or-milo, auto-mode, phone and settings-audit window tests: 21 passed, 1 skipped. **Not run:** layout-pass. **Not tested:** a real Jev key, real agents, a real phone, the installer. |
| a.28 | Published on `main` (PR 35, tag `v0.11.0-stage-a.28`, target `bc54975`). All six changes merged in PR 34. The unsigned Windows installer `Milo-Setup-0.11.0-stage-a.28-x64.exe` is in `release` and on GitHub Releases (SHA-256 `10D2C4C006FA930ECECAFC76EF42D7696B037C4AD94C3B97C61EB843CCADBB78`, 217,783,057 bytes, re-downloaded from the public page and verified). App code did not change after it was built. Type check and unit tests re-ran on `a363733` (681 passed, 0 failed, 1 skipped). Earlier Windows checks with stand-ins: both type checks and builds, both relay tests, desktop project and layout checks, all eight phone journeys across runs, 42 packaged checks passed across runs and five opt-in checks skipped. A local relay and simulated mobile route covered reconnect and the mobile data check. Never run by an agent. |
| Public download | `README.md` points to a.42 (`v0.11.0-stage-a.42`). |
| Phone app | Published as `phone-v0.1.93` (run 52462680068 on `main`, `ab9cf23`), signed by `MILO_PHONE_KEY` in the main-only `phone-release` GitHub environment. Asset `Milo-phone.apk` (8,930,309 bytes, SHA-256 `1286e0c3a2b1c0ef6d74539150def4fc5d8ce3f065f4d887d85ed1384975542c` as downloaded from the public page; it holds the new code for files of any type) has the same signing certificate as 0.1.55 to 0.1.88 (compared with `apksigner`). An update in place was done for real in an emulator from 0.1.55 to 0.1.59, not yet to a later one. |

### In progress

**0.11.0-stage-a.38, files of any type** (the owner's request of 2026-12-29), is on `main` (PR 50) and published with `phone-v0.1.93`. **The owner's Start menu:** the packaged tests of a.37 and earlier had pointed the entry of Milo to a test copy. The installed Milo set it right by itself when it started on 2026-12-29 at 11:15; no agent changed it. The cause is removed (TESTING_AND_RELEASING.md). **a.39** is on `main` (PR 51) and published; the phone keeps its older picker for now. **a.40**, the whole plan at the start, is on `main` (PR 52) and published. **a.41**, all free services connected in one place, is on `main` (PR 53) and published. **a.42**, the new model window on the phone, is on `main` (PR 54) and published. **Now:** Version 2 of the skill section (a.43, `claude/skills-v2`).
**Version 2 of the skill section** is half done on `claude/skills-v2`: checks, a model that reads each skill, replacement and Quick projects are written and pass their unit tests; a try with real sites and free models went well
(16 skills taken, 4 dropped); its window tests, documents and some screens are missing. Do not run the installer on the owner's PC.

### What is next

1. **The free models plan** is done with Version 5 (a.31 to a.35). The plan page is linked in `private-handover/`.
   Suggested, no yes yet: one more small real project with free models only, to see whether the stricter checks of a.33 hold.
   The changes to the look are a.36. **Next: the skill section** in four versions (DECISIONS.md; the plan is linked in `private-handover/owner-messages.md`),
   which all these models must be able to use. The owner said yes to all of it, so go on from one to the next without waiting. Version 1 is a.37. The owner's request for files of any type
   (a.38) comes in between, then a.39 (above). The owner then asked for, in this order: **the whole task plan at the start**, ticked off step by step, for every agent that can (Codex and Claude Code have a tool for it, Cursor reports one when it
   makes one, OpenCode 2.0.32 has none, so Milo has to give it one; never invent steps); **all free services connected in one place**, one after another (OpenRouter and Kilo offer apps an official sign-in, the others need a pasted key);
   the new model window on the phone. Then Version 2 of the skills, begun on `claude/skills-v2` (its documents still say a.39).
2. Owner tests **Check for updates** on Windows (to `v0.11.0-stage-a.42`) and on Android (to `phone-v0.1.93`), and checks the live task list with real agents.
3. **Milo keeps `.asar` files open.** While Milo runs, `pnpm.cmd package` can fail on `release\win-unpacked\resources\app.asar`. Likely cause, not proven
   in the owner's Milo: the phone's file list reads the details of every file (`src/main/phone/files.ts`), and Electron then locks an `.asar`
   file. Use `original-fs` there. Until then never close the owner's Milo for a build: build into another folder and copy the installer.
4. From now on (owner's standing permission of 2026-12-28): for every finished version, raise the version, run tests, merge into `main` with a normal merge commit, and publish the Windows pre-release (and phone app if changed).

### Waiting for the owner

- Press **Check for updates** in Milo (must be a.23 or newer) and on Android (to `phone-v0.1.93`), and test the live task list with real agents (Codex, both accounts, Claude Code, OpenCode, Cursor).
- Keep a safe backup copy of `Documents\Milo phone key\key.txt` (it already exists and is stored as `MILO_PHONE_KEY` in the `phone-release` GitHub environment).
- For real pictures: a free Cloudflare account and key, entered in Settings > AI & Agents > Pictures, voice and video, never in a chat. NVIDIA is optional.
- Set up the relay on Cloudflare ([relay/README.md](relay/README.md)). Without it the phone works in the same network only.
- Say go for one real Milo mode run on their plans (called `tools-plans`: second Codex account, Claude and free models,
  at most 15% of a week), and for a comparison of plan usage with and without the notebook.
- Choose a license. There is none yet.

### Not built, or known to be missing

- Codex 0.172.0 wraps a command in `powershell.exe -Command "… \"path\" …"`. `readsOnly` in `approvalPolicy.ts` cannot read the escaped quotes, so Milo asks before Codex reads the
  conversation's own record, which should need no question. Harmless but annoying. The Codex test of `tests/live/contextWire.test.ts` shows it; it failed in a.32 already.
- Before Milo is sold: signed installers, a license, backup and restore, recovery of unsaved editor text after a crash,
  and one place to review and undo what a task changed.
- Cursor in Work mode (its edit tool can write outside the open folder without asking) and Antigravity as a running agent.
- OpenCode 1.x. Only version 2 and newer works.
- Messages to a closed phone app (needs Firebase), a phone app that works without the computer (the owner decided against
  it), an iPhone app.
- Milo mode on several projects at once: there is one active run at a time.
- Voice typing in other languages than English. Words in pictures are read in English only.
- Ideas that were only suggested: going back to an earlier message with its files, a numbered stream of changes instead of
  polling, a general connection for any ACP agent.

### Never tried for real

Automated tests use stand-ins for the agents and services. Nobody has yet seen these work with the real thing: a complete
Google sign-in in Milo's browser, Milo updating itself from one published version to the next, the installer's own last
page, sign-in to GitHub inside Milo, downloading a skill from GitHub, a real Ollama, real Z.ai and Kilo keys, the notebook
and memory reports with real agents, Cursor beside other agents, and the relay in the cloud. FEATURES.md repeats this at
each feature. Do not call these "working"; say "built and tested with stand-ins".

## The other files

| File | What it holds |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Rules for code, security, Git and this handover. |
| [docs/handover/FEATURES.md](docs/handover/FEATURES.md) | Every feature: what it does, how it works, its limits, its files, what is untested. |
| [docs/handover/CODE_MAP.md](docs/handover/CODE_MAP.md) | Every source file in one line, where data lies, how to add an operation. |
| [docs/handover/DECISIONS.md](docs/handover/DECISIONS.md) | What the owner decided and wants, and what an agent chose without a yes. |
| [docs/handover/TESTING_AND_RELEASING.md](docs/handover/TESTING_AND_RELEASING.md) | Setup, tests, traps, installers, releases, the phone app. |
| [docs/handover/HISTORY.md](docs/handover/HISTORY.md) | How Milo got here: versions, pull requests, lessons, old faults. |
| [CHANGELOG.md](CHANGELOG.md) | Every change that a user notices, by version. |
| [docs/architecture/AUTO_MODE.md](docs/architecture/AUTO_MODE.md) | Milo mode, memory, notebook, skills and free models in depth. Current. |
| [docs/architecture/PHONE.md](docs/architecture/PHONE.md), [UI_REDESIGN.md](docs/architecture/UI_REDESIGN.md) | The phone app, and how the interface behaves. Current. |
| [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY.md](SECURITY.md), [PACKAGING.md](PACKAGING.md) | Written version by version. Right about principles, partly outdated in detail. |
| `docs/reports`, `docs/testing`, the other `AUTO_MODE_*` files | Old reports and designs. History, not instructions. |

## Keep this up to date

Whoever changes Milo updates the handover **in the same commit**, after every feature, change, fix, merge and push:

| What changed | What to update |
| --- | --- |
| Anything | "Where things stand" here: date, version, branches, what is done, what is next. Remove what is finished. |
| Something a user notices | `CHANGELOG.md`, and the feature in `FEATURES.md` |
| A source file was added, moved or removed | `CODE_MAP.md` |
| The owner decided or asked for something | `DECISIONS.md` |
| A test, build or release worked differently than written | `TESTING_AND_RELEASING.md` |
| A version was finished, merged or published | `HISTORY.md` |
| Something private (the owner's words, PC, accounts) | `private-handover/` on the owner's PC, never here |

`tests/unit/handover.test.ts` fails when this file names another version than `package.json`, or when a source file is
missing in `CODE_MAP.md`. It cannot see whether the words are still true. That part is yours.

Write what is true now, not a diary. Say "tested on Linux with stand-ins" when that is what happened.
