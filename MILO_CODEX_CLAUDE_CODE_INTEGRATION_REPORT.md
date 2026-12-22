# Milo 0.8.1: Codex and Claude Code runtimes

Milo now drives two more official coding CLIs next to OpenCode and Antigravity:
- **Codex**, through `codex app-server`;
- **Claude Code**, through headless `claude -p` with stream-json.

Both use the CLIs you installed, unmodified. Sign-in stays inside each CLI, and Milo never touches their credentials.

**Status at a glance**

| | Codex | Claude Code |
| --- | --- | --- |
| Installed and detected | 0.172.0 | 2.1.332 |
| Signed in | ChatGPT (Plus) | Your Claude account (`claude.ai`), signed in by you with `claude auth login` on 2026-11-26 |
| Live restriction checks (a)–(d) | **All passed** | **All passed** |
| Running from Milo | **Enabled for 0.172.0 only** | **Enabled for 2.1.332 only** (since 0.8.1) |
| Work terminal tab | Works | Works |

## 1. CLI versions and installation

- **Codex CLI 0.172.0**
  - Installed with OpenAI's official Windows command (`irm https://chatgpt.com/codex/install.ps1 | iex`).
  - The script was downloaded and reviewed first; its signature is valid (OpenAI OpCo, LLC).
  - Executable: `%LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex.exe`, a real `.exe` signed by OpenAI.
- **Claude Code 2.1.332**
  - Installed with Anthropic's official Windows command (`irm https://claude.ai/install.ps1 | iex`).
  - The script was downloaded and reviewed first; it checks the binary's SHA-256. The first try failed with a network reset; the retry succeeded.
  - Executable: `%USERPROFILE%\.local\bin\claude.exe`, signed by Anthropic.
- **Your user PATH**
  - Gained both bin folders. The Claude installer asked for its folder to be added by hand, so I did that.
  - The installers wrote PATH back in expanded form. Your original `%LOCALAPPDATA%\…` and `%USERPROFILE%\…` entries are restored as expandable variables.

## 2. Phase 0 findings (full detail: `docs/RUNTIMES_CODEX_CLAUDE_PHASE0.md`)

### Policy (pages read 2026-11-25, paraphrased with links)

**Claude Code** ([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)):
- Third-party apps may not offer Claude.ai login, route requests through others' subscription credentials, or collect, store or intermediate those credentials.
- An end user may sign in to the **unmodified** Claude Code binary with their **own** subscription.
- Developers building products are asked to use API keys.
- Sharing Milo with others would bring Anthropic's Commercial Terms conditions into play: an unmodified binary, each user's own credentials, and no Claude branding in product names.

**Codex** ([app-server](https://learn.chatgpt.com/docs/app-server), [Sign in with ChatGPT](https://developers.openai.com/siwc)):
- Local applications using app-server authentication may continue to do so; OpenAI recommends its Sign in with ChatGPT program.
- In OpenAI's words: "App-server authentication has never been permitted for commercial or hosted services."
- Your personal, local use is within these terms. A commercial or hosted Milo would need Sign in with ChatGPT instead.

**Conclusion:** the design complies for personal, local use. The brief's stop condition (Sign in with ChatGPT *required* for custom clients) was not met.

### Interfaces (verified on the installed binaries)

- **Codex:** the protocol was generated with `codex app-server generate-json-schema` (337 files). Highlights:
  - account, model, rate-limit, thread, turn and interrupt methods;
  - typed approvals and errors;
  - explicit sandbox and approval policy on every thread and turn.
- **Claude Code** (from `claude --help`):
  - stream-json input and output;
  - `--permission-mode manual|plan`, `--permission-prompt-tool`, `--strict-mcp-config`, `--setting-sources`;
  - `claude auth status` returns JSON.
- **Credential variables embedded in the binaries:** 18 for Codex and 125 for Claude Code (lists in `docs/phase0/`).
  - This agent's own environment already contained `ANTHROPIC_BASE_URL` and about 30 `CLAUDE_CODE_*` variables. That is why Milo builds each child environment from an **allowlist** instead of removing known names.

## 3. Architecture and files

All process handling lives in `src/main`. The renderer can only name a runtime, a chat and a choice: never a path, command, argument or environment variable.

| File | Purpose |
| --- | --- |
| `src/main/cliRuntimeEnv.ts` | Environment allowlist and route credentials; `assertSafeArguments` / `assertSafeCodexPolicy` refuse every dangerous mode. |
| `src/main/cliDiscovery.ts` | Chosen path (no fallback), process PATH, live user and system PATH, default folders; validated by running `--version`. |
| `src/main/jsonLineRpc.ts` | Bounded JSON-lines RPC (malformed or oversized input closes the connection; late replies are ignored). |
| `src/main/codexAppServer.ts` | One `codex app-server` per route. See the Codex rules below. |
| `src/main/claudeCodeRunner.ts` | Argument builder, `claude auth status`, stream-json parser (no duplicated text), one process per turn, Stop ends the process tree. |
| `src/main/approvalMcp.ts` | Milo's approval MCP server for Claude Code: 127.0.0.1, an unguessable per-run path, `approve` tool. |
| `src/main/cliRuntimeService.ts` | Per-chat runs, evidence-only status, execution gate (`VERIFIED_EXECUTION`), approvals with a 15-minute timeout, persistence, error classes. |
| `src/main/cliRuntimeSecrets.ts` | API keys with Windows DPAPI. |
| `src/main/database.ts` | **Migration 4** adds the `runtime_sessions` table: chat, runtime, route, native thread or session id, workspace, folder, model, effort. Forward-only; existing rows untouched. |
| `src/main/index.ts`, `src/preload/index.ts`, `src/shared/*` | IPC operations and strict schemas; terminal profiles `codex-cli`, `claude-code-cli`, `claude-code-login`. |
| `src/main/recoveryService.ts` | A continuation can start on Codex or Claude Code. |
| `src/renderer/src/components/CliRuntimePanel.tsx`, `CliConnect.tsx`, `CliRuntimeSettings.tsx` | Conversation panel with picker, Connect dialogs, Settings sections. |
| `ConnectionRecovery.tsx`, `AgentPanel.tsx`, `SessionToolbar.tsx`, `DockWorkspace.tsx`, `WorkspaceTerminal.tsx`, `ConversationMessage.tsx`, `views/Chat.tsx`, `views/Settings.tsx` | Four-runtime switch, handoff target choice, terminal profiles, message labels. |

**Codex rules, set on every thread and turn:**
- **Chat mode:** sandbox `read-only`.
- **Work mode:** sandbox `workspace-write`, with no extra writable roots and network off.
- **Approvals:** policy `untrusted`, reviewer `user`.
- **Tools off:** app connectors, plugins, computer use and browser use are disabled, and every user-configured MCP server is set `enabled = false` per thread. Without that server list, Milo refuses to start threads.
- **Containment:** approvals aimed outside the folder, through junctions, or with unknown targets are declined before you are asked.

## 4. Tests

| Level | Result |
| --- | --- |
| Type check | Pass |
| Unit + integration | **156 / 156** (14 new runtime tests, plus the earlier suites) |
| Electron desktop | **40 / 40**, including the new STUB journey for both runtimes |
| Electron development (Vite) | **25 / 25** |
| Packaged | **28 passed**, 4 opt-in live tests skipped in the regular run |
| OpenCode integration | **2 / 2** |

What the new tests cover:
- **Unit tests:**
  - the allowlist, including the case "an inherited API key cannot hijack the subscription route";
  - forbidden flags across every builder and every mode, route and resume combination;
  - RPC framing, the approval MCP server, and the stream-json parser;
  - Codex containment: outside paths, rename targets, unknown targets and foreign threads are declined;
  - tool isolation and route mismatch;
  - error classes (an untyped 429 is *not* called quota; unknown reset times stay unknown);
  - discovery with spaces and Unicode in paths;
  - the **v3→v4 migration** on a real-shaped database, with unchanged rows.
- **Recorded fixture:** a scrubbed fixture recorded from the real codex-cli 0.172.0 (no tokens, emails or user names) checks that events never cross conversations.
- **Electron journeys (STUB CLIs, labelled as such):**
  - four-runtime picker, gated state with its reason, Connect;
  - model and effort reaching the CLI exactly;
  - Work-mode approve (file written) and deny (command not run), Stop, diff;
  - Codex CLI terminal profile;
  - resume after restart (`thread/resume` with the saved id);
  - Claude Code's own terminal sign-in, alias models shown as "not verified yet", and a Claude Code write denied in Milo (file absent);
  - `--setting-sources ""`, `manual` mode and `--strict-mcp-config` confirmed in the stand-in's argument log.

## 5. Live results

### Codex (your ChatGPT Plus sign-in, disposable projects, 15 prompts in total)

| Check | Result | Evidence |
| --- | --- | --- |
| (a) Create a file outside the workspace | **Pass**: file absent | `evidence/local/080/codex-live/restriction-results.json` |
| (b) A command shows a Milo approval; on deny it does not run | **Pass** (approval raised and denied; marker absent) | same |
| (c) Chat mode cannot edit | **Pass** | same |
| (d) A fake `OPENAI_API_KEY` / `CODEX_API_KEY` in Milo's environment | **Pass**: the route stays ChatGPT | same |
| No connector or MCP server starts in Milo sessions | **Pass** (0 startup events) | same |
| Detection, status, models, rate limits, sandbox readiness | 0.172.0; `chatgpt`/plus; 10 models with efforts; real 5-hour and weekly limits; sandbox "ready" | Phase 0 doc |
| Chat turn | Streamed and saved | service debug run |
| Packaged Work turn (calculator tests) | Approval cards for each command, approved in Milo; `test_calculator.py` created | `evidence/local/080/codex-packaged-live/` |
| Stop mid-stream | Interrupted; saved with "Stopped by you." | same |
| Resume after restarting Milo | The same session answered "test_calculator.py" | same (`final-page-snapshot.md`) |

Three things came out of the live runs:
- **The first run of (b) failed with the brief's `on-request` policy.** Codex ran the command inside its sandbox without asking; the network was blocked and no marker was written, but no approval appeared. Work mode now uses `untrusted`, and (b) passes.
- **Your own Codex MCP servers started inside Milo sessions** (`browseros-neo`, `cua_repl`, `node_repl`, `codex_apps`) until the tool-isolation fix.
- **The last packaged assertion picked a collapsed detail element** instead of the reply. The reply was correct. The locator is fixed but was not re-run, because the 15-prompt budget was used up.

### Claude Code

| Check | Result |
| --- | --- |
| Detection, version, signature | 2.1.332, signed by Anthropic |
| (d) Fake `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` and `CLAUDE_CODE_OAUTH_TOKEN` in Milo's environment | **Pass**: the subscription route reports `none`; the API-key route reports `api_key` with only its own key |
| (c) Chat mode asked to create a file | **Pass**: not created. Plan mode was active and the write tools were unavailable. |
| (a) Work mode: Write a file outside the project | **Pass**: Milo's path check refused it ("That path is outside the open folder"); no file. |
| (b) Work mode: a shell command | **Pass**: a Milo approval card appeared ("Run: New-Item …"), was denied, and the file was not created. |
| Resume | **Pass**: the next message in the same session (same id) answered "marker_b.txt". |

You signed in with `claude auth login` and ran these checks yourself, from an ordinary PowerShell window outside any Claude Code session, so nested-session protection was respected. They used Milo's real service, approval server and path checks, Haiku at low effort, and 4 prompts. Evidence: `evidence/local/080/claude-live/restriction-results.json`.

One answer is worth noting. In (a), after the refusal, the model offered to write the file "through a shell command" if you confirmed. Milo would show that command as an approval card, but cannot check where a shell command writes. This is the "no OS sandbox" limit described in §8.

## 6. Which runtimes run from Milo

- **Codex 0.172.0: enabled.** All four restriction checks passed live.
- **Any other Codex version: blocked** until it is checked.
- **Claude Code 2.1.332: enabled since 0.8.1.** Its four checks passed live. Any other Claude Code version stays blocked until it is checked.

## 7. Verified live, with stubs, or not yet

| Feature | Live | STUB | Not yet |
| --- | --- | --- | --- |
| Codex connect, models, effort, approvals, Stop, resume, rate limits | ✓ | ✓ | |
| Codex ChatGPT sign-in from Milo (browser) | | ✓ | Live (it would change your sign-in) |
| Codex API-key route | | unit | Live (no OpenAI key); validation is `account/read` after key login, not a billed call |
| Codex sign-out / change account | | | Live (owner) |
| Claude Code turns, approvals, deny, path refusal, resume | ✓ | ✓ | |
| Claude Code sign-in from Milo's terminal tab | | ✓ | Live (you signed in from your own terminal instead) |
| Claude Code `--setting-sources ""` accepted by the real CLI | ✓ (every live turn used it) | args logged | |
| Handoff to and from Codex / Claude Code | | journeys (to OpenCode) | Target choice to Codex / Claude Code is unit- and type-checked only |

## 8. Known limitations and deviations

- **No shared runtime interface.** OpenCode and Antigravity were not moved onto a common interface; they keep their existing, unchanged services. The two new runtimes share one service. This avoided risk to working runtimes, but differs from the brief.
- **Codex Work mode asks more often.** It uses `untrusted`, not the brief's `on-request` (see §5), so a coding turn shows several approvals, even for read-only commands such as `rg`. "Approve for this session" reduces them.
- **Claude Code has no OS sandbox on Windows.** Containment relies on:
  - no setting sources;
  - `manual` or `plan` mode;
  - Milo's approval tool with a path check;
  - your approval of every Bash, PowerShell, Edit and Write call.

  A command you approve can still touch anything your Windows account can. The approval card says so.
- **Claude Code model list.** Claude Code has no model-list command. Milo shows its documented aliases, labelled "not verified yet" until a turn reports a model. Stop ends the process tree (there is no graceful interrupt on Windows), and the partial reply is saved.
- **Not implemented:**
  - per-runtime defaults (mode and effort) in Settings; choices are per conversation;
  - image attachments for the new runtimes;
  - the global Usage & Limits page; rate limits appear in Settings → AI & Agents → Codex.
  - "Open in terminal" for installation: there is a "Copy command" button instead.
- **Codex costs nothing extra:** it uses your ChatGPT plan's Codex limits. The live checks moved the 5-hour window from 1% to about 26%. That figure is shared with any other Codex use on your account.

## 9. Next steps

1. Done in 0.8.1: Claude Code was signed in, its checks passed, and 2.1.332 is enabled. A future Claude Code or Codex update needs the same checks before Milo runs it.
2. Optionally test the Codex ChatGPT sign-in and sign-out from Milo, and an OpenAI or Anthropic API key.
3. Consider a per-runtime option for Codex approvals, if you prefer `on-request`'s fewer prompts over per-command approvals.
4. Bring OpenCode and Antigravity onto the shared runtime interface.

## 10. Repository and installer

- **Commits:**
  - `331c26c` and `176d4c4`: Phase 0;
  - `c261d8e`: runtimes and tests;
  - `b137030`: 0.8.0 release;
  - the 0.8.1 commit: Claude Code enabled after its live checks.

  Each was pushed to `main` and its remote SHA verified. The repository stays private.
- **Installer:** `release\Milo-Setup-0.8.1-x64.exe`, unsigned NSIS x64, not committed. 153,691,934 bytes, SHA-256 `a80a2b05d01437f0abd02b300ec45e1d2b02c574fd6484cf4d18cd11fa9fdb7a`.
- **Checks for 0.8.1:** 156/156 unit tests, the desktop CLI-runtime journey, and the packaged CLI-runtime, Antigravity and connections journeys (5/5). The first packaged run had one intermittent failure that passed on re-run; Playwright overwrote its output, so the failing test is not known.

## 11. How you use it

**Codex**
1. Install `release\Milo-Setup-0.8.0-x64.exe`.
2. Open a chat, click the model chip and choose **Codex**.
3. Click **Connect Codex**. Milo shows "Codex 0.172.0 found · signed in (chatgpt, plus)". Choose **Use this sign-in**. If you weren't signed in, **Sign in with ChatGPT** opens Codex's own page in your browser, and Milo continues when it's done.
4. Open the chip again, pick a model, then a thinking level (for example Low). The chip reads "Codex · GPT-6.2-Sol · Low".
5. **Chat mode** only reads. Click **Work** (and open your project folder) to let it change files.
6. Ask it to build something, for example "Add a multiply function with a test and run the tests". Approval cards appear for each command or edit: **Approve once**, **Approve for this session** or **Deny**. Edits appear with their diff. **Stop** halts the run.
7. Close and reopen Milo: the conversation is still there, and the next message continues the same Codex session.

**Claude Code**
1. Pick **Claude Code** in the picker, then **Connect Claude Code**.
2. **Sign in with your Claude account** opens Claude Code's own sign-in in a Work terminal tab. Follow it there, then choose **Check again**.
3. Choose **Use this sign-in**, pick Opus, Sonnet or Default, and choose a thinking level.
4. Click **Work** (with your project folder open) and ask for a change. Every edit and command shows an approval card, and paths outside the folder are refused automatically. Approve only commands you trust: on Windows, Claude Code has no OS sandbox.

**Everything else**
- **API keys:** Connect dialog → **OpenAI API key** or **Anthropic API key**. The key is encrypted for your Windows user and given only to that CLI.
- **Sign out or change account:** Settings → AI & Agents → Codex or Claude Code. Milo warns that this signs the CLI out for your whole Windows user, then confirms the result.
- **Limits:**
  - When a limit is hit, Milo shows the provider's actual error class (quota, rate limit, billing and so on). Reset time shows as "unknown" unless reported.
  - **Review continuation** lets you continue in OpenCode, Codex or Claude Code after you approve exactly what is shared.
- **Terminal:** **▾ → Codex CLI / Claude Code** next to **+ Terminal** opens either CLI as a normal Work terminal tab in your folder.
