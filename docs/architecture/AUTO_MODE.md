# Auto Mode

The owner's decisions (2026-12-24): there are two ways to start. In **Quick**, the user gives a project statement, and the first time they are needed should be the finished prototype. In **Discuss first** (`options.discuss`), Jev picks the primary agent, the user talks the project through with it, and nothing is built before they approve the plan. The result should be a polished product, also with free models only. The lead ("primary agent" on the screen) is chosen as dynamically as the workers. Every signed-in account is in the list Jev chooses from.

## How a run goes

`src/main/autoService.ts` is a saved state machine, one run per conversation and one active run in Milo:

0. **Discuss** (Discuss first only). The lead answers with a message and up to six questions with ready answers. The run then rests with `awaiting: 'reply'` until the user answers or asks for the plan (`auto.next`). An answer that is not JSON is shown as it is, because free models forget the format.
1. **Plan.** Jev picks the lead (read-only Chat mode). It reads the folder and answers with steps, a check for each, and the first prompt, as JSON. It also fixes the design in exact values, the features and what must be true at the end (`acceptance`); workers get the design word for word, the tester the acceptance list. In Discuss first the run rests with `awaiting: 'approval'`; whatever the user says there changes the plan, and `auto.next` is their yes.
2. **Work.** Jev picks a model and thinking level for the step. The worker runs in Work mode in a conversation of its own.
3. **Check.** Milo runs the step's checks (`autoChecks.ts`): one simple command, or a file that must exist. An agent's word is never enough.
4. **Review.** The lead sees the report and the real output, and accepts, writes a fix prompt, or plans differently. Milo refuses an accept while a check fails. After its fixes are used up a new lead takes over; after one new plan the user is asked.
5. **Polish.** The lead looks at the whole product as its designer and may ask for one more step, once. All earlier checks run again after it.
6. **Test.** All checks run again. Agents have no browser, so Milo opens a web page once, unseen and closed off (`pageLook.ts`), and tells them its text and errors, with pictures at 1280 and 390 pixels wide in `.milo` (a folder that ignores itself in Git). It also clicks up to five of the page's own tabs and menu entries and takes pictures there, and it measures faults: ignored styles (`pageCss.ts`), script errors, missing files, overlaps and sideways scrolling. Then it uses the page with fresh storage (`pageTry.ts`, at most 80 seconds): it clicks buttons, saves forms with sample values and opens the page again. Each fault counts as a failed check of the step, a reason for a polish step and a problem in the final test, whatever the agents say. When no fixes are left, a page fault alone does not stop the project. A fault that Milo measured more than three times is told to the user at the end instead of asked for again, as Milo can be wrong too. The window is off-screen, not hidden: a hidden one draws no frames, so fades and frame-by-frame drawing would stand still. The lead gets the same look at every step's review and in the polish round. A tester, a model that built none of it while there is one, uses the prototype and answers for each point of the acceptance list; a shorter answer is asked for again once. Blockers go back to planning, up to two rounds.
7. **Finish.** The result, how to run it, the evidence, known problems and assumptions are written into the conversation. Feedback starts at step 1 again, without a new approval.

## The user's files, Git and the browser

- **Talking beside the work.** Once the plan is agreed, `say` does not go to the lead's own conversation: `answer` asks the primary agent in a second, read-only one (`run.talk`), with `projectFacts` (`src/shared/autoFacts.ts`), which is Milo's own record of where everything stands. It answers with `message`, and only with `change` does anything about the work change: during the work the lead hears it with its next turn, and a finished project starts again. When no agent can answer, Milo shows its record instead. The talk is not part of `view.live`, but `view.answering`.
- **The way.** `run.way` holds the stretches a project really went through (`AutoPart`), written by `mark` with every save. Work that follows a failed final test is `repair`, from its plan to its last step; `polish` is the look at the whole and what it adds. The screens read this instead of the phase.
- **Documents are compared with the product.** The plan says for each PDF, Office or table file whether everything in it belongs in the product (`sources`: all, some, guide). Before the final test `autoSources.ts` measures page by page how many of its rows are in the product's own files: a row counts when most of its words stand together there, because names, rooms and numbers alone repeat across pages. Where the product keeps data in another form, Milo says that he cannot tell, and only the tester's counts decide. The tester gets the result, counts itself, and is asked again when it leaves a document out. Missing pages go back for repair. An opinion without counts is not a check: then the project ends as “Built, but not fully checked”. Documents of older projects get their text when the work goes on.
- **The summary at the end.** `run.recap` (`src/shared/autoRecap.ts`) holds a title, what is done, each document's state, what is open and ideas for what could come next; `full` is the long report. The message in the conversation is the short form. `complete` is false when something is missing, broken or could not be compared.
- **Fair scores.** A program that ends by itself before it did anything gets one more try that does not count. A step in a copy that lacked what others finished counts only when it passes. A model without a small test starts from a middle value. A Codex or Claude model that did badly in its small test gets it once more on another day.
- **Steps that join parts.** `joinsParts` finds a step that needs two others which were built apart. It goes to a plan model where one is allowed, and so does a step that free models began twice without getting through. A step's copy shows only what was finished when it was made (`step.holds`): the lead is told what came later, so that it does not order it again.
- **Tokens.** Codex reports the sum of a whole conversation, so `turn` counts only the rise since the last turn (`auto.tokens/<chat>`).
- **Files.** `AttachmentService.copyInto` copies attachments to `references/` in the project and never replaces a file. Every agent reads them there by itself, whichever service it belongs to. Beside a document stands its text (`<file>.md`), and beside it a folder with its pictures. While the user and the primary agent still talk, that agent reads these files and reports what it found under `findings`; `keepFindings` saves it as `references/findings.md` for the builders.
- **Git** (`autoGit.ts`). Before the first change, Milo starts a history in a folder that has none, or a branch `milo/auto-…` in one that has. It stays out of a folder with uncommitted changes, of a part of a larger repository, and of a computer where Git has no name and email. After each accepted step it commits the files that the agents changed, with hooks off, never `.env` or key files. If someone changes the branch meanwhile, it stops saving.
- **GitHub** (`githubService.ts`, `finished`). Only when the user chose it at the start (`options.github`): once the project is finished, Milo pushes the saved steps to the repository the project has, or to a new one. It comes after the result, so nothing waits for the internet. In a new repository the user's own branch goes first, because GitHub takes the first one as the main branch. Files that look private stop it, and the conversation says why. Agents still never push.
- **Browser** (`autoPreview.ts`). Milo's browser opens web addresses only, so a small server on 127.0.0.1 shows the folder of the page: it only reads, checks the host name, and serves nothing hidden or outside. The tab has a session of its own (`persist:milo-project`), apart from the browser's, which can hold the user's sign-ins. The screen opens it the first time a page appears during a run.

## Little usage, good results

The owner's rule (2026-12-25): the best result for the least usage. Costly models are used rarely, but from the start where a little extra clearly improves the product (`matters` on a step).

- **Small test** (`autoScores.ts`). Every free model does one tiny task per project, Codex and Claude models once ever. Milo measures the result; real work changes the score afterwards. Points are kept for each kind of work (`WORK` in `src/shared/workModels.ts`; the lead names the kind of each step). Free models with 60 points or more also do a second, harder test, four at most in a run, and not those of services that allow few requests. Jev sees the points and the cost of each candidate. A new result of a free model counts half beside its earlier ones, and silence on one day only lowers the score.
- **Cut-off answers** (`autoOpenCode.ts`). When a service ends the same answer half way twice in a row, Milo stops the turn, asks for one file per answer in the same conversation, and changes the model if that does not help.
- **No waiting for the test.** Work starts when two free models have 60 points, or after five minutes; the rest are tested beside it. A tool that failed in the test is named in the log, so a zero can be explained.
- **Enough is enough** (`AUTO_LIMITS.enoughMin`). When every file of a step was written after 10 to 20 minutes (free models) or 20 to 40 (plans), Milo ends the turn and runs the checks, because some models go on polishing for ever.
- **The user's words.** A plan that leaves out a file the user named is sent back once. Parts that share nothing start at once, without a base step.
- **Cost** (`costOf` in `autoRouter.ts`): 0 free to 4 last resort. At most two turns per project go to cost 4 or to extra-high thinking.
- **Budget** (`autoBudget.ts`). A share of the weekly limit per service, 15% unless the user changes it. Reaching it rests the run with `awaiting: 'budget'`: allow more, or go on with free models.
- **Short contexts.** Workers get a map of the project (`autoMap.ts`) and their own files. A failed check goes back to the same worker without a turn of the lead. After one failed fix another model takes over.
- The lead does not build, a builder never judges, and a step that changed nothing is not done.

## Skills

The owner's wish (2026-12-26): Milo looks for skills by itself, the user approves them with the plan, and every agent gets them. A skill is a folder with a `SKILL.md`, a guide for one kind of work.

- **Where from** (`skillService.ts`). The project's `.claude/skills` and `.agents/skills`, folders the user adds in Settings > AI & Agents > Skills, the usual skill folders in their home folder, and skills approved in an earlier plan. Milo also searches skills.sh and Skills Directory and reads the files from GitHub: in Discuss first with the switch "Look online for skills that fit", in Quick unless that is switched off in Settings. The primary agent gives up to four kinds of work as search words, which costs no extra turn in the talk, or once instead of a plan. Only those general words leave the computer.
- **What is offered** (`autoSkills.ts`). For each kind of work the best three, eight in all: a known maker first, then the number of installs or stars, roughly, then what was changed last. Each one goes through the checks before the primary agent sees its name, description, headings and what the reader says that it teaches. One that does not pass gives its place to the next, up to three times for each kind of work. All of it takes five minutes at most. The primary agent names at most two for a step.
- **The checks.** (1) Who made it: a project younger than 90 days or the name of somebody else's well-known skill is a no; the list of makers is in `skillCheck.ts`. (2) What the sites say: a grade below B or one scanner of skills.sh that sees a high risk is a no. (3) Every file by fixed rules, such as orders to ignore others, hidden characters, programs, scrambled text, or commands that load and run something. (4) A model reads all texts, in an empty folder, without tools and without a word about the project. (5) The files are compared by hash whenever they are used. "Not sure" is a no, and popularity never makes up for a no: copies with a password stealer led the lists in December 2026.
- **The reader** (`skillReader.ts`). The cheapest model of the project that found the tricks in eight made-up guides, five of them bad in ways that the fixed rules do not see. The result is kept for each model. In a project with free models only, a free model reads. If none passes, only skills of known makers are used. Its notes are kept by the hash of the files.
- **The yes.** The plan shows for each skill why, for which steps, from where and what was checked, and which others were left out and why. The user reads the exact text and switches it on or off. Approving keeps exactly those files for later projects; they never change by themselves. After the yes nothing new is searched. Quick has no yes (owner's decision of 2026-12-28): the project lists the skills it uses, always without scripts.
- **How an agent gets it.** Milo copies the files to `.milo/skills/<name>` where the step is built. A short guide goes into the prompt, a long one is named there to be read once. This is the same for Codex, Claude Code and OpenCode, and works in a copy of the project. A repair in the same conversation does not get it again.
- **For every model** (`skillForm.ts`). The copied files never change. The prompt adds a note on words that belong to another agent and on scripts that were left out. For a free or local model a long guide is cut to whole parts that the reader model chose by number, or rules where it did not; not a word is added. The form is made when the agent of the step is known, so whoever takes over gets its own.
- **What a skill may not do.** The prompt says that a skill is advice below the project's rules. A package that only a skill names is refused (`onlyAsked`), scripts are left out unless the user allows them for that skill, Milo runs nothing of it, and the approval rules are the same with and without skills.
- **Whether it helped.** The primary agent compares the result of a step with the skill's main points and says so. Skills that helped are named first the next time.
- **The user's own skills** go through the fixed rules too. One with a doubt is off until the user switches it on, and off again when its files change.
- `skills.sh/api/search` is what the site's own open command-line tool uses. It has no published promise to stay as it is, so a search that fails only leaves a line in the log. `skillsdirectory.com/api/registry` is documented for tools and needs no key, but does not name the grade, so Milo reads the title of the skill's own page, for at most four skills per search. If either place fails, the other one is enough.
- **In Work mode** (`chatSkills.ts`). The message box has a button for the skills of the conversation. While the user writes, Milo compares the message with the skills they have, on this computer, and names one that clearly fits. The window also looks online, with general words from a fixed list (what the project is made with, and the kind of work), never with the user's own words unless they type them there. A skill from the internet can only be used from the page that shows its exact text. At most three are on in a conversation. Each agent gets them once, in front of the user's next message, and again after its session was summarised or lost. A skill that is taken out is taken back with one line.
- **In Chat** one skill of the user's own can be added as reading, the guide alone. Nothing is searched there.

## Plugins and web search

The owner's decision (2026-12-28): plugins approved with the plan run without asking each time; what changes something outside the project still asks. `autoPlugins.ts` holds what belongs to a project, `pluginGate.ts` stands between agent and plugin, `src/shared/miloPlugins.ts` has the rules.

- **Four groups** (`pluginGroup`). *look*: reads what is public (Context7, DeepWiki, Microsoft Learn, Exa, Tavily, arXiv and so on). *inside*: works on the project (Playwright, Chrome DevTools). *outside*: everything with an account, and everything Milo does not know. *work*: runs code without protection, never in Milo mode. An entry of the catalog counts only while its program or address is still the reviewed one. In *outside*, a tool reads only when the user confirmed that, or a known publisher marks it so.
- **The plan.** The primary agent sees what is there, also reviewed look-up plugins without an account that are not added yet. It names at most three for a step and six for a plan, why, and which tools. The user sees publisher, program or address and every tool, switches and ticks, and can add a missing one (on the computer only). The agents' own web search is approved in the same list (`web`).
- **The yes** holds for that project, that version and those tools. `PlanPlugin.print` is a hash of program or address, arguments and version; each tool has one of its name, description and inputs. After the yes nothing the user has not seen comes in. Quick has no plan to approve: it uses only what the user allowed on the Plugins page (`quick`, `plugins.quickWeb`), as long as it is still the same.
- **The gate.** All three programs get an address on 127.0.0.1 with a secret part, for one turn of one step, instead of the plugin itself. It lists only approved tools that are unchanged right now, and looks again at each use. Refused: other tools, changed ones, addresses in the user's own network (for *inside* only localhost is allowed), and in a private project look-ups that look like code or are longer than a few words. Secrets of a plugin stay with Milo.
- **Answers** come wrapped as information. One with hidden characters, or phrases that give orders to an agent (`ordersIn`), is held back completely. A tool whose description does that is never handed out. This is a filter for known tricks, not proof: the limits on what an agent may do are the real protection.
- **Changed.** Before each turn Milo asks the step's plugins what they are. A changed one asks the user again (`awaiting: 'plugin'`) and only that step waits. One that does not answer is left out for that turn.
- **Clicks.** A tool that changes something outside answers at once "not done yet". The agent finishes what it can and ends its turn, the step waits, the others go on. After "Allow once" Milo makes the call itself, exactly as shown, and the same agent goes on with the result. A no goes back as a no. Closed in the middle, Milo says that it does not know whether it worked, and never repeats it.
- **Web search.** Claude Code and OpenCode ask Milo before each search or page, which applies the same rules. Codex searches by itself, so Milo switches its search on for a step with the approval and off for others. Milo cannot check its words; in a private project it therefore gets only the stored search (`cached`), which asks OpenAI, where the conversation is anyway, and no other site. A public page that forwards to another address is followed by the agent's program, not checked again by Milo.

## Pictures, voice, music and video

`MediaService` (`src/main/media/service.ts`) is a plugin of Milo's own, group *inside*: approved with the plan, no question at each use, because it writes only new media files inside the project (`file()` checks the real path, links, and forbidden folders). It is offered to the primary agent together with what the user has not set up yet, so that a plan is complete without it. In the plan such a tool is blocked with its reason. When the primary agent names one, it is `wanted`: the plan asks for the download with its size, or leads to the settings for a key.

- **Private.** The gate passes `{ root, secret }` of the project. With `secret` only Cloudflare is asked, and the agent is told why no other service goes on.
- **The daily allowance.** `media.used` counts Cloudflare's units for the day (UTC). Units are booked before a request and given back when it fails, so several agents cannot pass the end together. A picture costs 104.2 units, each picture that is shown to the model a little more.
- **What agents hear.** Every failure says what to do now: draw it as SVG or CSS, or go on without a voice. A tool answer is never a fault of the step.
- **Speech.** Kokoro through sherpa-onnx leaves out words that are not in its list, without a word about it. `words.ts` writes numbers as words, derives forms (opened, baker's), spells letters, guesses the rest and names the guessed words to the agent. The extra words go into a list that is read when the model opens, so a text with new words opens it again.
- **Asking for a download** (a.35). `plugin.get` with yes calls `MediaService.fetch` and puts the tool on together with `wait_for_media`; no only clears the wish. `approve()` clears every wish left open, so nobody is nagged. `waits()` is true while a model that the step's own tools need is loading; the end of a download, good or bad, comes back through `refresh`, which wakes the project. After a failed download the tool is off and wanted again. A yes in a project whose media steps are done is said to the team as an order.
- **In Work** nobody approves a plan, so a call itself asks (`asks` in the place that the gate passes): a card in the sidebar, one for all agents that need the same model, closed after four minutes.
- **Slow work.** `make_video`, `make_music` and a picture made here are jobs. A call answers after a while with "still being made", and `wait_for_media` goes on waiting. A job belongs to the connection that began it and ends with it, except on the Plugins page. The same file is never made twice at a time.
- **Programs.** Music runs in a utility process like speech. Pictures and videos run in `sd-cli.exe`, started for each one with a small environment, below normal priority, and with a time limit. The parts of a model go from the disk to the graphics card (`--params-backend disk`): on a computer with little free memory a picture took 30 seconds instead of 60.
- **No telemetry.** The Windows build of onnxruntime-node 1.31 sends usage data to Microsoft and then hung at its end. `musicProcess.ts` sets `ORT_DISABLE_TELEMETRY` before it is loaded.
- **FFmpeg** gets only whitelisted protocols and formats and no option from an agent. A result is written beside the target and moved there when it is complete.

## Several agents at once

The plan has a **contract**: data shapes with an example, functions, shared names and which file loads which. Every agent gets it, so parts are built side by side and test themselves with a small sample. When the steps of a first plan would mostly wait for each other (`planRounds`), Milo asks the lead once to look at every wait again; not with free models, which need many minutes for a plan. A page may name files that another step still has to write: that is no fault until everything is built.

Each step names its files and the steps it needs (`after`). Up to three steps that share no file run together, each in a Git worktree outside the project (`autoPlaces.ts`). An accepted step is put on top of the others' work, checked again if the project moved, and joined one at a time. Where lines clash, its agent brings both together. Without Git, steps run one after another.

The user can guide, pause or take over one step, or change its model, while the others go on (`auto.guide`, `auto.step`, `auto.model`).

## Sign-ins

A step may name an account it needs (`login`). Milo opens the page in the user's own browser session, which agents cannot see, and only that step waits. Values the user enters go to `.env`, which Milo first adds to `.gitignore`; no agent, log or message gets them.

## In ordinary conversations

`teamService.ts` runs up to four agents beside the main one, called with "@" in the message box (`Mentions.tsx`). The list has Codex, Claude Code, OpenCode's free models and, in Chat mode, Cursor. Choosing one asks for its account, model and thinking level; what follows the name is its task, and words before the first name are for all of them. A second agent of a kind is "@Codex-2". An agent with the same account, model and level goes on with what it knows; any other choice starts a new one. OpenCode is asked only once it is called, because it tries its free models first. Those called together stand side by side (`TeamDesk.tsx`; places, shapes and sizes are worked out in `desk.ts` and kept per conversation in the window's local storage; a shape that does not fit the width gives way to one that does), each with its live output, its changes and a line to answer it; the conversation is one click away and keeps every answer. Each has its own hidden conversation. In Chat mode they only read. In Work mode each has a full copy of the project as it is, uncommitted work included (`teamCopy.ts`), with a small Git history of its own; the user's history is never touched. **Add to project** merges the changes as uncommitted ones, all or none. Files that an agent removed are only named. The main agent hears the others' answers with its next turn. `AgentCard.tsx` is shared with Auto Mode.

## Memory

Milo keeps three things on this computer. The user sees, changes and deletes all of them under Settings > Memory.

- **About the user** (`userMemory.ts`): what they wrote about themselves, and single lines. An agent or the primary agent of a project may suggest a line (`user` in the `milo-memory` block, `aboutUser` in the lead's answers). Nothing gets in without the user's yes. It goes to agents in conversations and to the primary agent, in every project and without one. Agents on one step, helpers of the model tests and the tests themselves never get it.
- **Rules of a project**: the user's notes. Every agent there has to follow them. An agent can only suggest one.
- **What agents learned in a project** (`projectMemory.ts`): key facts, where the work stands, what worked, what did not and why. It is information, never permission, and says so to the agent.

**What is written.** In conversations an agent may end its answer with a `milo-memory` block, which Milo takes out of the answer. In Milo mode, Milo writes the lines from its own records after every finished step and when a run ends: what the user asked for, what the product does, how to run it, the checks, what is open. A failure is kept only with an error that says something or with the lead's reason. Lines about steps, or about who does what, are dropped: in the first real project (2026-12-26) 6 of 12 saved lines were of that kind or out of date a few hours later. After the update, Milo writes the lines of earlier runs anew.

**How much is kept.** Up to 80 facts, 30 states, 100 successes and 100 failures for each project. Nearly equal lines are joined. When there are too many, the ones that were never of use go first, and never one that the user pinned or changed.

**What an agent gets** (`memoryMatch.ts`, words in common, no agent turn): pinned lines and the facts about the product, then what fits the message, then a few of the newest. At most 4,000 characters, 1,600 for a step, and about 1,600 when nothing fits. A later message brings up to three more lines when they clearly fit. Agents that can open files also get the path of a file with everything, to search it when needed.

**Other projects.** Up to three lines of another project come along when the user names that project, or when a line shares at least three uncommon words with the message. The user can keep a project apart: then nothing goes out and nothing comes in.

**The main notebook** (`mainMemory.ts`) stands above all projects. A line gets there when an agent reports it under `everywhere`, when two projects noted nearly the same, or when the user writes it. A line that speaks of the user becomes a suggestion about them instead. It keeps 60 lines in use. A new conversation gets pinned and fitting lines, up to 1,400 characters, or 600 when nothing fits. A conversation without a project, or a message about "projects", also brings one line for each project: what it is and where it stands. A project that keeps to itself sends nothing up and hears only what the user wrote. Agents on one step get nothing of it.

**Tidying.** After every answer, lines that an agent called outdated, facts with a new value, and the least useful lines above the limits leave the memory. So do lines about states, successes and failures that nobody needed for 90 days, but never facts, decisions, the newest ten, or what the user pinned or changed. All of them go into the table `memory_past`. The user can search them, bring them back or delete them, and an agent finds the project's in the file with everything. Only what the user forgets is deleted.

## Notebook

`notebook.ts` keeps one short note for each turn of the user's own conversations, and an index of all their text (SQLite FTS5) in Milo's database. Both come from what Milo recorded, so they cost no agent turn, and conversations from before it are filled in after the start, one at a time. The index can be made again; only the user's own words, pins and "keep out" cannot. The tables are made when missing, so older versions still open the database. Steps of Milo mode, helpers and side conversations have no notes of their own.

- **A switch** with the strategy `notebook` sends about 3,500 tokens: the objective, the user's rules and what they told in passing, decisions, the Git state, the notes that fit and the last exchange. A conversation that is shorter than that goes along whole. It is suggested where Smart context was, for conversations over 16,000 tokens.
- **With the message** Milo adds passages that share rare words with it: up to 5,000 characters when an agent starts, 1,800 later. From its own conversation an agent gets them only after a switch with the notebook whose record the user did not turn off. From other conversations of the same project it gets them always, unless the project's memory is off or the user kept that conversation out. Never from another project, and never for an agent on one step of Milo mode.
- **A file** with all notes of the project's other conversations goes to agents that can open files.

Compared on made-up conversations of 12, 60 and 240 turns (2026-12-26, two sets of 12 planted facts, the second written after the code and used to widen it once; no real agents). In the longest, 353,000 characters:

| | Tokens sent | Facts that arrive when the next message asks about them | When it only touches them |
|---|---|---|---|
| Smart context | about 14,000 | 7 of 12, 5 of 12 | 7 of 12, 5 of 12 |
| Notebook | about 3,800 | 11 of 12, 12 of 12 | 8 of 12, 6 of 12 |

What still gets lost: something only an agent mentioned, when the message uses other words for it. The search compares words, not meanings. The agent can then only find it in the record.

### The record of a conversation

`src/main/chatRecord.ts` keeps lines of four kinds for each conversation (table `notebook_points`): corrected, decided, turned down or failed, and still open. Most come from Milo's own records: the user's corrections and refusals by their wording, answered questions, plan steps that are not done, commands that failed and did not pass later, and an answer that ended early. Agents add to it with `decided`, `rejected`, `failed`, `open`, `done` and `outdated` in the hidden block. An agent can close only lines that agents or the current state made, never the user's own words. Every handoff carries the record, and only lines whose message goes along in a custom one. After two hours away, or after Milo was closed, the conversation shows its open lines once. A new conversation that is asked to go on gets the open lines of the project's others.

### Recipes

`src/main/recipes.ts` writes down how something was made, when the user asks for it: from Milo's own records at once, and in the words of the agent that made it with the user's next message, so it costs no extra turn. An agent gets one recipe at most with a message, once, when most words of its title or several of its goal are in what the user asks. Recipes of a project that keeps to itself stay there. What the user changed is never overwritten.

## Who decides what

- **Jev** (`autoRouter.ts`) chooses among options that Milo lists and says whether a question truly needs the user. It gets no account names, only "Account 1". Without a key, an answer or a clear preference, `ruleScore` chooses from the same shortlist: points from the small test and real steps, results in this project, cost, how far the plan is used, turns this project already used of the service, and whether the model knows the work. The user chooses between Jev and Milo for each project (`options.picker`, kept for its folder; `jev.picker` in Settings is what new projects start with): with a key Jev is the usual one, without a key it is always Milo. The router asks before each choice, so a switch counts from the next one. Jev is optional: nothing else depends on him, and nothing in Milo mode asks for a key.
- **The lead** writes prompts and judges. It cannot edit.
- **Milo** owns permissions, checks, limits and stopping.

## Handing work over

Agents never have to work out where things stand. Milo writes a short handoff from facts it already has (`handoff` in `autoPrompts.ts`): the goal, finished steps and their files, earlier attempts at this step, the real output of failed checks and what was refused. An agent that already worked on the step continues in its own conversation, if its context is at most 70% full, and hears only what is new.

A smaller package was compared on the same made-up conversations with 12 planted facts (2026-12-25). In a long one (350,000 characters), 4,000 tokens lost a correction by the user that 16,000 kept. No size kept five of the six facts that agents had mentioned in the middle of long answers. So Smart context stays at 16,000 tokens, the whole conversation stays readable in its record file, and such facts belong in the project's memory.

## OpenCode

`autoOpenCode.ts` runs a second OpenCode program for the project folder, so the session the user has open is not touched; it ends when no run is active. It does steps and tests. It leads only with "Only free models", when the user lets a free model lead while the plans are used up (`freeLead`), or when neither Codex nor Claude Code is signed in: its Chat mode has no tools, so an OpenCode lead runs in Work mode with `readOnly`, which refuses every edit and command. Only models that cost nothing (see below), can use tools and belong to a provider the user set up are offered, 24 at most, and up to three programs run at once, one per folder. Listed models are often silent, so all are asked first, at once, to list the folder: only those that do it within 20 seconds count, for the next 30 minutes. The project's choices say whether free models work at all, and whether services that may learn from it may too; a new project starts without those. A model that fails often is left out for the rest of the run; the others stay. A request that needs the user is rejected with a reason, after which OpenCode goes on with its turn.

### Limits and rests

`limitOf` in `src/main/freeRests.ts` reads a refusal: a used-up limit, too many requests at once, or an empty balance, with the time when it starts again if the service names one. A limit rests the whole service (`free.rests`, kept over a restart), because the services count requests for all their models together. A daily limit ends the turn at once, where OpenCode itself would go on trying; a limit per minute gets three tries. The attempt is marked `limit`, is not counted as a failure, and changes no points. The next model gets the files, the notes and the reason (`handoff`). "Try now" and "Continue" end every rest at once.

`allowed()` in `autoService.ts` is the gate for the user's two choices. It runs directly before every turn, so no list, kept choice or takeover can go around it.

### Silent, thinking or going in circles

A turn ends when nothing arrives for a while: two minutes before the first word, six later, three for the lead. Thinking and a tool call on its way count as signs of life (`lastWordAt`, from OpenCode's `.delta` events), but for at most ten minutes without a word or an action, and a repeated request does not count. The first real run with free models only (2026-12-28) showed why: four of five leads were cut off while they thought. A model that does the same thing four times is stopped and told once to go on without it (`NO_CIRCLES`); only then another one takes over.

A primary agent that only reads does not see the tools for editing and commands at all (`rulesFor` in `agentService.ts`). In an empty folder, and after it was told to stop repeating itself, it gets no tools (`answersOnly`): in the real runs a free model thought its whole plan through and then called one more useless tool instead of writing it, up to 17 times.

### What counts as free

`src/shared/freeSources.ts` lists the sources with their limits; Settings > AI & Agents > Free models shows them.

- **By price:** both prices are 0 in OpenCode's list. That is trusted only for services where it means free (NVIDIA, Z.ai, OpenCode's own service once connected), or when the model's own name ends in "free" (OpenRouter, Kilo). Elsewhere 0 can also mean that a subscription includes the model, or that a router passes on to paid ones.
- **By plan:** Google AI Studio, Groq and Cloudflare have list prices, and the same key costs money on a paid account. They count only after the user switched on that their key is on the free plan (`free.plans`).
- **On this computer:** Ollama and LM Studio at a loopback address, which OpenCode finds by itself. Ollama's `-cloud` models and other local servers do not count, because they may pass requests on to a paid service.

A check costs a request, so only the first few models are tried where a free plan counts them (`most`). Local models are tried and used one at a time, two at most, and get two minutes for their first answer because they have to be loaded. OpenCode reports a local model's maximum context, not the one it was loaded with (4,096 tokens in Ollama on most cards). `localModels.ts` asks the program itself; under 16,000 tokens the model is left out, and the settings screen offers to set it up.

`localSetup.ts` does that: it makes a copy of the model in Ollama with a larger `num_ctx`, named after it (`qwen3.5:9b-32k`). The copy shares the files, so it takes no extra space, and it stands for its original in Milo mode. The same file downloads the models in `LOCAL_PICKS` through Ollama, only after a click on a button that names the size, and only when 10 GB stay free. Which ones are offered depends on the graphics card's memory (from `nvidia-smi`, or else the Windows registry). OpenCode finds a new local model by itself after about 30 seconds.

In Chat and Work mode, `agent.models` marks each model with `free` (`here`, `free` or `plan`) and has a filter for them. When a local model turns out to read under 16,000 tokens, the session says so (`checkRoom`).

## Permissions without the user

`CliRuntimeService` asks `unattended(chatId)`, which is set only while Auto Mode's own turn runs. The approval level is then "serious"; whatever would show a card is refused, and the agent is told why. Agents' questions are not answered. The sandboxes, the path checks and the read-only Chat mode are the same as always, with one difference: a Codex lead may run commands that only read the project, because Codex has no other way to look at it and asks before each one. With the user's switch, `npm install <names>` from the registry is allowed.

## Limits

- The limits of all accounts of one service count together. When one is used up, work goes to the other service or waits for the reset and then continues by itself. Only the user can choose another account (`auto.account`).
- API-key routes are never candidates. A Claude Code turn is stopped when it reports a reached limit or paid extra usage.
- 80 agent turns between two messages of the user, 45 minutes for one turn, 5 minutes for one check.
- Closing Milo pauses a working run. A waiting run goes on waiting after a restart.
- `run.clock`, and the clocks of its steps and of each part of the way, count only while the status is `working`. Projects from before a.19 have none and show when they started.
