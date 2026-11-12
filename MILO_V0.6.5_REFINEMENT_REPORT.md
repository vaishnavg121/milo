# Milo v0.6.5 — model, context, theme and sidebar refinement

This release refines the existing desktop UI and preserves OpenCode v2, SQLite schema 3, local chat/project data, the v0.6.4 lazy chat lifecycle and the dinosaur identity. No new runtime, inference provider or orchestration was added. The normal user database and installed application were not overwritten or used as fixtures.

## Model picker

The initial connected screen now shows models rather than providers. Ready models are the default; search, a compact provider filter, Favorites, Recent and explicit All models remain available. Browse providers replaces the popover content and retains one Back control. Disconnected OpenCode still opens the required connection step. The current eligible model has an explicit shortcut even when it would fall outside the first catalog page.

The existing metadata-based ordering is preserved: available favorites, recent/verified/configured eligible models, then setup/unknown/error/unavailable entries. Providers sort configured/connected first. Rows identify providers and actual readiness, wrap long names and load further results without duplicates. Known non-text output entries cannot be selected for ordinary text chat. Unknown capability metadata stays unknown; task suitability cannot be inferred reliably for every specialized research model from modality metadata alone.

Clicking a compatible configured model applies it immediately with the current valid agent and variant. If an agent is not yet selected or the old variant is unsupported, the necessary agent/effort choices appear instead. Agent & effort explicitly opens those choices for the current model; Shift-click provides a keyboard-assisted customization path for another model. Only actual native variants are listed, and exact IDs are retained. Milo Chat/Work and OpenCode Build/Plan remain separate settings.

There is one combined composer button and one bounded anchored popover. Back, Escape, Close and outside click preserve incomplete changes. The existing native authentication workflow remains credential-isolated. When native metadata events report successful setup, the pending exact model can advance automatically. An explicit completed-setup refresh remains available when native completion is not reported; Milo does not inspect terminal input/output or create its own credential store. Model selection and metadata refresh do not invoke inference.

## Context visualization and provenance

A readable circular gauge replaces the tiny bar and unexplained approximation glyph. The chip shows a percentage when matching usage and model capacity exist, or a neutral ring with “—” otherwise. The tooltip identifies Context Usage and its last-response provenance. The detail popover shows the selected model, exact capacity, last-known used/remaining tokens, percentage, input/output/reasoning, cached input, timestamp and compaction state. Historical usage and quota remain explicitly separate.

The source is the existing completed individual OpenCode assistant response metadata, not cumulative session tokens. Its disjoint input, output and cache counters form a last-known response footprint. This is an estimate of prior context occupancy, not a live measurement of unsent drafts or every possible provider-internal token. Matching provider/model IDs are required; switching to a different model clears the presented measurement. Draft edits, running/disconnected sessions and native compaction/new-message signals mark readings stale. Unknown capacity produces no percentage or remaining-token claim. All-zero provider counters remain unavailable.

Restrained amber and stronger warning states apply at 80% and 95% of a known capacity for a non-stale reading. Unknown/stale values do not trigger invented capacity warnings. The details describe a warning as belonging to the last measurement. No extra inference is requested to calculate context.

## Theme engine and preview

The audit found two visible gaps: palettes primarily changed accent tokens while sidebar/background surfaces stayed static; selecting an effect from the Solid default could retain zero gradient intensity. Palettes now resolve coordinated, gently tinted background/sidebar/card/raised surfaces, with readable accents computed against the actual surface. True Black retains its black main background. Obsidian keeps the neutral default. Shared live tokens reach the composer, sidebar, workspace, menus, dialogs, Settings and scrollbars.

An explicit switch from Solid to an effect gives a previously zero intensity a visible 35% starting value. This happens only on that user action; saved effects, colors, zero intensity, modes and motion settings are not reset during startup. Solid remains the default. Existing Aurora, Mesh, Flowing Waves and Radial effects remain supported. Gradient intensity changes layer opacity; speed changes animation duration; ambient motion selects actual transforms; glass intensity keeps its existing opacity/blur behavior. Background-only controls are disabled when Solid is selected, and speed is disabled when ambient motion is Off.

The compact Theme Studio preview now includes representative sidebar/composer/button surfaces, shared palette tokens and the selected atmosphere. Effects use lightweight transform animations. Existing Windows reduced-motion handling, app-specific motion preference and native hidden/inactive/minimized pause behavior remain. Motion Off intentionally leaves a selected gradient static. Reduced motion is explained in Appearance rather than promising suppressed movement.

Controlled real Electron captures at two animation positions verify an observable difference; transforms, pixel comparison and reduced-motion suppression are recorded. This is a controlled animation comparison, not a benchmark of GPU usage. No continuously repainted canvas or new large blur layer was added.

## Sidebar modes, pinning and menus

General now offers Expanded, Collapsed and Expand on Hover. One persisted mode owns pin/collapse behavior. The legacy collapse preference is synchronized for existing controls, and old profiles derive their initial mode from that preference without resetting it. Expanded occupies layout space; Collapsed uses the recognizable icon rail; Hover reserves only the rail and temporarily expands as an overlay. The conversation geometry remains identical during hover expansion.

Pointer open/close delays are 160/280ms. Keyboard focus can expand the rail, tooltips and active navigation remain available, and the selected chat scrolls into view. Native file dragging and active dock drags suppress expansion. Pin sidebar makes the overlay persistently expanded; the context-menu Unpin action selects hover mode. The existing collapse/expand button remains functional.

Right-clicking sidebar background, the Sidebar options button or Shift+F10 opens keyboard-navigable sidebar controls. Right-clicking a chat instead shows Rename, Pin/Unpin, Open in Project where applicable and the existing confirmed Delete workflow. Pinned sidebar project rows show only Open project and Unpin project. Editable controls retain their normal context behavior. Sidebar Settings opens General directly, including when Settings was already showing another section. These menus use the active theme tokens and stay bounded to the viewport. Project management elsewhere retains its existing workflows.

## Verification and data preservation

Final regression results: **151 passed** — 78 repository tests, 2 installed-OpenCode protocol tests, 32 native Electron journeys, 19 development journeys and 20 packaged journeys. Final full-suite reports contain no failed, skipped or flaky results. Type checking and the production build passed. After the final compact context styling, the native and development picker/context journeys were also rerun successfully; those repeat cases are not added to the 151 count.

All **106 fingerprinted production files** match the native-tested output and final ASAR byte for byte. Packaged checks ran after the release artifact was built. The bundled catalog and original seven-resolution icon match the source assets. The final packaged visual probe reported version 0.6.5, packaged identity and no renderer errors. Controlled animation frames differed in **407,949 pixels** above a five-level per-channel threshold; the test also verified distinct transform matrices and reduced-motion suppression.

See [verification facts](evidence/v0.6.5/verification.json), [native results](evidence/v0.6.5/desktop-test-results.json), [development results](evidence/v0.6.5/development-test-results.json), [packaged results](evidence/v0.6.5/packaged-test-results.json), [lifecycle facts](evidence/v0.6.5/lifecycle-packaged/facts.json) and [zoom facts](evidence/v0.6.5/zoom-packaged/facts.json). The retained Settings matrix covers six sections × two widths × four zoom levels in each build, plus light/reduced-motion/search checks; separate native zoom tests cover up to 200%.

The integration protocol tests use installed OpenCode with a localhost synthetic provider for actual wire/variant/context assertions. Native connection/discovery/session/permissions and crash/reconnect are real CLI operations. Synthetic provider authentication launches in UI fixtures are not evidence of a new real account login. No paid, unknown-price or external provider inference was used. TLS verification remains enabled.

All desktop/development/packaged tests use disposable profiles and explicitly opened temporary workspaces. Existing migration/reopen, project/chat, manual-title, first-message retry, draft, attachment/export, terminal/editor, browser/Git and docking checks remain. Schema 3 and the application identity dev.milo.desktop are unchanged. Sidebar mode is an additive preference; theme and context presentation reuse existing data. Merely opening New Chat still creates no saved history or native session. No physical install/upgrade/uninstall was performed.

## Screenshots and evidence

- [Initial model choices](evidence/v0.6.5/selection-packaged/models.png), [provider browsing](evidence/v0.6.5/selection-packaged/providers.png), [effort choices](evidence/v0.6.5/selection-packaged/effort.png), [context details](evidence/v0.6.5/selection-packaged/context.png). These catalog/session UI captures use labeled synthetic metadata.
- [Appearance](evidence/v0.6.5/settings-packaged/appearance.png), [Light](evidence/v0.6.5/settings-packaged/appearance-light.png), [General/sidebar mode](evidence/v0.6.5/settings-packaged/general.png), [work tools](evidence/v0.6.5/screens/work.png).
- [Controlled animation start](evidence/v0.6.5/theme-effects/aurora-start.png), [midpoint](evidence/v0.6.5/theme-effects/aurora-midpoint.png), [animation facts](evidence/v0.6.5/theme-effects/facts.json), [pixel comparison](evidence/v0.6.5/theme-effects/pixel-comparison.json).
- [Hover overlay](evidence/v0.6.5/sidebar-packaged/hover-overlay.png), [sidebar menu](evidence/v0.6.5/sidebar-packaged/sidebar-menu.png), [chat menu](evidence/v0.6.5/sidebar-packaged/chat-menu.png), [project menu](evidence/v0.6.5/sidebar-packaged/project-menu.png), [sidebar facts](evidence/v0.6.5/sidebar-packaged/facts.json).

## Package and limits

- NSIS installer: `C:\Users\gvnag\Documents\ChatGPT\Milo\release\Milo-Setup-0.6.5-x64.exe` — 153,445,307 bytes.
- Unpacked executable: `C:\Users\gvnag\Documents\ChatGPT\Milo\release\win-unpacked\Milo.exe` (keep the entire folder).
- Installer SHA-256: `be0e364364c7fc8bb65a06c3a502f17f819453d76c2fe46b3bd972aeb43acd18`.
- ASAR SHA-256: `a89a6b4254a5d5b80c603f490c00655170cfb82e954fc9eb0ef5b4b0ebd337f1`.

The packaged executable loads bundled resources without a development server. Installer generation did not install, uninstall or overwrite the user's application.

The installer remains unsigned. The unpacked executable needs its full folder. The existing installed Milo was not changed. Context occupancy remains last-known/approximate because native billing telemetry does not expose exact live draft occupancy. Automatic authentication return depends on native metadata events; the safe completion action remains when those events are absent. Specialty-model suitability is limited by native capability metadata. The sidebar context actions apply to sidebar rows; no unrelated project or information-architecture redesign was introduced. Existing Monaco bundle advisories remain.

## Manual acceptance

1. Open the unpacked app or review the installer. Check existing conversations, projects, palettes and custom accents before normal use.
2. With an explicitly opened workspace, open the model chip. Inspect ready/current choices, Favorites/Recent, search and provider filtering. Switch compatible models in one selection. Use Agent & effort, choose actual supported variants, and cancel incomplete changes with Back/Escape/outside click.
3. Inspect an unknown context ring before a response and last-known details after deliberately submitting a desired prompt. Change models, type a draft and inspect stale/unknown behavior. Do not expect historical tokens or subscription quotas to describe live context.
4. Compare all palettes and Light/Dark/True Black/System. Choose Solid, then Aurora/Mesh/Waves/Radial; change intensity, motion, speed and glass. Verify reduced motion suppresses movement and the saved appearance survives restart.
5. Select Hover sidebar, enter/leave the rail and verify no conversation shift. Pin it open, collapse it and restart. Right-click the background, a chat and a pinned project; check relevant actions and Shift+F10 keyboard operation.
6. Check 80–200% zoom, narrow windows, chat drafts, first-message titles, attachments, Work mode, live terminal/editor buffers, browser/Git and docking as normal. No inference is necessary merely to inspect UI or metadata.

## Git delivery

Existing local master; author Venkatanaga Vaishnav Gadamsetty (gvnagavaishnav@gmail.com). No remote is configured, and no push or repository creation was attempted.

| Gate                   | Local tested commit                        |
| ---------------------- | ------------------------------------------ |
| A: model choices       | 9b9690f                                    |
| B: context gauge       | 2590b1b                                    |
| C: themes/effects      | 491744d                                    |
| D: sidebar             | ca274ad                                    |
| E: integration/package | `cf708445118d4c5bdb356ee3dbd3b8e228eb9763` |

Release binaries and disposable databases/logs remain ignored. A separate documentation/evidence commit records the tested source and artifact fingerprints. Stop here for manual acceptance; no additional runtime or Jev work is included.
