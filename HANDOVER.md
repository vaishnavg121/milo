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

Last updated: 2026-12-27, version in `package.json`: **0.11.0-stage-a.25** (being put together).

| | State |
| --- | --- |
| `main` | 0.11.0-stage-a.24, merge `ff9668f`. |
| Working branch | `claude/project-thread-s4hyun`. New work starts from there, and each finished version is merged into `main`. |
| a.24 | Done. Installer built and on the owner's PC, not published. Windows: 644 unit tests passed; 46 of 47 desktop tests passed, and the one failure was an outdated test, corrected in `4b2d2b1` and not run again there; packaged tests passed. |
| a.25 | Has agents called with @ and the side-by-side cards (PR 28), checked on Linux with stand-in agents. Waits for the memory fixes below, then the Windows check, one installer and the merge into `main`. |
| Public download | a.19 is the newest published release, and the README points to it. |
| Phone app | Built by GitHub Actions. Never published as a release, because the signing key is not set up yet. |

### What is next

1. **Seven fixes from an outside review** (go given by the owner on 2026-12-27; being made for a.25):
   1. Switching a project's sharing off, or clearing it, must also take its lines away from other conversations that
      already got a `memory.md` file (`chat.readableFiles`, `records.dropAll`).
   2. A memory line that the user corrects must reach conversations that already got the old one.
   3. Pinned lines must always go along, also when there are many long ones, and a replaced fact must keep its pin.
   4. "Node 8" and "Node 9" must not count as the same line (`words` in `memoryMatch.ts` drops single digits).
   5. Deleting a conversation must say what the project learned from it, and offer to remove that.
   6. Memory must stay fast with many projects (names are looked up through whole snapshots: 243 times per message with
      80 projects, about half a second).
   7. Smaller things: the handoff preview leaves out the memory that goes along; two different token estimates; wrong
      privacy and help texts; SECURITY.md is outdated; `autoMode.test.ts` fails with the Indian number format. (The plugin
      test that waited a fixed 1.5 seconds is corrected in `6133c06`.)
2. **Finish a.25**: Windows check (team, files, layout-pass, work-tools, composer, side chat, daily and the full unit
   suite), one installer in `release`, merge into `main`, then tell the owner once.
3. **The owner tests a.25 by hand.** They want to test everything at once. Fix what they find.
4. **Publish** a.25, or the version that replaces it, only after the owner says it works.

### Waiting for the owner

- Test a.25 with real agents, both Codex accounts, a real microphone, a real phone and a real GitHub sign-in.
- Add the phone app's signing key as the secret `MILO_PHONE_KEY` ([phone/README.md](phone/README.md)). Without it the
  phone app cannot update itself.
- Set up the relay on Cloudflare ([relay/README.md](relay/README.md)). Without it the phone works in the same network only.
- Say go for one real Milo mode run on their plans (called `tools-plans`: second Codex account, Claude and free models,
  at most 15% of a week), and for a comparison of plan usage with and without the notebook.
- Choose a license. There is none yet.

### Not built, or known to be missing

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
