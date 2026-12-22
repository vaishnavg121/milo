# Milo v0.11.0 Stage A development report

## Build and outcome

Stage A adds the **Auto Mode Lab** under Settings → AI & Agents → Jev. It supports synthetic scenario runs, custom objectives kept in the panel, comparison of previous runs, a step-by-step trace, model and effort inspection, plugin inspection, and a disabled composer and Workspace Hub control preview. The simulator replays evidence and validates actions without an execution adapter. Stage B remains an owner approval decision.

- Installer `release/stage-a/Milo-Setup-0.11.0-stage-a.1-x64.exe` (180,140,072 bytes). SHA-256 `8cc6bcfb564187a2bcbbc186bcfcd836b3cc18e07b34c1ba3004bd14ef5891d9`.
- Tested unpacked app `release/stage-a/win-unpacked/Milo.exe`. The build uses the normal per-user installer and has no signing certificate. It was tested in disposable profiles. The owner's installed app and existing data were not migrated during the test.
- Actual packaged screenshots are in `evidence/local/v011-stage-a/auto-mode-lab.png` and `evidence/local/v011-stage-a/auto-mode-lab-results.png`. The second shows a blocked external repository change and the accepted independent evidence for the original synthetic objective. Generated files stay outside Git.

## Prerequisites checked

The starting commit was `b8ba9e8` on `main`, matching the private remote's default branch. I read the v0.10.6 report, the earlier Jev design and integration boundary, and the current runtime, plugin, and event contracts. The v0.10.6 installer remains present. No prior feature was replaced by the simulator.

| Surface | Evidence in this milestone |
| --- | --- |
| OpenCode | Installed version `2.0.32`. The packaged connection test passed. Existing desktop provider setup, draft preservation, and model picker journeys check the in-picker flow with a fixture service. |
| Codex and Claude Code | Installed versions `0.172.0` and `2.1.332`. The desktop stub-native journey passed authentication gates, reported models and effort, approval, Stop, resume and terminal checks. The reviewed handoff journey passed. No provider inference was requested. |
| Antigravity | Installed `agy 1.5.16`. Missing-CLI, native model and effort selection, sign-in, account switching and restart were exercised with a fake CLI. Existing execution gates stayed in place. No real sign-in or inference was performed. |
| Cursor | Installed `2026.11.22-e9042b2`. Its Work gate remains closed. The focused desktop journey passed connect, fixed effort, Chat mode, Stop and sign-out with a stub CLI. No provider inference was requested. |
| Jev | The existing key, test connection, structured Playground output, journal and preview journey passed with a stub network. TypeSafe and Vercel official contracts were checked. The same stub verified that fixture replay makes zero requests, and that one explicit confirmation sends exactly one synthetic request without the user's draft or earlier Playground state. No paid evaluation was performed during Stage A. |
| Context, projects and Workspace Hub | Reviewed handoff, scoped Git between two repositories, No Project behavior, ownership safeguards and pop-up placement have Electron journey coverage. Tests passed for handoff, project isolation and the Hub pop-up. |
| Plugins and MCP | The fixture MCP server journey passed installation, actual fixture tool calls in supported runtimes, user approval, Side Chat read-only access, project scope and diagnostics. The browser-based fixture OAuth journey passed. This does not certify all external catalog entries. |
| Interaction and typography | Rich messages, local notes, accessibility basics and safe IPC passed their journeys. Side Chat's shared composer, linked context, concurrent turns, read-only boundaries and per-chat drafts passed with local fixtures. The font journey confirmed Comic Sans MS, bundled fonts and configured editor and terminal faces. The Settings audit passed for standard, narrow and zoomed layouts. |

## Architecture and experiments

The task model preserves explicit Chat/Work and No Project. It supports mixed categories, separate complexity and risk, modality and context requirements, scoped input references, model-specific effort, plugin scope, plan dependencies, immutable authorization, independent evidence, and bounded recovery. The lab uses three ownership strategies, four route forms, three profiles, and a 30-scenario library split into 14 development and 16 evaluation cases. Fixture runs and current runtime readiness are separate. The task adapter can replay sanitized event types from an explicitly matched conversation and project without carrying event bodies or account information.

The deterministic matrix ran 360 cases. Dynamic recovery produced four additional verified fixture outcomes, all variants of the quota-exhaustion scenario, and used eight switches. Independent specialist proposals did not improve outcome counts with evidence already supplied. Direct and hierarchical payloads grew with candidate count. The shortlist plateaued at three routes in the sizing experiment. There were no actual provider requests or costs in these results. A live model's correctness, calibration, latency and order sensitivity remain open questions.

The tests exercised unknown costs and context, unsupported effort, plugin authorization, dependency order, abandoned completion claims, contradictory evidence, same-event coalescing, budget stops and out-of-project references. The lab has no production process, filesystem, database, permission mutation or tool APIs. The packaged journey exercised the panel, previous-run selection and rejected proposals and compared real plugin registration, project, chat and activity state before and after replay.

## Verification and Git

The isolated lab and its Electron journey passed in development and in the packaged app. Native ConPTY verification, a production renderer build, TypeScript checks, all 309 unit tests and the Windows NSIS package succeeded. The broad suite includes existing tests outside the Lab.

| Verification | Result |
| --- | --- |
| Full unit suite | 309 passed |
| Full desktop Electron suite, initial run | 69 passed, 7 failed, 2 skipped |
| Full packaged Electron suite, initial run | 34 passed, 2 failed, 4 opt-in live checks skipped |
| Focused Lab and Jev consent | Lab passed in development and packaged app. The expanded stubbed Jev consent journey passed. |
| Sidebar measurement | The initial test sampled the rail during its width transition. After waiting for the transition, the packaged sidebar journey passed on v0.10.6 and Stage A. |
| Packaged workspace save retry | The full daily dock, tabs, zoom and retained editor-save journey passed on v0.10.6 and Stage A. |
| Picker connection comparison | Codex and Cursor opened their fixture connection dialogs on v0.10.6 and Stage A. That smoke test covered the action where four broader desktop journeys initially timed out. |
| Focused desktop regression retry | All 7 passed, including ambient effects, both composer journeys, Cursor, both picker/account journeys, and sidebar. |

The initial desktop failures included the Lab locator, the ambient frame-difference measurement, four picker journeys, and the sidebar fixture. The Lab's accessible labels have been corrected and verified. The initial packaged workspace dock test saw the original on-disk buffer while waiting for a retained edit to save. Its retry passed on both builds. The separate packaged workspace journey passed real Monaco edits, ConPTY, Git and restart on its first run.

All initial failures passed on focused follow-up checks. The full-suite figures above record the initial runs, so they still show where the verification was intermittent. Local evidence includes `artifacts/local/stage-a-desktop.txt`, `artifacts/local/stage-a-packaged-tests.txt`, `artifacts/local/stage-a-regression-retry.txt`, `artifacts/local/stage-a-units-final.txt` and the paired baseline/Stage A retry logs. The live-provider questions and real-work Stage B orchestration remain outside the verified coverage.

`5173c37` added the Lab and `61d2d3d` recorded the architecture and experimental results and added the Jev consent regression. Both commits were pushed to the private `main` branch and verified on the remote. Each uses the repository's configured owner identity.

## Stage B design to review

Start with one visible primary and deterministic eligibility and permission enforcement. Keep the user's manual picker and session continuity. Study semantic routing with a small eligible shortlist on separately scored synthetic examples. Add independent review and dynamic recovery only where acceptance evidence or an explicit runtime failure justifies the extra context and coordination. Require budget and approval checkpoints before a real pilot. The prerelease installer is suitable for evaluating Stage A's local lab while broader regression and live-provider findings are reviewed.

- [Stage A design](docs/architecture/AUTO_MODE_V0.11_DESIGN.md)
- [Simulation results](docs/architecture/AUTO_MODE_SIMULATION_RESULTS.md)
- [Stage B decisions for approval](docs/architecture/AUTO_MODE_DECISIONS_FOR_APPROVAL.md)
