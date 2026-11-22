# Milo v0.7.2 — Antigravity, connections and continuation verification

Date: 22 November 2026 (Asia/Calcutta). Repository: `C:\Users\gvnag\Documents\ChatGPT\Milo`.

**Release status: partial integration validation build. Antigravity coding is blocked and disabled.** This release does not satisfy the complete live coding milestone. CLI setup, isolated API profiles, native metadata/session restoration and reviewed OpenCode continuation drafts are implemented. No successful Antigravity model answer, live calculator implementation or native tool approval execution was obtained.

## Baseline and preservation

The starting checkout was clean `master`, version 0.7.1, commit `5981a921f991e5d2ec7387b3914b0ea1377edd9d`. Existing Antigravity adapter, ACP handling, discovery, auth/profile setup, model picker, session persistence, permissions, browser, terminals and tests were inspected and extended. The adapter was not recreated. The v0.7.0 release at `15fbc99` and the v0.7.1 binaries are retained; their recorded artifact hashes are checked by the final verification script.

Schema v3 remains unchanged. New connection metadata uses existing SQLite settings. Existing legacy credential paths, native session references, OpenCode mappings, theme JSON, chats, projects and settings remain compatible. Removing a profile deletes only its Milo-managed encrypted key and tombstones its metadata; it does not delete conversations or project sources. Tests use disposable repositories and isolated userData. Normal user data was not opened, migrated, reset or deleted for testing. No Jev integration was introduced.

## Official authorization and supported alternatives

Official sources reviewed for this milestone:

- [Google FAQ](https://antigravity.google/docs/faq): third-party consumer Antigravity authentication restrictions apply to this desktop application. Milo does not enable consumer login, subscription-account switching, account rotation, desktop credential extraction or headless consumer-login wrapping.
- [IDE ACP documentation](https://antigravity.google/docs/ide/extensions/acp) and [CLI ACP documentation](https://antigravity.google/docs/cli/acp): stdio ACP, native authentication methods and dynamic session configuration. Advertised server capabilities do not attest to complete workspace/tool containment; native pre-allowed tools may bypass client approval prompts.
- [CLI installation](https://antigravity.google/docs/getting-started/), [configuration/install guide](https://antigravity.google/docs/install?tab=cli), [CLI reference](https://antigravity.google/docs/cli/reference), [permissions](https://antigravity.google/docs/permissions) and [sandbox](https://antigravity.google/docs/sandbox): approved Gemini API-key/provider configuration is the implemented alternative. Windows sandbox documentation does not by itself prove that all external-directory/subagent access is denied by this installed ACP integration.
- [Google OAuth policy](https://developers.google.com/identity/protocols/oauth2/policies): Google sign-in must use a permitted external browser flow; embedding sign-in in Milo's ordinary browsing surface is not an alternative.

The user identified an approved CLI `GEMINI_API_KEY` and confirmed free-tier-only usage for **`gemini-3.8-flash`**. Only one prompt using that exact model was attempted. Model metadata is not proof of project billing status or successful inference. No other model, paid/unknown-cost fallback, alternate key or consumer account was tried. Native tools were disabled for the response probe.

Official ACP advertises personal/business OAuth, Gemini API key and Agent Platform routes. Only the approved Gemini API-key route is enabled in Milo. Enterprise OAuth/ADC/Agent Platform and manual Google account switching remain **unsupported/unverified here**; an administrator-approved account alone is insufficient to implement an unverified interface. The UI links to official account guidance and explains this distinction instead of creating fake saved Google identities.

## Feature status and evidence

“Automated-tested” includes explicit fixtures where stated. “Packaged-tested” means the packaged executable was exercised with isolated data. Neither term means successful live provider inference.

| Feature | Actual status | Verification / limitation |
| --- | --- | --- |
| CLI discovery | Implemented, automated-tested, live-verified, packaged-tested | Explicit absolute path, process PATH, refreshed HKCU user PATH, LOCALAPPDATA and saved path; installed CLI 1.5.8. No username hardcoding. Invalid explicit choice does not silently fall back. |
| Missing-CLI setup state | Implemented, automated-tested, packaged-tested | Clear setup-required state, native executable chooser and optional setup workflow. |
| Approved installer | Implemented, automated-tested, live-verified in disposable fixture | Fixed official manifest and binary origins; actual 1.5.14 download/hash/signature/version succeeded. Normal user CLI was not changed. UI/native consent tested without installing into ordinary user paths. |
| Guided onboarding | Implemented, automated-tested, packaged-tested | Welcome → Install → Authenticate → Verify → Select model. Already-compatible installations skip download. Coding is not marked Ready while the execution gate remains closed. |
| API-key setup | Implemented, automated-tested, packaged-tested | Real PowerShell hidden prompt, Windows-backed encryption, restart and removal; tests use synthetic keys. Approved existing real key used only in explicit native metadata/response checks. |
| Consumer/enterprise auth and account switching | Unsupported / blocked | No prohibited consumer workaround or unverified enterprise flow enabled. |
| ACP initialize/auth/session creation | Implemented, live-verified, packaged-tested | Installed server identifies Antigravity ACP Server 1.5.8, protocol 1; Gemini authentication and real session creation acknowledged. |
| Native session list | Implemented, automated-tested, live-verified protocol acknowledgement | Capability-gated scoped `session/list` acknowledged; returned zero entries in this probe. No full native-session import UI is claimed. |
| Model/thinking/mode picker | Implemented, automated-tested, live-verified metadata, packaged-tested | Exact server options, dependent thinking refresh, selection readback and original-session restart. Single existing composer chip retained. |
| Successful text streaming | Blocked | Native error text arrived through `agent_message_chunk`; no successful generated answer. |
| Tool activity / Allow-Deny / cancellation | Implemented protocol handling, automated-tested using synthetic fixtures | Real production coding and Allow/Deny execution remain blocked. Real cancellation was acknowledged after the failed response attempt; successful-generation cancellation is not claimed. |
| Multiple native sessions | Automated-tested; live-verified metadata sessions | Two distinct real native IDs using one approved key, session resumption after one failed/cancelled turn. Concurrent successful inference/coding is unverified. |
| Connection manager | Implemented, automated-tested, packaged-tested | Add, rename, default, remove, status, last metadata verification, actual available-model count, model/thinking defaults and hidden-key setup. OpenCode remains native-managed. |
| Independent API profiles | Implemented, automated-tested, packaged-tested | UUID-scoped encrypted credentials, CLI homes/environment and pinned session/profile references. Two different real authorized keys were not available/tested; keys may share project quota/billing. |
| Manual profile change | Implemented for new unbound conversations | Existing conversations retain original profile/session; key replacement invalidates verification and refuses identity-changing native resume. No active fallback. |
| Rate/quota/billing/auth/network/runtime classification | Implemented, automated-tested, packaged-tested recovery UI | Real probe was 503 capacity/unavailable, not quota. 429/quota/Retry-After and runtime-crash cases use structured fixtures/unit checks; no live quota exhaustion was induced. Unknown usage/reset is shown as unknown. |
| Automatic recovery presentation | Implemented, automated-tested, packaged-tested with synthetic quota | Classified state opens the review dialog. No automatic credential rotation, retry, native permission grant or provider request. |
| Reviewed cross-runtime handoff | Implemented, automated-tested, packaged-tested local OpenCode draft | Source retained, fresh Git/file/editor-state checks, explicit consent and new conversation draft. Native session creation/model choice/sending remain user actions. |
| Seamless alternative Antigravity coding continuation | Blocked | Execution gate prevents promising a new executable agent session on another API profile. No live resumed coding or automatic context transmission claimed. |
| Browser | Implemented, automated-tested, packaged-tested; real HTTPS check recorded | Isolated tabs, history, restore, docking, remote privilege/IPC denial. Google OAuth is not performed because its consumer route is disabled. |
| Terminal | Implemented, automated-tested, packaged-tested | Genuine PowerShell/ConPTY input/output, resize, paste, cancellation, hidden output and credential persistence. |
| Existing UX / OpenCode | Regression-tested | Existing picker/context, composer, projects, editor, Git, docking, sidebar, Chat/Work, zoom, Theme Studio and visible ambient motion retained. Native OpenCode tests use a local mock provider, without external inference. |

## Installer implementation and actual verification

Milo does not execute `irm | iex` or any downloaded PowerShell script. The official installer script was inspected as text to identify its manifest contract. Main uses the fixed manifest:

`https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/windows_amd64.json`

It validates manifest size/version/hash and the official HTTPS storage bucket, rejects redirects/foreign URLs, streams a bounded binary into an exclusively created staging file, checks published SHA-512, verifies Windows signature policy and probes `--version` before an exclusive target copy. Existing binaries are not overwritten; no elevation or PATH mutation occurs. Progress/cancel are exposed through validated operations. Temporary files are cleaned up. Compatibility updates for an already-installed CLI use the official guide rather than automatic replacement.

Actual disposable installer result: **1.5.14**, **238,615,704 bytes**, Windows signature **Valid / Google**, elapsed **58,183 ms**. Published/matched SHA-512:

`785548b23242ec9112759bb4b525d94a3d4d2e9868e5cedb9ea34e5ce01dbb00abf5de66c41d8f4903e8a4379445f685483f999ece91867bfbd9d4812760d835`

The test copied into a unique repository-owned fixture and removed it afterward. The user's installed 1.5.8 CLI and Windows PATH were preserved. No provider request or remote script execution was involved. The first real download correctly stopped before execution because the signature helper returned no status: Windows PowerShell had inherited an incompatible PowerShell 7 module path. The helper now uses its own system security module and fails on errors; the repeat verified a valid Google signature. Both attempts are recorded rather than erasing the initial failure.

## Native protocol and response result

Evidence: [native-protocol.json](evidence/v0.7.2/native-protocol.json) and [native-picker-facts.json](evidence/v0.7.2/native-picker-facts.json).

- `agy --version`, `agy --help`, `agy acp --help`: passed for installed 1.5.8.
- `initialize`: protocol 1; real load/resume/list/close metadata advertised. This is interface capability evidence, not proof of restriction enforcement.
- Authentication: only `gemini-api-key` selected, with an isolated main-owned Gemini provider home. No desktop auth store was read or cloned.
- Two distinct native metadata sessions were created under the approved key. Both resumed with the original IDs after the failed/cancelled turn. Session IDs in retained evidence are hashed.
- Native model values observed: `gemini-4-carbon`, `gemini-4-hydrogen`, `gemini-4-argon`, `gemini-3.8-flash`, `gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-3.1-pro`. These are observed identifiers, not a promise that all are available or free for this key.
- Initial model metadata exposed low/high thinking. Selecting `gemini-3.8-flash` exposed **low/medium/high**. Native mode values were **default / accept-edits / plan**. Nothing is fabricated or statically substituted.
- The single approved response prompt used exact model `gemini-3.8-flash`, **low** thinking and **plan** mode: “Reply with exactly OK. Do not use tools.” Native text reported **HTTP 503 / UNAVAILABLE, high demand**. Cancellation was requested at 30 seconds; result `stopReason: cancelled`. **Successful generated answers: 0.** No retries or alternate-model prompts were initiated by Milo's test harness.
- The later real packaged picker check uses the approved key encrypted in a disposable Windows-backed credential file, strips inherited Gemini/Google key variables from the app environment, and uses **no inference**: exact `gemini-3.8-flash`, **medium**, **plan** are configured/read back, retained across app restart and restored in the same native session. Send stays disabled.

No harmless calculator implementation was executed by Antigravity because successful authorized inference and native containment were not verified. The calculator file in the connection UI test is a manually created disposable fixture used to test changed-file rejection; it is not agent-generated code. No real edit/shell tool execution, Allow/Deny file-write result, calculator test execution or coding recovery is claimed.

## Containment blocker

The installed interface supports separate Gemini homes and client capabilities, and the adapter denies unsupported resource/terminal/subagent operations. These controls do not establish that every native tool implementation consults the client before reading outside the workspace, spawning a shell/subagent or using pre-existing native permission grants. The official Windows sandbox description does not supply that missing proof.

Per AGENTS.md, **both Chat and Work are gated in main until native workspace/tool restrictions are verified**. This gate remains unconditional for Antigravity prompt execution; metadata readiness cannot enable it. Completing the milestone requires documented enforceable installed-interface restrictions plus authorized real streaming/coding/Allow-Deny/resume verification. Repeated provider troubleshooting or a headless CLI wrapper would not resolve that containment requirement.

## Connections, credentials and preserved identity

Profile metadata and defaults are stored additively in `connections.v1` / `connections.default`. A profile is an API-backed connection, not a Google consumer identity. Only the legacy profile may inherit the existing `GEMINI_API_KEY`; each new profile requires its own configured key and cannot borrow another profile's key. Credentials are main-owned encrypted files; CLI processes receive only the selected profile's Gemini route. OpenCode's environment/credentials are not modified.

Saved sessions pin profile ID and credential generation. Changing the default affects new chats only. Replacing a key closes only its affected ACP clients and prior profile setup terminals, clears metadata verification, and prevents old sessions from silently reconnecting as a new identity. Removing another connection does not terminate an unrelated terminal/session. Saved chat/session references survive removal and can be used as the source of a reviewed handoff.

Newly saved keys use Windows DPAPI **CurrentUser** protection, independent of Chromium's profile encryption key. The fixed hidden Windows helper receives secret bytes only on main-owned stdin/stdout; credential bytes are not inserted into command arguments, added to the helper environment or copied into error messages. This protects against other Windows users, not arbitrary software already running as the same user. See [Microsoft's CurrentUser documentation](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.dataprotectionscope?view=windowsdesktop-9.0).

Existing Electron-encrypted key files keep their legacy read path via [Electron's async safeStorage API](https://www.electronjs.org/docs/latest/api/safe-storage). No existing file is automatically rewritten, and the normal user credential store was not used for these fixture tests. Newly saved DPAPI files require v0.7.2; keep a backup before downgrading to an older Milo version. A decryption failure preserves ciphertext, reports a reconfiguration error and prevents an inherited environment key from silently replacing that stored credential.

Stored keys are never returned in status/connection IPC. **Typed terminal keystrokes do pass through the trusted xterm renderer and validated terminal-input IPC** before the hidden native prompt saves them. Hidden input is not a renderer-memory bypass. Tests verify no terminal echo, encrypted file contents, isolated missing-key behavior, restart and deletion with synthetic keys. Neither untrusted browser content nor chat messages receive the credential. Redaction covers known keys and token/password patterns, including native configure errors.

## Recovery and continuation boundaries

Main inspects actual current workspace Git state, up to 100 safe changed paths, SHA-256 for ordinary files up to 2 MiB, original recorded user request, pending draft, recent bounded conversation/tool results, native activity/options and unsaved-editor count. It does not read secrets/private credential paths or blindly trust an AI-generated summary. Pending permissions or an active turn block checkpoint preparation. Non-repository/unscoped Git state is explicitly labelled incomplete.

A checkpoint is **main-memory-only**, capped at 16 and valid for 15 minutes; it is not a durable execution journal. Consent is explicit and each accept is reserved once before asynchronous checks. Changed files/draft/history/options/editor state require a fresh review; unsaved buffers must be resolved before creating another chat. The source draft remains accessible even when the original chat has no executed messages.

The supported target today is a **new local OpenCode continuation draft**. Main does not create an alternative Antigravity session, silently choose a model, submit context, replay edits, transfer permissions or promise that interrupted commands never partially executed. The user chooses a verified authorized model and presses Send. Automatic duplicate actions are prevented by not replaying anything and by rechecking known state; this is not a guarantee against a future agent misunderstanding a summary. File state can change again after the checkpoint, so the next agent must reinspect current files/tests. Cross-account native session transfer and fully automatic coding recovery remain unverified/blocked.

The recovery journey injects a clearly identified **synthetic quota error** while exercising real Electron/preload/main/SQLite/PowerShell and actual Git/file changes. A changed calculator fixture is rejected after review; a fresh explicitly approved handoff creates a distinct OpenCode draft and preserves the source/file. No provider request occurs. A real quota outage was not induced; the actual native failure was capacity 503.

## Verification failures found and fixed

The first complete development run passed 24 tests and failed one new credential-restart check. The encrypted file existed, but neither Electron's sync nor async decryption could read it after restart. In failing fresh fixture profiles Chromium's Local State encryption key was not persisted; the precise internal Chromium shutdown/persistence cause was not established. Async encryption alone did not solve the failure. New credentials now use independent Windows CurrentUser DPAPI; the legacy read path and failure preservation remain. Two fresh-profile development repetitions passed after this change, followed by the final complete regression runs recorded below. A genuine independent-process DPAPI unit check also verifies ciphertext tamper rejection.

The extra packaged native-picker probe initially registered its observer before main IPC startup completed; this test-only timing was corrected to wait for the first window, and the real encrypted-key metadata/restoration probe then passed. No production bypass or new inference request was used.

Earlier targeted checks caught and corrected profile selection falling back to the default during setup, a recovery consent/recheck race and the Windows PowerShell signature-module initialization failure. The final connection journeys explicitly configure a nondefault profile and reject corrupted legacy ciphertext without substituting another key. Quota presentation remains a synthetic fixture; none of these tests is counted as live coding.

## Test and packaging results

| Check | Actual final result |
| --- | --- |
| TypeScript checking | Passed |
| Production build / native modules | Passed |
| Repository unit tests | 119 passed |
| Installed OpenCode regression tests | 2 passed; local mock provider, no external inference |
| Desktop Electron journeys | 38 passed |
| Vite development journeys | 25 passed |
| Packaged executable journeys | 26 passed |

**Total: 210 unique passing regression tests**, with no failed, skipped or flaky cases in the final suites. Repeated diagnostic/focused runs are not added to this total. The initial failed development run is retained in verification history.

Additional real checks (not counted as successful inference): approved official CLI installer in a disposable fixture; packaged saved-key ACP authentication/model/thinking/mode/same-session restoration with zero inference; real HTTPS loading, scrolling, draft preservation and denied remote privileges. The sole actual model response attempt failed with 503 and is not included as a pass.

The packaged application identifies as **Milo 0.7.2**, with sandbox/context isolation enabled and Node integration disabled. ACP SDK **2.6.0** is present in the archive. All **106 production output files** match their packaged ASAR contents byte for byte; bundled icon/catalogue resources match source. Recorded v0.7.0 and v0.7.1 artifact digests remain unchanged. The NSIS installer is **unsigned** because no signing certificate is configured. It was built and its packaged executable tested; installing/upgrading/uninstalling over ordinary user data was not performed.

Build command: `pnpm exec electron-builder --win nsis --x64 '--config.directories.output=release/v0.7.2'`. Packaged tests used `MILO_PACKAGED_EXE=release/v0.7.2/win-unpacked/Milo.exe`.

Windows installer: **`C:\Users\gvnag\Documents\ChatGPT\Milo\release\v0.7.2\Milo-Setup-0.7.2-x64.exe`**

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `release/v0.7.2/Milo-Setup-0.7.2-x64.exe` | 153659786 | `27d9f2fc305f5f7b47bb4bbde330fbd13a833eb489041d4b710615a8f6d66189` |
| `release/v0.7.2/win-unpacked/Milo.exe` | 249832448 | `586faea35ae9cbbf7a49bd8037b42a70c51178feca745a2c291d7cf97f87951c` |
| `release/v0.7.2/win-unpacked/resources/app.asar` | 219956558 | `9e46faa38ce70ba3adaf7ff4e6a1110b4b0304301e76a3fc25d9da1e97c94ec6` |

Evidence: [verification facts](evidence/v0.7.2/verification.json), [tested production hashes](evidence/v0.7.2/tested-build.json), [desktop results](evidence/v0.7.2/desktop-test-results.json), [development results](evidence/v0.7.2/development-test-results.json), [packaged results](evidence/v0.7.2/packaged-test-results.json), [connection facts](evidence/v0.7.2/connections-facts.json), [official installer fixture](evidence/v0.7.2/official-installer-fixture.json), [HTTPS facts](evidence/v0.7.2/https-facts.json).

Packaged screenshots: [Connections cards](evidence/v0.7.2/connections.png), [onboarding](evidence/v0.7.2/onboarding.png), [synthetic quota recovery review](evidence/v0.7.2/reviewed-continuation.png), [real native models](evidence/v0.7.2/native-models.png), [real native thinking](evidence/v0.7.2/native-thinking.png), [real HTTPS browser](evidence/v0.7.2/https-documentation.png).


## Remaining manual work and exact user actions

1. Install the local 0.7.2 validation build if desired. Close Milo before upgrade and retain a normal userData backup. The test harness did not run this installer over the user's normal installation.
2. Open **Settings → AI & Agents → Connections**. Use **Set up Antigravity** for detection or **Add Connection** for another independently authorized API key. Enter keys only in the hidden setup terminal; never paste them into chats or repository files.
3. If the CLI is absent, review the native **Install official CLI** consent. If already installed but incompatible, use the official update guide or choose its absolute executable; Milo will not overwrite an installed CLI.
4. Verify metadata, then use the existing composer chip → Change runtime → Antigravity. Review the actual model/thinking/mode options. This does not authorize paid usage or enable coding.
5. For coding now, use OpenCode. To preserve a blocked task, choose Review continuation, inspect/recheck its context, approve the new local draft, select an authorized no-cost/included model yourself, then Send. The original chat and project remain.
6. Consumer Google account sign-in/switching stays unavailable. Enterprise integration needs a separately documented administrator-approved interface and restrictions verification; do not use desktop cookies, copied credentials, hidden login wrappers or account cycling.
7. Native coding remains a development blocker: verify enforced workspace/tool/subagent boundaries for the installed CLI, then perform one approved successful text response, harmless Python calculator edits/tests, real Allow/Deny, cancellation, simultaneous-session isolation and original-session recovery. No paid/unknown-cost model request should be made without explicit approval.
8. Manually check ordinary installation/upgrade/uninstall preservation, high DPI/accessibility, multiple Windows users, OS signing trust and genuine provider-required enterprise OAuth when an approved implementation exists. Packaged launch/regression testing is not a substitute for these installation/account tests.

## Git and delivery

Packaged and tested source commit: **`4b6815922b7d4b5441d09ebfa6673ce9465751c0`**. Verified author: **Venkatanaga Vaishnav Gadamsetty** (`gvnagavaishnav@gmail.com`), branch **`master`**.

Verified implementation commits:

- `fefcb56` — fix: discover Antigravity from refreshed Windows user PATH
- `f33626b` — feat: add verified CLI onboarding, isolated API profiles and reviewed recovery drafts
- `7fb67c8` — fix: redact native failures and verify v0.7.2 continuation across app builds
- `f5eef98` — fix: retain selected API profile throughout guided setup
- `4b68159` — fix: persist API keys with Windows user-bound protection across fresh-profile restarts

The repository has **no configured remote**. No push was possible or attempted, and no remote or force-push was invented. This report and the curated evidence are committed after validation; their documentation commit follows the tested implementation commits.


The installer and all runtime-generated data remain out of Git. Full logs/captures stay under ignored `artifacts/local` and `evidence/local/072`; only curated redacted verification facts/screenshots are retained in `evidence/v0.7.2`.
