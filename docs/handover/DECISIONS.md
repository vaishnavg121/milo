# Decisions and wishes

What the owner decided, in the order of topics. A newer decision replaces an older one. "Chosen by an agent" means that
nobody asked the owner or they did not answer: keep it easy to change, and do not present it as their wish.

## How the owner wants to work

- They give short, informal messages, often dictated, with several wishes in one, and screenshots. Read the likely meaning,
  start, and say which reading you chose. Ask only when the answer changes the result.
- Work goes on without being asked: through the night, and again as soon as a usage limit resets.
- They test by hand, on their own PC. They want **one installer with everything in it**, and to hear of it **once**, not of
  each finished part. When you hand over an installer, say where it is, how to open Milo, and what to try.
- When they are stuck, look at it on their PC, if you have access, instead of sending a list of steps.
- Tell them plainly what is done, what is not, and what was only tested with stand-ins. "Installer built" is not "installed".
- They want status in simple words, without internal names.
- Discuss large new ideas first, unless they say to build. "Go ahead" covers the whole request.

## Git and GitHub

- **Commits are in the owner's name only.** No AI co-author, no "Generated with", no session links, in commits or pull
  requests. This is permanent. See AGENTS.md.
- Commit and push each meaningful, tested step, so that progress shows on GitHub. Normal merge commits only, **never
  squash**, because every commit should count. No force-push and no rewritten history without an explicit yes.
- A finished version goes into `main` after its Windows check, without asking again and without waiting for their own test.
- The repository is public with its full history, by the owner's choice. Treat every branch and pull request as public.
- **Standing permission to publish finished versions (2026-12-28, replaces the earlier "ask first" rule):** for every finished version, increase the version, run the tests, merge into `main` with a normal merge commit, and publish the Windows pre-release (`v<version>` with `Milo-Setup-<version>-x64.exe`). If the phone app changed, publish it too (**Phone app** workflow on `main` with **Publish** ticked). Then tell the owner to press "Check for updates", with what is new and untested. Never publish if tests fail or if any file contains private details, passwords or keys. Never replace the files of a published version.
- The phone app's signing key lives in `phone-release` on GitHub (main-only environment secret) and is never replaced or regenerated if it already exists.
- Work only in the one main project folder on the PC. Never make another copy of it there.

## What Milo is and stays

- Open source, for Windows, with the Android app beside it. No iPhone and no Linux version. Made for students and enthusiasts. It may become a product later, but
  that is not the aim now. The license is decided later (2026-12-29).
- An installed Windows desktop app. It stays on Electron and TypeScript. A move to Rust was considered and not done:
  most of the memory is the browser engine, which would stay.
- Native ability first: use the agents' own official programs and sign-ins, unmodified, and show what they can really do.
- No false "connected" or "ready". No placeholder controls. No made-up progress or percentages.
- An account is never switched automatically. The user may choose another one at any time. No paid use without a yes. API
  keys are never asked for in a chat.
- Milo must work with **every new version** of an agent, without waiting for a new Milo.
- Work should never stop because one limit is used up. The owner wants as many free models available as possible, the best ones for
  every kind of work, and Milo mode to make the most of them (2026-12-28).
- People without Jev must be able to use everything. The user chooses who picks the agents, Jev or Milo, and without a saved key
  it is Milo (2026-12-27). Milo mode offers every combination of free models only, paid models helped by free ones, and paid only,
  each with Jev or with Milo (2026-12-28).

## Usage

- **The best possible result for the least usage.** Not the best quality at any cost, and not a poor product either.
- Costly models and very high thinking levels are allowed, but judiciously: where a little extra clearly shows in the final
  result. High-level ordinary models are the normal choice for hard work.
- Free models are to be put to good use. All of OpenCode's free models stay available. More free and local sources are welcome.
- In Chat, free models are only offered: the user chooses. In Work, switching to free models when a limit is reached is to be an
  option. Milo mode makes full use of them (2026-12-28). Built in a.31 (Milo mode) and a.32 (Chat and Work).
- Plugins that the user approves with a project's plan run in Milo mode without asking each time. What changes something outside the project, such as GitHub or
  Notion, still asks (2026-12-28). Built in a.33.
- Pictures, voice and sound (a.34) come before the skill section (2026-12-28).
- When a project needs a model that is not on the computer, Milo asks there, downloads it if the user allows it, and does the work (2026-12-29). Built in a.35.
- After Version 5 of the free models plan and before the skill section, changes to the look (2026-12-28): switches that squash when they flip; a highlight that glides
  from one item to the next, also at Chat / Work / Milo; no gradients anywhere, only flat colours, with presets of two or three tones; the app's icon becomes the
  same dinosaur logo as the phone app's, not a newly drawn one, and takes the colours of the chosen theme. Built in a.36.
- The gliding highlight stretches: "as one end reaches a different menu the other stays till it reaches then follows", everywhere (2026-12-29). Built in a.45.
- Theme presets are two lists, single, double or triple in one and the themes in the other, and a custom option (2026-12-29). Built in a.45.
- Before a key runs out there is a notice, so that the user can change it (2026-12-29). Built in a.47.
- Models on this computer are loaded and ejected by Milo, so that the graphics card is free for other things and the user need not think about it (2026-12-29). What the user loaded by hand is never ejected. Built in a.47.
- Every type of file can be added, whatever its ending: "every type of file possible should be addable" (2026-12-29). Built in a.38, before Version 2 of the skill section.
- Then the skill section, in four versions, each tested and published before the next: real downloads, choose and check, every model, skills page (2026-12-28). While a project
  is planned, Milo looks for the skills that fit it and are rated best, checks that they are safe, drops a risky one for another, and every agent works with them, whoever they were
  written for. Quick projects may use new online skills without a question once every made-up bad test skill is dropped, and never run their scripts. One small real test with free
  models only belongs to it, no Codex or Claude plan. Version 1 is a.37, Version 2 is a.43, Version 3 is a.44, Version 4 is a.45. Looking for newer versions once a day, when the page is opened, was chosen by an agent.
- Models get a small test, scores, and are chosen from the scores.
- Handoffs should cost little: a notebook that the next agent reads, instead of the whole old chat.
- **Clashing skills are settled by the context** (2026-12-31 and 2027-01-01): never two for the same work; the better one for this project and case is taken. One best setup for each kind of work.

## Milo mode

- Order: choose **Discuss first** or **Quick**, then set the project up in one popup, then describe the project.
- In Discuss first Milo must really talk first: questions, answers, changes, until the idea is concrete. Then the plan, with
  the skills it wants to use. Nothing is built before the user approves it.
- After that, as few interruptions as possible. The user is needed at the finished prototype, unless something truly needs them.
- The primary agent is chosen dynamically (by Jev, or by Milo's rules) and can be asked about status and changes at any time.
- Every signed-in account is in the list to choose from. A used-up account does not make Milo take a second account of the
  same service by itself.
- Several agents at once on independent parts. Milo's own tools (browser, Git, terminal) are used by default. Sign-ins a
  project needs are asked for in Milo's browser while the rest goes on.
- The user sees at every moment who works on what and why, with times, in plain words, at the side. They can guide, pause,
  take over and change the model.
- A finished project ends with a summary: what is done, what is open, what could come next as things to tick, and how to try it.
- Work after a failed test is called **repairing**. Building, repairing and polishing are kept apart. No row of stages at the bottom.
- **Controls, Progress, Conversation, Pause and Stop are expandable pills at one side** (2026-12-29: "it just looks too cluttered"). Card and message box
  stand in the middle of the free space in every window size; this came up twice, so a test measures it.
- "Finished" may be said only when nothing is known to be missing. Documents the user gave must be read as a whole.

## Several agents in a conversation

- Called with **@** in the normal message box, then a popup for account, model and thinking level, then the task. No separate
  window for it.
- They stand side by side as cards and behave like windows on a desktop: zoom in, swap, resize, arrange, put aside.
- Agents that are called one after another can be seen as cards too, when the user wants that.
- The whole plan of a task is to be shown at the start and ticked off, for every agent where that is possible (2026-12-29). Steps are never invented.
- All free services are connected in one place: the user gives everything there, and Milo connects to all of them (2026-12-29). Milo never makes accounts and never holds passwords; accounts and keys are the user's own step.

## Choosing a model and a folder

- First the provider, then the account, then the model, then the effort. Not all at once, and no huge window. Like the window of `@`.
- The free models have a place of their own with a clear name, beside the model button and in the `@` list. Nobody has to know what OpenCode is to find them.
- Without a chosen folder Milo makes one in an organised place instead of stopping.

## Look

- Google's Material You as the direction: round, calm, lively buttons, short movements. Approved: the pixel landscape
  ("Landscape" of the four mockups), pixel Milo, and one soft moonlight over the whole app ("don't overdo it").
- **No gradients** (2026-12-28, built in a.36): "just colors and maybe dual or triple tones with presets". Surfaces, buttons and bubbles stay flat.
- **The moving background came back in another form** (2027-01-01, replaces "do not bring them back" of 2026-12-28): small dots on the flat ground, chosen by the
  owner from many samples. 146 calm palettes, 69 ways to move, and a pill with sun and moon whose change spreads over the window in one of 7 ways. Only that change
  may use gradients. It must be possible to switch the dots off, words come first, and they must cost next to nothing. Milo mode keeps its landscape and has no dots.
- **The open conversation is clearly marked in the sidebar** (2027-01-01), on the computer and the phone, also when its folder is shut.
- **Settings and looks** (2027-01-01): a look is tried in a small window before it is used, two or three menus instead of long lists, one round button for light and dark whose symbol changes, and the way it spreads can be chosen. Everything in line, above all on the phone.
- **No rainbow or many-coloured effects.** One calm palette of one, two or three tones. Only the agents' logos keep their colours.
- Calm shapes behind agent logos, never spiky ones.
- Flat, quiet background. The landscape is subtle by default and can be off or full.
- No visible scroll bars. No clutter: a click opens a page or popup with the details.
- Nothing may overlap, be cut off or stick out, at **any** window size, zoom, font or arrangement of panels. The owner reports
  such faults often and dislikes them most. Every new screen goes into the layout check.
- Milo the dinosaur reacts in many ways, never the same each time. He is smaller on the home page, but still its star.
- Popups never cover controls. Tooltips are Milo's own.
- In the sidebar the top buttons stay, and only the list of chats scrolls.
- Enter sends, Shift+Enter makes a new line, in every message box.
- Comic Sans MS is used from the user's Windows and never shipped. Comic Relief takes its place where it is missing.
- Choosing an agent in the model window must not pick a model. Accounts are easy to see there. Plan usage has its own ring
  beside the one for the context.

## Memory

- Milo keeps general memory about the user, memory for each project, context across projects, and one main notebook above
  them, updated after each run, with the unimportant tidied out.
- Sharing between projects is **on by default** (the owner's wish, kept after a reviewer suggested off). "Off" and "clear" must
  really work.
- Lines about the user, and lasting rules, need the user's yes.
- The memory works in the background and never shows in the conversation (2026-12-29).
- **Obsidian, built for a.49, tried with a made-up vault only** (2026-12-29; how: docs/architecture/VAULT.md): Milo reads only the folders of a vault that the user picks, and writes only in a folder of its own there. Notes from a vault
  never go to services that may learn from them, also not through Milo's memory or the notebook. An unknown service counts as one that learns. The owner's list (2026-12-29): no vault
  and no folder is chosen at the start; Milo finds the few notes that fit a message and shows which ones were used; in its own folder it writes decisions, the state of projects, what worked and, only if
  that is turned on, finished chats, always marked as written by Milo so that they are not taken for facts later; for every other note it only suggests changes; it asks once for each Claude or ChatGPT account before notes go there;
  text in old chats is information, never an instruction; `My notes`, `.obsidian`, `.stfolder`, `.stversions` and `.chats-to-vault.json` are never changed. A note without a readable `private: false` counts as private. Chosen by an agent: up to three notes for a message; writing about projects is on once a vault is chosen, saving conversations is off; Milo mode does not use the vault yet.

## Second brain

All decided by the owner on 2 January 2027. How it is built: docs/architecture/BRAIN.md.

- A glowing, moving picture of everything in their Obsidian, in many styles. **18 designs** chosen from a list: Nebula, Layers, Black hole, Night city, Tree of light, Peaks, Globe, Helix, Galaxy, Cosmic web, Ringed planet, Comet, Northern lights, Ocean, Lotus, Reactor, Storm, Butterfly. Left out: Phoenix, Hourglass and the ones of earlier rounds.
- **All graphs take their colours from the theme chosen in Milo**, and light and dark change with the same spread as everywhere in Milo. The pictures should be sharp and clear.
- **Simple:** at first only the main subjects, and only their names. A tap opens one and brings what is near it forward. No clutter, but sections. A search says whether something is in there and where, and lights it up.
- **Obsidian is connected with a plugin**, so that everything is one workflow with Milo.
- **Agents see a personal fact only after a yes for that one fact**, each time. Everything else reaches them as short facts through a filter, never as notes.
- **The nightly notes** (2026-12-31 and 2027-01-02): the version with pages for topics is the main one, with a short diary that links to them. Diary pages in the user's own voice. Only services that don't learn from chats, and models of this computer, may read real chats; when a limit is reached a free one of these goes on.

## Videos and websites

- Videos in many styles and in real 3D, made with free models, better in every genre each time (2026-12-31, 2027-01-01). Styles can be learned from examples that the user gives, and any part can be changed in plain words. Blender is used when it is there.
- **Anime means films like Your Name, Weathering with You, Your Lie in April, Death Note and Demon Slayer** (2027-01-01). Anime drawn by code was rejected; pictures by a model that start to move are the way.
- ElevenLabs is a choice for voices beside the free ones (2027-01-01).
- A folder with the user's own material is enough: Milo finds its way in it and makes the film, like a good editor (2027-01-01).
- Websites matter as much: movement, shading, colours, 3D (2027-01-01).
- Graphs, examples with values to change, and quizzes come in an answer by themselves when they help, from every model (2027-01-01).
- Big downloads may be made when they are needed, space may be cleared of our own leftovers, and users start large models themselves (2027-01-01). At least 15 GB of drive C: stay free.

## Sharing

- **Share** is a link or a file that anybody can open without Milo. **Collaborators** are people with Milo who join a chat, folder or project; what they write branches into a chat in their own account that everybody sees (2026-12-31, 2027-01-01). The user's own Cloudflare is the default way; a folder of this computer and GitHub are the others.

## Phone

- **The message box and the sections are one block** (2026-12-29): one line at rest, everything else once it is tapped, like the owner's examples from other apps but in Milo's own look. A draft stays visible.
- **Two rings beside the model's name show the plan and the context that are left**, in green, yellow and red, on the computer and the phone (2026-12-30: "2 indicators"). The message box is made of Milo's own parts (hollow field, raised keys, the model in a hollow, a round Send button), because a first, flat version was "very plain"; the owner looks at pictures before it is published.
- Home shows only the mascot and the widgets. The sidebar stays as it is: its dots say enough about what runs. The same widgets are wanted on Android's home screen (2026-12-29).
- On Android's home screen the GitHub widget gives its height to the graph: large square days, somewhat more weeks than GitHub's own widget, the rest in one small line below, with today's contributions in a short form ("5 today"). The one inside the app stays as it is (2026-12-30).
- The phone should keep new chats clear, show distinct project names and put Milo projects in one place. The proposed four sections are in a.28 for the owner to try. The user wants a staged model choice, home widgets, full project controls within the phone limits, and guided reconnection.

- The phone works only through the computer. Same look as the desktop app. It must also connect on different networks.
- It must be easy to connect and find the computer again after a change of network, and update itself from GitHub.
- Publishing a phone version is a button the owner presses.
- It works like the ChatGPT and Claude apps, in Milo's own look: conversations in a sidebar and not on the first page, a bar at the bottom with a section for
  Milo, a settings page with the updates, and what was made on the computer to see and download on the phone (2026-12-27).

## Chosen by agents, not confirmed by the owner

| Topic | Choice |
| --- | --- |
| Milo mode | 15% of a week per service, two last-resort turns, one polish round, 3 agents at once; npm installs off |
| Milo mode | With a saved Jev key, Jev picks the agents of new projects until the user chooses Milo in Settings. Each project keeps its own choice (a.31) |
| Milo mode | A new project is private: free services that may learn from it are off until the user allows them. The next project in the same folder keeps the choices. A free model leads in place of used-up plans only when the user allows it |
| Chat and Work | up to 4 agents called with @; "@Codex-2" for a second one; no freely overlapping windows |
| Free services | Mistral is left out, although the plan named it: its own page on usage limits says that the free mode has no use through a key. Agnes and FreeAI start switched off |
| Work at a limit | Starts with "Stop and ask me"; at most four takeovers for one message; an hour until Milo offers to go back when the service names no time; free models only in the folder that is open in the tools |
| Task plan | Every agent in Chat and Work is asked for its whole plan first (a.40); not in Milo mode, which has one, and not for free models in Chat, which have no tools there. The steps are the agent's own, never Milo's |
| Pictures, voice and sound | Milo media is added by itself, once; whoever removes it stays without it. Work counts as private. Milo stops 200 units before Cloudflare's free ones end. The plan's online voice MeloTTS ended at Cloudflare on 2026-11-20, so the backup voice is Deepgram Aura 1 there (a.47): it costs more units, about nine full texts a day. The model on this computer always goes first. NVIDIA is only the second choice for pictures. Sound effects and other languages (a.48) are tools of their own, so that a plan can ask for exactly the download it needs. Of three forms of the effects model the one that shares files with the music was closest to the original (compared by numbers and sound pictures, not by ear) |
| Videos at Agnes | Free “for a limited time” (its page, read on 2026-12-29), so Milo reads the price page before a video and remembers it for six hours; no clear zero means no video. Its terms (2026-04-01) let it train on inputs and results, so private projects and Work never go there. The model on this computer goes first |
| Music, video and 3D | stable-diffusion.cpp instead of ComfyUI, and Stable Audio 3 Small instead of ACE-Step: one small program and no Python on the user's computer. FastWan 2.2 5B, because the large Wan 2.2 does not fit on 8 GB. Without a word, a project goes on without the part. Blender through the Blender Lab's own server, DaVinci Resolve through a community one; both only in Work |
| Look | One-tone presets beside the two- and three-tone ones. Lists are cut off at their ends instead of fading. The shading inside buttons went with the gradients; their edges and the shadow below stay. The icon's ground is always dark, as on the phone. The shortcuts to Milo change their icon with the theme, because Windows shows the shortcut's icon in the Start menu and for a pinned Milo |
| Skills | at least 100 installs or 50 stars, grade B or better, no scanner on skills.sh that sees a high risk, 2 per step, 3 per conversation, online scripts off. The best three for each kind of work, eight in all, up to three replacements for each. Free and local models get guides over 8,000 characters cut to about 5,000. A GitHub project newer than 90 days counts as too young, unless its maker is on the list in `skillCheck.ts`. A skill that no scanner and no grade speaks for is dropped, unless its maker is known. Without a model that passed the reader's test, only skills of known makers are used. In Chat one skill of the user's own can be added as reading, with no search |
| Files | Milo never starts or unpacks an added file. A file that usually holds passwords or keys needs a click before an agent may read it, instead of being refused. 100 MiB for each file stays the limit |
| Memory and services | A free service that may learn gets no notes at all; with the project opened to such services, only that project's own. A conversation that holds notes of more than its project refuses such a model instead of cutting its history. A greeting takes no background along (a.45) |
| Speaking on the phone | The computer hears and writes, with its own model and choice (the owner's wish: as on the laptop). No model on the phone, and the online services stay a choice made on the computer |
| Chat window | The live line stands beside the dino (the owner's idea, a.46). He turns to it while it is there, so that the bubble starts at his mouth (the owner's photo, a.48). A model is stopped after the same step with the same result four times in a row, commands after eight, never in Milo mode |
| Memory | tidied-out lines stay searchable; notebook suggested only above 16,000 tokens; agents on one step never get lines about the user; pinned lines at most 8,000 characters for a project and 4,000 in the main notebook; deleting a conversation keeps its memory lines unless the box is ticked |
| GitHub | uses Git's own sign-in or a token; new repositories private; files that look private stop a push |
| Home widgets | none until added; they stand on the first screen of a conversation |
| Voice | on the PC, English, one download of 661 MB. Since a.47 also at Cloudflare or Groq, only after the user's choice |
| Free services | added Z.ai and Kilo; left out Mistral, Cerebras, Hugging Face, Together, DeepSeek, SambaNova, Cohere, AMD and OVHcloud, because no lasting or clear free use was found |
| Background | closing the window keeps Milo running; notifications on; up to 10 waiting messages |
| Conversation list | starts on "All" each time; pinned chats follow the filter |
| New projects | a `Milo Projects` folder in Documents, or the last place used |
| Phone | Capacitor instead of React Native, because it reuses the desktop's own screens |
| Phone | It opens normally without the computer (the owner's wish). For that it keeps up to 60 entries it has shown, such as conversations, in the app's own storage, until the phone is disconnected or removed |
| Phone | Pair first, then set up a relay and check on mobile data. The owner deploys the relay. Reconnect keeps the pairing; on the phone it is there only while the connection is lost (2026-12-30). A phone can ask the computer to confirm a relay session. Network settings stay with the owner. |
| Phone | Home, Chat, Milo and Files. The phone opens on Chat. Home holds running projects and requests for attention. Milo starts projects and reopens them (a.28). The bar is hidden inside a conversation. A conversation can be deleted from the phone; choosing new folders, the terminal and the editor stay on the computer. **Since 2026-12-31 (a.56):** settings, sign-ins, keys, connections, plugins, skills and videos are on the phone too, and a change on one device shows on the other (the owner's order; before, these stayed on the computer). An agent chose without asking: the switch to shut it is on at first, and the phone asks for its lock before accounts, keys, installs and deleting |
| Walkthrough | The owner asked on 2 January 2027 for a complete walkthrough with popups and animated pictures, for computer and phone, and liked the sample. It starts by itself only for new users; others are asked once in one quiet line. Publishing it without another question was allowed on 3 January |
| Reels | The owner asked on 2 January 2027 for a reader of public reels without a login. Milo took the idea of Reels Research MCP (MIT) but not its code or its speech model of 1 GB: yt-dlp as an optional download, with FFmpeg and the model for voice typing that Milo has already. No cookies, no proxy, no account, and it stops when Instagram says no (chosen by an agent). |
| Posts | The owner asked on 2 January 2027 that Milo reads every public post without a login, not only reels. The method is from read-post-mcp (MIT), not the package, which brings packages with known holes. X only through its own embed page, never by posing as X's page. Not read: profiles, feeds, comments, Reddit. TikTok does not answer in India. Tried on the owner's PC on 2 January with 18 links: 17 as expected, TikTok not. |
| Videos | The anime picture model Anima Turbo is an optional download that each user starts after seeing its licence; other picture models stay beside it (the owner, 2 January 2027). Its licence allows the pictures for anything, but the model only where no money is earned. **If Milo ever earns money, this part must go or be licensed.** Nothing of the model lies in the repository or the installer |
| Look | The outline of what has the keyboard is always whole (the owner's report of 2026-12-30). Fields, rows and tabs have it inside, buttons around them, and lists leave room for it (`moonlight.css`, `focus-outline.spec.ts`) |
| Phone | Widgets on Android's home screen show no titles, words or account names, because anybody who sees the phone can read them. Android refreshes them about every 30 minutes while Milo is closed, to spare the battery |
