# Phase 0: Codex CLI and Claude Code CLI as Milo runtimes

Date: 2026-11-25. Machine: Windows 11 (build 26300), Milo 0.7.7 at commit `c30a271`.

**Status: STOPPED at Phase 0.** Neither CLI is installed, so the brief's version, protocol and containment items cannot be verified against installed binaries, and the brief says not to code from memory. Policy findings are below. Both need the owner's decision before implementation starts.

Policy text is paraphrased, with links, except for one short verbatim line. Read the linked pages for the exact wording. The pages were fetched on 2026-11-25. Some OpenAI pages redirect (HTTP 308) from developers.openai.com to learn.chatgpt.com.

## 1. Installed CLIs on this machine

| Check | Codex | Claude Code |
| --- | --- | --- |
| `codex` / `claude` on the process PATH | Not found | Not found |
| Live user and system PATH (registry) | Not found | Not found |
| npm global packages | None | None |
| WinGet packages / links | None | None |
| `%USERPROFILE%\.local\bin`, `%LOCALAPPDATA%\Programs`, Program Files | None | None |
| Related software that **is** installed | Codex **desktop app** from the Microsoft Store: `OpenAI.Codex` 26.1120.6357.0, plus `OpenAI.CodexPrimaryRuntime` 26.1123.915.0. A `%USERPROFILE%\.codex` folder exists. | Claude **desktop app** from the Microsoft Store: `Claude` 6.28899.6.0. A `%USERPROFILE%\.claude` folder exists. |

Milo will **not** use binaries inside these desktop apps' package folders (`C:\Program Files\WindowsApps\…`). They are internal parts of other applications, not CLIs the user installed, so using them would break rule 1 of the brief (official, user-installed, unmodified CLIs). Credential files in `.codex` and `.claude` were not opened. Only directory names were listed.

Other prerequisites: Node.js 24.19.0 and Git for Windows (`C:\Program Files\Git\bin\bash.exe`) are present.

**Consequence:** items 1–3 and 5 of Phase 0 (exact versions, the generated app-server JSON schema, `claude --help`, Windows sandbox behavior, the complete list of credential-override environment variables) cannot be verified. Recorded fixtures for the parsers cannot be captured either.

## 2. Official install commands (Windows)

- **Claude Code** ([setup](https://code.claude.com/docs/en/setup)):
  - Native installer in PowerShell: `irm https://claude.ai/install.ps1 | iex`
  - Or WinGet: `winget install Anthropic.ClaudeCode` (no auto-update).
  - No administrator rights are needed. Windows 10 1809+ is required.
  - Git for Windows is recommended for the Bash tool; without it Claude Code uses its PowerShell tool.
  - The free claude.ai plan does not include Claude Code.
- **Codex CLI** ([CLI page](https://learn.chatgpt.com/docs/codex/cli)):
  - The page has a Windows tab, but its content did not come through the text fetch, so the official Windows command is **not yet confirmed**.
  - The macOS/Linux standalone installer is `curl -fsSL https://chatgpt.com/codex/install.sh | sh`.
  - Get the Windows command from the rendered page. Do not assume an npm package name or WinGet ID.

## 3. Interfaces documented by the providers (docs only, not verified against a binary)

### Codex app-server ([docs](https://learn.chatgpt.com/docs/app-server))

- **Purpose:** the interface that powers rich Codex clients and deep integrations in your own product. For automation and CI the docs point to the Codex SDK instead.
- **Transport:** started with `codex app-server`. Default transport is stdio JSON lines; WebSocket and Unix socket are also listed.
- **Startup:** `initialize` (with `clientInfo`: name, title, version), then `initialized`.
- **Threads:** `thread/start`, `thread/resume`, `thread/list`.
- **Turns:** `turn/start`, `turn/interrupt`.
- **Notifications** include `item/started`, `item/completed`, `item/agentMessage/delta` and `turn/completed`.
- **Approvals:** the server sends `item/commandExecution/requestApproval` and `item/fileChange/requestApproval`. Decisions include accept, accept-for-session, decline and cancel.
- **Account methods:**
  - `account/read`
  - `account/login/start`, with types `apiKey`, `chatgpt` (browser) and `chatgptDeviceCode`
  - `account/login/completed`, `account/login/cancel`, `account/logout` and `account/updated` (which carries the auth mode and plan type)
  - `account/rateLimits/read`, `account/usage/read`
- **Models:** `model/list`.
- **Sandbox policies:** read-only, workspace-write, external sandbox and danger-full-access. Approval policies include on-request and never. On Windows, `windowsSandbox/readiness` should be called before setup.
- **Schema:** `codex app-server generate-json-schema` generates a JSON Schema bundle. It must be run on the installed version before coding.
- **Windows sandbox** ([docs](https://learn.chatgpt.com/docs/windows/windows-sandbox)):
  - Codex runs natively in PowerShell with a Windows sandbox.
  - Implementations: MXC (recommended, Windows 11 24H2 build 26100.9278+), elevated, and unelevated (weaker).
  - This machine (build 26300) should qualify for MXC, but that is unverified.
- **Credentials** ([auth docs](https://learn.chatgpt.com/docs/auth)):
  - Sign-in is either through ChatGPT (usage covered by the ChatGPT plan) or with an API key (billed through the OpenAI Platform account at API rates).
  - Credentials are stored according to `cli_auth_credentials_store`: file (`auth.json` under `CODEX_HOME`), keyring, auto or ephemeral.
  - Variables seen in the docs: `OPENAI_API_KEY` (used with `codex login --with-api-key`), `CODEX_ACCESS_TOKEN`, `CODEX_HOME`, `CODEX_CA_CERTIFICATE`, `SSL_CERT_FILE`.
  - **The complete override list is not verified.** It needs the installed version.

### Claude Code headless ([headless](https://code.claude.com/docs/en/headless), [CLI reference](https://code.claude.com/docs/en/cli-reference), [authentication](https://code.claude.com/docs/en/iam))

- **Print mode:** `claude -p` with `--output-format stream-json` (plus `--verbose`, and `--include-partial-messages` for token streaming) and `--input-format stream-json`.
- **Sessions:** `--resume <id>`, `--continue`, and `--session-id <uuid>` (seen only in a summary).
- **Model and effort:** `--model` (alias or full name) and `--effort` (`low` … `max`).
- **`--permission-mode`:** default, acceptEdits, plan, auto, dontAsk, bypassPermissions, manual. In recent versions `-p` starts in Manual mode when no mode is set.
- **Approvals:** `--permission-prompt-tool mcp__<server>__<tool>` sends approvals to an MCP tool that Milo would provide. `--permission-prompts none` denies instead of waiting.
- **Tool rules:** `--allowedTools` / `--disallowedTools` take permission rules, and `--settings` takes a settings file or JSON.
- **Auth status:** `claude auth status` prints JSON and exits 0 when signed in, 1 when not. The `authMethod` values are `none`, `claude.ai`, `oauth_token`, `api_key`, `api_key_helper` and `third_party`. This lets Milo read status without touching credential files.
- **Stopping:** SIGINT ends the turn; SIGTERM exits with code 143.
- **Credential precedence** (documented):
  1. Cloud provider switches: `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, `CLAUDE_CODE_USE_FOUNDRY`
  2. `ANTHROPIC_AUTH_TOKEN`
  3. `ANTHROPIC_API_KEY`. In `-p` mode it is always used when present, so it silently overrides a subscription.
  4. The `apiKeyHelper` setting
  5. `CLAUDE_CODE_OAUTH_TOKEN`
  6. `ANTHROPIC_PROFILE` and federation variables
  7. Subscription sign-in from `/login`

  `ANTHROPIC_BASE_URL` reroutes requests. The subscription route must therefore remove items 1–6 and `ANTHROPIC_BASE_URL`, and must also neutralise `apiKeyHelper`. Because `apiKeyHelper` is a *setting*, not an environment variable, Milo needs a settings override as well as an environment allowlist.
- **Bare mode:** `--bare` never reads OAuth credentials or the keychain, so it suits the API-key route only.
- **Windows:** credentials live in `%USERPROFILE%\.claude\.credentials.json`, which Milo must never read.

## 4. Policy re-check

### Claude Code ([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance))

- Subscription sign-in (OAuth) is meant for people who buy Claude subscription plans and for ordinary use of Claude Code and Anthropic's own apps.
- Third-party developers may not offer Claude.ai login in their apps or route requests through Free/Pro/Max/Ultra credentials on behalf of their users. They may not collect, store or intermediate Claude.ai credentials or session tokens.
- Developers building products that interact with Claude, including through the Agent SDK, *should* use API keys (Console or a cloud provider).
- The page also says these rules do not prevent an end user from signing in to the **unmodified** Claude Code binary with their **own** subscription, including where a platform hosts Claude Code.
- Offering or running Claude Code inside a product or service needs Anthropic's Commercial Terms, with these conditions:
  - the binary must be unmodified and run as published;
  - its built-in sign-in methods must not be removed;
  - each end user uses their own subscription, API key or cloud credential, billed to them; usage must not be paid for, resold or intermediated;
  - the product may say in plain text that it runs Claude Code, but may not use Claude Code or Anthropic names or logos in its own product, feature or company names.
- For questions about which sign-in methods are permitted, the page directs readers to Anthropic sales.

**Assessment.** The brief's design does not conflict with these terms for the owner's personal use on their own machine:
- unmodified binary installed by the user;
- sign-in only inside Claude Code;
- Milo never touches credentials;
- an API-key route as an alternative.

The page does not directly address a personal desktop app driving `claude -p`, so this is a reading of the text, not a ruling. **If Milo is ever shared or distributed,** the Commercial Terms conditions above apply, and the runtime label should read as plain description ("runs Claude Code"), not as Milo branding.

### Codex ([app-server](https://learn.chatgpt.com/docs/app-server), [Sign in with ChatGPT](https://developers.openai.com/siwc))

- The app-server page says local or open-source applications already using app-server authentication can continue to do so. It recommends migrating to Sign in with ChatGPT (SIWC) so users get more control over and visibility into their usage.
- It also states plainly: *"App-server authentication has never been permitted for commercial or hosted services."*
- SIWC is OpenAI's program for third-party apps. The app owns the OAuth token and passes it to an app-server child process. It has a partner waitlist and preview limitations (Responses API only, several tools and parameters unsupported).
- The pages do not say SIWC is *required* for a personal local client.

**Assessment.** The brief's STOP condition ("OpenAI requires custom clients to use SIWC") is **not met** for personal, local, non-hosted use. But the ChatGPT-sign-in route is **not permitted** if Milo becomes a commercial or hosted service; such use would have to move to SIWC (registered client, waitlist), which the brief says not to do without the owner's approval. The OpenAI API-key route is unaffected.

## 5. Containment feasibility (from documentation; to be verified live)

- **Codex:** workspace-write sandbox plus on-request approvals. On Windows this relies on the native Windows sandbox (MXC, elevated or unelevated). Whether MXC is available and the setup works must be checked on the installed CLI with `windowsSandbox/readiness`.
- **Claude Code:** no OS sandbox guarantee on Windows was found in the docs. Containment would rely on:
  - permission mode `default` (or `manual`);
  - deny rules for paths outside the workspace;
  - a Milo-provided `--permission-prompt-tool`, so that every edit and command is approved in Milo;
  - a path check inside that approval tool.

  This is approval- and rule-based containment, not a sandbox.

## 6. What is needed to continue

1. **Install both CLIs** with the official commands (§2), as the owner, and sign in once inside each CLI. Milo must not install them silently, and these steps were not taken on the owner's behalf.
2. **Confirm the use scope:** Milo is for the owner's personal, local, non-commercial use. That keeps the Codex ChatGPT route and the Claude subscription route within the terms quoted above. If Milo will be shared or sold, the subscription routes need redesign (API keys only, or SIWC / Commercial Terms).
3. Then Phase 0 resumes with the installed versions:
   - `--help` and generated schemas;
   - the full environment-override lists;
   - Windows sandbox readiness;
   - recorded, secret-scrubbed protocol fixtures.

   Implementation follows from there.
4. **Live checks of Claude Code from this agent session may hit nested-session protection** (this agent itself runs inside Claude Code). Per the brief, those checks would then run from packaged Milo or be left to the owner, without bypassing the protection.
