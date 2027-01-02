# Where things are in the code

Every source file in one line. Largest first where it matters: `src/main/index.ts` (start, window, all operations),
`autoService.ts` (Milo mode), `cliRuntimeService.ts` (Codex, Claude Code, Cursor), `agentService.ts` (OpenCode),
`handoffService.ts`, and `styles/material.css`.

## How a click becomes work

`src/renderer/src/state.tsx` (`request`) → `src/preload/index.ts` (list of allowed operations) → `src/main/index.ts` (checks the
sender and the schema in `src/shared/validation.ts`, then calls a service) → the service → SQLite or an agent.
Main tells the window about changes through `Push` (`src/shared/push.ts`); other views ask again from time to time.

**A new operation** needs: its type in the matching file of `src/shared` and in `contracts.ts`, a schema in `validation.ts`, its name in
`src/preload/index.ts`, its case in `src/main/index.ts`, and, if a phone may use it, an entry in `src/main/phone/desk.ts`.
**A new setting** needs an entry in `settingsRegistry.ts`. **A new screen** goes into `tests/desktop/layout-pass.spec.ts`.

## Where data lies

In Windows' folder for app data, `%APPDATA%\Milo` (kept when Milo is uninstalled):

| Place | What |
| --- | --- |
| `milo.sqlite3` | Everything Milo knows. Tables: projects, chats, messages, settings, activity, agent_sessions, agent_events, agent_submissions, runtime_sessions, executions, execution_events, execution_leases, handoff_metrics, project_profiles, jev_journal, notebook_chats, notebook_seen, notebook_notes, notebook_parts, notebook_text, notebook_points, memory_past, recipes. Not encrypted. |
| `credentials` | Keys, encrypted for the Windows user: agents, Jev, plugins, GitHub, phone |
| `codex-accounts`, `claude-code-accounts` | One folder for each added account; the CLI keeps its sign-in there |
| `conversation-records` | Files that agents may read: full conversations, memory, notebook |
| `attachments`, `fonts`, `voice`, `skills`, `updates`, `logs` | What the names say |
| `auto-work`, `team-work`, `model-tests` | Copies of projects for steps and helpers, and the small model tests |

Useful keys in `settings`: `auto.runs` and `auto.all` (Milo mode), `team/<chat>`, `chat.runtime/<chat>`, `chat.mode/<chat>`,
`cliRuntime.choice/<chat>/<agent>`, `chat.readableFiles/<chat>`, `chat.pendingContext/<chat>/<agent>`, `handoff.history/<chat>`,
`project.memory.*`, `agents.versionCheck/<agent>`, `cliRuntime.accounts/<agent>`.

## src/main

**Start and basics**
- `index.ts` app start, window, tray, dispatch of every operation, wiring of the services
- `database.ts` SQLite, migrations, settings, search · `policy.ts` trusted window, addresses, window bounds
- `windowsSecrets.ts` DPAPI · `secretRedaction.ts` removes credentials from text · `applicationLogs.ts` logs without content
- `urlRouting.ts` where a link opens · `toolLaunches.ts` requests to open a tool tab · `fonts.ts`, `fontLibrary.ts` fonts

**OpenCode**
- `opencodeConnection.ts` finds and runs its server · `planPlugin.ts` the plugin that gives its models a list of steps · `agentService.ts` sessions, turns, models · `agentRepository.ts` saves them
- `agentPolicy.ts` permission rules · `modelCatalogue.ts` models and providers · `nativeAuth.ts` its own sign-in window · `contextUsage.ts` context fill

**Codex, Claude Code, Cursor**
- `cliRuntimeService.ts` turns, sessions, accounts, sending · `codexAppServer.ts`, `claudeCodeRunner.ts`, `cursorAcp.ts` the three protocols
- `jsonLineRpc.ts` JSON-RPC over stdio · `cliDiscovery.ts` finds the programs · `cliRuntimeEnv.ts` clean environment, refused arguments
- `cliRuntimeSecrets.ts` API keys · `signInLink.ts` copied sign-in links · `accountHub.ts` one account status for all screens
- `approvalMcp.ts` Claude Code's approval tool, and a list of steps when it has none · `approvalPolicy.ts` approval levels · `connectionErrors.ts` errors in plain words
- `agentVersions.ts`, `agentCheck.ts`, `standInModel.ts` new versions of agents

**Antigravity** (setup only)
- `antigravityService.ts`, `antigravityAdapter.ts`, `antigravityAccount.ts`, `antigravityCli.ts`, `antigravityCredentials.ts`,
  `antigravityDiscovery.ts`, `antigravityInstaller.ts`, `antigravityProfile.ts`, `antigravitySetup.ts`, `antigravityTerminal.ts`,
  `connectionProfiles.ts`

**Context and memory**
- `handoffService.ts` handoffs · `contextArchive.ts` record files · `storage.ts` how much room Milo takes (its names in `src/shared/storage.ts`) · `recoveryService.ts` going on after a provider failed
- `projectMemory.ts`, `userMemory.ts`, `mainMemory.ts`, `memoryMatch.ts` memory · `notebook.ts` notes and search
- `routines/`: `service.ts` planning, clock, runs and questions of routines · `schedule.ts` the times and missed ones · `planner.ts` what the models are asked · `views/Routines.tsx` (window) its page (docs/architecture/ROUTINES.md)
- `posts/`: `places.ts` how LinkedIn and X take a post, `service.ts` the drafts, sign-ins and money · `src/shared/posts.ts` lengths and names · `components/Posts.tsx` (window) the draft and where Milo may post
- `vault/`: `service.ts` the user's Obsidian vault: rules, questions, the mark · `noteFormat.ts` reads a note · `vaultIndex.ts` the search · `vaultWriter.ts` Milo's own notes there · `diary.ts` the nightly diary, `diaryAsk.ts` what models are asked, `notes.mjs` the page template it shares with the import of old chats, `topics.ts` which pages by topic there are and what goes where, `topicPages.ts` changes inside such a page (docs/architecture/VAULT.md)
- `brain/`: `map.ts` titles and links of the user's notes, `subjects.ts` their subjects, `service.ts` what the page gets, `vaults.ts` the vaults that Obsidian knows, `obsidian.ts` Milo's plugin in the vault and the talk with it, `factFilter.ts` what may reach agents without a question, `facts.ts` the facts with the user's yes for each one, `factMaker.ts` how they are asked for at night, `factAreas.ts` which facts help with which kind of request, `factGiver.ts` what goes along with a message · the window for them: `components/BrainFacts.tsx` · `resources/obsidian/` the plugin itself · `src/shared/brain.ts` the types (docs/architecture/BRAIN.md)
- `chatRecord.ts` decisions and open work · `recipes.ts` recipes · `projectIntelService.ts` facts about a folder

**Several agents and work ownership**
- `teamService.ts` helpers called with @ · `teamCopy.ts` their copies · `sideChatService.ts` Side Chat
- `executionLeases.ts` one writer for each folder · `worktrees.ts` prepared, not used by any screen · `nextMessages.ts` waiting messages
- `conversationProjects.ts` the project of each conversation
- `chatFolders.ts` folders for chats (`src/shared/folders.ts`, `components/ChatFolders.tsx`) · `incognito.ts` the incognito chat and deleting it (`components/Incognito.tsx`)

**Milo mode**
- `autoService.ts` the state machine · `autoPrompts.ts` what agents are told · `autoRouter.ts` choosing models · `autoScores.ts` tests and points
- `autoBudget.ts` plan usage · `autoChecks.ts` checks · `autoPlaces.ts` worktrees for steps · `autoGit.ts` saving steps · `autoMap.ts` project map
- `autoPlugins.ts` plugins of a project: plan, yes, clicks, results · `pluginGate.ts` the gate between agent and plugin
- `autoOpenCode.ts` free models · `localCard.ts` loads models of this computer and takes them out again · `freeRests.ts` which free service has used up its limit, and until when (the words of the services: `src/shared/limitWords.ts`) · `freeWatch.ts` daily look at which free models still exist · `workLimits.ts` who goes on in Work at a limit · `autoSources.ts` documents against product · `autoSettings.ts` values for `.env` · `autoPreview.ts` server for the page · `freeConnect.ts` tries a free service's key and gives it to OpenCode, OpenRouter's sign-in · `keyDates.ts` when keys run out, and the reminders · `termsWatch.ts` daily look at the services' terms and privacy pages
- `pageLook.ts`, `pageCss.ts`, `pageTry.ts`, `pageWalk.ts` (the way down a page) looking at a page and using it
- `siteKit.ts` what Milo puts into a website: rules, 12 free fonts and a 3D scene that scrolling moves (`resources/sitekit`, source `src/sitekit/`: `site.js` the entry, `stage.js` scrolling, `world.js` places, light and camera, `shapes.js` parts and materials, `points.js`, `noise.js`; bundled by `scripts/make-sitekit.mjs`)

**The rest**
- `src/shared/catalogue.ts` + `catalogue.json` the 126 skills, libraries, services and ideas that were looked through, with state and reason · `src/shared/skillWork.ts` which guide leads for which of 38 kinds of work, and what decides between them · `src/main/catalogue.ts` picks from them: which fits which words, one for each job, which never meet, what is held back, rules for pages · `skillService.ts` finds, checks, keeps and hands out skills · `skillCheck.ts` the fixed rules and the known makers · `skillReader.ts` what a model without tools is asked about a skill, and its test · `skillForm.ts` shorter guides for small models and notes on words of other agents · `views/Skills.tsx` (window) the Skills page, also shown by `phone/src/Skills.tsx` · `autoSkills.ts` skills of a project in Milo mode · `chatSkills.ts` skills of a conversation · `localModels.ts`, `localSetup.ts` local models · `jevService.ts` Jev
- `githubService.ts`, `githubGit.ts` GitHub · `homeService.ts` widgets · `hubService.ts` Workspace Hub · `telemetryService.ts` local numbers
- `pluginService.ts`, `pluginRegistry.ts`, `pluginCheck.ts` (the fixed rules for plugins that nobody reviewed), `pluginPackage.ts` (takes packages for coding agents apart), `pluginOAuth.ts`, `pluginSecrets.ts`, `pluginImport.ts` plugins
- `workspace.ts` files (`unsavedText.ts` keeps unsaved text for a crash) · `backup.ts` a copy of everything in Milo and its way back at the next start · `terminal.ts` terminals · `browserPreview.ts` browser tabs · `attachments.ts` attached files
- `background.ts` icon by the clock · `appIcon.ts` the icon in the theme's colours · `logo.ts` draws it · `agentNews.ts` what agents do · `telling.ts` who hears of it, the computer or the phone (`src/shared/tells.ts`, `components/TellSettings.tsx`) · `updater.ts` Milo's updates
- `files/`: `process.ts` and `reader.ts` (own process), `read.ts`, `kinds.ts`, `types.ts`, `programs.ts` (looks at programs from the outside), `archive.ts`, `markup.ts`, `office.ts`, `older.ts`, `pdf.ts`,
  `pictures.ts`, `sheets.ts`, `words.ts`, `untyped.d.ts`
- `media/`: `service.ts` Milo's own plugin (tools, slow jobs, asking for a download), `pictures.ts` Cloudflare and NVIDIA, `aura.ts` the voice at Cloudflare, `eleven.ts` the voices of ElevenLabs, `agnes.ts` videos at Agnes, `reels.ts` public reels and what YouTube wrote down of a film, with yt-dlp, without an account, and how slowly a site is asked, `posts.ts` which public door each site has and what is told of a post, `postDoors.ts` the hidden window and the interfaces behind those doors, `postGiver.ts` a pasted link goes along in words, `postPictures.ts` the pictures of such a post in words, `models.ts` what can be downloaded, `card.ts` the graphics card and
  what is too small, `painter.ts` pictures and videos with stable-diffusion.cpp, `moods.ts` the voice that acts with speech.cpp, `program.ts` unpacks both programs, `worker.ts` one utility process with a queue, used by `speech.ts` with `process.ts` (Kokoro, and Supertonic for other languages) and `music.ts` with
  `musicProcess.ts` (Stable Audio 3 Small, for music and for effects) and `score.ts` its numbers, `words.ts` numbers and unknown words, `voicing.ts` pitch, loudness and the sounds between words, `sounds.ts` computed sounds, `edit.ts` and `ffmpeg.ts` FFmpeg, `material.ts` a folder with the user's own films, photos and sounds: what is in it, and a film from it (docs/architecture/MATERIAL.md), `listen.ts` words and pauses in one file, `editing.ts` what a good editor does by itself (slips, beat, colours, crop, pace), `lettering.ts` designed titles and captions
- Sharing a chat (docs/architecture/SHARING.md): `src/shared/share.ts` · `src/main/share/` `shareService.ts`, `boxLink.ts`, `ownBox.ts`, `gitLink.ts`, `pieces.ts`, `seal.ts` · `relay/src/share.ts`, `box.ts`, `shareProtocol.ts` · `components/Sharing.tsx`, `SharingSettings.tsx`, `views/Shared.tsx`, `styles/sharing.css`
- Milo's own questions in its window instead of boxes of Windows: `src/shared/asks.ts`, `src/main/asks.ts`, `components/Asks.tsx` (also `sure()` for the window's own)
- Home page of a folder of the sidebar: `views/Folder.tsx`, `phone/src/Folder.tsx` · a file by its name with its folders shortened: `components/FilePath.tsx`
- Share, a link or a file for anybody (docs/architecture/SHARING.md): `relay/src/page.ts`, `pageProtocol.ts`, `relay/src/html.d.ts` where it lies · `page/` the page itself, built into `relay/src/page.html` with `node node_modules/vite/bin/vite.js build --config page/vite.config.ts` · `src/main/share/pageService.ts`, `src/shared/page.ts` Milo's side · `components/SharePage.tsx` the window
- Graphs, examples and quizzes in an answer (docs/architecture/RICH_ANSWERS.md): `src/shared/rich.ts` the blocks, the calculator and the note for the models · `src/main/richAnswers.ts` tells each agent once · `components/RichBlock.tsx`, `RichPlot.tsx`, `styles/rich.css`
- The walkthrough, `src/renderer/src/tour/`: `stops.ts` all words and what each stop lights · `Tour.tsx` film, question, map, popups, end · `films.ts`, `art.ts` the drawn pictures · `start.tsx` when it starts, the quiet line, what it remembers · `styles/tour.css` · tests `tour.spec.ts`, `tour.test.ts`, `phone.spec.ts`
- “Ask Milo”: `src/shared/guide.ts` one card for each thing Milo can do · `src/main/guide.ts` picks the cards, asks a free model, checks its answer · `components/AskMilo.tsx`, `askStart.ts`, `styles/ask.css` the window, and how a way is opened with the words filled in
- `cuts/`: the user's own recordings. `service.ts` the steps, `probe.ts` what is in a file, `listen.ts` pauses, words and sentences, `plan.ts` what stays (plain wishes, the question to a model, the exact stretches), `titles.ts` captions and titles for FFmpeg, `make.ts` its orders (docs/architecture/CUTS.md; types in `src/shared/cuts.ts`, the page in `views/Cuts.tsx`; letters `resources/captions.ttf`, made by `scripts/make-caption-font.py`)
- `video/`: `service.ts` the steps of a video, `maker.ts` what models are asked, `guides.ts` rules for each kind of video, `getPublic.ts` gets one file over https and never from inside the home network, `clips.ts` scenes filmed by an AI model, `photo.ts` the camera in a photo, `paint.ts` what moves in a painted picture, `painted.ts` what models are asked for a painted film, `depth.ts` and `depthProcess.ts` how near everything in it is, `blender.ts` lets Blender draw the 3D of a film (`resources/blender/render.py`, GPL, a program of its own) · `layouts.ts` the arrangements that Milo draws and free models fill in, `facts.ts` what Wikipedia says before the script is written, `effects.ts` ready-made movements and the ways between scenes, `drawings.ts` flat drawings of a thousand things (`resources/drawings.json`, made by `scripts/make-drawings.mjs`), `stage.ts` and `film.ts` filming a page, `run.ts` runs FFmpeg, `measure.ts` its checks, `words.ts` captions, `tune.ts` and `band.ts` music and sounds from recorded notes (`resources/band.ogg`, made by `scripts/make-band.mjs`), `solid.ts` what `resources/solid.js` draws in 3D (source `src/scene3d/`: `kit.js` the stage, `people.js` the people of the anime style from `resources/people`, made small by `scripts/make-people.mjs`; bundled by `scripts/make-solid.mjs`), `tweak.ts` changes in the user's words, `learn.ts`, `publicSite.ts` and `site.ts` looks learned from examples, `shape.ts` sizes and pictures per second, `look.ts` how much two pictures differ, `joinArgs.ts` the orders for FFmpeg (docs/architecture/VIDEOS.md; types in `src/shared/videos.ts`, the page in `views/Videos.tsx`, `videoFiles.ts` and `styles/videos.css`) · `servedPart.ts` films for the window · `views/Videos.tsx` (window) its page
- `voice/`: `model.ts` download, `process.ts` recognizer, `service.ts`, `talk.ts` cutting speech into parts, `online.ts` Cloudflare and Groq as listeners
- `phone/`: `desk.ts` what a phone may do, `managed.ts` (with `src/shared/phoneManaged.ts`) which of the computer's operations a phone may use for settings, `away.ts` questions and pages that go to the phone instead of Windows, `files.ts` the files of known projects for a phone, `phoneService.ts` pairing and sessions, `pipes.ts` server, relay handshake and reconnect, `network.ts` Windows' network

## src/preload

- `index.ts` the list of operations, dropped files, events for the window

## src/shared

- Contracts: `contracts.ts`, `validation.ts`, `push.ts`, `workspace.ts`, `tools.ts`, `browser.ts`, `attachments.ts`, `connections.ts`, `accounts.ts`,
  `recovery.ts`, `diagnostics.ts`, `update.ts`, `voice.ts`, `media.ts` services, models, voices and limits of Milo media, `github.ts`, `home.ts`, `hub.ts`, `skills.ts`, `nextMessages.ts`, `notebook.ts`, `projectMemory.ts`, `routines.ts`, `vault.ts`,
  `projectIntel.ts`, `telemetry.ts`, `executionEvents.ts`, `agentVersions.ts`, `antigravity.ts`, `plugins.ts`, `sideChat.ts`, `handoff.ts`, `jev.ts`, `team.ts`, `sentText.ts` (what stays in the message box after sending)
- Agents and turns: `runtimes.ts` CLI agents and accounts, `agent.ts` OpenCode, `agentEvents.ts` one shape for all events, `agentSteps.ts` folding steps, `oneReply.ts` OpenCode's messages as one answer and a model that repeats itself, `elapsed.ts` how long something has taken, `planNote.ts` asks for the whole plan first,
  `turnLifecycle.ts`, `questions.ts`, `approvalLevels.ts`, `readiness.ts`, `modelOrder.ts`, `modelCost.ts` what a model costs in words and short names of thinking levels, `notices.ts`, `doing.ts` commands in plain words
- Milo mode: `auto.ts` types, limits and schemas, `autoProgress.ts` steps, times and reasons, `autoFacts.ts` where a project stands, `autoRecap.ts` summary, `miloPlugins.ts` which plugin may do what,
  `autoMode.ts`, `autoLab.ts`, `autoLabScenarios.ts` (old preview and simulator)
- Other logic: `freeSources.ts` what is free, `freeNotices.ts` words and stages of the reminders, `workLimits.ts` the choices at a limit, `workModels.ts` kinds of work, the list of free models for each, and who may learn from what they see, `modelNames.ts` a model's id as a readable name, `pluginCatalog.ts`, `contextView.ts`, `conversationProject.ts`, `conversationTitle.ts`, `dock.ts` tool layout, `freeKeys.ts` sorts pasted keys by service.
  `markdownText.ts` dollar signs, `appearance.ts` and `tones.ts` colours, `looks.ts` the 146 calm palettes, `ways.ts` the 69 ways the background moves, `logo.ts` Milo's logo, `typography.ts`, `fontLibrary.ts`, `zoom.ts`
- Phone: `phone.ts`, `phoneChannel.ts` encryption, `phoneClient.ts` the phone's direct and relay connections, `phoneFind.ts` finding the computer, `phonePatch.ts` only what changed

## src/renderer/src

**Frame**
- `main.tsx`, `App.tsx`, `state.tsx` data and requests, `agentState.tsx` OpenCode's state, `modelChoice.ts` saving the choice of a model for any agent, `workspaceState.ts` open files, `atWork.ts` which conversations have an agent at work (the sidebar's dot), `theme.ts`, `look/dots.ts` draws the dots on the graphics card, `look/spread.ts` the change between light and dark, `fontFaces.ts`,
  `settingsRegistry.ts`, `device.ts` (`onPhone`), `work.ts` who works now, `chatScope.ts`, `openFile.ts`, `openRepo.ts`, `openCodeDraft.ts`,
  `composerGlide.ts`, `glide.ts` a part that goes smoothly to its new size, `highlightGlide.ts` the highlight on its way, `desk.ts` places of agent cards, `voiceCapture.ts`
- `views/`: `Chat.tsx`, `Home.tsx`, `Library.tsx` (conversations and projects), `Project.tsx`, `Plugins.tsx`, `PluginPackages.tsx` (its tab for packages), `Settings.tsx`, `WorkingMode.tsx` (the tools)
- `mascot/`: `Milo.tsx`, `sprite.ts`, `reactions.ts`, `Sitter.tsx` on the message box, `Landscape.tsx`, `Robot.tsx`, `PixelIcon.tsx`, `story.ts` scenes from the log

**components/**
- Frame: `Shell.tsx`, `SidebarMenu.tsx`, `SearchDialog.tsx`, `ui.tsx`, `useMenu.ts`, `MoreMenu.tsx`, `AnchoredPopover.tsx`, `ComposerPopover.tsx`, `ChoiceSelect.tsx`, `PickMenu.tsx` a menu on the computer and a sheet on the phone,
  `NumberSetting.tsx`, `Hints.tsx`, `ResizeHandle.tsx`, `RightDock.tsx`, `KeyboardShortcuts.tsx`, `ReadyDot.tsx`
- Conversation: `ConversationFrame.tsx`, `ConversationMessage.tsx`, `CliRuntimePanel.tsx`, `AgentPanel.tsx`, `AutoTextarea.tsx`, `AttachmentTray.tsx`, `Markdown.tsx`,
  `AgentEventView.tsx`, `AgentSteps.tsx`, `QuestionCard.tsx`, `AgentApproval.tsx` and `ApprovalCard.tsx` (what an agent asks), `ChatNotice.tsx`, `ChatKind.tsx`, `ChatRecord.tsx`, `NextMessages.tsx`, `MemoryCard.tsx`,
  `VoiceButton.tsx`, `VoiceWave.tsx` the voice as a running wave, `VoiceDownload.tsx`
- Choosing agents: `ModelSteps.tsx` the window that goes provider, account, model, thinking, and the button of the free models, `SessionToolbar.tsx` its buttons for OpenCode, `FreeList.tsx` what a free model is good at, `ModelFacts.tsx` (thinking, context, plan), `LeftRing.tsx` the rings at the message box that say what is left, `ContextIndicator.tsx` the same for OpenCode, `ModelPicker.tsx` the list for checking a model in Settings,
  `RuntimeSwitch.tsx`, `HandoffPanel.tsx`, `AgentLogo.tsx`, `ProviderSetup.tsx`, `CliConnect.tsx`, `AccountPanel.tsx`, `RuntimeAccounts.tsx`, `AgentVersion.tsx`
- Several agents: `Mentions.tsx`, `TeamDesk.tsx`, `TeamStrip.tsx`, `AgentCard.tsx`, `SideChatPanel.tsx`, `AskSideSelection.tsx`
- Milo mode: `AutoPanel.tsx`, `MiloSetup.tsx`, `MiloStage.tsx`, `AutoLive.tsx` live team and model selection, `AutoControls.tsx`, `AutoPopups.tsx`, `AutoRecap.tsx`, `MiloPlugins.tsx` plugins in the plan and waiting clicks, `WaySoFar.tsx`, `ProjectClock.tsx`,
  `AutoModeLab.tsx`, `AutoModePreview.tsx`
- Tools: `DockWorkspace.tsx`, `WorkToolMenu.tsx`, `FileExplorer.tsx`, `CodeEditor.tsx`, `WorkspaceTerminal.tsx`, `BrowserPreview.tsx`, `WorkspaceHub.tsx`,
  `GitHubBar.tsx`, `GitHubSignIn.tsx`, `GitHubStart.tsx`, `GitHubView.tsx`
- `PluginOffers.tsx`: a plugin that fits, offered under the message box and in the list of skills
- Projects and home: `ProjectPicker.tsx`, `ProjectDialog.tsx`, `HomeWidgets.tsx` · `UsagePage.tsx` Usage & Limits
- The second brain: `views/Brain.tsx` the page · `src/renderer/src/brain/`: `stage.ts` the moving picture, `draw.ts` WebGL, `form.ts` types, `inside.ts` subjects, topics and the search in titles, `colours.ts` colours out of the theme, `shapes.ts` and `more.ts` the 18 designs · `styles/brain.css` · `components/ConnectObsidian.tsx` the steps that connect a vault and the plugin · `phone/src/Brain.tsx`
- The user's vault: `VaultSettings.tsx`, `VaultCard.tsx` (the question and the notes used, in the conversation)
- Settings: `SettingsControls.tsx`, `MemorySettings.tsx`, `NotebookSection.tsx`, `RecipesSection.tsx`, `FreeModels.tsx`, `LimitControl.tsx` when a limit is reached (setting, button, note), `Skills.tsx`, `ApprovalSettings.tsx`, `ConnectFree.tsx` all free services in one window, `KeyEnds.tsx` when a key runs out, `FreeNotices.tsx` the reminders in the sidebar.
  `CliRuntimeSettings.tsx`, `RuntimeSettings.tsx`, `ModelDiagnostics.tsx`, `JevSettings.tsx`, `PerformanceSettings.tsx`, `PluginControl.tsx`, `PluginSettings.tsx`,
  `ProjectIntelSettings.tsx`, `PhoneSettings.tsx`, `VoiceSettings.tsx`, `BackupSettings.tsx` copy and restore, `MediaSettings.tsx` pictures, voices and FFmpeg, `DataSettings.tsx`, `MiloUpdate.tsx`, `ThemeStudio.tsx`, `LookChooser.tsx` the small window to try a look in, `WayPicture.tsx` its moving pictures, `PaletteList.tsx`, `MovingSettings.tsx`, `MovingBackground.tsx` when and where the dots move, `phoneMoving.ts` the phone's own switch, `DayNight.tsx` sun and moon, `TypographySettings.tsx`,
  `ConnectionManager.tsx`, `ConnectionRecovery.tsx`, `AntigravityAccountCard.tsx`, `AntigravityConnect.tsx`, `AntigravityPanel.tsx`, `AntigravitySettings.tsx`

**styles/** (imported in order; later files settle what earlier ones say)
- Present look: `material.css`, `moonlight.css` one light, `fit.css` last, for short room, `tokens.css` sizes and colours, `fonts.css`
- One feature each: `mentions.css`, `github.css`, `widgets.css`, `folders.css`, `look.css` palettes, dots and the sun and moon, `incognito.css`, `usage.css`, `skills.css`, `routines.css`, `voice.css`, `phone.css`, `plugins.css`, `projects.css`, `panels.css`, `auto.css`,
  `accounts.css`, `agent.css`, `studio.css`, `typography.css`
- Grown over the versions: `app.css`, `shell.css`, `home.css`, `chat.css`, `conversation.css`, `components.css`, `workspace.css`, `development.css`, `library.css`,
  `preferences.css`, `settings.css`, `settings-system.css`, `interaction.css`, `stability.css`, `daily.css`, `simplified.css`, `refinement.css`, `polish.css`

## phone and relay

- `phone/src`: `main.tsx`, `App.tsx`, `pages.ts` where the user is, `Connect.tsx` adding the phone, `Computer.tsx` the computer's settings, plugins and videos, `manage.ts` their requests, the lock and sign-ins, `Asked.tsx` the computer's questions, `Start.tsx`, `Widgets.tsx` home cards, `Selects.tsx` opens every drop-down as a sheet, `Sidebar.tsx`, `Shared.tsx` what others share, `Bar.tsx`,
  `Projects.tsx` Milo's section, `Files.tsx`, `saveFiles.ts`, `filesStandIn.ts`, `Settings.tsx`, `Conversation.tsx`, `AgentSheet.tsx`, `Trouble.tsx`, `Away.tsx` the line while the computer is away,
  `seen.ts` what was seen last, `older.ts` what is said when Milo on the computer is too old, `bridge.ts`
  (`window.milo` answered by the computer), `native.ts`, `network.ts`, `networkStandIn.ts`, `release.ts`, `update.ts`, `updateStandIn.ts`, `phone.css`, `vite.d.ts`
  · for Android's home screen: `homeScreen.ts` what the widgets show, `homeScreenApp.ts` the app's side, `graphTheme.ts` the GitHub widget's own colours, `widgetPage.ts` (with `phone/widgets.html`) asks the computer while the app is closed
  · for routines: `Routines.tsx` the page, `newsApp.ts` what waits for the user and the app's side of notifications, `tidings.ts` what is new and how much is said, `News.tsx` their settings, `newsStandIn.ts`
- `phone/android/app/src/main/java/app/milo/phone`: `MainActivity.java`, `MiloNetwork.java`, `MiloUpdate.java`, `MiloFiles.java`, and for the home screen `HomeWidget.java` draws the widgets, `WidgetStore.java` keeps them,
  `WidgetJob.java` looks for news now and then, `MiloWidgets.java` the plugin, `MiloNews.java` the notifications about routines
- `relay/src`: `worker.ts`, `protocol.ts`

## scripts and settings of the project

- `scripts/`: `brand.ts` the icon and pictures of the logo, `bundle-fonts.mjs`, `verify-native.cjs` terminal module, `hidden-desktop.ps1` runs window tests where nobody sees them, `update-keeps-shortcut.ps1` (only in `.github/workflows/installer-update.yml`) whether an update keeps the Start menu entry, `installer-smoke.ps1`
- `electron-builder.yml` package and installer, `resources/installer.nsh` installer pages, `electron.vite.config.ts`, `playwright*.config.ts`,
  `.github/workflows/phone-app.yml`
