# Milo v0.4.1 — OpenCode session controls and provider discovery

Status: **implemented, packaged and partially verified end to end**. Real OpenCode model/mode/variant switching, same-session persistence and real tool approvals are verified. The latest NVIDIA inference probe timed out, so successful live NVIDIA coding remains unverified. TLS validation stayed enabled. No other runtime agent, Jev integration, paid fallback or account pool was introduced.

## Delivered behavior

The existing composer/workspace now has one compact OpenCode toolbar for primary mode, searchable model, model-specific effort and reported account/profile. Build, Plan and configured primary-capable custom agents use real backend choices; subagents are excluded. Model, mode and effort remain independent, persist with the original remote session, and are read back from the backend after switching. Configured agent model defaults are displayed without silently changing the explicit session model. Unsupported or missing combinations require repair in the same conversation.

The model dialog includes search, provider filters, This Project, All Models, Ready to Use, Connected Models, Setup Required, Favorites, Recently Used, exact selectable/API model IDs, capabilities, reported pricing, auth methods and public profile identities. Favorites and the latest 100 selections persist. Results are paginated at 60; the renderer does not receive the entire broader catalogue every poll. Default is normalized from OpenCode's literal `default`; actual `none` remains distinct. Variants only come from the selected project's real model configuration.

Configure & Select stages the requested model while preserving the current selection. It launches official native `auth login <integration> --standalone` in a separate interactive console. Refresh confirms the exact requested model is enabled before selection. Cancel preserves the previous model; credentials already saved in OpenCode remain there. Manage profiles delegates to native `auth switch <integration> --standalone`. Milo never captures console input/output or calls credential-list/raw-config APIs. Public connection metadata is the only source of account labels/types/IDs. Inactive account enumeration, per-session billing identity, automatic rotation and account pooling are not exposed or implemented.

Test Connection requires an explicit usage checkbox. It sends one short prompt in an owned temporary session with all tools denied; OpenCode may include project instructions. Cancellation requests a real interrupt, removes only that test session when inactive, or closes only the managed service when abort cannot be confirmed. Original chat/configuration is preserved. Credentials, TLS, network, quota/model failures and successful inference are separate results. Last successful verification time remains visible after failure. Public credential/config changes invalidate current readiness while preserving historical results; old response reconciliation cannot overwrite a later failed test.

Each assistant response persists its actual provider/model/primary-agent/variant. User submission configuration is keyed by OpenCode's returned prompt ID. Later switches do not relabel old messages. Profile-at-submission is public connection metadata, not a claim about the provider's billing account. Schema v3 adds nullable variant/execution fields and a submissions table; real v1/v2 migration preservation tests pass. Existing layout, themes, notes, editor conflict protection, terminal and security boundaries are retained.

## Installed interfaces and ACP evaluation

Tested native CLI: **OpenCode 2.0.32**. First-party Promise HTTP client: **@opencode/client 2.0.32**, pinned exactly. The installed generated types were inspected for `provider.list`, `model.list`, `agent.list`, `integration.list`, `session.switchAgent`, `session.switchModel`, canonical session/message readbacks and configuration/provider/model/agent/credential events. No guessed legacy `/provider/auth` or `/config/providers` route was added. Effective global plus agent permissions are available in `AgentInfo.permissions`; raw configuration and credential endpoints are intentionally unnecessary.

The brief's preferred `@opencode-ai/sdk` targets the legacy v1 API. The v2 `@opencode/sdk` is an in-process host, while Milo controls the already installed CLI's authenticated loopback service. The public client README describes a private generation target, so compatibility is claimed for the exact version actually tested, not every future OpenCode patch.

The installed `opencode acp --help` and official ACP documentation were inspected: ACP provides stdin/stdout JSON-RPC and session config options for model/effort/mode. Existing typed HTTP calls already prove the required behavior, so no second transport replaced the working integration. No actual ACP inference/session execution is claimed.

References inspected: [models](https://opencode.ai/docs/models), [agents](https://opencode.ai/docs/agents), [providers](https://opencode.ai/docs/providers), [SDK](https://opencode.ai/docs/sdk), [ACP](https://opencode.ai/docs/cli/acp), [first-party v2 client](https://github.com/anomalyco/opencode/blob/v2.0.32/packages/client/README.md), [official public catalogue](https://models.dev/api.json). Local installed generated types are the actual method contract used.

## Discovered models and readiness

The final disposable-project inventory reports **103 project model entries**, **8,830 combined discoverable entries** and primary agents **Build / Plan**. Full safe project IDs, variants, capability and enablement facts are in [discovery.json](evidence/v0.4.1/discovery.json). The packaged public snapshot contains **8,943** models retrieved on **2026-11-07**; broader entries are filtered to installed integration IDs and overlaid by project choices, so these counts deliberately differ. Refresh uses a fixed HTTPS source with validation on, redirect refusal, a 20-second timeout and size/count bounds; failed refresh retains the dated last-good public metadata.

The actual final inventory reports NVIDIA key authentication and Google environment-based authentication as configured. No environment value or raw credential was read. Other integrations are checked individually and may be catalog-only, auth-required or unknown; they are not all assumed unconfigured. Local/custom/credential-chain providers can be project-configured without a reported saved account, which is shown as unknown auth metadata rather than fabricated credentials. Authentication presence is never proof of inference success.

| State | Meaning |
| --- | --- |
| CATALOG_ONLY | Public discoverable entry without an enabled project model |
| AUTH_REQUIRED | Native metadata reports missing/rejected authentication |
| CONFIGURED | Enabled project model, with no current successful inference proof |
| VERIFIED | A real inference succeeded; timestamp and tested variant shown |
| DISABLED | Provider or model explicitly disabled |
| UNAVAILABLE | Deprecated/model-access/quota failure or unavailable projected choice |
| CONNECTION_ERROR | TLS/network/transport failure, independently of configured auth |
| UNKNOWN | Required public metadata could not be established |

Ready to Use includes configured/verified project models; Connected Models means reported connection metadata, not successful reachability. Prices are reported catalogue values (first project cost tier when tiered), not subscription balance, a billing guarantee or remaining quota.

## Backend execution evidence

| Test | Actual result |
| --- | --- |
| NVIDIA `google/gemma-4-31b-it` | Native variants `none`, `thinking`; reported zero input/output price |
| NVIDIA `google/diffusiongemma-26b-a4b-it` | Native variants `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`; reported zero input/output price |
| Real NVIDIA session controls | Build to Plan, model A to B, variant to Default and back; original remote ID preserved, including disconnect/resume |
| Latest explicit NVIDIA inference | 45-second bounded test ended CONNECTION_ERROR/network timeout; authentication still configured; no success, no fallback |
| TLS separation | Known prior `SELF_SIGNED_CERT_IN_CHAIN` remains a TLS connectivity error; message/cause-code tests and mock UI verify it does not become an API-key error |
| Real OpenCode + local HTTP mock | Actual wire model `fixture-wire-id`, low/high `reasoning_effort` fields and body markers observed; real custom primary agent system configuration changed |
| Real Build tool execution + HTTP mock | Runtime emitted real read/edit tool calls, two real Allow once replies, disposable file changed `before` to `after` |
| Real Plan tool execution + HTTP mock | Read required one real approval; attempted edit denied by native Plan configuration; disposable file remained `before` |
| Response attribution | Same session retained Build/low and custom/high histories after subsequent switches |

The HTTP mock uses a synthetic process-only credential and records no authorization headers. It proves real OpenCode request construction, tools and permissions, not an intelligent live model response. See [wire evidence](evidence/v0.4.1/mock-provider-wire.json), [NVIDIA evidence](evidence/v0.4.1/nvidia-live.json) and [real protocol](evidence/v0.4.1/real-protocol.json). TLS was never disabled, no provider setting was silently rewritten, and no other paid model was substituted.

## Verification and packaging

Final structured results, artifact size/hash and package resource verification are recorded in [verification.json](evidence/v0.4.1/verification.json). TypeScript, 46 unit checks, three installed-OpenCode tests, nine desktop journeys, two Vite development journeys and three packaged journeys are the release checks. The NVIDIA test's diagnostic completion is not counted as successful live inference. Native/model/mock evidence is clearly separated.

Regression coverage includes model readiness/filtering/favorites/history, OAuth/key/environment metadata, cancelled setup, exact requested refresh IPC, variant rejection, real mode/model/variant independence, custom-agent defaults, response attribution, schema preservation, permission ordering and approvals, cancellations, no replacement model, stale visible configuration, changed remote directory rejection, crash recovery, themes, notes/search, Monaco/conflicts, PowerShell/ConPTY, Git, security and restart. The model-picker test initially counted provider dropdown options with models; it now scopes assertions to the actual listbox. Keyboard resize uses a focused locator. Failing behavior was fixed and the assertions retained.

Package: `release/Milo-Setup-0.4.1-x64.exe`; runnable complete folder: `release/win-unpacked/`. The public catalogue is bundled as an extraResource and verified against the source digest. The installed OpenCode CLI and its auth data are not bundled. Electron 45.2.3 / Node 24.22.2 / ABI 150 / Node-API 10 loads the node-pty 1.1.0 Windows prebuild; bundled Monaco workers and real ConPTY are exercised. No source native rebuild is claimed; Visual Studio C++ tools remain absent.

Identity remains `dev.milo.desktop`, product Milo, normal data `%APPDATA%\Milo`, per-user assisted NSIS and preserved data on uninstall. The installer is **unsigned** and publishing is disabled. The guarded installer smoke test refused an existing installation/shortcut/test target; it was not overridden. Installation, upgrade and uninstall of this new build therefore remain unverified. Existing software and normal user data were not reset. All execution tests used disposable projects and isolated Milo data.

## Remaining verification and limits

- Human API-key/OAuth login and native multi-account switching were not completed with real user accounts. Safe handoff, cancellation and return/selection were tested with mocks; native CLI auth syntax was inspected. Do not claim successful OAuth sign-in from these tests.
- A successful real NVIDIA response, live intelligent coding task and live follow-up remain blocked by provider connectivity. A network timeout does not identify a specific certificate failure, and is not reported as one. Proper trusted certificate/network configuration must be used; validation remains enabled.
- The exact installed CLI/client pair is verified. Other accepted 2.0.x versions and future catalogue/provider changes require retesting.
- Session read/switch/prompt are separate API operations. Main compares visible/actual settings and original directory before execution, but another local client mutating the same session concurrently can still race. Avoid shared concurrent control.
- Public connection IDs are not a per-response billing identity; subscription quota is not exposed. Native auth consoles remain user-owned after Milo selection cancellation.
- Provider approvals are not a Windows OS sandbox. Approved shell commands retain the user's normal privileges. Strong task isolation, hostile-tool auditing, signing and broader installer/upgrade coverage remain future work.

Manual remaining checks: open a disposable folder in packaged Milo, configure an unconnected provider in the native console, cancel once to confirm the prior model persists, then complete sign-in and refresh the exact requested model. Inspect reported profiles without exporting credentials. After fixing native trusted connectivity, explicitly acknowledge Test Connection usage, verify a successful timestamp, then run an approved harmless Build edit, a Plan request, and a follow-up across mode/model/effort changes. Confirm old response labels and original remote ID after restart.

## Git delivery

The intended existing default branch is `master`. Completed source, tests, safe evidence and documentation are committed there after verification. No Git remote is configured, so there is no authorized push destination and no push is attempted. Implementation commit: `640ac1434dfa05f5042aa254de266b43302b617d`. The subsequent documentation-only commit records this exact tested source SHA. Generated binaries, local logs, databases, dependencies and credentials remain ignored.

Installer SHA-256: `a9793f3e03e239a60382309459faa15d4032c09948ae8ead3684db2fb1e21d72` (153457384 bytes).
