# Milo v0.7.3 — Authentication, model picker and Settings

Milo now accepts an approved Gemini API key in Settings, verifies native model metadata, and can return to the original conversation’s picker. Antigravity chat and coding are disabled pending verification of native workspace and tool restrictions.

## Setup and account behavior

1. Open the composer model chip and choose **Antigravity → Connect Antigravity**.
2. Choose **Check installation**. A compatible CLI skips the install step. A missing CLI offers **Install Antigravity CLI** and the existing Windows confirmation, progress and verification flow.
3. Enter an authorized Gemini API key and click **Save key and verify**. The sole profile is selected automatically. If all profiles have been removed, **Add Connection** replaces the selector. An existing key can use **Use saved key**.
4. After verification, choose **Return to model picker**. The original draft remains available. Choose a real advertised model and its supported thinking level from the picker.

Google’s [Antigravity terms](https://antigravity.google/terms) and [account FAQ](https://antigravity.google/docs/faq) restrict consumer OAuth access from third-party software. The [ACP docs](https://antigravity.google/docs/ide/extensions/acp) describe the supported protocol methods, including the environment-based Gemini API key route. Milo offers the latter for approved keys and explains the personal Google sign-in restriction during setup. Enterprise OAuth, ADC, and Agent Platform remain unavailable in this build. The API project’s own [terms](https://ai.google.dev/gemini-api/terms), usage and billing apply.

The dedicated password field clears its contents before dispatch. Main validates the profile and key format, writes the same Windows user-bound DPAPI format atomically, and returns only success or a sanitized error. The trusted renderer briefly handles the typed key. Logs record operation names without request payloads. The optional advanced native terminal and legacy encrypted credential read path remain available.

## Picker and Settings

The composer uses one chip. Runtime is a compact two-button group. The main list contains project-eligible, text-capable OpenCode models or exact values advertised by the connected Antigravity session. Search spans configured providers. Current selections, favorites and recent models use their runtime model IDs. Repeated entries are deduplicated. The full catalogue and provider setup are in Settings. A compatible OpenCode model choice applies without an intermediate wizard. If the prior thinking value is unavailable and alternatives exist, the picker asks for a supported value. Antigravity model changes read back live options before restoring compatible mode and thinking values.

Settings separates **AI & Agents**, **Account Management**, **Usage & Limits**, **Workspace**, **Data & Privacy**, **Advanced**, and **About & Legal**, alongside General and Appearance. General includes startup behavior, default linked project, default Chat/Work mode, automatic names, zoom and default link handling. OpenCode can save the active model, agent and thinking configuration for new compatible workspaces. Account Management retains profile and session identity, reconnect/disconnect controls, and native mode. Usage shows reported context and tokens when available, reported retry/reset data, and unknown quota otherwise. Recovery continues to prepare a user-approved OpenCode draft. About & Legal links official provider information and identifies Milo’s unpublished terms and privacy policy.

SQLite schema remains v3. New preferences use the existing settings store. Profile IDs, saved native sessions, encrypted credentials, conversations, workspace files and older installers are preserved. The installed v0.7.2 app was inspected by its Windows executable version before changes. GUI verification uses disposable data rather than the ordinary installed profile.

## Verification and release

On 24 November 2026, the packaged v0.7.3 app found the installed Antigravity CLI 1.5.14 and negotiated ACP protocol 1. A disposable Milo profile accepted the approved Gemini API key through the new password form. Milo saved the key using Windows DPAPI, verified native model metadata, and returned to the original draft. The CLI advertised `gemini-3.8-flash` and the `medium` thinking level. Both selections and the native session identity survived a full app restart. Native mode was `default`. This check sent zero inference prompts.

| Check | Result |
| --- | --- |
| Type checking and production build | Passed |
| Repository tests | 119 passed |
| Installed OpenCode integration | 2 passed with a loopback mock provider |
| Development Electron journeys | 25 passed |
| Desktop Electron journeys | 36 passed on the first run. Both failures passed after fixes in a 9-test focused run. |
| Packaged Electron journeys | 26 passed against the v0.7.3 executable across two runs. The initial run used an older executable for five cases because three test launchers ignored the configured path. All five passed after the launcher fix. |

The packaged tests cover missing-CLI setup, approved connection controls, model search and favorites, native session fixtures, OpenCode, permissions UI, themes and zoom, editor and terminal, browser isolation, and conversation persistence. Fixture-based permission and recovery tests do not establish how native Antigravity executes tools. The real OpenCode tests exercise the installed runtime with local provider responses.

### Screenshots and build evidence

| View | v0.7.2 | v0.7.3 |
| --- | --- | --- |
| Antigravity setup | [Setup](evidence/v0.7.3/before-setup.png) | [API-key setup](evidence/v0.7.3/after-setup.png) |
| Model picker | [Picker](evidence/v0.7.3/before-picker.png) | [Live models](evidence/v0.7.3/after-picker.png) and [thinking options](evidence/v0.7.3/after-thinking.png) |
| Settings | [Settings](evidence/v0.7.3/before-settings.png) | [About & Legal](evidence/v0.7.3/after-settings.png) and [Account Management](evidence/v0.7.3/after-accounts.png) |

The [missing-CLI screen](evidence/v0.7.3/missing-cli.png) and the [OpenCode picker](evidence/v0.7.3/opencode-picker-fixture.png) are captured with test fixtures. [Verification details](evidence/v0.7.3/verification.json) identify artifact hashes, test scope and native protocol results. The [build manifest](evidence/v0.7.3/tested-build.json) records 106 compiled files verified byte-for-byte against the packaged archive. Per-case results are available for [development](evidence/v0.7.3/development-results.json) and [packaged](evidence/v0.7.3/packaged-results.json) Electron journeys.

### Windows installer

The unsigned x64 installer is `release/Milo-Setup-0.7.3-x64.exe`, a checksum-verified copy of `release/v0.7.3/Milo-Setup-0.7.3-x64.exe`. The packaged journeys launched `release/v0.7.3/win-unpacked/Milo.exe`. The v0.7.2 artifacts still match their recorded hashes.

SHA-256 `c95dfffd71af150a5723af0bfff7403b3edbf0578993aba6044cf99c4f8dc3a1`

## Remaining limits

Live Antigravity metadata verification does not establish inference success or prove native tool containment. No paid or unknown-price model prompts were requested. Real Antigravity coding and OAuth remain blocked. Account-limit and handoff behavior use controlled fixtures. End-to-end installation over the ordinary user profile has not been performed. Localization, enterprise authentication, automatic fallback, and automatic updates are outside the verified scope of this build.

## Git delivery

Branch `master`. The configured author is Venkatanaga Vaishnav Gadamsetty. The implementation is `06dfe78` and the packaged test launcher correction is `3c9d6ff`. This checkout has no Git remote. The installer and generated screenshots and test records are available in the local checkout. The report and packaging guide are committed.
