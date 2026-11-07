# Milo v0.4.0 — OpenCode integration report

Status: **implemented and partially verified**. The definition of done is not fully met: the real provider transport reports `SELF_SIGNED_CERT_IN_CHAIN`, so no successful live coding response, approved live file edit, live tool execution or successful live follow-up is claimed. Mock tests and real local-service protocol tests are identified separately below. Certificate validation was not disabled and no paid fallback was used.

## Implementation

- Installed-CLI detection and compatible-version reporting; managed, authenticated loopback service with dynamic port, owned PID/version health checks, anonymous rejection, timeouts, owned-process cleanup, connection reuse and bounded crash reconnect.
- Real workspace-scoped provider/model/agent discovery. Explicit model selection, no automatic substitution, persistent per-session choices, setup/error/retry states and official setup link.
- Real session creation and prompt submission through the first-party v2 HTTP client. SDK events trigger coalesced canonical message reconciliation; existing chat bubbles display assistant text and structured tools. No terminal scraping or TUI automation.
- OpenCode controls in the existing Working Mode, Chats and Agents views. Saved provider history is distinct from local notes. Main-process IPC remains narrow, validated and sender-checked; credentials never reach the renderer.
- Actual pending permission requests with operation, targets, agent/session, workspace and risk information. Allow once/Deny use the real reply endpoint. Exact provider-supplied read/edit patterns can be remembered only by explicit selection; broad patterns and shell persistence are blocked.
- Actual interrupt requests and confirmed backend status; delayed/failed aborts remain unconfirmed. Shutdown stops/disconnects only Milo-owned resources.
- Additive schema v2 stores local project/chat/workspace and provider/model/agent/original remote IDs, directory, state, timestamps, event IDs, events and available usage. v1 data is preserved. Resume never silently recreates a missing session or replays a prompt.
- Existing file revision/conflict protection retained. Provider filesystem/tool/execution changes and diff summaries refresh explorer/Git. Changed-file entries open directly in Monaco from Working Mode. Unsaved user edits remain protected by Reload/Compare/Keep editing and explicit overwrite.
- Actual session tokens/cache/cost are displayed when returned. Subscription remaining quota says **Not exposed by provider**.
- Version 0.4.0; identity `dev.milo.desktop`, product name, `%APPDATA%\Milo`, installer configuration and disabled publishing remain unchanged.

## OpenCode version, client decision and readiness

Detected **OpenCode 2.0.32**, from the native executable delegated to by the installed npm shim. Milo invokes the native executable with argument arrays and never shell-evaluates a shim. This adapter supports the 2.0.x API; no OpenCode installation/update/downgrade was performed.

The requested preference, `@opencode-ai/sdk`, targets the legacy v1 API and its v1 documentation. The installed v2 CLI has different session/permission contracts. Milo therefore pins the installed version's first-party **`@opencode/client@2.0.32`** Promise HTTP client. `@opencode/sdk` v2 is an in-process host, which would duplicate the installed CLI rather than connect to its managed service. The package is publicly published; its README calls it a private generation target. The public Promise entrypoint and matching generated HTTP types are used, with an exact client pin. Compatibility was actually verified with CLI 2.0.32; other accepted 2.0.x patches have not been tested here. No replacement runtime agent is involved.

Versioned primary references inspected:

- [First-party v2 HTTP client](https://github.com/anomalyco/opencode/blob/v2.0.32/packages/client/README.md).
- [v2 managed server process](https://github.com/anomalyco/opencode/blob/v2.0.32/packages/cli/src/server-process.ts).
- [v2 environment contract](https://github.com/anomalyco/opencode/blob/v2.0.32/packages/cli/src/env.ts).
- [v2 server authentication](https://github.com/anomalyco/opencode/blob/v2.0.32/packages/server/src/auth.ts).
- [Official permissions](https://opencode.ai/docs/permissions), [configuration](https://opencode.ai/docs/config), and the brief's [SDK](https://opencode.ai/docs/sdk)/[server](https://opencode.ai/docs/server) references.

The service must hydrate `location.get` for the selected directory before listing configuration. It then exposed **51 enabled/nondeprecated model entries**, with **Build** and **Plan** agents, from configured providers including Google, Vertex and NVIDIA. These are real catalogue results; catalogue availability does not establish that authentication or provider TLS transport works.

Two harmless requests were attempted in fresh disposable folders using models reporting zero input/output price. NVIDIA `minimaxai/minimax-m3.1-flash` accepted the prompt but did not complete within 60 seconds. A discovered Google Gemma model started an empty assistant message and repeatedly emitted `session.retry.scheduled` with `provider.transport` / `SELF_SIGNED_CERT_IN_CHAIN: self signed certificate in certificate chain`. It was interrupted after 45 seconds. No tools/files were requested. No model fallback, key extraction, Jev key, other runtime agent, certificate bypass or global permission weakening was used.

Provider authentication remains **unverified beyond catalogue discovery**, because TLS prevents a completed request. Correct the provider/host's certificate trust configuration and, if required, authenticate using official OpenCode setup. Milo now surfaces retry errors in the session instead of leaving a silent empty response.

Evidence: [sanitized live result](evidence/v0.4.0/live-provider.json), [real protocol result](evidence/v0.4.0/real-protocol.json).

## Session and permission architecture

`OpenCodeConnection` starts `serve --stdio --hostname 127.0.0.1 --port 0` in the selected canonical workspace. It consumes the supported JSON URL packet, supplies a random supported server password, verifies ownership and authentication, and retains credentials in main memory only. The documented stdio lease closes the owned service. Other OpenCode services are neither adopted nor terminated.

`AgentService` projects safe discovery data, enforces explicit selections and workspace/session ownership, applies session rules, consumes SDK SSE, and reconciles the latest 200 remote messages with stable provider-derived IDs. It does not concatenate raw token deltas, so replay/out-of-order notifications cannot duplicate messages. Reconciliation is coalesced at 120ms with a 2-second fallback; renderer snapshots have revision cursors. Event deduplication is capped at 2,000 IDs, visible activity at 50 and stored activity at 500 per session. Token writes are throttled to roughly one per second, with final/forced saves. Provider reasoning is not stored or shown. Error projection excludes raw response/header objects.

Session rules ask for filesystem/search/edit/shell, deny unsupported tools/subagents and external directories, and preserve configured and agent deny rules. Read/edit paths receive canonical workspace validation before approval; traversal, junctions, `.git` and `.env` targets are blocked. Remembered approval is limited to exact safe provider-supplied read/edit patterns. The actual pending request is fetched again before replying, so a stale dialog cannot authorize a different operation. Closing the dialog denies it.

**Provider approvals are not an OS sandbox.** An approved shell command executes with the Windows user's normal permissions and may act outside its initial directory or launch children. Recent projects do not supply context or access grants to the agent. Strong process isolation and hostile-tool auditing remain future work.

Saved chats remain in Milo's existing database/search/message system. Local note IPC rejects bound agent chats. An active selected chat is disconnected before local deletion; OpenCode retains its own provider-side session. Changing a bound chat's project requires an explicit new session. Restart requires Resume saved session, then fetches the original remote session and history. Missing sessions/models are reported; nothing is substituted.

## Verification

Existing pre-change baseline passed: **22 unit, 6 desktop, 1 development and 2 packaged tests**. See [baseline](evidence/v0.4.0/baseline.json). Historical v0.3 evidence was preserved.

**Final results: TypeScript passed; 32/32 unit, 1/1 real installed-protocol, 8/8 desktop, 2/2 development and 3/3 packaged tests passed, with zero skipped/flaky/unexpected results in the final UI runs. The real native resume journey also passed 3/3 consecutive repetitions after the readiness fix.** See [structured verification](evidence/v0.4.0/verification.json). Live model coding remains partially verified for the separate reason above.

| Coverage | What is actually exercised |
| --- | --- |
| TypeScript | Main, preload, shared contracts, renderer and tests |
| Unit/repeatable mocks | Missing/incompatible executable; startup failure; strict IPC; catalogue selection/no fallback; session/prompt; progressive snapshots; tools; stable IDs; real reply method dispatch once/deny/exact persistence; protected paths; malformed/duplicate events; usage; unavailable service; provider error; delayed abort; persistence; missing original session |
| Additive migration | A real v1 database containing a project, pinned chat and settings migrates to v2 without losing them; all original repository/workspace regressions remain |
| Real installed CLI, no model request | Authentication is enforced; duplicate connection is reused; real create/get/update/messages/diff/active/permission APIs; once/deny replies; external-directory deny; kill only the owned service to test crash reconnect; database close/reopen and same remote ID resume |
| Mock native UI | Explicit selectors, response/tool rendering, provider permission dialog, cancel-default Deny and stopped status; screenshots say mock in their evidence path |
| Real native UI | Discover actual model metadata; create a real empty session, open it in Chats, disconnect/resume, close/reopen Milo and resume the same ID; no model prompt |
| Vite development | Real installed-CLI connection/create/resume plus full editor/terminal/Git journey |
| Packaged Windows | Runs `release/win-unpacked/Milo.exe` at `milo://app/index.html` without Vite; real CLI discovery/create/resume; persistence/theme/window security and Monaco/PowerShell/Git regressions |
| Live model | Prompt accepted; retry/error events observed; provider TLS prevented completion. This is **not** successful live coding or approved file-modification evidence |

The original theme assertion expecting a disabled placeholder was updated for the implemented selector. Repeated resume tests exposed a transient empty catalogue immediately after restarting OpenCode. Discovery now retries for up to five seconds and waits for the saved model before classifying it as unavailable; it never substitutes a model. Final repeat and release results are recorded in verification. A later combined development run timed out while recreating Vite; the same workspace journey passed alone. Development tests now share one worker-owned Vite server, matching normal pnpm dev, while each Electron app/data directory stays isolated. No timeout was raised or failing check removed. No live successful file change is inferred from a mock or ordinary filesystem regression.

Raw command logs stay ignored under `artifacts/local`; no logs, databases, credentials, dependencies or binaries are committed. Screenshots and small structured non-secret results are under `evidence/v0.4.0`.

## Packaging and installer

Installer: `C:\Users\gvnag\Documents\ChatGPT\Milo\release\Milo-Setup-0.4.0-x64.exe`.

Runnable packaged application: `C:\Users\gvnag\Documents\ChatGPT\Milo\release\win-unpacked\Milo.exe` (retain the whole folder).

Final installer SHA-256: `bc8304c76b9a6357c6eac0a3eb46e0add63610e5c39f98a5f1ee04138114529d` (153,349,902 bytes).

NSIS remains assisted, per-user, without elevation, with existing shortcut ownership guards and user-data preservation. Builds remain **unsigned development artifacts**. No update service, publishing or production auto-update was activated. The existing node-pty Node-API prebuild and bundled ConPTY DLL are verified under Electron 45.2.3 / Node 24.22.2 / ABI 150 / N-API 10. A source rebuild is not claimed; the previous Visual Studio C++ toolchain limitation remains. Vite retains its existing large-chunk warning for bundled editor code.

The guarded Install command was run and refused before changes: **an existing Milo installation, shortcut or test target exists** (the known Start Menu Milo shortcut remains). Nothing was overwritten or uninstalled. **Installation and uninstallation of v0.4.0 were not verified.** Successful package construction and unpacked packaged execution are separate results.

## Exact remaining live manual test

1. Close Milo. Verify `opencode --version` reports a compatible 2.0.x CLI. Fix certificate trust through trusted host/provider configuration; retain TLS validation. Complete official OpenCode provider setup if needed, and verify a harmless request in OpenCode itself.
2. Create a **new disposable** folder such as `%TEMP%\milo-v04-manual-<unique>`. Initialize it with `git init`; create `index.js` containing `export const sum = (a, b) => a - b;` and `check.mjs` containing an import plus an assertion that `sum(2, 3) === 5`. Use an ESM `package.json`. Do not use Milo's source or a personal repository.
3. Launch packaged `Milo.exe` with no Vite server. Working Mode → Open Folder → choose that disposable folder. Connect OpenCode. Verify version/status and choose an already configured available zero-price/low-cost model explicitly, Build agent and matching Milo project. Create session.
4. Submit: “Read index.js and check.mjs, fix sum, then run node check.mjs. Ask for every edit and shell operation. Stay in this workspace.” Check progressive text, tool names/status and actual read targets.
5. Deny the first edit request. Verify the file remains unchanged and the backend receives denial. Send a follow-up allowing a retry; choose Allow once on the exact expected edit. Deny unexpected/outside/protected requests. Leave Remember unchecked. Approve only the expected `node check.mjs` shell request.
6. Inspect changed-file summary and open `index.js` in Monaco. Verify `+` replaced `-` on disk and the test exits successfully. Confirm explorer/Git refresh. Keep a deliberately unsaved local buffer during a follow-up external edit; verify conflict notice, Compare, Keep editing and cancel preserve it. Reload only after explicit review.
7. Start a bounded follow-up task and click Stop. Verify actual interrupt acknowledgement/backend inactive status before treating it as stopped. Retry/reconnect if abort is unconfirmed; do not infer cancellation from an animation.
8. Close Milo normally, reopen the same packaged app/workspace and Resume saved session. Verify the same remote session ID and original model/provider/agent, restored history and a successful follow-up. Delete only a test provider session to verify honest missing-session handling if desired; never substitute a new ID.
9. Repeat the connection/prompt/permission/cancel journey under `pnpm dev`. Exercise Home, Notes, Projects, Search, all themes/reduced motion, editor saves/conflicts, terminal resize/close and Git. Do not force installer tests past the existing guard.
10. Record provider/model, actual response, explicit permission decisions, disk diff, test result, cancellation and original-ID restart evidence. Only then mark live coding verified. Remove only the disposable test files after review.

## Known limitations and v0.4.1 recommendation

- Live responses, actual model-driven tools/approved edits and successful live follow-ups remain blocked by provider TLS on this host. This is the primary unfinished verification requirement.
- Only installed OpenCode v2.0.x is supported by this adapter. v1/other majors produce a compatibility error rather than running guessed APIs. OpenCode is not bundled or auto-updated.
- One managed service, selected workspace and active session at a time. No other runtime agents, orchestration, browser automation, account pooling or context transfer.
- Discovery is configuration availability, not proof of provider authentication. Quota is unknown; cost/token values reflect OpenCode's reports only.
- UI reconciliation shows 200 recent remote messages and 100 workspace sessions. Earlier saved messages remain in SQLite; pagination/archive management is future work. Activity is bounded but user chat history is intentionally retained.
- Provider permissions/approved shell commands are not OS isolation. Existing project/global OpenCode configuration remains OpenCode-managed. Secret-like diagnostics are filtered, but user-written code/conversation content is plaintext and should not be used to store credentials.
- Unsaved buffers remain memory-only on a crash, as in v0.3. No automatic Git commit/push, update channel or distribution is enabled.
- Unsigned binaries and the guarded existing-installation path still need release signing and upgrade/install/uninstall verification in an isolated Windows account/VM.

Recommended v0.4.1: resolve trusted provider transport, complete the exact live coding matrix, add wider v2 compatibility/recovery soak coverage, history pagination and clearer provider authentication health, then isolated installer-upgrade and stronger tool/process containment checks. Do not broaden to more agents until this single integration is live-verified.

## Git delivery

The existing `master` checkout was clean at baseline and already contained `3347d18` / `ffee9f5`. Author identity was verified. No Git remote is configured, so no push was attempted. Implementation and verification changes are committed locally; the final delivery record below identifies the implementation commit. Release binaries remain ignored, available at the paths above.

Implementation and verification commit: `1e56c0e1772a461bad5dca4604612a75ce18ef89` on `master`. The following documentation-only commit records this hash; it changes no runtime code or packaged artifact. No remote/push exists.
