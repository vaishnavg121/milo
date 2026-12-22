# Milo 0.7.7: Antigravity CLI as a Work tools terminal tab

The Antigravity CLI no longer runs in a small terminal inside the Connect dialog, and it no longer starts in a random `Temp\Milo-Antigravity-Setup-…` folder. It now opens as a normal Work tools terminal tab in the folder you have open. Sign-in uses its own tab and a stable Milo folder.

## What changed

| Area | Change |
| --- | --- |
| **Open Antigravity CLI** (Connect dialog and Settings → AI & Agents → Antigravity) | Closes the dialog. If the conversation was in Chat mode, it switches to **Work**. The Work tools panel opens (staying maximized if it already was), and a focused **Antigravity CLI** tab runs `agy.exe` in the open folder's root. Asking again focuses the running tab instead of starting another. |
| **No folder open** | Milo shows "Open a folder to use Antigravity CLI" with **Open Folder**, then continues the launch. It never falls back to a temporary folder. |
| **Sign in with Google** | Runs `agy acp --login` in an **Antigravity sign-in** Work tab. The working folder is the stable `%APPDATA%\Milo\antigravity-signin`, and Google's link still opens in the system browser. Success still comes only from the CLI's exit code. On exit 0 you see a "Signed in to Antigravity CLI." toast; any other exit shows the classified error. Nothing is saved as "connected". |
| **Terminal profiles** | A **▾ Terminal profiles** button next to **+ Terminal** lists PowerShell and Antigravity CLI. If the CLI isn't installed or needs an update, the entry is disabled with the reason and an **Installation settings** link. **+ Terminal** itself still opens PowerShell in one click. |
| **Exit and restart** | After the CLI exits (for example `/exit`), the tab stays and shows "Antigravity CLI exited with code N." with **Restart** and **Close**. |
| **Closing a running tab** | Milo asks first ("Close running terminal?"), then ends the CLI and every process it started (`taskkill /T /F` before the PTY closes). An exited tab closes without asking. |
| **Restart of Milo** | A restored Antigravity tab shows "Antigravity CLI is not running" with Restart. It is never shown as running or signed in. |
| **Connect dialog** | The embedded terminal is removed. The *Personal Google account* route keeps the policy explanation, **Sign in with Google**, **Open Antigravity CLI**, and the hint: "Antigravity CLI opens in your Work terminal. Type /logout there to sign out, or /exit to close it." |

Milo never types into the CLI or answers its prompts, including the folder-trust question. It never reads terminal output for credentials; the only output it reads is the sign-in link, which it validates and opens on `accounts.google.com`. The policy is unchanged: Milo's picker, chat and agents never use a personal Antigravity sign-in. Antigravity agent execution in chat stays blocked by the AGENTS.md gate.

## Security and architecture

- **One validated operation:** `antigravity.terminal`, with input `{ kind: 'interactive', workspaceId, tabId? } | { kind: 'signin' }`. It is a strict schema, so a command, path, arguments or working folder from the renderer is rejected, and it is allow-listed in preload. `tabId` must match `terminal:agy:<uuid>`.
- **Main decides everything else.** `planAntigravityTerminal()` (`src/main/antigravityTerminal.ts`) allows only `[]` (interactive) or `['acp','--login']` (sign-in), and requires an absolute `.exe` found by discovery. The interactive working folder is `workspace.root(id)`, which only accepts the explicitly opened workspace. Sign-in uses Milo's sign-in folder.
- **Direct launch:** `TerminalService.startProgram()` spawns the CLI directly in ConPTY with an argument array; no shell string is built. It now kills the process tree on close. Exited sessions no longer count toward the four-running-terminals limit.
- **Profiles persist:** dock tabs carry a `profile` (`antigravity-cli` / `antigravity-signin`, validated), and tool launches carry a per-request ID, so a repeat request focuses an existing tab.
- **Focus bug fixed:** the dock's "show Terminal tool" step used to activate the *first* terminal tab, which stole focus from a just-launched CLI tab whenever another terminal (for example the sign-in tab) existed. It now prefers the tab already showing.

## Files

- **New:** `src/main/antigravityTerminal.ts`, `tests/unit/antigravityTerminal.test.ts`.
- **Changed:**
  - Main: `src/main/index.ts`, `antigravitySetup.ts`, `terminal.ts`
  - Shared: `src/shared/antigravity.ts`, `dock.ts`, `tools.ts`, `validation.ts`
  - Preload: `src/preload/index.ts`
  - Renderer: `src/renderer/src/App.tsx`, `views/Chat.tsx`, `components/AntigravityAccountCard.tsx`, `AntigravityConnect.tsx`, `DockWorkspace.tsx`, `WorkspaceTerminal.tsx` (new `AntigravityTerminal`; `TerminalSurface` gains a label, focus, exit callback and exit actions)
  - Styles: `development.css`, `settings.css`
  - Tests: the stand-in CLI `tests/fixtures/fake-agy/agy.mjs` (prints a trust prompt with its folder and records every typed line), `tests/support/antigravityAccountJourney.ts`, `tests/unit/antigravitySetup.test.ts`, `tests/packaged/antigravity-live.spec.ts`
- **Removed:** the dialog's embedded terminal and its `.setup-terminal` styles, the `open-cli` setup action and the `cli-open` phase, and the per-sign-in `mkdtemp` folder. A grep confirmed nothing else used them.

## Test results

| Suite | Result |
| --- | --- |
| Type check | Pass |
| Unit + integration | **142 / 142**: 6 new terminal-plan/IPC tests; controller tests updated for the removed `open-cli` action |
| Electron desktop | **39 / 39** |
| Electron development (Vite) | **25 / 25** |
| Packaged app (`release/win-unpacked/Milo.exe` 0.7.7) | **29 / 30**: all regular journeys plus 2 of the 3 live checks passed. The failing live check is explained below. |

**Stand-in CLI journey (labelled STUB).** The desktop and packaged account journey drives the real main process and ConPTY against `tests/fixtures/fake-agy`, a stand-in `agy.exe`. It verifies:

- The dialog holds no terminal.
- No folder open → "Open a folder…" → Open Folder → the launch continues.
- The CLI tab appears, is selected, has keyboard focus, and the conversation is in Work mode with the draft kept.
- The CLI starts in the opened folder, and the stand-in recorded **no input** from Milo at its trust prompt.
- The profiles menu focuses the same tab without a duplicate (one process started).
- `/exit` shows the exit line with Restart; Restart reruns in the same tab.
- Closing a running tab asks first; Keep leaves it, Close removes it.
- Sign in from Settings opens an "Antigravity sign-in" tab; the Google link is opened (recorded); exit 0 shows the toast and the exit line.
- Work-account connect and verified sign-out still work.
- After a restart, the restored tab says "not running" and the status reads "Not checked yet".

**Live (real CLI, packaged 0.7.7, no prompts sent).** `antigravity-live.spec.ts` "Work tools tab":

- The real `agy.exe` 1.5.16 opened as a focused Work tab in a disposable folder whose path contains spaces.
- It showed its own prompt: "Do you trust the contents of this project? … > Yes, I trust this folder / No, exit".
- **No, exit** was chosen with the CLI's own controls (↓, Enter), and the tab showed "Antigravity CLI exited with code 0." with Restart and Close.
- Your stored sign-in entry was unchanged before and after.
- The API-key live check also passed again.

**Not re-run for 0.7.7.** The 0.7.6 live check that starts the real `agy acp --login` and captures Google's link failed against 0.7.7, as expected, because it looked for the old in-dialog status. I updated it for the new sign-in tab, but the re-run was **blocked by the session's permission check**: it starts a real sign-in against your account. The sign-in path is verified with the stand-in CLI only for this release; the real link capture was last verified on 0.7.6.

OpenCode code paths were not changed in this release; the OpenCode integration tests last passed on 0.7.6.

## Edge cases

| Case | Behavior | Covered by |
| --- | --- | --- |
| CLI not installed / path changed | Plan refuses with "Install it in Settings → … → Installation"; the profile entry is disabled with a reason and link | unit; menu reads live discovery |
| No folder open; folder opened mid-flow | "Open a folder…" + Open Folder, then the launch continues | desktop/packaged journey, live |
| Chat mode | Conversation switches to Work | journey |
| Panel closed / another tab focused | Panel opens, CLI tab focused, keyboard focus in the terminal | journey |
| Panel maximized | Left maximized (the launch does not touch it) | code path; not separately automated |
| Undocked / split panes | Launch targets the active pane; existing docking, splits, Reopen closed tab and Undo docking apply to the tab like any terminal | existing docking/daily journeys pass |
| Tab already open: alive / exited | Alive → focused, no duplicate; exited → Restart in the same tab | journey |
| Two fast clicks | Main returns the running tab (focus), so no second CLI starts | journey (repeat request) |
| From Settings vs dialog | Both tested | journey |
| `/exit`, Restart | Exit line, Restart in the same tab | journey |
| Close while running | Confirm; Keep leaves it; Close ends the tree | journey |
| Sign-in success / bad code / cancel / timeout / browser fails | Exit 0 → toast; otherwise the classified error | unit (controller) + journey (success) |
| 200% zoom, reduced motion | Same terminal component as PowerShell; no new animation | existing zoom/readability journeys pass |
| Milo restart with a tab open | Restored as "not running" | journey |
| Existing PowerShell tabs | Unchanged; + Terminal is still one click | browser-tabs, daily, settings journeys pass |

## Verification levels

| Feature | Stand-in CLI (STUB) | Live (real agy 1.5.16) | Not yet |
| --- | --- | --- | --- |
| Open CLI as focused Work tab in the open folder | Desktop + packaged | **Live** (packaged, real CLI) | |
| Trust prompt left to the user | Journey proves no input was sent | **Live**: real prompt shown; exit chosen by the test, as the user would | |
| No-folder → Open Folder → launch | Desktop + packaged | **Live** | |
| No duplicate / Restart / close confirmation | Desktop + packaged | | |
| Sign-in tab, browser link, exit-code success, toast | Desktop + packaged | Real link capture verified on 0.7.6; 0.7.7 re-run blocked by permission check | Needs you |
| /logout, change account | | Not run live | Needs you |

## Known limitations

- The real CLI's trust prompt and its options belong to Google and can change between versions. Milo only shows it.
- The "panel maximized stays maximized" behavior follows from the code path but has no dedicated automated check.
- Sign-in, `/logout` and change account were deliberately not run live, because each changes your real CLI sign-in.

## How you use it

1. Install `release\Milo-Setup-0.7.7-x64.exe` (unsigned; choose *More info → Run anyway* if Windows warns).
2. In a conversation, click the model chip → **Antigravity** → **Connect Antigravity** → **Personal Google account** → **Open Antigravity CLI**.
3. **If no folder is open,** the dialog says "Open a folder to use Antigravity CLI". Click **Open Folder** and pick your project.
4. **The dialog closes** and your typed message stays. The conversation switches to **Work**, and the Work tools panel shows an **Antigravity CLI** tab with the cursor already in it. The line above the terminal shows your folder.
5. **The CLI asks whether to trust the folder.** That's Antigravity's own question, and Milo never answers it for you. Use the arrow keys and Enter to choose. If you are signed out, the CLI handles sign-in itself.
6. **Use it like any terminal:** Ctrl+Shift+C copies and Ctrl+V pastes. You can resize it, split it, dock it elsewhere or maximize it. `/logout` signs out; `/exit` closes it.
7. **After `/exit`,** the tab says "Antigravity CLI exited with code 0" with **Restart** and **Close**.
8. **Clicking Open Antigravity CLI again** (or ▾ next to **+ Terminal** → **Antigravity CLI**) brings you back to the running tab instead of opening a second one.
9. **Closing the tab while the CLI runs** asks first, then ends it completely.
10. **Sign in with Google** opens an **Antigravity sign-in** tab and Google's page in your browser. Choose your account, paste the code shown into that tab and press Enter. A "Signed in to Antigravity CLI." message confirms it.

## Repository and installer

- Commit `00b3b1b` "Open Antigravity CLI as a Work tools terminal tab" was pushed to `main` and its remote SHA verified. This report, the version bump, the changelog and the live-test update follow in a release commit.
- Installer: `release\Milo-Setup-0.7.7-x64.exe`, 153,672,808 bytes, SHA-256 `89c2bbc2a06c4d64fdb02f59088b2a68d7878806d3d3d1ee665cc73ce6612627`, unsigned NSIS x64. Not committed and not published.
- Evidence (local, git-ignored): `evidence/local/076/account-desktop/` (connect dialog without a terminal, CLI Work tab, exited state, sign-in tab), `evidence/local/077/live/` (real trust prompt, real exit).
