# Milo's features and how they work

For each feature: what it does, the logic behind it, its limits, its main files, and what was never tried for real. Paths
without a folder are in `src/main`. Milo mode, memory, notebook, skills and free models are described in more depth in
[AUTO_MODE.md](../architecture/AUTO_MODE.md), the phone in [PHONE.md](../architecture/PHONE.md) and the look in
[UI_REDESIGN.md](../architecture/UI_REDESIGN.md).

Contents: [1 Foundation](#1-foundation) · [2 Agents](#2-agents-and-accounts) · [3 Conversations](#3-conversations) ·
[4 Approvals](#4-approvals-and-safety-in-work-mode) · [5 Handoffs](#5-switching-agents-handoffs) ·
[6 Side Chat](#6-side-chat) · [7 Several agents](#7-several-agents-with-) · [8 Milo mode](#8-milo-mode) ·
[9 Memory](#9-memory-notebook-record-recipes) · [10 Skills](#10-skills) · [11 Free models](#11-free-and-local-models) ·
[12 Files](#12-attached-files) · [13 Voice](#13-voice-typing) · [14 Projects](#14-projects) ·
[15 Tools](#15-work-tools) · [16 Git and GitHub](#16-git-and-github) · [17 Plugins](#17-plugins-mcp) ·
[18 Background](#18-running-in-the-background) · [19 Updates](#19-updates) · [20 Phone](#20-phone) ·
[21 Look](#21-look-and-milo-the-dinosaur) · [22 Settings](#22-settings-home-and-the-rest) · [23 Jev](#23-jev)

## 1. Foundation

- **Three parts.** The main process holds everything privileged. The preload script offers one function, `invoke(operation,
  input)`, with a fixed list of operations. The React window has no access to Node, files or the database.
- **Every request** is checked in main: the right window and address, a known operation, and a strict Zod schema
  (`src/shared/validation.ts`). Answers are a result or an error in plain words, never a raw exception.
- **Data** is one SQLite file (`node:sqlite`, schema version 9), changed only by forward migrations. Newer features (notebook, main
  memory, recipes) make their own tables when missing, so an older Milo can still open the file. Much is kept as JSON in the
  table `settings`, by key. A newer unknown schema is refused, never downgraded.
- **Secrets** are encrypted with Windows DPAPI for the current user, one file each, and never reach the window, logs or agents
  that do not need them.
- **One instance** of Milo runs. Its window is restored where it was, on a screen that exists.
- Files: `index.ts` (start, window, dispatch), `database.ts`, `policy.ts`, `windowsSecrets.ts`, `src/preload/index.ts`,
  `src/shared/contracts.ts`.

## 2. Agents and accounts

| Agent | How Milo talks to it | Chat | Work |
| --- | --- | --- | --- |
| OpenCode 2 or newer | Its own local server, started and owned by Milo (`opencodeConnection.ts`, `agentService.ts`) | yes | yes |
| Codex | `codex app-server`, JSON-RPC over stdio (`codexAppServer.ts`) | yes | yes |
| Claude Code | `claude -p` with stream-json, one process for each turn (`claudeCodeRunner.ts`) | yes | yes |
| Cursor | Its official ACP server (`cursorAcp.ts`) | yes, read-only | no (`WORK_BLOCKED`) |
| Antigravity | Setup, sign-in and model list only (`antigravity*.ts`) | no | no |

- **Unmodified programs.** Milo finds them in the PATH, the registry or their default folders, or uses a path the user gives. It can
  start their official installer. It never bundles or changes them.
- **Clean start.** A child process gets an environment built from an allowlist (`cliRuntimeEnv.ts`), so a key in the user's
  environment can never change the account or the billing. Dangerous modes are refused where arguments are built.
- **New versions** (`agentVersions.ts`, `agentCheck.ts`, `standInModel.ts`). An unknown version of Codex, Claude Code or OpenCode is tried
  once, the way Milo really starts it, in an empty folder, against a stand-in AI service on this computer that asks for forbidden
  things. Passed: it works at once and is remembered. A limit did not hold: Work mode, or the whole version, is off, and the user cannot
  allow it. Could not finish: the user may try again or use it anyway. Cursor cannot be tried without an account, so its new versions
  run read-only and are stopped if a file changes.
- **Several accounts** for Codex and Claude Code (up to 8). The main one is the CLI's own. Each further one is a route `account-<8 hex>`
  with its own folder, given as `CODEX_HOME` or `CLAUDE_CONFIG_DIR`. One is chosen for each conversation. Continuing on another account
  sends the saved conversation. Milo never switches by itself. Sign-in goes through the CLI's own page in the user's normal browser, or by
  a copied link. API-key routes exist too, with keys in DPAPI storage.
- **Account status** has one source (`accountHub.ts`) that all screens read. "Signed in" comes only from the CLI's own answer.
- **Models, thinking levels and limits** come from the agents. Choices are kept for each conversation and agent, with favorites and recent
  ones. Usage and context are shown only when the agent reports them; Claude Code reports its limits only after an answer.
- **What is left, at the message box** (`LeftRing.tsx`): two smooth rings beside the model's name, the bolt for the account's plan (its limit that ends first) and the lines for the
  conversation's context. A ring is full while everything is left, green, yellow from 40% and red from 15%, then with its number (`leftTone` in `contextView.ts`). A click shows
  each limit and when it starts anew. Without a reported limit there is no plan ring; a conversation without words has all of its context left; a dim ring means not known. On a phone under 386 px wide the red ring has no number.
- **The message area of the phone** (a.52): all keys stay in one row at every width (under 351 px the model is its logo), files are one row to swipe, a long text takes up to 30% of the height, less over the keyboard. `phone.spec.ts` "The message area holds…" looks at 11 states in six sizes.
- **Choosing a model** (`ModelSteps.tsx`, a.39) goes in steps, in the look of the `@` window: who offers it (Codex, Claude Code, Cursor, "Free models"; paid
  OpenCode providers and Antigravity are folded under "Other providers"), then the account if there is more than one, the model, and how hard it thinks. All of it is a draft:
  only the last click changes the conversation, Back and Escape change nothing. The button in the message box shows the logo, the name and a short level. An agent with
  messages from another one still gets a handoff that is looked at first. The phone still has its older picker.
- **Turns** (`src/shared/turnLifecycle.ts`) always end in exactly one way: complete, stopped or error. After a quiet time Milo says that
  no answer came. Stop counts only when confirmed, or after a time limit that is said openly.
- **Rich answers.** Tables, formulas, diagrams (Mermaid), pictures, diffs, plans, steps folded into one list, and questions with choices.
  A **live task list** (`LiveTaskList` in `AgentEventView.tsx`, `deriveTaskList` in `agentSteps.ts`) shows automatically whenever an agent reports 2+ tasks (Codex `turn/plan/updated`, Claude Code `TodoWrite` and `TaskCreate`/`TaskUpdate`, Cursor ACP `plan`) or performs 2+ real actions with no plan (grouped in plain words such as "Reads 4 files"), updates in place with count and elapsed time, stops spinning honestly on stop/failure, folds when finished, persists `startedAt`/`endedAt`, and renders independently on `@` Team cards, phone conversations, and nested inside Milo mode's active step. Quick replies stay clean.
  OpenCode writes one message for each request to its model, so `replySteps` (`agentSteps.ts`) joins the messages of one reply; the list stands at the newest one. **The whole plan first (a.40):** `planNote.ts` asks for every step before the work starts and for honest ticks. Codex gets it as `developerInstructions` (after the user's own, read with `config/read`; if they cannot be read, nothing is written over them) and `tools.update_plan.enabled`, because Codex keeps its list off since 0.152. Claude Code gets it as `--append-system-prompt`, with `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` and `CLAUDE_CODE_ENABLE_TASKS=0` (new models have no list otherwise; `TodoWrite` takes the whole list in one call); with an API key (`--bare`) there is no list, so `approvalMcp.ts` offers `todowrite`. Cursor gets it at the end of the message, in Work. OpenCode 2 offers its model no to-do tool, so `planPlugin.ts` writes a small OpenCode plugin into Milo's data folder; the tool is allowed only in Work, and the note goes along only where the tool is. Milo mode asks none of this, since the project has a plan of its own. Without a plan the list still comes from real actions ("Steps so far"); Milo never makes up a step. A continued Claude Code session names its tasks by number only; Milo takes their words from the last saved list and shows no task that it cannot name.
  **One answer (a.46):** `answersOf` (`oneReply.ts`) also joins what those messages say and do into one answer in parts. An answer without a word says so.
  `circling` finds a model that repeats one step with the same result; `agentService.ts` stops it outside Milo mode. `talks` (`workModels.ts`) leaves out models
  that hold no conversation. **The live line** (`Says` in `Sitter.tsx`) stands beside the dinosaur: the current step in plain words, and the time after 3 seconds.
  *Tested* with stand-ins in every place, and OpenCode's list with the real program and a stand-in AI service. *Untested:* the lists of real Codex, Claude Code and Cursor accounts.
  A question's answer goes back to the same request, once. Nothing from an agent is run as a page inside Milo.
- *Untested:* a real Cursor on a new version, very long conversations with real agents, live Claude Code questions and plugins.

## 3. Conversations

- **Modes.** Chat mode is read-only by the agent's own means, not only by instruction. Work mode may edit and run, with approvals. A
  conversation has a sign: speech bubble, briefcase, or Milo for a project in Milo mode. The list can show all or one kind.
- **Messages** are kept by Milo itself, apart from the agents' own sessions, so a conversation survives a lost session or a change of agent.
  Notes from Milo (switches, interruptions) are kept apart from what agents wrote (`src/shared/notices.ts`).
- **Drafts**, choices and scroll position stay for each conversation. Text typed while a message is being sent is kept.
- **Next message** (`nextMessages.ts`): up to ten can wait while an agent works, with their files. They go by themselves after a finished
  answer. After Stop, an error or a restart they wait for "Send now". OpenCode and the CLI agents use the same queue.
- **Titles** are made on this computer from the first message. Export to Markdown or JSON, pin, search and delete exist.
- **Folders** (`chatFolders.ts`): a chat is in one folder at most, by the menu or by dragging; folders can be pinned. On the phone a chat is held to pin or move it. Both show the same. Removing a folder keeps its chats.
- **Incognito** (`incognito.ts`, `Repository.isIncognito`): one chat, shared by the computer and the phone, opened with the round button beside New chat or Ctrl+Shift+N. It is not in the lists, search, activity, memory, notebook,
  recipes or the diary, agents get nothing of the memory or the vault, notifications don't quote it, and Milo mode is not offered in it. The X, or closing Milo, deletes it with its side chats, files, settings and drafts; `secure_delete` overwrites it in the database.
  After a crash the next start does it. The agents' own copies: Codex starts it as `ephemeral`; Claude Code's and Cursor's files are deleted by the exact session id (`deleteSessionFiles`); OpenCode removes its session itself, later if it isn't running (`incognito.later`).
  *Known:* Codex starts again from Milo's messages when its server restarts, because it keeps no file. Not tried with real Claude Code or Cursor.
- **Restart:** a turn that was running when Milo closed is marked as interrupted, and the conversation says so.
- Files: `cliRuntimeService.ts`, `agentService.ts`; screens `views/Chat.tsx`, `CliRuntimePanel.tsx`, `AgentPanel.tsx`,
  `ConversationFrame.tsx`, `ConversationMessage.tsx`.

## 4. Approvals and safety in Work mode

- **Three levels**, one choice for all agents: ask every time (default), ask for commands, only ask for serious things.
- `approvalPolicy.ts` decides whether an action may run without a card. It reads Bash and PowerShell commands and paths, and **fails closed**:
  what it does not fully understand asks. Deleting, installing, the internet, pushing, anything outside the project, startup files and key
  files always ask. Plugin tools always ask. It is not a sandbox: a script that was allowed can do what the user's account can.
- Codex runs with its sandbox and `untrusted` approvals, and with the user's own MCP servers and plugins off. Claude Code runs without the
  user's setting sources and asks through Milo's own approval tool (`approvalMcp.ts`). OpenCode has rules for each session (`agentPolicy.ts`).
- **One writer for each folder** (`executionLeases.ts`): a second conversation that wants to work there is refused with the reason.
- `secretRedaction.ts` removes credentials from what leaves Milo in handoffs, previews and logs. It works by patterns, so it is a net and not a proof.

## 5. Switching agents (handoffs)

- Choosing another agent in the middle of a conversation shows what will be passed on. The user can read and edit it. It goes **once, with the
  next message**. It counts as delivered only after the new agent accepted the turn. Going back to an earlier agent resumes its own session
  with only what is new.
- **Built from records, not from an AI summary** (`handoffService.ts`): the user's instructions word for word (standing rules first),
  corrections, history, tool activity, results that agents reported, project and Git state, attachments, and a marker of what the agent has
  already seen.
- **Strategies:** Maximum (all that fits), Smart (about 16,000 tokens), Notebook (about 3,500 tokens, see section 9), Incremental (only what is
  new), Custom (choose messages, layers and size). Short conversations suggest Maximum, those above 16,000 tokens Notebook. 35% of the
  window stays free. At most 900,000 characters.
- **The full record** is written as a file that the new agent may search (`contextArchive.ts`, folder `conversation-records`), unless the
  user turns it off.
- **Reminders:** after an agent summarised its own long session, the rules, decisions and plan go along again with the next message.
- `recoveryService.ts` offers a way on when a provider fails in the middle of a task.
- *Untested:* live handoffs of the present code between all pairs. Codex to Claude Code and back was tried in a.8.
- **Memory in the preview** (a.25): `ProjectMemory.preview` gives what `remind` would add, without writing or counting anything, and names the notes the
  agent may look into. Lines that fit the message itself come on top, so it is not word for word what is sent.

## 6. Side Chat

A second conversation beside the main one (Ctrl+Shift+J), with its own agent, model, session and history. Read-only. It follows the main
conversation, uses a snapshot, uses chosen messages, or is independent. Text can be sent between the two as an attachment, never sent by
itself. OpenCode cannot be used there, because Milo keeps one OpenCode session for each folder. It folds to a pill when the tools need the
room. Files: `sideChatService.ts`, `SideChatPanel.tsx`, `AskSideSelection.tsx`.

## 7. Several agents with @

- Type `@` in the message box, choose Codex, Claude Code, the free models (`@Free`, before a.39 `@OpenCode`, which still works) or, in Chat mode, Cursor, then account, model and thinking
  level in a popup, then write the task. Up to four in one message. `@Codex-2` is a second Codex. Words before the first name are for all.
- The same account, model and level goes on with what that helper knows. Any other choice starts a new one.
- **Side by side** (`TeamDesk.tsx`, `desk.ts`): cards with live output, changed files and a line to answer. Zoom one with tabs, drag to swap,
  drag the edges, four arrangements, put aside. Kept for each conversation in the window's local storage. "Conversation" brings the chat back.
  Agents that were called one after another can stand side by side too (`sideBySide` in `TeamStrip.tsx`): the switch is there once two have answered, the conversation is what one
  sees first, and the choice stays for that conversation (`milo.cards/<id>`).
- In Work mode each works in its own full copy of the project (`teamCopy.ts`), uncommitted work included. **Add to project** brings its
  changes in as uncommitted ones, all or none. Files it deleted are only named.
- The main agent hears the others' answers with its next turn.
- Files: `teamService.ts`, `teamCopy.ts`, `Mentions.tsx`, `TeamDesk.tsx`, `TeamStrip.tsx`, `AgentCard.tsx`, `styles/mentions.css`.
- *Untested:* its window tests on Windows (see HANDOVER.md), real agents, Cursor beside others. *Left out:* freely overlapping windows, and the main conversation
  as a card.

## 8. Milo mode

Phone comparison and remaining tests are in [Milo mode on a phone](../architecture/PHONE.md#milo-mode-on-a-phone). Team has live actions. Controls covers step ownership, agent choices and limits. History and checks are under Progress.

The status, conversation and composer share a column. While talking or inspecting a panel, Progress holds the history.
While watching work on a wide stage, the live information has its own card. Pause and Stop are in the header, and
Controls has the limits and individual agents.

Called Auto Mode in the code. `autoService.ts` is a state machine that is saved after each step. One run for each conversation, one active run
in Milo. Read [AUTO_MODE.md](../architecture/AUTO_MODE.md) before you change it. In short:

1. **Start.** Discuss first or Quick, then one setup popup (folder, who builds, budget, how many at once, skills, npm packages, GitHub), filled in as
   last time, then the project's description with files.
2. **Discuss** (Discuss first only). A primary agent asks up to six questions at a time, reads the files, and plans when the idea is clear.
3. **Plan.** Steps with files, needs and a check each; the design in exact values; what must be true at the end; shared names (the contract); the
   skills. In Discuss first the user approves or changes it.
4. **Work.** Up to three steps at once, each in its own Git worktree (`autoPlaces.ts`), joined one after another. A model is chosen for each step.
5. **Check and review.** Milo runs the checks itself (`autoChecks.ts`). An agent's word is never enough. The lead accepts, asks for a fix or plans
   differently. Two fixes, one new plan, then the user.
6. **Polish**, once, then the **final test** by a model that did not build it. For a web page Milo looks at it and uses it by itself
   (`pageLook.ts`, `pageCss.ts`, `pageTry.ts`): pictures at two widths, ignored styles, overlaps, script errors, buttons and forms.
   `autoSources.ts` compares the user's documents with the product, page by page.
7. **Finish.** A summary with what is done and open, ideas to tick, and how to try it. Feedback starts the next round.

- **Choosing models** (`autoRouter.ts`, `autoScores.ts`): each model does a tiny test and gets points; real steps change them. Jev, or Milo's own
  rules, choose from a short list by points, cost (0 free to 4 last resort), plan usage, what the model already knows, and the turns already used of that service.
  The lead names the kind of work of each step (`WORK` in `workModels.ts`), and points are kept for each kind. Free models without points for a kind are
  ordered by Milo's own list. The better free ones also do a harder test (`HARD_TRYOUT`): two small bugs and a new rule in a shop's code.
- **Two choices for each project** (`auto.choices`, `MiloSetup.tsx`, `AutoControls.tsx`): which models work (`team`: helped, free, paid) and who picks (`picker`: Milo, Jev).
  With free models there is also the privacy switch (`share`, off at first). They are kept for the project folder (`auto.choices/<hash>`), and Settings holds only who picks in new projects.
- **When a limit is reached** (`freeRests.ts`, `lookAgain` and `standIn` in `autoService.ts`): the whole free service rests until its limit starts again, over a restart too, and the next allowed model
  goes on in the same files with a handoff. It does not count against the model. *Only free:* a model on this computer goes on with easy and normal steps, else the
  run waits with a time and goes on by itself; Codex and Claude never start without a click. *Helped:* free models go on with the planned steps, Codex or Claude looks at the hard
  ones again when it is back, and planning and the final look wait unless `freeLead` is on. *Only paid:* it waits, and a button lets free models go on.
- **Budget** (`autoBudget.ts`): 15% of a week for each service unless changed. At the limit the run asks, or goes on with free models.
- **Steering:** talk to the primary agent at any time without stopping the work, guide or pause one step, take it over, change its model, change
  the budget, stop.
- **Without the user** nothing that would need a card is approved: it is refused, and the agent is told. Files are never deleted and nothing is
  pushed by an agent. npm packages only by name and only when switched on.
- **Limits** are in `AUTO_LIMITS` (`src/shared/auto.ts`): 16 steps, 80 turns, 45 minutes for a turn, 5 minutes for a check, 2 final rounds.
- **Git:** each finished step is committed on a local branch `milo/auto-…` under the user's name.
- **The stage** (`MiloStage.tsx`, `mascot/`) shows only what really happens. Its scenes come from the run's log texts.
- *Tried for real:* nine short runs, a nine-hour one, several with free models only, and the owner's own timetable project. *Untested:* a.20 and later
  with real agents.

## 9. Memory, notebook, record, recipes

All on this computer, all visible and changeable under Settings > Memory. Finding things works by shared words (`memoryMatch.ts`), so it costs
nothing, and misses things that are said in other words.

- **About the user** (`userMemory.ts`): written by them, or suggested by an agent and accepted. Goes along in every project.
- **Rules of a project:** the user's notes. Every agent there follows them. An agent can only suggest one.
- **Project memory** (`projectMemory.ts`): facts, state, what worked, what failed. Agents add lines through a hidden `milo-memory` block at the end of
  an answer; Milo mode writes them from its own records. At most 80 facts, 30 states, 100 and 100. A message gets pinned lines, the main facts and what fits
  it, at most 4,000 characters, later up to three more lines. Agents that can open files also get a file with everything.
- **Other projects:** up to three lines, and the notes file, come along only when the user names that project or speaks of their projects (`spokenOf`, a.46). Each project can keep to itself.
- **Small windows** (a.46): below 32,000 tokens the notes take at most a tenth of the window, half from the memory and half from the notebook (`smallShare`).
- **Main notebook** (`mainMemory.ts`): 60 lines above all projects, for what helps everywhere.
- **Which service gets what** (a.45): `AgentService.learns` knows the free services that may learn. `Reach` (`workModels.ts`) is `all`, `own` (only this
  project's lines, once) or `none`; `reachOf` in `index.ts` decides, and `ContextArchive.drop` takes the files with notes away first. A conversation that
  holds more (`holdsNotes`) refuses such a model. A greeting (`isGreeting`) takes nothing along. OpenCode keeps the notes in the user's message, so
  `withoutContext` cuts them for display, and `Repository.ownWords` cleaned what was stored before.
- **Tidying** moves outdated, replaced or unused lines out of use (`memory_past`). They stay searchable and can be brought back.
- **Notebook** (`notebook.ts`): a short note for each answer and a full-text index of all conversations, made from Milo's records without an agent.
  It feeds the Notebook handoff and adds fitting older passages to messages.
- **Record of a conversation** (`chatRecord.ts`): corrected, decided, turned down, still open. The next agent gets it. After a while away the
  conversation shows what was open.
- **Recipes** (`recipes.ts`): how something the user liked was made, offered to the agent when a similar wish comes.
- **The second brain** (not released): all notes of the vault as a moving picture in 18 designs, with search, layers, time and the links between them, on the computer and the phone. Only the user sees it: docs/architecture/BRAIN.md.
- **The user's Obsidian vault** (a.49, `vault/`): Settings > Memory > Your vault. How it works, its rules and its limits: docs/architecture/VAULT.md. *Untested:* a real vault, and
  notes in Obsidian itself. The owner's vault stays closed until they say so.
- **Taking something back** (a.25): `ProjectMemory.revoke` runs after sharing is switched off, a line is changed, forgotten or restored, a project is
  cleared, the memory is switched off, or an undo. `ContextArchive.dropAll` takes `memory.md` and the leave to read it from every conversation; each gets
  a new file with its next message. A native session keeps what it already read: Milo can only tell it.
- **Corrections** (a.25): `chat.memorySent/<chat>/<runtime>` keeps a hash of each line an agent got (`told`). When a line was changed, or a newer fact
  replaced it, the next message carries the new one; when it is gone, a short note says so. Lines about where work stands are not followed.
- **Pins** (a.25): all pinned lines go along, and the others share the room that is left. Pinning is refused above 8,000 characters for a project and 4,000 in
  the main notebook. A new value of a pinned fact stays pinned, and agents cannot report a pinned line as outdated.
- **Deleting a conversation** (a.25) says how many lines of the memory came from it and has a box to delete them too. Pinned and changed lines stay.
- *Untested:* whether real agents report useful lines; how much usage the
  notebook really saves (made-up conversations: 3,800 instead of 14,000 tokens).

## 10. Skills

Guides (`SKILL.md`) for one kind of work. Sources: the project, folders the user adds, their home folder, earlier approved ones, and online
skills.sh and Skills Directory.

- **Choosing** (a.43). While a project is planned, the primary agent names up to four kinds of work in general words. For each, Milo takes the best three (known maker,
  then installs or stars), eight in all, checks them and gives a dropped one's place to the next. The plan proposes at most two for a step, says why, shows what was checked
  and which ones were left out and why. One yes covers the plan and its skills. Skills that helped before are named first.
- **The look (a.55).** The lead writes the exact design into the plan, so a guide about the look has to reach it before that: `AutoSkills.looks` picks up to three found or own guides that `aboutLook` (`shared/skills.ts`) recognises,
  and `looksPart` (`autoPrompts.ts`) gives them in full (long ones and free models: the main parts). The lead names the one it followed in `designFrom`; `AutoSkills.of` gives it to every step with HTML, CSS or component files, also when the plan forgot, and
  `polishRequest` holds the result against it. `withLook` adds the search "frontend design" when a search is about a look, because the general guides are filed under that name.
- **Which one (a.55).** Within a search `near` orders by words in the name, then a known maker, then installs and stars (as a logarithm). After the reading, `fit` comes first, then what helped before, then `worth`. The lead must be able to say what will be different in the product.
- **Kinds of work (branch `claude/skill-kinds`).** `src/shared/skillWork.ts` holds 38 kinds of work, each with the guide that leads, others for certain cases, cases that are done better without any,
  and the version of each project that was looked through (2 January 2027). Words find the kind (`kindsOf`, two at most, the special one first), and the user's words and the project's files decide the case (`pickFor`, `madeOf`). These
  guides come before the open search, in Milo mode and on a search by hand, from exactly that version; if it is gone, from the newest. All checks stay: on 2 January the scanners of skills.sh saw a high risk in Anthropic's own `pptx`, `docx`
  and `pdf`, in `social`, `cinetic`, `mcp-builder`, `wrangler` and five others, and a few have no scan or are too young. Milo then takes the next one. The planner reads what decides (`kindsPart`), and `clash` knows the kinds, so two guides of one pack for different work may meet.
  Not in the list, because Milo has its own way or only a program fits: music, voice, pictures in the style of anime, cutting footage, understanding a code project, reels.
- **The catalogue (a.60).** `src/shared/catalogue.json` holds 126 entries that were looked through by hand, each with job, state, licence, price and reason. `src/main/catalogue.ts` finds those that fit the words of a search (`fitting`, used by `SkillService.picked`), those that the user names (`namedIn`), what a skill does (`jobOf`) and which two must not meet (`clash`, enforced in `AutoSkills.of`). Entries that are held back, unknown or gone fail `whole` with the reason. A new version of a skill goes through all checks again. Rules for pages and the list of libraries go into the plan of anything with a screen (`PAGE_RULES`, `librariesPart`). The plan weighs three `directions`; the look at the whole gives a `score`, and below 8 there is a second round, not with free models only. The tab “Catalogue” shows everything. Nothing is installed because it is listed. Tests: `tests/unit/catalogue.test.ts`, `tests/desktop/skills.spec.ts`. *Open:* the lead gives the score itself, not a fresh model.
- **Five checks.** Who made it (age of the project, borrowed names); what the sites say (grade, scanners of skills.sh); every file by fixed rules (`skillCheck.ts`); a model
  without tools that reads all of it (`skillReader.ts`), after it found the tricks in made-up guides; and the hash of the files each time they are used. "Not sure" is a no.
  Notes about a skill are kept by the hash of its files, so nothing is read twice.
- **Quick** uses new skills without a question, only those that pass everything and never a script. Settings > AI & Agents > Skills switches it off. The project lists what it uses.
- **Work:** a button in the message box shows and adds them, at most three, with the fixed checks; the user reads one before it is used. **Chat:** one of the user's skills as reading.
- **Offered by itself** (a.54). `KINDS` in `chatSkills.ts` turns a message into general words, the result of the work before its subject ("make the login page look nicer" is "ui design"). In Work, `offerKind`
  shows them on the button when no skill of the user's fits and none is on, once for each kind, and not for words that stand in every second message (`PLAIN`). The click searches; nothing is sent before.
  `askedFor` (`shared/skills.ts`) recognises "Find me a skill for X", or a plugin, as a whole message: the window opens with X, the only case in which the user's own words are searched by themselves.
- **Second try** (a.54): with fewer than three results for a kind of work, `lists` asks once more without the first word, unless what is left says nothing (`TOO_PLAIN`).
- **Routines** (a.54): chosen once with the plan, see `docs/architecture/ROUTINES.md`. **New wishes** (a.54): after the yes, `maySearch` is true again only while something new that the user asked for is
  planned (`wished`). Discuss first: a new one from the internet is `fresh`, off, and shown above the work until the user decides; steps that begin after the yes get it. Quick: its usual rule.
- **On the PC:** the fixed rules also look at the user's own folders. A skill with a doubt is off until the user switches it on, and off again when its files change.
- **Limits.** Files never change by themselves. Scripts of online skills are left out unless allowed. A package, website or command that only a skill asks for is not allowed by itself (a.47)
  (`approvalPolicy.ts`). Milo runs nothing of a skill itself. A site that is down, slow or changed never stops a project.
- **Every model** (a.44, `skillForm.ts`). The files of a skill stay as they are; what differs is what the prompt says. A note explains words that belong to another agent (tool names, `$ARGUMENTS`,
  its skill folder, “Claude”), and names left-out scripts with what to do instead. Free and local models get a guide over 8,000 characters in about 5,000: the guide is split into parts,
  and the model that reads skills names the parts that stay, once for each text (`skills.shorter`). It writes none of it, so nothing can be added. A heading and an “Avoid:” stay with
  what follows them. Without an answer, and in Work, rules choose (`cutByRules`). The reading window shows both. An agent that takes over a step gets the skills again in its own form.
- **The Skills page** (a.45, `views/Skills.tsx`): kinds of work (`SKILL_KINDS`, by the name first, then the description), search, read, switch, and the last twelve places where each skill
  was used, with what the primary agent said about it (`skills.places`; in Work nobody judges it). **Find more** looks online, checks and shows one skill, and keeps it after a yes.
  **Newer versions:** `lookForNews` compares the approved files with GitHub, at most once a day when the page opens, or with a button. A newer version goes through the checks except the
  model that reads (the page says so) and waits in `proposed/skills-newer`; the page shows old and new line by line, and only the files that were seen replace the approved ones. One that does
  not pass, or that is gone, changes nothing. Settings keeps the Quick switch and the folders. **Phone:** `skills.view`, `skills.set` and `skills.text`, without the folders' places; a skill
  with a doubt is switched on only at the computer.
- What GitHub says about a repository is kept for a day in `skills/looked`, because it answers only 60 questions an hour without a sign-in.

Files: `skillService.ts`, `skillForm.ts`, `autoSkills.ts`, `chatSkills.ts`, `Skills.tsx`. *Tested:* 28 made-up bad skills, all dropped (`tests/support/badSkills.ts`). *For real, opt-in:*
`skills-real.spec.ts` (downloads) and `tests/live/skillReader.test.ts` (free models as readers).

## 11. Free and local models

- Settings > AI & Agents > Free models lists all sources with their limits (`src/shared/freeSources.ts`). They run through OpenCode.
- **Connect all** (`ConnectFree.tsx`, a.41; also behind "Connect free models" in the model picker): one window that goes through all online services in order. Keys are pasted one by one or all at once
  (`freeKeys.ts` sorts them by form or by the name beside them; unclear ones are asked about, paid ones left out). `freeConnect.ts` asks each service whether it knows the key: refused means not kept,
  no clear answer means kept with a note. Each service says what to press and copy (`steps` in `freeSources.ts`, from the services' own documents where they say it; the pages of
  NVIDIA, Z.ai, Agnes and FreeAI were not seen). Kilo has two kinds of key: a personal access token (`kilo_pat_`), asked at `gateway/models`, and the old one, asked at `profile`. OpenCode stores the keys (`agent.connectKey`), Milo none. OpenRouter also connects by its own sign-in (PKCE, a callback on this computer). Kilo's sign-in gives only
  short-lived keys, so its key is pasted. Cloudflare needs the account number too, which Milo reads itself when the token may see exactly one account. One switch says that the keys of Google, Groq and Cloudflare are on free plans.
- **When a key runs out** (a.47; `keyDates.ts`, `freeNotices.ts`, `FreeNotices.tsx`): reminders 7 days and 1 day before, and at the end, in the sidebar, as a notification and on the phone's Home. The day comes from the key (a JWT;
  Kilo's old keys last 30 days), from the service (OpenRouter, Cloudflare), or from the user (Kilo's new tokens, NVIDIA, Groq). For Kilo and NVIDIA keys without a day Milo asks once. When a service refuses its key while an agent works, that is told too. Only the day is kept, never the key.
- **When a service changes its rules** (a.47; `termsWatch.ts`): once a day Milo reads the terms and privacy pages of the services that the user uses, compares the date on them (or their text, where there is no date), and says so once. Google's privacy page is not watched.
- **One key, more uses** (a.47): "Connect all" also keeps a key that the service confirmed for Milo media (Cloudflare, NVIDIA) and for voice typing (Groq), encrypted. Voice typing still stays on this computer until the user chooses otherwise.
- A price of 0 counts as free only for services where that is true, or when the model's name says so. Google AI Studio, Groq and Cloudflare count only after
  the user confirms that the key is on the free plan. Ollama and LM Studio count when they run on this computer.
- **Who may learn from what they see** (`privacyOf` in `src/shared/workModels.ts`): each model is "here" (this computer), "private" (the service says that it does not train on
  it) or "shared" (it may, or nobody knows). A private project never reaches a shared one: Milo leaves them out of the list, asks again directly before each turn, and stops one at
  work when the project becomes private. A service that Milo does not know counts as shared. Settings shows the label of each source. Checked with the providers' own pages on 2026-12-28.
- `localSetup.ts` looks at the graphics card, offers fitting Ollama models, downloads only after a click, and makes a copy with a larger context
  (`…-32k`), which takes no extra space. Below 16,000 tokens a local model is not used in Milo mode, and Chat and Work say so.
- **Models load when they are used and leave afterwards** (a.47, `src/main/localCard.ts`): `hold` puts a model of LM Studio or Ollama into memory before a prompt, a connection test, the sign of life and the small test, and counts who needs it. Without a user it goes after `local.rest` (right away, 5 minutes, when Milo closes). LM Studio gets 64,000, 32,000 or 16,000 tokens, by size and graphics card, and one step less when it does not fit. Only what Milo loaded is taken out (`local.loaded`, also after a crash); what somebody loaded by hand is used as it is. The next model takes the place of one at rest.
  While a model loads, the conversation says so, Stop works, and OpenCode has nothing of the message yet (`loading` in `agentService.ts`).
  LM Studio's server is turned on with its own command line tool (`lms server start`), after the button in Settings or the first use of one of its models (`local.serve`). *Untested with the real LM Studio and Ollama:* loading, ejecting and turning the server on.
- In Milo mode `autoOpenCode.ts` runs a second OpenCode of its own, asks all free models for a sign of life first, and handles silent, circling and
  cut-off answers. Thinking counts as work for up to ten minutes; a model that repeats itself is told so once. A primary agent that only reads
  sees no tools for changes, and none at all in an empty folder.
- **Services can be switched off** (`free.on`, `serviceOn`): then nothing of them counts as free, and `allowedService` in `agentService.ts` refuses a prompt to them in an open conversation too.
  Agnes and FreeAI start off. OpenCode does not know FreeAI, so Milo describes it when it starts OpenCode (`extraProviders`, `withProviders`); the user's own OpenCode settings win.
- **Chat only offers** (`ModelSteps.tsx`): "Free models" is a button of its own beside the model (a.39), and a group in the model's window. It lists the services, and in each its models with what they are good at (`goodAt`), their privacy and until when the service rests. The services are remembered (`free.services`), and Milo starts OpenCode by itself. In an empty conversation without a folder one click is enough; in one with messages Milo asks for a second click, because the conversation gets a folder then.
- **Still free?** (`freeWatch.ts`): once a day the public list of models.dev is compared with the free models seen in OpenCode. One that is gone or has a price now is told once and stays in Settings until read.
  Changed terms in words are not noticed.
- **When a limit is reached, in Work** (`src/main/workLimits.ts`, `src/shared/workLimits.ts`, `LimitControl.tsx`): stop and ask (the start), free models, or free models and ticked agents in an order. Each conversation can differ (`limits.chat/<id>`,
  usual choice `limits.usual`). A turn that ends at a limit starts `takeOver`: the first helper with a plan and room, or the best allowed free model for the work, gets a normal handoff and one message by Milo (`GO_ON`, shown as Milo's).
  Never the same agent with another account, never an API key, at most four takeovers for one message. The one from before is kept (`limits.back/<id>`), and Milo offers to go back when its limit starts again, or after an hour if the time is unknown.
  Free models work only in the folder that is open in the tools. Not in side chats, teams or Milo mode, which has its own rules.
- *Untested:* a real plan or a real free service at its limit in Work, Agnes and FreeAI with a real key, the real limits of real free services in Milo mode since a.31 (only stand-in services that copy their messages), a real Ollama, real Z.ai and Kilo keys, finding the graphics card on Windows.

## 12. Attached files

Chat, Work, Milo mode, Side Chat and agents called with @ take files by button, drop or paste: up to 50 files of 100 MiB. `src/main/files` reads PDF, Word,
PowerPoint, Excel, LibreOffice, e-books, notebooks, old Office formats, RTF, text and pictures (also HEIC, AVIF, TIFF, SVG) in a process of its own.
**Every type is taken** (a.38): what Milo cannot read goes along as kind `file`, with a read-only copy for agents that can open files. A program is looked at from the
outside (`files/programs.ts`: name, version, maker, signature present or not, words in it) and never started; its copy ends in `.bin`. A ZIP goes whole, with the names in
it, unless the user chooses files in it. A file that usually holds passwords or keys (`KEYS` in `attachments.ts`, or a private key in a text) carries `secret: 'ask'`, and no message
goes until the user allows it or takes it out. The phone sends files in parts of 512 KB (`phone.attach` in `phone/desk.ts`). Each
agent gets text, and pictures if it can see them. Words in pictures are read in English. A message carries only the beginning of a long file; the agent
searches the rest in Milo's copy. *Not read by Milo itself:* audio, video, RAR, 7z, TAR, protected files, pictures in old .doc and .ppt. *Refused:* only files over 100 MiB and links.
*Untested:* a real agent looking at a program or an archive, and a real phone. Files: `attachments.ts`, `files/`,
`AttachmentTray.tsx`.

## 13. Voice typing

A microphone in every message box, or Ctrl+Shift+M. Speech becomes text on this computer with NVIDIA Parakeet TDT 0.6B v2 through sherpa-onnx, in a process of
its own (`voice/`). English only. One download of 661 MB from a fixed revision, compared by checksum, can be paused. Words appear while speaking and are sent
only when the user sends. The sound is neither saved nor sent. A sherpa stream takes `acceptWaveform` only once; a second call ends the process.
The microphone on the owner's phone works (their word, 2026-12-30). *Untested:* one on the computer with the owner's voice.

**How it shows** (a.52): the microphone opens to the left into a hollow with the time and a wave, and closes again to a check, or a red one with the reason. `VoiceWave.tsx` draws the wave: each bar is a moment of the voice, before and
after there are resting dots with a swell. `glide.ts` moves the size from where it stands. `VOICE_EVENT` tells the box around it, so the phone's one line opens at the first tap, and the row of the model gives its place to the wave. A word that is only heard better changes where it stands.

**Online** (a.47; `voice/online.ts`, off until the user chooses it): Whisper large v3 turbo at Cloudflare (46.63 units a minute, out of the same free day as pictures) or at Groq (small limits, about 100 requests a day). About 100 languages, found out or chosen.
Each part is sent once, at a pause (after 5 seconds of speech, at Groq 20), and never when it holds only silence. When the service fails, the words so far stay and Milo says why. The window shows which service listens.
*Untested:* both services with a real key.

**On the phone** (a.49): the same `VoiceButton.tsx` in the phone's message boxes. `bridge.ts` turns the samples into base64 for `phone.hear`; `desk.ts` hands them to the same service. The computer's microphone stays off meanwhile (`VoiceService.listening`), only one of the two speaks at a time, and a phone that sends nothing for a
minute is let go. The keyboard stays closed, the phone stops listening when it is out of sight, and `RECORD_AUDIO` is asked at the first use only. When voice typing is not set up, the phone says where to do that on the computer.

## 14. Projects

A project is a folder with a name. Every conversation has its own project or none (`conversationProjects.ts`); without one it works in a private folder. When an agent
needs a real folder and none was chosen (Work, a project in Milo mode, OpenCode), `place` makes one in `Documents/Milo Projects`, named after the task or the date; looking around makes none, and
an existing folder is never taken. One
picker (`ProjectPicker.tsx`) creates and chooses them in every mode. An OpenCode conversation stays in its folder, so choosing another project opens a
new conversation. Removing a project never removes files. `projectIntelService.ts` reads languages, commands and structure from fixed files, without an agent.

## 15. Work tools

A dock beside the conversation with tabs that split and move (`src/shared/dock.ts`, `DockWorkspace.tsx`), and a "+" for new ones:

- **Files and editor** (`workspace.ts`, Monaco): bounded reads, safe writes with a check for changes from outside, compare view. Unsaved text is kept
  for a crash or a power cut in `unsaved-text.json` beside Milo's data (`unsavedText.ts`, a second after the last key, 8 MB, never for files with keys) and comes
  back in the same tab. It is thrown away when the user saves, discards, changes the folder or closes Milo.
- **Terminals** (`terminal.ts`, node-pty): PowerShell or an agent's own terminal. They have the user's normal rights.
- **Browser** (`browserPreview.ts`): sandboxed tabs, sign-ins kept encrypted in `persist:milo-browser`, sign-in windows inside the tab, Google allowed. Pages
  that agents build use another session, `persist:milo-project`, and never see the user's sign-ins.
- **Git, GitHub, project overview** and the **Workspace Hub** (Ctrl+Shift+B, `hubService.ts`): Git, agents, terminals, plugins and what waits, always for the
  conversation's own project.

## 16. Git and GitHub

- Git tool: status, diffs, saving (commit) and pushing with one button (`githubGit.ts`, `GitHubBar.tsx`).
- GitHub (`githubService.ts`): see repositories, commits, branches, pull requests and issues; put a project there; push. The sign-in comes from Git's own
  helper or a token in DPAPI storage and never reaches an agent.
- New repositories are private unless public is picked. Never a forced push. Files that look like keys stop a push until confirmed. A project in Milo mode is
  pushed at the end only when that was chosen in the setup.
- *Untested:* a real sign-in and a real push from inside Milo.

## 17. Plugins (MCP)

Install an MCP server once and allow it for each agent; every plugin is off for all agents at first. A checked catalog, search in the official MCP Registry,
own servers, OAuth, and import from the agents' own files (read-only). Secrets lie in DPAPI storage. Every plugin tool asks, and Chat mode gets only tools that
the user confirmed as reading only. Details: [PLUGIN_AND_MCP_ARCHITECTURE.md](../architecture/PLUGIN_AND_MCP_ARCHITECTURE.md). Files: `plugin*.ts`,
`views/Plugins.tsx`.

**In Milo mode** (a.33) the plan names plugins and web search for its steps; the user switches them, ticks their tools and approves them with the plan. Reading and
working inside the project then run without asking. Each change outside the project waits for "Allow once" while other steps go on. Codex, Claude Code and the free models
(OpenCode) all use them through Milo's gate, which refuses what was not approved, what changed, and answers that give orders. Quick uses only what is allowed for it on the
Plugins page. Details: [AUTO_MODE.md](../architecture/AUTO_MODE.md). Files: `autoPlugins.ts`, `pluginGate.ts`, `miloPlugins.ts`, `MiloPlugins.tsx`. *Tested for real:* Context7,
DeepWiki and Microsoft Learn through the gate, and the real programs of the three agents with a stand-in AI service. *Untested:* Playwright and Chrome DevTools, any plugin with an account,
real models choosing plugins, Codex's real web search.

**Plugin management** (a.54), so that plugins are looked after like skills. The plan offers a reviewed plugin with an account and connects it there (`Account` in `MiloPlugins.tsx`); Milo looks in the
open registry when a project needs a service that nothing here gives, and proposes only what passes `pluginCheck.ts`; the Packages tab takes packages for Claude Code apart (`pluginPackage.ts`) and leaves
out what starts by itself; Work offers a fitting plugin under the message box (`PluginOffers.tsx`), and “Find me a plugin for X” searches guides and plugins at once; Updates shows newer versions that
passed the rules, and one that does not work is taken back; the primary agent says which plugins helped; one unused for 60 days is named; a routine may read a connected account once the user switches it
on. *Checked with the real sites:* reading Superpowers, Claude-Mem, Figma and others from GitHub, the official list, and newer versions of all reviewed ones. *Untested:* a real account in a plan, a real
model choosing from the registry.

**Milo media** (a.34, more in a.35) is a plugin inside Milo (transport `milo`, server `milo-media`), there from the start. Tools: `make_picture`, `speak`, `make_sound`, `edit_media`, and since a.35
`make_video`, `make_music`, `wait_for_media`, and since a.48 `speak_language` and `make_effect`. In Work it goes through the same gate and asks before each use, except for waiting; Chat never gets it. Setup in Settings > AI & Agents > "Pictures, voice and
video" (computer only).

| What | With | Needs |
| --- | --- | --- |
| Pictures | Cloudflare Workers AI (FLUX.2 klein 4B), the user's own free account; then NVIDIA's trial service, never for a private project (Work counts as private); then Z-Image-Turbo on this computer | a key, or 6.7 GB and a card with 4 GB |
| Speech | Kokoro 82M through sherpa-onnx, English, 800 characters at a time; unknown words are derived or guessed and named to the agent | 155 MB. Without it (a.47): Deepgram Aura 1 at the user's Cloudflare account, about 7,000 characters a day together with the pictures, no speed setting |
| Music | Stable Audio 3 Small through onnxruntime-node, up to 120 seconds, no singing | 0.7 GB; its licence is free below 1 million US dollars of income a year |
| Public posts | No download. X, LinkedIn, Instagram, Threads, Facebook, YouTube, TikTok, Bluesky, Mastodon, Vimeo, Tumblr, Pinterest and ordinary pages, each through the door that the site itself has for it (`media/posts.ts`). In the user's own chats a pasted link goes along in words (at most two, 25 seconds), and then at most four of its pictures (`media/postPictures.ts`, 20 seconds): the words in them, read on this computer, and for OpenCode's models also what a free model that sees says of them (not in an incognito chat); in Work and Milo mode agents have `read_post`, which also shows pictures and tells what is said in the film; “Learn a look” takes a post. No account, no cookies, nobody else's server. Twice no: an hour of rest for that site | nothing; FFmpeg for films |
| Public reels and YouTube | yt-dlp 2026.12.12: agents (`read_reel`) and “Learn a look” read a public Instagram reel from its link: words, text below it, pictures. No account, one in 15 seconds, an hour of rest after two refusals, nothing is kept. Also what is said in a YouTube film, from its subtitles | 24 MB, FFmpeg |
| Pictures like an anime film | Anima Turbo 1.1, for “Painted anime” videos; licence for uses that earn no money, shown before the download | 3.8 GB, a card with 4 GB, 8 GB of memory |
| Videos | FastWan 2.2 5B, up to 5 seconds, no sound, wide, tall or square | 9.3 GB, a card with 8 GB, 16 GB of memory; .mp4 needs FFmpeg. Without it (a.48): Agnes Video 2.5 Flash (`agnes.ts`), only for shared projects, 4 to 12 seconds there and cut to length with FFmpeg, never from a picture of the project |
| Sound effects (a.48) | Stable Audio 3 Small SFX in a 4-bit form, 0.5 to 30 seconds. `music.ts` with `EFFECTS`: the same process as the music. The model knows only whole seconds, so Milo makes at least two and cuts (`strike`); an effect begins where it is heard | 0.7 GB, or 0.4 GB beside the music: the parts that both use are linked, not downloaded twice (`near` in `voice/model.ts`). The same licence as the music |
| Other languages (a.48) | Supertonic 3 through sherpa-onnx, 31 languages without Telugu, three women and three men of its ten voices (`Tongues` in `speech.ts`). It also speaks English when Kokoro is not there, before Cloudflare is asked; amounts of money are written out for it | 145 MB; OpenRAIL-M: free also for work, but not to harm or deceive |
| Pitch, loudness, sounds between words (a.49) | `voicing.ts`: `pitch` in half tones (the model speaks slower or faster first, so the length stays), `volume` in decibels, pressed together instead of cut off. `<laugh>`, `<sigh>` and `<breath>` are the only marks that Supertonic turns into sounds; it reads every other one aloud (measured with 40 of them), so Milo takes those out and says so. It has no moods. For moods Qwen3-TTS through speech.cpp was found (2.3 GB, Apache 2.0 and MIT); the owner was asked on 2026-12-30 whether it may be downloaded for a test | nothing to download |
| A voice with moods (a.56) | `mood` in `speak`: directions for a man or a woman who acts the words. Qwen3-TTS 1.7B with speech.cpp on the graphics card, 2.3 GB after the user's click (`moods.ts`, VOICE_MOODS.md). Without it the text is spoken plainly | a graphics card with 4 GB |
| Small sounds | computed (`sounds.ts`) | nothing |
| Cutting and mixing | FFmpeg | FFmpeg |

Pictures and videos run in stable-diffusion.cpp (Vulkan), which is downloaded with the model at one fixed release. Every file is compared with its checksum. Milo refuses a download that leaves less than
3 GB free (less for small ones) or that this computer cannot use.

**Asking for a download** (a.35): the plan marks tools that the primary agent named and that are missing as `wanted`, with the size. "Download" starts it, "Go on without" clears it, and approving the plan without
a word means without. Building goes on; a step that needs the model waits for it. Quick projects ask in the project while they go on; a yes after the end adds the part. In Work a card in the
sidebar asks for four minutes at most. Slow work goes on between the agent's calls (`wait_for_media`), and stops with its turn. Files: `media/`, `media.ts`, `MediaSettings.tsx`, `MiloPlugins.tsx`, `autoPlugins.ts`.

*Tested for real:* the voices, music (30 seconds in 18 seconds, 120 in 55, on the processor of the owner's PC), pictures (1024 x 1024 in 30 seconds on an RTX 4060 Laptop, sharp, readable words), videos (3 seconds in 68
seconds, 5 in 126, clean and steady; one second alone looked poor), FFmpeg, and
the real OpenCode with a stand-in AI service. *Untested:* a person listening to the music, a real Cloudflare or NVIDIA key and picture, installing FFmpeg from Milo, Audacity, Blender and DaVinci
Resolve (their pages and settings were only read), other graphics cards (AMD, Intel), real models using any of it.

## 18. Running in the background

Closing the window hides it; agents go on (`background.ts`). The icon by the clock shows who works or waits, opens conversations, looks for updates and quits
Milo, after a question when that stops an agent. Windows notifications come when an agent is done, failed or needs an answer, and only while Milo is not in front
(`agentNews.ts`). The computer stays awake while an agent works. All can be turned off in Settings > General.

## 19. Updates

`updater.ts` looks at this repository's releases: tag `v<version>`, asset `Milo-Setup-<version>-x64.exe`, with GitHub's checksum. A popup in the sidebar, a
notification in the background, or a check by hand (icon by the clock, Settings > General > Updates). It downloads and installs only after clicks, compares the
file again before it starts it, and asks first when agents work or files are unsaved. `v0.11.0-stage-a.28` is published as the first release for owners on a.23+ to test. *Untested:* a real update.

## 20. Phone

Settings > Phone walks through pairing, the relay and a mobile data test. Either device can reconnect. A passed test belongs to the current connection. See [phone setup](../architecture/PHONE.md#using-another-network).

**The message box on the phone** (`Talk` in `Conversation.tsx`, `useWriting` in `Bar.tsx`, `phone.css`): at rest one line that closes the block of the sections. With the cursor in it, or after a tap on its model, it opens with the model and the two rings for the plan and
the context (`plan` in `desk.ts` asks for that when no answer has told it yet), and the sections step aside. It is one line again after a tap elsewhere or when the keyboard is put away; with a draft, a file or an agent that cannot answer it stays open.

On phone Home you can add, move and remove the four widgets. Projects opens known folders in Files and Agents at work opens a conversation. Only the dates, counts, levels and total of GitHub activity cross the connection. The order is local to the phone.

**Widgets on Android's home screen** (with a.46, `phone/src/homeScreen.ts` and `HomeWidget.java`): Milo with New chat, Agents at work, Plan usage, Projects, GitHub. `homeScreen.ts` turns what the
computer says into finished words, and Java only draws them in the theme's colours. They hold no titles, no words of a conversation and no account names, because anybody who sees the phone can read them. A tap is a link
`milo://open/…`, which only ever opens a page. While the app is in front it refreshes them every minute (`homeScreenApp.ts`); otherwise Android starts `WidgetJob.java` about every 30 minutes with a network, or after a tap on the time.
GitHub has a layout of its own (`widget_graph.xml`, `HomeWidget.gitHub`): the days fill the height, at least 19 weeks where the width allows it, over one line with the total, today's number (only while the kept day is today, and only once GitHub has that day) and the days in a row. That line shows the time only while Milo looks or when it is older than 20 hours; a tap on its right end looks again.
It loads `widgets.html` in a page without a window, connects like the app, only reads and ends after 25 seconds at the latest. What it needs to connect is encrypted with a key that stays in the phone (`WidgetStore.java`) and is gone
when the phone is disconnected. When the computer is away, the last state stays with its time. *Limits:* Android decides when the job runs, and a phone that saves battery may wait longer; a live task list or the text of an answer cannot stand there.
The phone's model window (`AgentSheet.tsx`, a.42) goes in the same steps as the computer's: Codex, Claude Code, Cursor, "Free models" or, when there are any, "Other providers"; then the account or the service; the model; how hard it thinks. The last tap applies it. `phone.agents` names the signed-in accounts (name and plan, never an address or the API key), `phone.catalog` and `phone.choose` take a `route` for one of them, and `phone.free` starts OpenCode when no other folder is open on the computer. Limits belong to the active plan. Services that report no number leave a gap in the available data.
An Android app (`phone/`, Capacitor) with the desktop's own components and styles. It works only through Milo on the computer. `phone/desk.ts` lists all that a
phone may do; the rest is refused. Pairing by QR code with a six-digit comparison, then the Noise protocol for encryption, at home and through the relay. UDP finds
the computer again after a change of network. The app can update itself from releases tagged `phone-v0.1.<build>` (`phone-v0.1.55` is the first published one, signed with `MILO_PHONE_KEY` from the main-only `phone-release` GitHub environment). New operations are refused on the phone until they
are listed in `desk.ts` or `phoneManaged.ts`, and desktop components need `onPhone` for what only a computer can do. *Tried for real:* pairing with a.23 on one network. *Untested for
real:* finding the computer again (a.24), the relay in the cloud, the update, and everything of the next paragraph.

**The computer's settings, plugins, skills and videos on the phone** (a.56): the desktop's own pages, in step both ways, with the computer's questions and sign-in pages on the phone, and one switch in Settings > Phone to shut it. How it works and its limits: [PHONE.md](../architecture/PHONE.md#the-computers-settings-on-the-phone). *Untested:* real sign-ins from a phone, and a physical phone.

The app opens with an empty conversation. All others are in a sidebar (menu button, or a swipe to the right) with search, filter and settings. The bar at the
bottom has Home (Milo and the widgets, a.46; running work shows as a green dot in the side menu), Chat (only Chat and Work), Milo (start, pause or continue a project and reopen earlier ones) and Files: the newest files of all known projects, or folder by folder, with
a preview for pictures, text and Markdown, and Download, Open and Share. A file that an agent names in an answer opens too. Settings hold the updates, the
connection, the lock before approvals and plan usage. Files need a computer with a.26 or newer.

The app opens into these screens also before a computer was added (with "Connect your computer") and while it is away. Then the conversations seen last can be read,
a draft is kept, nothing can be sent, and one line says that the computer is not connected; "Why?" opens the reasons. `phone/src/seen.ts` keeps that copy.

## 21. Look and Milo the dinosaur

- Colours come from one seed colour in tones (`src/shared/tones.ts`, `appearance.ts`, `resolveTheme`), with readable contrast enforced by tests. Style files load in
  a fixed order. `material.css` is the present look, `moonlight.css` the one light, `fit.css` comes last and says how things give way when room is short.
- Rules in `material.css` sit inside `:is(#root, body)`, so rules for narrow layouts must be repeated there, and container queries must come after what they change.
- Milo is pixel art made of parts (`mascot/sprite.ts`) with 29 moves and 16 outfits, picked from a shuffled bag (`reactions.ts`), and only for real events.
- **No gradients** (a.36): a unit test in `appearance.test.ts` refuses them, apart from four shapes with hard edges and the change between light and dark. Presets have one, two or three tones
  (`palettes`); the second colour is what is selected (`--secondary-container`), the third is for labels (`--tertiary-container`). `ThemeStudio` is version 5, and
  `studioForLegacy` turns what older versions saved into it; an older phone app may still send version 4. Presets are chosen in two lists (a.45), the number of tones and the theme, with
  Custom beside them. Another number of tones alone changes nothing yet.
- **Calm palettes:** 146 in 9 groups (`src/shared/looks.ts`), found by name in `PaletteList.tsx`. Each is a few colours; `resolveLook` makes all others from them, for dark,
  light and black. A test works out the contrast of every one, also of words on a dot.
- **Moving background** (`MovingBackground.tsx`, `look/dots.ts`, the 69 ways in `src/shared/ways.ts`): dots behind the start page and the chats on the computer, and behind the
  start page on the phone, which has a switch of its own. Around words the dots fade (`places`, `calmFor`). They stand still while you type or scroll, when the window is not
  in front, with a low battery and with reduced motion. WebGL in two passes: one pixel for each dot first, then the page only looks its dots up. Measured on the owner's
  laptop at full size, Intel graphics: 38% of the graphics chip with everything in one pass at 30 pictures a second, 4% now at 8 (5 on battery). What is left is the browser
  putting the window together again with every picture, so fewer pictures are the only thing that saves more.
- **Every change plays (a.72):** `show` in `LookChooser.tsx` lays the look before and the look after over each other in the small window and plays the chosen spread, for every choice and for Undo. `PaletteMenus` has one menu for the kind of colours and one for its palettes; the search goes through all. On the phone `graphTheme.ts` keeps colours for the GitHub widget alone (`look.github` in `HomeWidget.java`).
- **Trying a look (a.68):** Settings > Appearance begins with a small Milo window (`LookChooser.tsx`), three menus and “Use this look”. A palette, a moving background and a change of light and dark
  are shown there under the pointer, or after a tap on the phone; the real theme changes only with the button. An open menu never covers the small window. The phone saves to an older Milo on the computer too
  (`studioForOlder` in `appearance.ts`): that one gets the colours, and the phone keeps the rest.
- **Light and dark:** one round button whose symbol changes between sun and moon (`DayNight.tsx`) stands in a chat's head, on the phone's start pages, in its chats and in its settings. `look/spread.ts` lets the new look spread from it
  as a View Transition, in 7 ways. Playwright's screenshots do not show such a transition: pause its animations and use `capturePage()`.
- `highlightGlide.ts` lets the highlight of any group of choices stretch to the new one (a.45): its front edge arrives first while the back edge stays, then the back edge
  follows (`wayBetween`). It notes where it stands on a click or key, and moves a stand-in under the words; the next click goes on from there. Groups in its list are found by
  name, others by themselves: things around the clicked one of which exactly one is chosen. To another line it moves without stretching. The knob of a switch is drawn from one number, `--flip` (`material.css`), which runs a little past the end.
- **Icon:** `src/shared/logo.ts` is the phone app's logo, taken from `sprite.ts`. `appIcon.ts` draws it in the colours of the theme and gives it to the window, the place by
  the clock and, only in the installed app, to the shortcuts that start this Milo (Start menu, desktop, taskbar). Each colour is its own file in `icon` in Milo's data
  folder, because Windows remembers icons by name. Milo's own green is the icon that comes with the program.
- `composerGlide.ts` lets the message box glide to its new place. `Hints.tsx` replaces system tooltips.
- Themes, fonts (installed, bundled, downloaded, imported), zoom, light, dark, glass and reduced motion can be chosen.

## 22. Settings, home and the rest

- Settings: General, Appearance, AI & Agents, Memory, Account Management, Usage & Limits, Notifications, Workspace, Phone, Data & Privacy, Advanced, About & Legal. A row opens a
  page of its own. Every setting has an entry in `settingsRegistry.ts`, so search finds it.
- **Usage & Limits** (`UsagePage.tsx`, `usage.view`): each signed-in plan with what the service itself reports and when it was read, then free services with what rests and until when, then models of this computer. Claude Code reports only after a turn, so its last numbers are kept over a restart.
- **Notifications** (`telling.ts`, `src/shared/tells.ts`): for seven kinds of news, whether the computer, the phone, both or neither tells of it, with quiet hours and sound. Questions that stop an agent come through quiet hours. A phone hears only when nobody is at the computer (away for 2 minutes, or Milo is not in front).
- Data & Privacy shows how much room Milo takes, by kind, and OpenCode's own history apart (`storage.ts`). It only looks.
- Home is the first screen of a new conversation. Widgets (`HomeWidgets.tsx`, `homeService.ts`): GitHub contributions, recent projects, plan usage, agents at work.
  None until added.
- Performance numbers (`telemetryService.ts`) stay on this computer and hold no text. Milo has no analytics.

## 24. Routines

Version 1 of five (a.50). Work that repeats: docs/architecture/ROUTINES.md says how it works, what it keeps to and where. In short: a wish in the user's words, one or two
rounds of questions with suggestions, one page with the whole plan, a trial, a switch. Runs are projects of Milo mode with fixed steps (`options.routine`), one at a time. The
clock and the rules are in `routines/service.ts`. Results: read in Milo, kept in `Documents\Milo Routines\<name>\results`, copied to a folder if wanted.
*Tried for real* (Codex helped by free models, 2026-12-30): practice questions from notes and morning news from the web, planned, tried, changed by words, and one run that began by itself at its time.
On the phone since a.51: the same page without folders, and notifications while the app is closed. Posts on LinkedIn and X (a.53, built): drafts that the user changes and lets go; ROUTINES.md, "Posts". Never tried with a real account. *Not built yet:* videos. *Untested:* Claude Code and Jev in a routine, starting together with Windows, a computer that was really asleep.

## 25. Videos

Being built on `claude/video-maker` (a.56): a page **Videos** in the sidebar. Idea, shape and length; the script to read and
change; a voice, a drawn page for each scene that Milo measures and has repaired; one picture of each scene to say yes to; then
the film, watched right there. One scene or the whole can be changed in the user's own words, and only what changed is filmed again.
docs/architecture/VIDEOS.md. Since a.57: rules for each kind, skills, a model that looks at every scene, movements and ways between scenes. Since a.59: real 3D, recorded instruments, changing one part in the user's words and taking it back, looks learned from a film, a picture, a website or words, and directing rules. Tests: `tests/unit/video.test.ts`, `tests/desktop/videos.spec.ts`.

**Editing one's own recordings** (a.60, built): on the same page, “Edit my recording”. Films and sound, up to eight files and an hour together. Milo writes the words down, finds pauses and second tries, a model or a clear wish decides what stays, the user sees it as a text, and FFmpeg cuts here. Captions, titles, another shape, speed, music, less noise. Also from the phone. docs/architecture/CUTS.md. Tests: `tests/unit/cuts.test.ts`, `tests/desktop/cuts.spec.ts`. *Not there yet:* other languages than English, following a face, several speakers.

**A folder with the user's own material** (branch `claude/material-folder`): a chat in Work, or Milo mode, is pointed at a folder with films, recordings, photos, music and a logo. Milo media then has `look_at_material` (what is in every file, each sentence with its seconds, numbered small pictures) and `make_film` (one film or sound from parts of them). Both stay on this computer. Since `claude/better-editor` the editing rules lie in the tool itself: slips and pauses out, cuts on the beat, music that opens up with the strongest picture, one colour for all shots, a crop for each shot, moving titles in three styles, and a reference film for the pace. In such a folder the agents get these tools without a setup, and the originals are never written over. docs/architecture/MATERIAL.md. Tests: `tests/unit/material.test.ts`, `editing.test.ts`. *Not there yet:* other languages than English, a page with buttons for it.

**Rich answers** (branch `claude/rich-answers`): any model puts graphs, examples with values to change and quizzes into its answer by itself, where they help. Milo draws them, on the computer, the phone and in shared chats. docs/architecture/RICH_ANSWERS.md. Tests: `tests/unit/rich.test.ts`, `tests/desktop/rich.spec.ts`, `phone.spec.ts`. *Not there yet:* free pages that a model builds, saving a graph as a picture.

## 26. Ask Milo

Somebody says what they want to get done, and Milo names the way (`Guide` in `guide.ts`, plan: the document “getting every kind of work right”, approved for the night of 1 January).

- **Cards** (`GUIDE` in `src/shared/guide.ts`): one for each thing Milo can do, with what it is for, what it is not for, what it needs, where it is, its limits, and whether it was used for real. **Change the card with the feature.** `guide.test.ts` fails when a page, a setting or a tool has no card, or a card names something that is gone.
- **Picking:** Milo's code finds the six cards that fit the words. The model gets those in full and all others by name, and which needed things are missing here. No names of accounts, keys or projects go along.
- **Who answers:** only free models whose services do not learn from it (`reads: 'strict'`), or one on this computer that answered a moment ago. Never Codex or Claude. No model of this computer is loaded for it (`quick`).
- **Nobody waits:** the three best cards are there at once. A model's answer takes their place; after 30 seconds, or when no allowed service is open, they stay.
- **Checked:** an unknown id, or a number that stands neither in the wish nor on a card, sends the answer back once.
- **The button** (`askStart.ts`) opens the page, a new conversation or the project box with the words filled in. It starts nothing.
- It is on Home (computer and phone), as “Milo” in the list behind `@`, and opens anywhere with the event `milo:ask`.
- `tests/fixtures/askMilo.ts` holds 36 fixed questions, ten about things Milo cannot do. The search for cards is tested on them in each run; a real model is asked before a release that changes the cards.

## 28. The walkthrough

`src/renderer/src/tour/`. A film of 28.6 seconds, a question (basics, everything, or nothing), a map, and popups on the real window: 19 parts with 114 stops on the computer, 12 with 36 on the phone. The pictures are drawn live in the colours of the theme (`art.ts`, `films.ts`); there are no video files. All words, and what each stop lights, are in `stops.ts`.

- **It starts by itself once** (`start.tsx`): on the computer when there is no chat and no project; on the phone after the first connection. Never over an open window or while somebody writes. Who uses Milo already gets one line on the start page instead. `localStorage['milo.tour']` keeps `seen`, the finished parts and where the user stopped. In tests nothing starts by itself (`app.info` says `calm`), unless `MILO_TEST_TOUR` is set.
- **Back to it:** “Ask Milo” (also “Show me” beside each way, which opens the part that explains that card) and Settings, General. In code: `showAround()` or `showAround('videos')`.
- **A new feature** needs its guide card in one part (`covers`), or `tour.test.ts` fails. **A changed page** can lose the button of a stop: `tour.spec.ts` walks all of them.
- `<Tour />` has to stay inside `MiloProvider`: one popup holds a real answer with sliders.

## 27. Sharing a chat

One chat, read by somebody else in their own Milo, through a box in the sharer's own Cloudflare account (a.62; docs/architecture/SHARING.md). “Share” is in the chat's menu and in Chat actions; joining, the user's name and the address are in Settings > Sharing. Chats of others stand under “Shared with you” in the sidebar and are in no search, memory or diary, and no agent reads them. The phone reads them and answers (`phone/src/Shared.tsx`); inviting is on the computer. Tests: `relay/test/share.test.ts`, `tests/unit/share.test.ts`, `tests/desktop/sharing.spec.ts`, `sharing-folder.spec.ts`. Since a.62 “Go on from here” starts a chat of one's own, which the others can read under the original (`ShareService.branch`, `SharedAnswerNote`); the original keeps one writer. Attached files go along when the user switches it on (`bringFiles`, `WithFiles`). The copy lies in Cloudflare or only on the sharer's computer (`ownBox.ts`, for the same network). Whole folders and projects are shared the same way (a.63; `sort` in `shareService.ts`). *Not there yet:* files that agents made, large files leaving by themselves, GitHub as a third way.

## 23. Jev

An optional service (TypeSafe, directly or through Vercel) that scores choices. It never writes or runs anything. In Milo mode it picks models from the list that
Milo gives it. It gets no account names and no secrets. Without it Milo's own rules decide (`ruleScore`). The user chooses between the two for each
project, in the setup, in a running project and on the phone. Settings (`jev.picker`) holds what new projects start with. Without a key it is always Milo; with one it is Jev until the user
chooses Milo, and the key stays saved. Its key lies in DPAPI storage. Settings has a playground
and a journal. Files: `jevService.ts`, `src/shared/jev.ts`, `JevSettings.tsx`. The old simulator (`autoLab.ts`, `AutoModeLab.tsx`) and preview (`autoMode.ts`) still
exist and never start an agent.

## 29. Copy and restore

Settings, Data & Privacy, “Copy and restore” (`src/main/backup.ts`, `BackupSettings.tsx`, `src/shared/backup.ts`), on the computer only. One file `*.milo-backup` with the
databases `milo.sqlite3` and `facts.sqlite3` (written by SQLite's `VACUUM INTO` while Milo works on) and the folders `attachments`, `material`, `skills`, `fonts`, `icon`. Not in it: everything in
`credentials`, downloaded models, work copies, indexes that Milo can build again, and the folders of projects. An open incognito chat has to be closed first.

- The file: a name, one line about it, the packed parts, a proof at the end (SHA-256, or the tag of AES-256-GCM when there is a password; scrypt makes the key). The line is covered by the proof.
- Bringing it back unpacks it into `restore-ready` beside Milo's data, checks the proof, the names, the sizes, the database and its version, and only then asks. The change itself happens at the
  next start before the database is opened (`finishRestore`), by renaming only. Ended in the middle, the next start goes on. What was here goes to `before-restore` and can be exchanged back; the next
  restore replaces it.
- It refuses while agents work, files are unsaved or terminals are open.
