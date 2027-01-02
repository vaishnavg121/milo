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

Last updated: 2027-01-03, version in `package.json`: **0.11.0-stage-a.72** (not published yet; a.71 is). What each older version held, its installer and its checks: [docs/handover/VERSIONS.md](docs/handover/VERSIONS.md).

| | State |
| --- | --- |
| `main` and the public download | 0.11.0-stage-a.71 (PR 85, merge `bb52f15`), Windows `v0.11.0-stage-a.71`, 236,001,689 bytes, SHA-256 `B2F61920…3FA01F`, downloaded again and identical. `README.md` links to it. |
| Phone app | `phone-v0.1.322`, built from `bb52f15`; package, version and signing key checked. |
| Next to publish | a.72 from `claude/theme-preview`: the small window in Appearance plays every change, the palettes stand in two menus (kind, then palette), the GitHub widget of the phone can have its own colours, and `NearDoor.open` looks for a free port at random (Windows can reserve hundreds in a row). Built; `moving`, `flow` and the two phone tests of it pass. Open: the owner's yes to the pictures, then the full window tests, the installer and the release. Not tested: the widget on a real phone. A walkthrough for new users and an intro for GitHub are being designed apart from this folder. Never run two Milos beside DaVinci Resolve, and watch the space on drive C:. |
| Newest work | Branch `claude/walkthrough`, on top of `claude/theme-preview`, becomes a.73: the walkthrough for new users (FEATURES.md 28). Code and words are in; open: its window tests on computer and phone (the phone test is added when the run of a.72 is over), the version number. The owner allowed on 3 January to publish a.72 and the walkthrough once all tests pass. Branch `claude/open-points` on top of it, becomes a.74: unsaved editor text survives a crash, pictures of a pasted post in words; open: a real try of the second, and the window test for the crash (it waits until the run of a.72 is over). Not built yet: a look-up of facts that agents can call themselves, and facts as pages in the vault. |

### The chain of branches

Each one stands on the one before. All of them are published: four of them went out together as a.69.

| Branch | What it holds | Open |
| --- | --- | --- |
| `claude/settings-pages` | a.68, published on 2 January | A real phone. |
| `claude/skill-kinds` | One leading guide for each of 38 kinds of work, and what decides when guides clash (FEATURES.md 10) | A real project. May Anthropic's guides for PowerPoint, Word and PDF be used although scanners warn? That is the owner's choice. |
| `claude/painted-anime` | “Painted anime” for videos, Anima Turbo as an optional download (VIDEOS.md); merged into it: voices of ElevenLabs as a choice, and better websites (page check that scrolls, a 3D kit, rules for planners: VERSIONS.md, “Websites”) | ElevenLabs with a real key. Websites: three were made by free models; a tide clock (not good enough), a portfolio of furniture (good), a festival by the sea (finished, lamps stay dark, its booking form was tried later). |
| `claude/reel-reader` | A reader for public reels without an account, as an optional download | An agent that uses it in a real project. |
| `claude/second-brain` | The second brain: a map of the vault, a page with 18 designs in the colours of the theme, the way into a subject, a topic and a note, and a search through titles and texts, on computer and phone ([BRAIN.md](docs/architecture/BRAIN.md)) | A real vault and a real phone. The next steps below. |
| `claude/connect-obsidian` | The steps that connect an Obsidian vault, folders for the picture apart from those for agents, and Milo's own plugin for Obsidian ([BRAIN.md](docs/architecture/BRAIN.md), “Connecting Obsidian”). a.70, published on 2 January | A real vault with many notes. |
| `claude/read-posts` | Reads public posts without an account: a pasted link goes along in words, agents have `read_post` | a.71, published on 2 January. A model that describes the pictures of a post. |
| `claude/brain-facts` | Short facts about how the owner works, for agents, behind a strict filter | a.71, published on 2 January. A real vault and real notes. |

`claude/drawn-anime` is not for release: the owner saw anime drawn by code and said no.

**Checks of a.71:** 1,163 unit tests, 233 window tests in two parts (6 skipped), 51 tests of the packaged program (5 skipped), 18 links of public posts against the real sites (TikTok is blocked from this PC).

**Checks of a.70:** 1,154 unit tests, 232 window tests (6 skipped), 51 tests of the packaged program (5 skipped), and its plugin in a real Obsidian 1.16.2 with a made-up vault.

**Checks of a.69:** 1,148 unit tests and all 237 window tests (231 passed, 6 skipped), 51 tests of the packaged program (5 skipped). They ran in two parts, because drive C: became full at test 65: test runs leave folders `milo-*` in the temp folder, clean your own from time to time. On the way a real fault was found and repaired: if the list of chats scrolled between the press and the first move of a drag, the browser dragged the chat beside it (`Shell.tsx`).

**Branch `claude/read-posts`** (on top of `claude/connect-obsidian`, for the version after a.70): Milo reads public posts without an account (FEATURES.md, “Public posts”). Tried against the real sites; free models in Milo's Chat and Work used it on 2 January; a model that describes the pictures of a post was not tried successfully (Google's free quota was used up, NVIDIA did not answer). Sites change their pages: then the scripts in `media/posts.ts` need a repair, and the links to test with are in the project library (`video-styles/reading-posts/test-links.json`).

### What is next

The owner's order of 1 and 2 January 2027: build every feature first with the tests that building needs, then the big tests in one block at the end.

1. **The second brain, the owner's wishes of 2 January** (DECISIONS.md, “Second brain”): only the main subjects at first, a tap goes into one, then into a topic, then to a note; a search that says whether something is there and where; sharper pictures; the change of light and dark with the same spread as everywhere; steps that connect Obsidian. Then the plugin for Obsidian (look at the owner's existing plugin first: one plugin, not two; the owner allowed Milo to put its own plugin, and nothing else, into `.obsidian/plugins/` on 2 January), and the release.
2. **The nightly notes** as pages for topics with a short diary that links to them. *Built:* no visible marks on the pages, no second title, and words of the import stay untouched ([VAULT.md](docs/architecture/VAULT.md), “What Milo writes”). Pages by topic with a short diary for each month, and a switch that lets Milo go on in the imported pages. *Order, agreed with the import:* the new Milo is installed on the owner's PC, then the 290 pages change to the new form, then the owner turns the switch on. *Open:* the real vault.
3. **Facts for agents** from the second brain: only short facts, never notes; each personal fact only after a yes of its own; switched on only after an exam with planted private details has been passed. *Built so far (branch `claude/brain-facts`, nothing uses it):* the filter and its exam, 365 invented private sentences, the store with a yes for each fact, and the maker that runs after the diary ([BRAIN.md](docs/architecture/BRAIN.md), “Facts for agents”). the window “What agents may know” (second brain, Options) with the switch, off at first. Agents get the open facts that fit a message. *Next:* one real try with a free model, pictures for the owner, then a look-up that agents call themselves.
4. **Still to try for real:** a voice of ElevenLabs, a project with the new skills, a better 3D film, sharing through GitHub (needs the owner's yes), a clip by AI.
5. **A checking stage, wanted by the owner:** Playwright for what Milo does, CodeRabbit and a security check for the code. CodeRabbit has to be connected by the owner at GitHub.
6. **The big comparison,** last: the same project plain and with skills, for Claude Code and for free models, and two ways of editing. Codex was measured (plain 13.3 million tokens, with skills 19.4, with skills and plugins 17.1). Show the owner the list with the cost first. **None of these runs is approved.**
7. Later: publishing videos (YouTube first; show the plan), the user's own colours in videos.

For every finished version: raise it, run the tests, merge with a normal merge commit, publish Windows and, if it changed, the phone app (standing permission of 2026-12-28). A change to the look needs pictures and a yes first.

**A trap:** while Milo runs, `pnpm.cmd package` can fail on `release\win-unpacked\resources\app.asar`, because Milo holds it open. Never close the owner's Milo: build into another folder.

### Waiting for the owner

- Their word on the websites.
- May Anthropic's guides for PowerPoint, Word and PDF be used?
- A key of ElevenLabs, entered in Milo's settings, never in a chat.
- At least 15 GB free on drive C: before the next big download (a video model of 9.3 GB, other picture models).
- Connecting CodeRabbit at GitHub, when the checking stage begins.
- A first real post on LinkedIn or X, and the key for Jev. Agents never do either.
- Keep a safe copy of the phone app's signing key. Losing it means that no update installs any more.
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
- **The Obsidian vault in Milo mode.** Turning old exported chats into a vault is another project with a repository of its own: don't start it here, don't change it.
  The owner's real vault is filled there. Milo's tests use made-up vaults only.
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
| [docs/handover/VERSIONS.md](docs/handover/VERSIONS.md) | What each version from a.24 to a.68 held, its checks and what stayed open then. |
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
