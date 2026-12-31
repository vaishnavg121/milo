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

Last updated: 2027-01-01, version in `package.json`: **0.11.0-stage-a.60**, being tested; a.59 is on its way out (PR 74). Windows `v0.11.0-stage-a.58` and Android `phone-v0.1.231` are published and visible to the two update checks.

| | State |
| --- | --- |
| `main` | 0.11.0-stage-a.58 (PR 73, merge `97b499b`). |
| Working branch | `claude/video-sound` (recorded instruments and real 3D for videos, on top of `main`). PR 73 merged. The Windows download was checked against the tested installer; the phone app's checksum, version and signing key too. |
| a.58 | The nightly diary, folders, incognito, Usage & Limits, Notifications, the phone's bottom row. See “a.58” below. |
| a.57 | Better videos, plugins where they help, the phone's sidebar. See “a.57” below. |
| a.56 | Videos, a voice that acts, the computer's settings on the phone. See “a.56” below. |
| a.55 | The planner reads design guides before choosing a look. Steps that make screens get the chosen guide. Skills are ranked by fit. Built from `751c5ef`. Windows preview: `Milo-Setup-0.11.0-stage-a.55-x64.exe`, 225,803,573 bytes, unsigned, SHA-256 `3500F91C00859DE652E2B73987FA5FC54D55EDE9CC1F627E59ECB267DC32DEA3`. See checks below. |
| a.54 | Skills and plugins that come to the user: CHANGELOG. **Installer:** `Milo-Setup-0.11.0-stage-a.54-x64.exe` (225,802,179 bytes, unsigned, SHA-256 `ABDD48FAC0FD55474DF81C79F31C138F1F479C1D7269CA04E0949AD6D9CE674E`), in `release` on the owner's PC, built from `59adf5e`; after it only documents changed. Checks: see “Skills and plugins that come to the user”. |
| a.53 | Routines write posts for LinkedIn and X, skills are looked for in every new project, flat plus and microphone: CHANGELOG. **Installer:** `Milo-Setup-0.11.0-stage-a.53-x64.exe` (225,787,283 bytes, unsigned, SHA-256 `480520C4DB29ABF121E4DB8B9642138F563D4A2317507E526B4CE1D9B8772BE6`), in `release` on the owner's PC, built from `e6fd592`; after it only documents changed. Checks: see “Routines, version 3”. |
| a.52 | The message box in Milo's own look, the microphone as a running wave, a phone message area that fits everywhere, whole outlines: CHANGELOG. **Installer:** `Milo-Setup-0.11.0-stage-a.52-x64.exe` (225,776,290 bytes, unsigned, SHA-256 `D9A809BCC032B058C1EAFCA03338CC3CF0F1834BA823FF8C8FDC4D21738034F6`), in `release` on the owner's PC, built from `a9c2b4c`; after it only documents changed. Published on `main` (PR 67, tag `v0.11.0-stage-a.52`, target `92275f4`; downloaded again from the public page, same SHA-256). **Windows:** type checks, 942 unit tests (1 skipped), all 94 desktop test files (172 passed at first; three faults: a second outline around the message box, repaired, a locked file, and a step that ended before the test could pause it; all pass now), the packaged tests (50 passed, 5 opt-in ones skipped). **Android emulator:** microphone, keyboard, large text, sideways. **Not tested:** a real phone. |
| a.51 | Routines on the phone, notifications while the phone app is closed, and repairs: CHANGELOG. **Installer:** `Milo-Setup-0.11.0-stage-a.51-x64.exe` (225,774,591 bytes, unsigned, SHA-256 `5C30A3530A26B32775D143CCC17F2FC01A1FA570EF8A2B53C7207B041F54EA3B`), built from `b2f14a5`; after it only documents changed. Checks: see “Routines, version 2”. |
| a.50 | Routines, version 1, and the faults that real projects showed: CHANGELOG. **Installer:** `Milo-Setup-0.11.0-stage-a.50-x64.exe` (225,765,929 bytes, unsigned, SHA-256 `DC254DC6153344713CA7F7A16517984CEBD5AE48F4D872CB3D51AAC40F4D6FF5`), built from `85e30b1`; after it only documents and the phone's Android files changed. |
| a.49 | Voice typing on the phone, Milo's side of an Obsidian vault, voices that can be deeper, louder and laugh, quicker small projects and free projects: CHANGELOG. **Installer:** `Milo-Setup-0.11.0-stage-a.49-x64.exe` (225,733,118 bytes, unsigned, SHA-256 `A85D26A2C65E96CD8263773ADEF646E22347E5DAE10D410E7A5779131EB2C19B`), in `release` on the owner's PC, never run by an agent. Published on `main` (PR 61, tag `v0.11.0-stage-a.49`, target `9f909b1`; downloaded again from the public page, same SHA-256). **Windows:** type checks, 908 unit tests (907 passed, 1 skipped), all desktop test files (168 passed; four files reported a fault: `agent-ui` a locked file, `phone` a time limit under load, `agent` and `models` a real OpenCode that needed longer than 5 s, which the test now waits for; all pass now), eleven files of what changed last run again on the final build, the packaged tests (50 passed, 5 opt-in ones skipped). **Not tested:** voice typing on a real phone, a real vault. |
| a.48 | Holds a.46, a.47 and a.48, which were never published alone: see the table below and the CHANGELOG. Published on `main` (PR 59, tag `v0.11.0-stage-a.48`, target `ff5b1a4`; downloaded again from the public page, same SHA-256). **Installer:** `Milo-Setup-0.11.0-stage-a.48-x64.exe` (225,718,679 bytes, unsigned, SHA-256 `B99BFFFE6E82DA7E7D3D36F4536911310A09D7A941445AD7FD1153D07D93CABD`), in `release` on the owner's PC, never run by an agent. **Windows:** type checks, 885 unit tests (884 passed, 1 skipped), all desktop test files (169 passed, 5 opt-in ones skipped, 8 failed: five were outdated, one showed a button that slid under a panel in Milo mode, one a list on the phone that waited for the slowest agent, one was a locked file; all pass now), the packaged tests (50 passed, 5 opt-in ones skipped). **With the real agents, free models and a phone in an emulator:** below. |
| a.45 | Version 4 of the skill section, the Skills page: see FEATURES.md 10. With three requests of the owner from 2026-12-29: the highlight stretches, the theme presets are two lists, and Connect all knows Kilo's new keys and says what to copy. Published on `main` (PR 58, tag `v0.11.0-stage-a.45`). **Installer:** `Milo-Setup-0.11.0-stage-a.45-x64.exe` (225,687,453 bytes, unsigned, SHA-256 `4246A2C418185081B3E9FED90ABF798B24C22D2D27DE9B670F1571284B97CC14`), in `release` on the owner's PC, never run by an agent. **Windows:** type checks, 826 unit tests (825 passed, 1 skipped), all desktop test files (157 passed, 5 opt-in ones skipped, 6 failed: five tests were outdated, one phone test ran out of time while a real model loaded beside it; all six passed when corrected and run again), the packaged tests (49 passed, 5 opt-in ones skipped). The window tests found one more fault of Milo itself: the menu of a conversation opened out of sight in a low window (`Shell.tsx`). Real services and real agents were not used for this version. |
| a.44 | Version 3 of the skill section, "every model": see FEATURES.md 10. Published on `main` (PR 56, tag `v0.11.0-stage-a.44`, target `5c11e3f`; downloaded again from the public page, same SHA-256). **Installer:** `Milo-Setup-0.11.0-stage-a.44-x64.exe` (225,680,363 bytes, unsigned, SHA-256 `8288CD8FCB7A673FCC18C3CE2D058D5EA43F744025F91853CD86F85C06DF1ED6`), in `release` on the owner's PC, never run by an agent. **Windows:** type checks, 811 unit tests (810 passed, 1 skipped), all desktop test files (161 passed, 5 opt-in ones skipped; run before the last small fix in `readAnswer`, which has its own unit test and the packaged tests), the packaged tests (48 passed, 5 opt-in ones skipped). All dialogs are now drawn at the end of the page: inside a settings page its margins had pushed them into a corner. **Real run** (`tests/live/autoMode.test.ts`, case `page-free`, free models only, stopped after 45 minutes): two free models could not hand in a plan, and a third was still at it. One had written its good plan twice in one answer, which Milo could not read; that is fixed. The comparison without and with skills was started again with the fix and is not finished. **Not tested:** a whole project built with skills by real models, the self-update. |
| a.43 | Version 2 of the skill section, "choose and check": see FEATURES.md 10. Published on `main` (PR 55, tag `v0.11.0-stage-a.43`, target `2329e9a`; downloaded again from the public page, same SHA-256). **Installer:** `Milo-Setup-0.11.0-stage-a.43-x64.exe` (225,676,041 bytes, unsigned, SHA-256 `3E9E42AB38D7BD3EE794BE60E87167B06209C58B855C70AA94AE735585546DEF`), in `release` on the owner's PC, never run by an agent. **Windows:** type checks, 800 unit tests (799 passed, 1 skipped), all desktop test files (161 passed, 5 opt-in ones skipped), the packaged tests (48 passed, 5 opt-in ones skipped). `tests/unit/preload.test.ts` is new: it found two requests of the window that the preload script had never let through (the Quick switch for skills, and the buttons for Windows' network and firewall settings on the Phone page, dead since they were made). **Real sites and free models** (`tests/live/skillReader.test.ts`, on the code of 2026-12-29 at night, nothing in those files changed since): 16 skills taken, 4 dropped. **Not tested:** a whole project built with skills found online by real agents, and paid models as readers. |
| a.42 | The model window on the phone in the same steps as on the computer: see FEATURES.md, the phone. Published on `main` (PR 54, tag `v0.11.0-stage-a.42`, target `c619bc8`; downloaded again from the public page, same SHA-256). It needs the new phone app (row "Phone app"). **Installer:** `Milo-Setup-0.11.0-stage-a.42-x64.exe` (225,662,280 bytes, unsigned, SHA-256 `AF41F22DFC67BAE5CA00F093FC6D13C4B24DC144C5E3D6858452F8108C70E720`), in `release` on the owner's PC, never run by an agent. **Windows:** type checks, 791 unit tests (790 passed, 1 skipped), all phone tests and those of the model window, the free models and the accounts (16 passed; the others passed in full for a.41 the same day and were not repeated), the packaged tests (47 passed, 5 opt-in ones skipped), and the opt-in phone test with the real OpenCode 2.0.32 in a store of its own (`MILO_OPENCODE_BIN`; it lists models and sends nothing). **Not tested:** a real phone, a second real account, a message to a free model from a phone, the self-updates. |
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
| Public download | `README.md` links to a.58 (`v0.11.0-stage-a.58`). The public installer matches the local SHA-256. |
| Phone app | Published as `phone-v0.1.231` from `97b499b` on main. Milo-phone.apk, 9,140,197 bytes, SHA-256 `14ab9971febd71185e910417ad174947de4cecca27ee46a890bb0562d4861664`. Downloaded again: package ID, version and the same signing key as 225. A physical update still needs a trial. |

### In progress

**a.61, also in it** (branch `claude/sharing`; docs/architecture/SHARING.md): one chat is shared for reading, through the user’s own Cloudflare. Works between two real windows on this PC with the relay in Cloudflare’s own runtime. Open: a real Cloudflare account, a second person, a review of the encryption by somebody else. Next steps: branches, pictures, PC to PC, GitHub, folders and projects, the phone.

**a.61** (branch `claude/ask-milo`, on top of a.60; FEATURES.md section 26): “Ask Milo”. Works on the computer and on the phone. Open: the 36 fixed questions with real free models.

**a.60, also in it** (branch `claude/skill-catalogue`): the catalogue of 126 entries, one skill for each job, three looks before a design, a mark for the whole (FEATURES.md section 10); and Blender for the 3D of videos (VIDEOS.md, “Blender”).

**a.60** (branch `claude/video-editing`, docs/architecture/CUTS.md): the user's own films and sound are cut on the Videos page. A free model chose the right parts of a made-up recording in 52 seconds.
Tried with real files made here: a talk with false starts, a silent film, one on its side, HDR, sound only, and without the speech model. Open: a real recording of a person, a physical phone, long files, and the comparison of ten setups.

**a.59** (branch `claude/video-sound`, docs/architecture/VIDEOS.md): recorded instruments and a clearer voice, real 3D, changing one part of a video in the user's words with a way back,
looks learned from a film, a picture, a website or words, and directing rules adapted from cinetic (MIT). A whole film, “Why the sea is salty”, was made in 3D with real free models on 1 January, without Groq and Cloudflare, in about 15 minutes.
Open: learning a look with a real model and a real website was tried only with stand-ins; the sound was measured, not judged by ear; free models sometimes choose things that only nearly fit (salt shakers for salt in a river).
**Checks:** 1,031 unit tests (1 skipped) and 188 window tests (6 skipped) passed. One failed and showed a real fault: when the computer closed an incognito chat within two seconds, the phone kept showing it (`phone/src/bridge.ts` looks once more now).

**a.58** is published (PR 73, 2027-01-01). **Installer:** built from `d9b262f`, 226,416,180 bytes, unsigned, SHA-256 `10DCCD694E1BF0DD21173299C2BD44FCF65B61BAFD400389C12F3894CD58FF0A`, downloaded again and identical, never run by an agent. **Checks:** 1,022 unit tests (1 skipped), 187 window tests (6 skipped; 2 outdated ones were corrected and then passed alone) and 51 of the packaged program (5 skipped). Milo's nightly diary in the user's vault (docs/architecture/VAULT.md, “The diary”), which the owner put first on 2026-12-31. Built, with unit tests on a made-up vault. Since 1 January it runs in a window with real free models on made-up chats: Groq and Cloudflare wrote a day, a project page and subject pages. Seven models were compared (VAULT.md, “Models compared”); the free OpenCode models follow when their day begins again (about 5:30 in India). The owner's real vault stays untouched until they switch it on.

On the same branch, for the same version (FEATURES.md 3 and 22): folders for chats, the phone's new bottom row, Usage & Limits, Notifications, and incognito chats with the symbol the owner chose (hat and glasses, 1 January). All are tried in Milo's window with stand-in agents.
The owner saw the pictures on 1 January and said to go ahead. **Checks:** 1,022 unit tests passed, 1 skipped; 187 window tests passed, 6 skipped, and 2 that counted buttons were corrected and pass.

**After it, in the owner's order, as several versions:** videos (sound first, then 3D, changing one part, learning a style, Blender, the catalogue from the owner's reels), editing the owner's own videos and sound, “Ask Milo”, then sharing chats, folders and projects with other Milo users. For the night of 1 January the owner allowed: publishing tested versions without pictures first, ten test runs of video editing (about 1% of the Codex week), downloads up to 10 GB with 15 GB kept free.

**a.57** is published (PR 72, 2026-12-31). It holds the videos, plugin and sidebar work, with the owner's yes of 2026-12-31 after pictures and an old and new film:

- **Better videos** (docs/architecture/VIDEOS.md, “What makes the pictures better”): a model looks at every scene and weak ones are drawn again, rules for each kind of video, skills the way Auto mode takes them,
  11 movements, 4 ways between scenes, 1,102 flat drawings (MIT), eight scene arrangements that free models fill in (`src/main/video/layouts.ts`), waiting for free limits, and facts from Wikipedia before the script.
  “Why Ice Floats” was made again with free models only: 27 minutes at first, about 10 minutes from script to scenes with the shorter wait. In no run had a free model that sees room to look at the scenes.
- **Plugins where they help:** clear reasons to use one, `pluginsLeft` with the reason for each close one that a plan does without, web search and reading-only plugins without an account for quick projects (one switch,
  and each plugin's own). Not measured with a real project: the dashboard comparison uses the Codex plan, so ask first.
- **On the phone** Skills, Plugins, Videos and Routines stand at the top of the sidebar.

Checks (2026-12-31): type checks; 1,004 unit tests; the whole window suite (185 passed, 6 skipped, none failed). Three unit tests that failed now and then no longer depend on free ports or a quiet computer.
**Installer:** `Milo-Setup-0.11.0-stage-a.57-x64.exe` (226,397,390 bytes, unsigned, SHA-256 `F4D193B8A7EF6285ADFE31EC1CDB916DF4006E2021098F04ABAC2773B5340913`), built from `be2f37f`; after it only documents changed. All packaged checks passed (51, 5 skipped).

Open: the owner decides about Milo media and Openverse for videos; then more styles, anime and real 3D (their wish of 2026-12-31, after the diary).

**a.56** is published (PR 71, 2026-12-31), after the owner's go-ahead for all of it on that day. It holds:

- **The video maker** (docs/architecture/VIDEOS.md): the whole way from the idea to the film. Two real videos were made without repair by hand
  (Codex, the real voice). They showed doubled captions and a bare lower third; both are checked for now. The third was made with free models only: right and clear,
  plainer drawings, about 50 minutes for them. It showed that free agents can only work one after another in a folder: a scene that fails beside others is now tried again alone.
- **Voice moods** (VOICE_MOODS.md), a 2.3 GB download by the user's click. The real voice was heard through the new code; the button in Settings with the real model was not tried.
- **The computer's settings, sign-ins, plugins, skills and videos on the phone**, in step both ways (PHONE.md, "The computer's settings on the phone"). Tested with stand-ins and a
  small Chromium window. Real sign-ins from a phone and a physical phone are not tried.

Checks: type checks, all unit tests, and the whole window suite on 2026-12-31 (191 tests: 183 passed, 6 skipped, 2 failed). Of the two, “several agents at once” passed alone,
and the menu of the last conversation in a small window was a real fault of the new Videos entry: rows of the sidebar are now tighter in a low window. That test and the layout pass were run again and pass.
The whole phone file passed again at the end (17). It had shown an older fault: at 320 px the thinking level was cut off once both usage rings are there; repaired in `phone.css`.
**Installer:** `Milo-Setup-0.11.0-stage-a.56-x64.exe` (225,833,108 bytes, unsigned, SHA-256 `F83B79117F6912796200BB838678A43AE2A6970B6E30A9A58968CBDCC114D22D`), built from `5f9faa7`; after it only
the phone's style file, tests and documents changed. All packaged checks passed, now with the filming of a video (`videos.spec.ts`).

**Comparison of one sales dashboard** (2026-12-31, the same request and models, Codex; all three add up to the same right totals and work without the internet):

| | Time | Turns | Tokens | Notes |
| --- | --- | --- | --- | --- |
| Plain | 44 min | 37 | 13.3 M | |
| Skills | 52 min | 58 | 19.4 M | four skills, 15% of a week, "Built, with known problems" |
| Skills and plugins | 47 min | 57 | 17.1 M | three skills, no plugin was needed, 16% of a week, stopped at its limit before the last whole test |

**0.11.0-stage-a.38, files of any type** (the owner's request of 2026-12-29), is on `main` (PR 50) and published with `phone-v0.1.93`. **The owner's Start menu:** the packaged tests of a.37 and earlier had pointed the entry of Milo to a test copy. The installed Milo set it right by itself when it started on 2026-12-29 at 11:15; no agent changed it. The cause is removed (TESTING_AND_RELEASING.md). **a.39** is on `main` (PR 51) and published; the phone keeps its older picker for now. **a.40**, the whole plan at the start, is on `main` (PR 52) and published. **a.41**, all free services connected in one place, is on `main` (PR 53) and published. **a.42**, the new model window on the phone, is on `main` (PR 54) and published. **a.43**, Version 2 of the skill section, is on `main` (PR 55) and published. **a.44**, Version 3, "Every model", is on `main` (PR 56) and published. **a.45**, Version 4, the Skills page, is on `main` (PR 58) and published: the skill section is complete. **Now:** a.46 (`claude/context-a46`), what the chat window shows and what context goes along: see the branches below. Do not run the installer on the owner's PC.

### The GitHub widget on Android's home screen

Changed on 2026-12-30 (PR 63) and published as `phone-v0.1.172`, which installs over 0.1.156 in the emulator: the graph fills the height (FEATURES.md, the phone). Checked: type checks, all unit tests (907 passed, 1 skipped; two that search for
the computer over Wi-Fi passed only at the second try), the app built by GitHub in an emulator (Android 17) with a made-up GitHub account: the message without data, 19 weeks at 373 x 210 dp, 21 weeks that fill the height at
373 x 158 dp, “Looking…” after a tap on the days in a row, and Milo opens after a tap elsewhere. Open: a look at it on a real phone. Milo for Windows does not change.

### Voice typing on the phone (a.49)

Built on 2026-12-30: FEATURES.md 13. Tested with unit tests and a phone-sized window with a stand-in for the speech model. Also tested: the real speech model wrote two spoken sentences without a mistake, first words after 4 s; in an emulator (Android 17) the question for the microphone comes at the first tap, and yes and no both do what they should. Open: a real phone and a real voice.

### Milo's side of the Obsidian vault (a.49)

Built on 2026-12-30: docs/architecture/VAULT.md. Tested with a made-up vault: 14 unit tests (`vault.test.ts`) and the whole way in the real window with stand-in agents
(`tests/desktop/vault.spec.ts`). Open: the owner's real vault (closed until they say so), Milo mode, the phone. The same branch makes projects with free models only quicker: see "In progress".

### Skills that change the result (a.55, published)

Started on 2026-12-30 on `claude/better-skill-choice`, because the owner saw little difference between the two bakery pages. The cause: the lead writes exact colours, type and layout into the plan, and it did so before it had read any guide;
the agents then had to follow that design, whatever their guide said. Now the lead reads the guides about the look in full before it writes `design`, and names the one it follows (`designFrom`); the rest is in FEATURES.md, "Skills", the lines marked a.55.
**Checks:** Windows type checks and builds for both apps. Unit tests: 982 passed, one skipped. Earlier media timing failure passed three more times in isolation. Desktop: all 97 files, 183 passed, 6 skipped. Packaged: 50 passed, 5 skipped. Stand-in agents and throwaway profiles. Installer built and never run. Comparison with real models still open.
The same day the free models used guides out of Superpowers in a real project for the first time (`test-driven-development`).

### Skills and plugins that come to the user (a.54)

Built on 2026-12-30 after two short films that the owner sent. What it does: FEATURES.md, "Plugin management (a.54)" and the lines marked a.54 under skills; docs/architecture/PLUGIN_AND_MCP_ARCHITECTURE.md; the files: CODE_MAP.md. Skills: offered in Work, asked for in plain words, chosen once for a routine, looked for again after a new wish.
Plugins: accounts connected in the plan, the open list searched while planning and checked by fixed rules, packages for coding agents taken apart, a fitting one offered in Work, newer versions with a check and a way back, what helped, what lies unused, connected accounts for routines (reading only).
The real sites were asked, nothing was installed: the official list (315 entries), Superpowers (15 guides: 9 pass, 6 refused because a scanner calls them high risk), Claude-Mem, and newer versions of all reviewed plugins. Window tests: `plugin-care.spec.ts`, `skill-offers.spec.ts`.
They found a fault that a.53 has too: the window's own check of names (`validation.ts`) refused every plugin of the open list on the Plugins page.
**Not tested:** a real account in a plan (needs the owner's own sign-in), and a real model that chooses a plugin of the open list. **Checks for a.54:** 979 unit tests passed, 1 skipped; one of `media.test.ts` failed in the full run and passed 3 of 3 times alone. All 97 window test files (183 tests passed; two needed a repair and ran again), the finished program 50 passed, 5 skipped.
Real runs with Codex on 2026-12-30, the same bakery page (a.53's build): without skills 29 min 20 s and 5.9 million tokens, with two skills 17 min 2 s and 3.8 million; both pages work, nobody had to step in. One run each, and a different model did the final test, so it is weak evidence.
The real window took Superpowers apart: three guides kept, one refused.

### Routines, version 3: posts on LinkedIn and X (a.53)

Built on 2026-12-30: docs/architecture/ROUTINES.md, "Posts". Tested: `tests/unit/posts.test.ts` and the posts test in `routines.test.ts`, with made-up answers of the services. The window test `tests/desktop/posts.spec.ts` passes with stand-ins for LinkedIn and X. On the phone: "Posts on the phone" in `phone.spec.ts`. Every page of posts is in `layout-pass.spec.ts`. **Checks for a.53:** 954 unit tests, all 94 window test files (177 tests passed, none failed), the finished program 50 passed, 5 skipped. **Not tested:**
a real phone, and any real account. A first real post needs the owner's own app at LinkedIn or X and their yes to that one post.

### Routines, version 2: the phone (a.51)

Built on 2026-12-30: docs/architecture/ROUTINES.md, "On the phone". Checked: type checks, 941 unit tests (940 passed, 1 skipped), the Android app built on GitHub, and all 93 window test files.
On the emulator (Android 17), with made-up news in a test computer: Android's question, a notification with the app closed and without its subject, a tap on it opens Routines, the same after the phone was restarted, and no false alarm with the computer off.
Speaking there: Android's question, listening and writing, a refusal, and a computer that is too old. The emulator has no sound, so no real voice was heard on a phone yet.
The round found one real fault: the first letters written could vanish (`Sitter.tsx`, see TESTING_AND_RELEASING.md); 2 to 6 of 130 tries before, 0 of 260 after the repair. The
packaged tests on the final build: 50 passed, 5 opt-in ones skipped; the files of the message box, the phone and voice typing again on it: 24 passed, 3 skipped, 1 failed. That one ("The phone finds the computer again after a change of network", known to fail now and then) passed 12 of 12 times afterwards; its cause is not found. Not tried on a phone: "Your routine has not reported" (unit tests only).

**The microphone on the owner's phone did nothing** (2026-12-30): Milo on their computer was a.44, which does not know voice typing for the phone (a.49 does), and the phone only said "This can only be done on your computer." `phone/src/older.ts` now says that Milo on the computer must be updated.

### Routines, version 1 (a.50)

Built on 2026-12-30: docs/architecture/ROUTINES.md. Tested: 12 unit tests and the whole way in the real window with stand-in agents (`tests/desktop/routines.spec.ts`: wish, questions,
plan, trial, a change by words, a run at its time, "Start Milo together with Windows" with a stand-in for the entry). **With real models** (Codex helped by free models): practice questions from lecture notes, a trial in 4 min 8 s and a run that began by itself at its time in
3 min 49 s, all answers right; morning news with web pages in 3 min 5 s, both sources really say it; two changes by words in 28 and 37 s. With private free services only, one small model was left:
one of three answers was wrong, and it fell silent. **Checks for a.50:** window round 164 passed at once, five more alone, three tests followed the new menu entry (all pass). After two repairs (Codex and Cursor start once, `open()` in `cliRuntimeService.ts`; a saved OpenCode conversation opens by itself also right after a disconnect, `AgentPanel.tsx`): units 922 pass, 1 skipped, the touched window files several times under load, packaged 50 passed, 5 skipped. More repairs followed, found with real projects and a second window round (CHANGELOG.md). **Checks of the final build (`85e30b1`, 2026-12-30, 12:19 to 12:33 IST):** type checks, 930 unit tests (929 passed, 1 skipped), all desktop test files in the round before (169 passed, 6 skipped, 3 failed: two causes repaired, one a locked file), the seven files of what changed after it again on this build (9 passed), the packaged tests (50 passed, 5 opt-in ones skipped). **Installer, not published:** `Milo-Setup-0.11.0-stage-a.50-x64.exe`, 225,765,929 bytes, unsigned, SHA-256 `DC254DC6153344713CA7F7A16517984CEBD5AE48F4D872CB3D51AAC40F4D6FF5`, in `release` on the owner's PC, never run by an agent. **Next:** the owner's yes, then merge and release.
**Do not publish it before the owner has seen it.** The owner got pictures on 2026-12-30 at about 06:20 and was asked.

### Voices (a.49)

Pitch, loudness, laugh, sigh and breath: FEATURES.md 17. Tried with the real model outside of Milo: ten samples, every word understood by the speech recognizer, the pitch as asked. The owner got the
samples on 2026-12-30 and finds the voices decent. **Moods** (Qwen3-TTS): a second sample is "much better than the previous one"; built into Milo with a.56: docs/architecture/VOICE_MOODS.md.

### What a.46 to a.48 hold

The owner wanted everything built first and the long tests at the end, so a.46, a.47 and a.48 came out together as a.48.

| Part | What it holds | What is open |
| --- | --- | --- |
| a.46 | A live line beside the dino while an agent works; one answer instead of a row of blocks; empty answers said plainly; a model that repeats the same step is stopped; models that cannot chat are not offered; other projects' notes only when the user names the project; shorter notes for small windows; "Room on the disk"; the phone's Home with only the mascot and the widgets | The window with the really connected agents in all three modes, with switches between them (Codex answered with a table and code, two faults were repaired, and the switch to Claude Code opened its window; next: press Continue there and go on) |
| Android widgets | Milo with New chat, Agents at work, Plan usage, Projects, GitHub. No titles or texts of chats on them, last known data when the computer is away | Seen in an emulator (Android 17, 2026-12-30): they can be added from the app, fill at once, and update with the app closed. Not on a real phone yet |
| a.47 | Notices before a key runs out and when a free service changes its terms, voice typing and a voice online, no websites or commands that only a skill asks for, local models that load when they are used and leave the graphics card afterwards | The check with the real OpenCode program (`tests/live/localWork.test.ts`, alone) and with the owner's LM Studio, which they allowed. Its window tests passed |
| a.48 | Videos at Agnes, sound effects, voices for 31 languages | The last two ran with the real models outside of Milo; Agnes only with a stand-in |

**The window with the owner's real agents (2026-12-29, evening).** In Chat one conversation went from Codex to Claude Code to a free
model to Cursor, and each knew what was said. In Work both real limits were met: Claude's weekly one (until 1 January) and Codex's 5-hour one in the
middle of a page; a free model took over each time and finished. Tried too: Stop, a waiting message, a picture and a table file, a
long text, a restart. Every fault found there is fixed (CHANGELOG a.48). In Milo mode free models alone needed 14 minutes for the plan of one small page: 5 to choose who leads
(now the best are asked first, six answers are enough, and models known from an earlier project lead at once: 25 seconds) and 8 for the lead's own thinking at its highest level (open; a lower level for small projects comes after the release).
The first try of a step failed because Milo refused every new file in a new folder (`agentService.blocked`; fixed). **That run again, with free models only: finished in 1 hour and 1 minute with nobody stepping in.** Plan after 6 minutes, three
steps after 36, one improvement after 48, then the test; one step and one lead failed and other free models took over by themselves. The page was opened in a browser and works: plus and minus, goal, reload, chart, no errors.
Slow parts: single answers of up to 8 minutes from the free services, and a helper that wrote its commands with a wrong folder again and again (`autoPrompts.ts` POLICY says it more plainly now), and a second test round that was Milo's fault: the tester gave its list as objects, and Milo read them as nothing (`autoTestSchema`, fixed; its report files are removed too, `dropReports`).
Codex in Work: asks before each change, a second message waits its turn and goes by itself. Faults found in this round and fixed: a page with the word "remove" was taken for deleting a file (`approvalPolicy.takesAway`);
Milo's own copy of a project was offered as the project of a new conversation and could not be removed (`workspace.passing`, `leaveCopy` in `index.ts`); at a limit Side Chat offered free models that cannot answer there.
**The phone app in an emulator** (own AVD, own adb server on port 5038, because another one was running): connecting with the number check, a real answer from Codex, and Work from the widget ("Codex needs you") over the approval to the finished file work.
Faults found there and fixed: widgets stayed empty until the app was opened again, the project's name was missing when the app started from a widget (`ProjectChip` tries again now);
a link that starts Milo is told to the app twice, and the second use of its one-time code was refused (the computer now lets the same phone come again with it until the user decides: `phoneService.spent`);
five widgets added in one go crash Google's own home app ("Can't find space to add the item"), which then loses them: `fitsNow` in `phone/src/homeScreen.ts` allows as many as one new page holds.
**Side by side** with Codex and a free model works, and both changes reached the project. Fault fixed: some programs only tell their agent that a step was refused, so it gave up and was shown as finished; `teamService.turn` tells it why, once, and "Finished, but changed nothing" is said plainly.
Test builds of the phone app from GitHub have a new signature each time: remove the old one from the emulator before installing the next.
**Milo mode, Codex helped by free models** ("tip splitter"): finished in 12 min 36 s, nobody stepped in, checked in a browser. 3 of these minutes were Milo's fault: before a step it asked free models for a sign of life, two online ones (20 s) and then two local ones that it loaded for that (up to 3 minutes), while Codex was free. Now `AutoOpenCode.models(…, others)` waits 12 s at most, never loads a local model for the question, and asks the rest beside the work.
**Work with Gemma 4 E4B in LM Studio:** the page `prices.html` in 1 min 23 s, in the right folder and linked. The first try failed because a new conversation took over the folder that Milo had made for the Chat before it. Now such a folder is remembered as belonging to that Chat only (`forChatOnly`, `asProject` in `conversationProjects.ts`) until the Chat turns into Work.
**Approvals in test runs** (the owner's rule of 2026-12-30): a run with real agents answers the approvals of its throwaway projects by itself, at once. One that stays open for more than 30 seconds is a fault. The rules in Milo itself stay as they are.
**A real limit in Chat** (Claude): notice, "Show the free models", Ollama's `qwen3.5:4b-64k` answered after 11 s and left the graphics card. Fault fixed: the chat without a project was moved into the open one and its context was dropped (`openCodePlace`, `invalidateProjectContext(keep)`).
Live tests with the real OpenCode (`autoOpenCode`, `autoTryout`, `localModels`, `localWork`) pass again: OpenCode had listed the owner's own running Ollama and LM Studio (`tests/support/localPrograms.ts` denies them now).

**The phone's message box** (the owner's request of 2026-12-29) is one block with the sections: FEATURES.md 20. Tested in a
phone-sized window, not on a phone.

**The message box in Milo's own look, with two rings** (the owner's requests of 2026-12-30), a.52: `LeftRing.tsx`, `moonlight.css`, FEATURES.md "What is left, at the message box".
The first version was one flat surface; the owner found it "very plain" and missing "the UI language, used everywhere". Now: a pressed-in field, the model as a raised part in a hollow, a round Send. (The plus and the microphone were raised round keys in a.52; the owner wants them "normal", without "separate elevation": flat signs since a.53.) The second pictures had rings cut into ten blocks and darker hollows: the owner wants "uniform" circles and a background that is less harsh, and otherwise it is fine.
Looked at with stand-in agents in the main window, a narrow one, the side chat, dark and light, and in a phone-sized window (412 and 360 wide). The owner has the new pictures: published with the owner's word in a.52.
Also for a.52, both asked for on 2026-12-30: the microphone's animation ("work on the microphone animation on the mobile app properly", FEATURES.md 13) with a thorough check of the phone's message area, and the outline around fields that was cut off on the Skills page.
The owner has a clip of the microphone since 16:25 IST. Tried with a recorded voice and the real speech model in a phone-sized window, dark and light. The owner said "push the A52" on 2026-12-30, 17:13 IST: published with a new phone app.
With it: the phone's Settings say "Connected" and show Reconnect only when the connection is lost; the GitHub widget says today's contributions while the day it knows is still today (`today` in `homeScreen.ts`).
The notices in the sidebar (`auto-popup` in `auto.css`, `update-popup`, `update-button` in `moonlight.css`) have the same look; in the narrow sidebar the symbol had been pushed to the left edge (the owner's screenshot of 2026-12-30).
Found and repaired on the way: a conversation open on the computer did not notice that the phone had given it to another agent (`moved` in `desk.ts` sends the window the push it already knew).

**The same project both ways** (2026-12-30, a packing list as one page, Quick, nobody stepped in, both pages checked in a browser). Codex helped by free models: 11 min 50 s, plan 2 min 49 s,
one step and one improvement. Free models alone, with services that may learn: 39 min 33 s, plan 7 min 24 s with three steps, step 1 10 min, two repairs because two helpers had declared the
same name, and the lead dropped out half way and was replaced by itself. The page works, but looks less polished. Free models alone in a private project did not get past step 1 in 15 minutes: only one service was
allowed and reached its limit, and Milo waited 84 s for each local model whose program was off, and planned 8 steps instead of 1 (both fixed in a.49).

**Real projects of 2026-12-30** (switches midway, helped by free models twice private and once shared, Codex only): HISTORY.md, "What real runs of Milo mode taught". Three of the four in Milo mode needed nobody; the faults are repaired in a.50.

Next: with Jev (the owner has to enter a key in the test window: agents never do) and, from 1 January, with free models only, with and without skills. The owner has the list of what only they can try.

### What is next

The owner's order of 2026-12-31: the dashboard comparison, the video maker, voice moods (keep the second sample), then everything the computer can do also on the phone, kept in step both ways. All of it is in a.56. Open from it: real sign-ins from a real phone, and the voice mood button in Settings with the real model. Next: more real projects with free models; for videos the user's own colours, videos in routines, then publishing videos (YouTube first; show the owner the plan).

1. **The free models plan** is done with Version 5 (a.31 to a.35). The plan page is linked in `private-handover/`.
   Suggested, no yes yet: one more small real project with free models only, to see whether the stricter checks of a.33 hold.
   The changes to the look are a.36. **Next: the skill section** in four versions (DECISIONS.md; the plan is linked in `private-handover/owner-messages.md`),
   which all these models must be able to use. The owner said yes to all of it, so go on from one to the next without waiting. Version 1 is a.37, Version 2 is a.43, Version 3 is a.44, Version 4 is a.45. The owner's request for files of any type
   (a.38) comes in between, then a.39 (above). The owner then asked for, in this order: **the whole task plan at the start**, ticked off step by step, for every agent that can (Codex and Claude Code have a tool for it, Cursor reports one when it
   makes one, OpenCode 2.0.32 has none, so Milo has to give it one; never invent steps); **all free services connected in one place**, one after another (OpenRouter and Kilo offer apps an official sign-in, the others need a pasted key);
   the new model window on the phone. All three are done (a.40 to a.42). Then Version 4 of the skills (a.45). Then a.46 to a.48 (above). **Now, in this order:** Milo's side of the Obsidian vault (format 1, made-up vault only, on a branch of its own); then the next version, which begins with voice typing in the phone app
   (the owner's request of 2026-12-29: speak on the phone, the PC writes it down with its own model and settings), then routines, and voices that can be deeper, louder and show feelings.
2. Try **Check for updates** on Windows and Android. The two releases are `v0.11.0-stage-a.58` and `phone-v0.1.231`. Verify the pairing remains in place after the update.
3. **Milo keeps `.asar` files open.** While Milo runs, `pnpm.cmd package` can fail on `release\win-unpacked\resources\app.asar`. Likely cause, not proven
   in the owner's Milo: the phone's file list reads the details of every file (`src/main/phone/files.ts`), and Electron then locks an `.asar`
   file. Use `original-fs` there. Until then never close the owner's Milo for a build: build into another folder and copy the installer.
4. From now on (owner's standing permission of 2026-12-28): for every finished version, raise the version, run tests, merge into `main` with a normal merge commit, and publish the Windows pre-release (and phone app if changed).

### Waiting for the owner

- Press **Check for updates** in Milo (must be a.23 or newer) and on Android (to `phone-v0.1.231`), and test the live task list with real agents (Codex, both accounts, Claude Code, OpenCode, Cursor).
- Keep a safe backup copy of `Documents\Milo phone key\key.txt` (it already exists and is stored as `MILO_PHONE_KEY` in the `phone-release` GitHub environment).
- For real pictures: a free Cloudflare account and key, entered in Settings > AI & Agents > Pictures, voice and video, never in a chat. NVIDIA is optional.
- The relay is deployed ([relay/README.md](relay/README.md)). Whether the phone's test over mobile data passed is not known yet.
- Say go for one real Milo mode run on their plans (called `tools-plans`: second Codex account, Claude and free models,
  at most 15% of a week), and for a comparison of plan usage with and without the notebook. Asked again on 2026-12-29 for the
  larger project tests, not answered: free models only until a yes.
- A license comes later, when the owner decides. There is none yet: don't add one, and don't ask.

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
- **The Obsidian vault in Milo mode and on the phone.** Turning exported chats into a vault is a separate project in its own repository; do not start it here, and do not change that repository.
  Milo's side is built (above). Its rules are in DECISIONS.md under Memory. Test it against a made-up vault only. The owner's vault stays closed
  until they say that their real chats are imported. The format has the number 1 and is described in that repository (`docs/NOTE-FORMAT.md`); at another number, do not guess.
- Suggested on 2026-12-29 for later, not decided: four or five small test projects in every setup of Milo mode, with measurements; notifications when the phone app is closed;
  a guide for setting up; a test on a clean computer; reports of problems; and from the list above backup, recovery and undo.
- Ideas that were only suggested: going back to an earlier message with its files, a numbered stream of changes instead of
  polling, a general connection for any ACP agent.

### Never tried for real

Automated tests use stand-ins for the agents and services. Nobody has yet seen these work with the real thing: a complete
Google sign-in in Milo's browser, Milo updating itself from one published version to the next, the installer's own last
page, sign-in to GitHub inside Milo, downloading a skill from GitHub, the notebook
and memory reports with real agents, Agnes, FreeAI, Cloudflare's pictures and voice, voice typing at Groq, Cursor beside other agents, and the relay in the cloud. FEATURES.md repeats this at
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
