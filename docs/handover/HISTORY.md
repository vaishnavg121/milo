# How Milo got here

What each version gave its users is in [CHANGELOG.md](../../CHANGELOG.md). This file has the order of events, the pull
requests and the lessons.

## Timeline

| When | What |
| --- | --- |
| Until 2026-11 | 0.1 to 0.7: app shell, themes, workspace with editor and terminals, OpenCode, browser, dockable tools, Antigravity setup. |
| 2026-11 and 12 | 0.8 to 0.10: Codex, Claude Code, Cursor, switching agents with handoffs, Jev, plugins, Side Chat, Workspace Hub, a project for each conversation. |
| 2026-12, 0.11 a.1 to a.4 | Auto Mode as a simulator only, and an adversarial test pass. |
| 2026-12-22 | `main` was wiped by an outside sync tool (`d5edb6f`) and restored in `8ff2832`. Repository made public. a.5: stabilization. |
| 2026-12-23 | The owner's 52-step manual test. a.6 to a.8 fix what it found. a.8 published. |
| 2026-12-24 | a.9: several accounts, fonts, long handoffs. a.10: first real Auto Mode. a.11.1: Google sign-in in Milo's browser. |
| 2026-12-25 | a.12: Discuss first, model scores, budget, parallel agents, free models, project memory. |
| 2026-12-26 | a.13 to a.19: the redesign, files, skills, voice typing, summary, the moonlit look. a.19 published. |
| 2026-12-27 | a.20: setup order, GitHub, memory about the user, Milo mode without Jev. a.21: notebook, widgets, skills in Work, local models, background running, new agent versions. a.22: phone app. a.23: Milo updates itself. a.24: layout pass, phone finds the computer again. a.25: agents with @ side by side, memory fixes from a review, this handover. a.26: phone app with a sidebar, files and settings, usable without the computer. a.27: choose who picks the agents, Jev or Milo. |
| 2026-12-28 | a.28: Milo mode on a laptop, phone navigation, staged model selection, home widgets, Milo project controls, relay setup and reconnecting. Published `v0.11.0-stage-a.28` and `phone-v0.1.55` (signed via the main-only `phone-release` environment). a.29: live task list across Chat, Work, Milo mode, side-by-side `@` agents, desktop and phone. Published `v0.11.0-stage-a.29` and `phone-v0.1.59`. a.30: a check of a.29 found five faults in the task list, OpenCode's being the largest; all fixed. Published `v0.11.0-stage-a.30` and `phone-v0.1.65`. a.31: free models that do not stop at a limit, and two choices for each project. Published `v0.11.0-stage-a.31` and `phone-v0.1.69`. a.32: free models in Chat and at a limit in Work, and the first real runs with free models only. Published `v0.11.0-stage-a.32` and `phone-v0.1.72`. a.33: plugins and web search in Milo mode, approved with the plan. Published `v0.11.0-stage-a.33` and `phone-v0.1.76`. a.34: Milo media, pictures with the user's own free Cloudflare account, speech and sounds on the computer. Published `v0.11.0-stage-a.34` and `phone-v0.1.80`. a.35 (29 December): music, videos and pictures made on the computer, and Milo asks inside a project for the download that it needs. Published `v0.11.0-stage-a.35` and `phone-v0.1.84`. a.36: the changes to the look, flat colours in one to three tones, squashing switches, a gliding highlight and Milo's logo as the icon in the theme's colours. Published `v0.11.0-stage-a.36` and `phone-v0.1.88`. a.37: Version 1 of the skill section, two faults that real skills showed. Published `v0.11.0-stage-a.37`. a.38: files of any type. Published `v0.11.0-stage-a.38` and `phone-v0.1.93`. a.39: the model window in steps, a button for the free models, a folder that Milo makes. Published `v0.11.0-stage-a.39`. a.40: the whole plan at the start, for every agent. Published `v0.11.0-stage-a.40`. a.41: all free services connected in one place. Published `v0.11.0-stage-a.41`. a.42: the model window on the phone in steps. Published `v0.11.0-stage-a.42` and `phone-v0.1.110`. a.43: Version 2 of the skill section, chosen and checked. Published `v0.11.0-stage-a.43`. a.44: Version 3 of the skill section, for every model. Published `v0.11.0-stage-a.44`. a.45: Version 4 of the skill section, a page of its own; the stretching highlight and theme presets in two lists. Published `v0.11.0-stage-a.45`. |
| 2026-12-29 and 30 | a.31 to a.45 (free models, skills), then a.46 to a.48 in one version. For the first time the window ran for hours with the real agents, the free services, local models and a phone in an emulator. That showed many faults that stand-ins had hidden. **Lesson:** try each feature once with the real thing before it is published, and let such a run answer its own approvals. |
| 2026-12-31 | a.55: design guides before the plan and project fit before popularity. Published for Windows and Android in PR 70. |
| 2026-12-31 | a.56: videos from an idea to a film, a voice that acts, and the settings, sign-ins, plugins, skills and videos of the computer on the phone. |
| 2026-12-31 | a.57: better videos with free models, plugins where they help, and the phone's sidebar. |
| 2027-01-01 | a.63: sharing whole folders and projects, and shared chats on the phone. |
| 2027-01-01 | a.62: Ask Milo, which way in Milo fits a wish. |
| 2027-01-01 | a.62: sharing a chat: reading, answers in chats of one’s own, files, through Cloudflare or from one’s own computer. a.61 is part of it. |
| 2027-01-01 | a.60: editing the user's own films and sound, the catalogue of 126 skills and tools with one for each job, and 3D by Blender. |
| 2027-01-01 | a.59: videos in real 3D, recorded instruments, changing one part, learning a look, directing rules. |
| 2027-01-01 | a.58: a nightly diary in the user's Obsidian vault, folders and pins, incognito chats, pages for usage and notifications, and the phone's new bottom row. |

## Pull requests

| PR | What | State |
| --- | --- | --- |
| 1 | a.6 to a.8 | merged |
| 2 | a.9 | closed, replaced by 3 |
| 3 | a.10, Auto Mode | merged |
| 4 | Google sign-in in Milo's browser | merged |
| 5 | Auto Mode a.12 | merged |
| 6, 7 | Project picker; project memory | merged into 5 |
| 8 | The redesign and everything up to a.18 | merged |
| 9, 10 | File support; skills | merged into 8 |
| 11 | Voice typing | shows as an open draft; its code is in `main` since a.18 |
| 12, 13, 14, 15 | Dropped files; moonlit look; chat signs and filter; memory about the user | merged |
| 16, 17, 18, 19 | GitHub; home widgets; notebook; new agent versions | merged |
| 20, 21, 22 | Phone app; its key and relay; what Windows blocks | merged |
| 23, 24 | Milo updates itself; popup and check by hand | merged |
| 25, 26, 27 | Phone app updates itself; Publish step; finding the computer again | merged |
| 28 | Agents with @ and side by side | merged |
| 29, 30 | Handover; memory fixes from an outside review | merged |
| 31, 32 | Phone app: sidebar, sections, files, settings, usable without the computer | merged |
| 33 | Choose who picks the agents in Milo mode, Jev or Milo | merged |
| 34 | a.28: Milo layout, phone conversations, widgets, project controls and connections | merged |
| 35 | Milo a.28 to `main` and main-only phone signing in `publish` job | merged |
| 36 | Update `README.md` for a.28 and tighten phone certificate verification | merged |
| 37 | Update handover for published a.28 and `phone-v0.1.55` | merged |
| 38 | a.29: live task list across Chat, Work, Milo mode, and phone | merged |
| 39 | Update handover for published a.29 and `phone-v0.1.59` | merged |
| 40 | a.30: the corrected task list | merged |
| 41 | Update handover for published a.30 and `phone-v0.1.65` | merged |
| 42 | a.31: coding that does not stop at a limit | merged |
| 43 | Update handover for published a.31 and `phone-v0.1.69` | merged |
| 44 | a.32: free models everywhere, and what the real runs with free models taught | merged |
| 45 | a.33: plugins in Milo mode | merged |
| 46 | a.34: pictures, voice and sound | merged |
| 47 | a.35: music, video, pictures on the computer, asking for downloads | merged |
| 48 | a.36: flat colours, tones, squashing switches, gliding highlight, Milo's logo as the icon | merged |
| 49 | a.37: skills tried with real ones, GitHub's limit | merged |
| 50 | a.38: files of any type, on the computer and from the phone | merged |
| 51 | a.39: choosing a model step by step, a button for the free models, a folder of its own | merged |
| 52 | a.40: the whole plan at the start | merged |
| 53 | a.41: all free services connected in one place | merged |
| 54 | a.42: choosing a model on the phone step by step | merged |
| 55 | a.43: Version 2 of the skills, chosen and checked | merged |
| 56 | a.44: Version 3 of the skills, for every model | merged |
| 59 | a.46 to a.48: an answer you can follow, widgets on Android, notices before keys run out, local models that load by themselves, sound effects, more voices, and the faults that real agents showed | merged |
| 60 | The handover for a.48 and phone app 0.1.149 | merged |
| 66 | a.51: Routines on the phone, notifications while its app is closed, and the first letters that could vanish | merged |
| 67 | a.52: the message box in Milo's own look, two rings for what is left, the microphone as a running wave, whole outlines | merged |
| 68 | a.53: routines write posts for LinkedIn and X, skills looked for in every new project, flat plus and microphone | merged |
| 69 | a.54: skills and plugins offered where the user writes, packages taken apart, plugins checked and kept up to date, accounts in the plan | merged |
| 70 | a.55: choose skills by fit and read design guides before the plan | merged |
| 71 | a.56: videos, a voice that acts, and the computer's settings on the phone | merged |
| 72 | a.57: better videos, plugins where they help, and the phone's sidebar | merged |
| 73 | a.58: a diary in the Obsidian vault, folders, incognito chats, usage and notifications | merged |
| 74 | a.59: real 3D, better sound, changes by words and learned looks for videos | merged |
| 75 | a.60: editing the user's recordings, the catalogue, 3D by Blender | merged |
| 76 | a.62: Ask Milo and sharing chats | merged |
| 77 | a.63: sharing folders and projects, shared chats on the phone | merged |
| 78 | a.64: Ask Milo answers at once | merged |
| 79 | a.65: films from your own folder, answers to try out, Share for anybody | merged |
| 80 | a.66: videos in the style of anime, photos with depth, collaborators through GitHub | merged |
| 81 | a.67: calm palettes, a moving background, sun and moon | merged |
| 82 | a.68: a look that is tried first, and the settings in order | merged |
| 83 | a.69: the second brain, notes by topic, painted anime, ElevenLabs, better websites | merged |
| 84 | a.70: Connect Obsidian and Milo's own plugin for it | merged |
| 85 | a.71: public posts in any chat, and what agents may know | merged |
| 65 | a.50: Routines, version 1, and the faults that real projects showed | merged |
| 63 | The GitHub widget on Android's home screen is all graph: phone app 0.1.172 | merged |
| 61 | a.49: voice typing on the phone, the Obsidian vault, voices with pitch and sounds, quicker small and free projects | merged |
| 58 | a.45: Version 4 of the skills, a page of its own; highlight, themes, Kilo's keys, no hidden notes in messages | merged |
| 57 | Handover: the branches in work, and the decisions of 2026-12-29 | merged |

Voice typing's branch was once force-pushed with the owner's yes. Never bring back `e55a4b0` or `9d225b1`.

## What real runs of Milo mode taught

- **Free models only (2026-12-28, a small made-up project, NVIDIA and Google keys).** The first four runs never got to a plan, and each showed the next fault: thinking was taken for silence;
  a model that repeated itself was given up without a word; a used-up limit locked a model for good; a leader kept calling tools it may not use, or looked into an empty folder again and again;
  and a finished plan was lost, because Milo read the messages just before the answer was stored and the "is it still working" just after (`reconcile`). OpenCode stores a text only when it is complete, so such an answer looked empty.
  Later runs got their plan, after a broken half was no longer put in front of the whole answer (`answerOf`) and a forgotten bracket was mended (`mendJson`).
  The sixth run finished after 62 minutes, and Milo called the project ready. The test's own look from outside failed: `split.js` exported nothing and held its own tests, and the leader's check
  (`node --test split.js`) could not see that. Now checks have to use the finished file from outside, with the names from the project statement (`CHECKS`). Not tried again with real models yet.
  A free leader thinks for four to eight minutes before it writes. Only NVIDIA and Google were connected and both may learn from what they see, so a private project had no free model at all.
- **A live test that runs under `node --test` must delete `NODE_TEST_CONTEXT`**, or the agents' own `node --test` skips every test and looks as if it passed.

- **Builders cost, reviews do not.** In the first long run (a semester planner page, almost 9 hours, 5 of them waiting for a
  limit) building took about 94% of the Claude and 85% of the Codex usage. Eleven reviews were cheap and caught real faults.
  Contexts grew from 27,000 to 206,000 tokens and went along with every request. So: cheaper builders, short contexts, a map
  of the project, and keep the reviews.
- **Free models were thrown out by Milo's own faults**, not by theirs: Milo refused clear answers over their format, and it
  restarted OpenCode every 3 seconds while they wrote. With that fixed they finished a small project in 43 minutes. The same
  models score very differently from day to day. Some go silent, some hit a limit per minute, some have long answers cut off.
- **A nearly straight plan means one agent at a time.** The plan needs a contract (shared names and data) so that parts can be
  built side by side.
- **An agent's "done" is not proof.** A real timetable of 75 pages and 405 courses looked incomplete, although all of it was
  there: the page started empty and the tester had been refused the tool to count. Now Milo compares documents with the product
  by itself. The first version of that check accepted invented data and refused the real file, so such checks must be tested on
  real files with parts removed.
- **Two small tests that crashed** made Milo leave Claude out of a whole project. Now a crash gets one more try.
- The lead judges looks too kindly. Pictures of every section and measured faults help more than its opinion.

## Lessons about the app

- The log lines of `autoService.ts` drive the scenes on Milo's stage (`mascot/story.ts`). Changing their wording breaks the
  scenes silently. `tests/unit/mascot.test.ts` holds the formats. `whyWaits()` in `src/shared/autoProgress.ts` must match the
  scheduler.
- Web pages are drawn by Windows above all of Milo's own interface. Menus over them need the page hidden, with a still picture
  (`preview.picture`) in its place. An unseen page must be off-screen, not hidden, or it draws no frames.
- Milo ends its own process in the `quit` event, because Electron's own teardown crashed on Windows. A normal close therefore
  ends with exit code 1.
- Animated colours, shadows and icons made clicking use more than a whole processor core. Only movement and opacity are
  animated, springs last 220 ms. Measure such changes on Windows, not on Linux. The moving background was cut from 71% of a
  core to about 10%.
- Never change the browser's user agent and never copy cookies. Google's sign-in works with Milo's honest one, and refuses a
  browser with an open debugging port.
- For an added Codex account Milo passes `windows.sandbox="unelevated"`. **Never run Codex's `elevated` sandbox setup for a
  second home:** it changes the passwords of Windows users that the main Codex shares.
- Codex refuses input above 1,048,576 characters, so a handoff stays below 900,000. Claude Code's search drops long lines, so
  records are wrapped at 400 characters. Codex reports the tokens of the whole conversation each time, so count only the rise.
- OpenCode's one reply is many messages, one for each request to its model, each with a step or two. Anything about "the reply" must join them. A stop arrives as an error of the type `aborted`. Stand-ins that put a whole reply in one message hid both.
- OpenCode: MCP tools need a session rule and `codemode: false`. `permission.list` fails while a search without a folder waits,
  so requests are also kept from the event stream. A price of 0 in its list does not always mean free.
- A big model needs little of the computer's own memory if its parts go from the disk to the graphics card. With `--offload-to-cpu` a picture took all free memory of a 16 GB computer and twice the time.
- Read what a native library loads before shipping it: onnxruntime-node sent usage data to Microsoft and kept its process from ending. An environment variable before the first load turns it off.
- Ollama gives a model only 4,096 tokens on most graphics cards, far too few for an agent.
- A list that follows its newest words must not take its own scrolling for the reader's: when more comes between being put at the end and the scroll event, it is still at the end (`ConversationFrame.tsx`).
- React: changing state in a capture-phase input event resets a controlled text box (a typed "@" vanished). `Mentions.tsx` uses
  the bubbling event and a microtask.
- The CSS minifier drops `translate` and `scale` when `transform` follows in the same rule. `tests/unit/stylesheets.test.ts`
  guards it.
- A dialog inside a closed settings page stays invisible.
- Android `build-tools/37.0.0`'s `apksigner verify --print-certs` prints `V3.0 Signer: certificate SHA-256 digest:` instead of `Signer #1 ...`, so `phone-app.yml` counts `certificate SHA-256 digest:` lines (must be 1) and compares the parsed hex case-insensitively. Also `keytool -list` reports alias `1` for PowerShell-exported PKCS#12 files, so the workflow reads the `PrivateKeyEntry` alias dynamically.

## Old faults that were never explained

- Windows logs a crash of the test copy (`0xc0000005`) during `journeys.spec.ts` since 12 December. The tests still pass.
- The model window once closed by itself in a Windows run. Never seen again.
- Once the owner's open Milo was closed while packaged tests ran. No cause found.

- **Five small projects on 2026-12-30, tried as a user afterwards.** Work mode with switches (Codex, a free model, Codex): the context was right after each switch; the free model asked for more than 27 approvals, answered by the test. Milo mode: a habit tracker (helped by free models, private,
  21 min 17 s), a bill splitter (helped, services that may learn allowed, 20 min 27 s) and a reading log (Codex only, 15 min 52 s) finished without a person. Flash cards (helped, private) took 38 min 26 s and stopped
  for a person twice. What they taught, all repaired in a.50: a copy was checked without the files that others had finished (`catchUp`); a new plan listed a finished step again, and "nothing changed" counted as a failure;
  Continue judged the old result again; test files that the final tester had changed were not saved, so Git refused to join a step (the user's own edits would have done the same); a repair plan turned
  small things into conditions, which made them serious at the next test; "Finished books will appear here" was taken for a part that is only announced. The case of two open tabs came up in three of them,
  so the prompts call it a rare case. OpenCode's own free models were at their limit for most of the time.

## Ideas from other apps

Two apps were read for ideas; no code was taken. One friend's app showed a memory that fills itself, small handoffs with a way
to look up the rest, a record of corrections and refused ideas, and recipes. All four are built. T3 Code (MIT) showed how a phone
can steer agents on a computer, running with the window closed, and a queue for the next message. Those are built too.
