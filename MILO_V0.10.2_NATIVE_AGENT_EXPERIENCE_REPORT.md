# Milo 0.10.2: native agent experience, rich responses, OpenCode connections

Status words:

| Word | Meaning |
| --- | --- |
| **Implemented** | on `main` |
| **Fixture-tested** | deterministic stand-in runtime emitting documented event types (not a live agent) |
| **Packaged** | run against the packaged build |
| **Live** | real runtime |
| **Unsupported** | the runtime's interface does not expose it to third-party clients |
| **Blocked** | Milo restriction or provider rule |

Fixture screenshots are evidence of rendering only, not of what a live runtime sends.

## 1. Audit and capability matrix

Sources were the protocol definitions the installed tools ship, not guesses:
- Codex's own `codex app-server generate-json-schema`;
- the Claude Code / Agent SDK documentation;
- ACP (Cursor);
- the `@opencode/client` 2.0.32 types.

The full matrix is in `docs/NATIVE_CAPABILITY_MATRIX.md`. Key findings:

- **Codex:**
  - Exposes structured questions (`item/tool/requestUserInput`, experimental), plans, reasoning summaries, command output with exit codes, file changes with diffs, image views and generations, web searches, context compaction, and approvals.
  - Before 0.10.2, Milo dropped questions (it answered "not supported"), images and compaction notices, and folded exit codes into status text.
- **Claude Code:** `AskUserQuestion` arrives through Milo's approval tool. Before, it was treated as an ordinary permission, and denied in Chat mode. Tool results also overwrote their call's kind, so edits became generic tools (a bug, now fixed).
- **Cursor (ACP):** plans and tool calls with diffs are exposed; there is no question request.
- **OpenCode:** the client defines a Question schema but has no question event or reply endpoint in 2.0.32. Provider sign-in is exposed (`integration.connect.key`, `integration.oauth.*`), and Milo didn't use it.
- **Live CLI replies** streamed as plain text until the turn ended.

## 2. OpenCode connections from the picker (implemented, fixture-tested)

The picker's **Connect a provider** lists providers with their readiness. Connect opens an inline panel with the methods OpenCode offers for that provider:

- **API key:** a masked field. The key goes straight to OpenCode (`integration.connect.key`) and into OpenCode's own credential store; Milo keeps nothing. The model list then refreshes.
- **Browser sign-in:** OpenCode's `integration.oauth.connect` gives an authorization address. Milo opens it in the system browser, https only. It then completes automatically by polling OpenCode's attempt status, or with a pasted code (`complete`). Cancel withdraws the attempt.
- **Other methods** (command or external): OpenCode's own sign-in window, as before.

Settings is needed only for first-time OpenCode installation. Tested in unit tests (key reaches OpenCode only; non-https refused; finished attempts can't be reused) and in a journey (inline key, code sign-in, draft kept).

## 3. Normalized event layer (implemented)

`src/shared/agentEvents.ts`, schema 1:
- reasoning summaries;
- commands, with exit codes;
- file changes, with paths and diffs;
- tools;
- plans, as steps;
- questions, with the decision;
- images;
- notices.

Built only from documented runtime events. Stored with each message, so the history renders from it; handoffs read it, and so will Jev in the future. `executionSummary()` gives changed files, commands and failures, decisions, plan progress and images.

## 4. Rich responses (implemented, fixture-tested, packaged)

- **Markdown everywhere, including while streaming:** headings, nested lists, task lists, tables (scrolling), blockquotes, links (external, through Milo's link handling), math (KaTeX, trust off, bounded), and code.
- **Code blocks:**
  - language and line count;
  - a file label from the fence (```` ```ts src/app.ts ````), with **Open** in the editor;
  - line numbers toggle; collapse above 40 lines;
  - copy;
  - no toolbar on tiny snippets.

  There is no "apply" action.
- **Diagrams and charts:** Mermaid (flowcharts, sequence, pie and `xychart` bar/line) in strict mode, with no HTML labels, no click handlers and sanitized SVG. Invalid diagrams show why, plus their source.
- **Images:**
  - from inside the open folder only (raster formats, 12 MiB, junction-aware), through the workspace service;
  - shown inline with a full-size viewer, aspect kept, with size and path;
  - remote images are not fetched;
  - paths outside the folder are refused with a reason.
- **Untrusted content:** raw HTML is shown as text, and no script runs (tested: `<script>` and `<b>` stay text; no dialog fired).

## 5. Questions and permissions (implemented, fixture-tested, packaged)

- **Question cards:**
  - one choice → radio buttons; several → checkboxes;
  - descriptions shown;
  - a typed answer only where the runtime allows it;
  - secret answers masked and never kept in history;
  - nothing preselected; Submit disabled until every question is answered.
- **Routing:** an answer goes only to the runtime and request that asked, and only once. A wrong runtime, a duplicate, an unknown option or a missing answer is refused. Stop or timeout dismisses the question; it's never guessed.
- **History:** the decision stays as a "Your answer" note. After a restart, old questions are records, never answerable.
- **Runtime formats:**
  - Codex: `{ answers: { <questionId>: { answers: [...] } } }`.
  - Claude Code: `{ behavior: "allow", updatedInput: { questions, answers: { <question text>: "label, label" } } }`, or deny on dismissal. It's allowed in Chat mode, since it changes nothing.
- **Approvals are unchanged** and stay separate from questions. Only the exact choices each runtime offers are shown.

## 6. Activity, plans, files (implemented, fixture-tested)

- **One event view for live and saved activity:**
  - commands show `$ command`, an exit-code badge (labelled as the command's code, not the task's success), and output with terminal codes removed, plus a copy action;
  - file changes show workspace-relative paths and the diff;
  - plans are a checklist that updates in place ("1 of 3 done");
  - reasoning summaries are collapsed;
  - images, decisions and notices each have their own view.
- **Plans:** Codex `turn/plan/updated`, Cursor `plan`, and Claude Code TodoWrite (only when it has the exact todo shape).

## 7. Handoffs (implemented, unit-tested)

Handoffs now also carry:
- the decisions you made when agents asked (layer A, binding);
- the latest plan (C);
- commands with reported exit codes, and changed files (E);
- images by path (F).

Secret answers never travel, and permission grants never transfer.

## 8. Live results

See section 11 for the final suite numbers. Live runs, in a disposable folder:

- **OpenCode:** `pnpm test:opencode` passed 2/2.
- **Codex 0.172.0:**
  - Markdown table and Mermaid fence arrived as real output.
  - Asked to use its `request_user_input` tool, Codex instead **asked in plain text** (no structured request). The protocol lets clients read a thread's collaboration mode (plan or default) but offers no request to set it, and Codex uses this tool in plan mode. So Milo's Codex question support is **fixture-tested and packaged, not live-triggered**.
  - No plan update was emitted for that prompt.
- **Cursor (not live-verified this release):**
  - Cursor's ACP service failed throughout testing: first "Cursor did not apply model default[]", then "Invalid params", and even listing models returned "Internal error". The installed version was unchanged.
  - Cursor's CLI itself was signed in, and listed models under **new IDs** ("auto" is now the default; previously `default[]`). Cursor changed its model IDs on its side.
  - Milo's Cursor rendering is fixture-tested; its Ask-mode chat was last live-verified in 0.10.0.
  - **Follow-up:** re-verify once Cursor's ACP responds, and check the new model IDs.
- **Claude Code:** `AskUserQuestion` was implemented from the documentation. The live check must be run by you, outside this Claude Code session.

## 9. Security

- **Agent output is untrusted:**
  - Markdown via react-markdown, so raw HTML is not rendered;
  - KaTeX with `trust: false` and bounded size;
  - Mermaid `securityLevel: strict`;
  - no JavaScript from agents runs;
  - links go through Milo's link handling.
- **Images:** workspace-scoped and size-limited.
- **OpenCode keys:** go to OpenCode only; the page never contains them (journey-tested).
- **Requests:** questions and approvals are validated in the main process, and bound to the runtime and request.
- **Codex:** the experimental API is enabled only to receive `requestUserInput`. Other experimental requests stay refused.

## 10. Remaining unsupported or not live-verified

- **Cursor questions:** no ACP question request.
- **OpenCode questions:** no event or reply in client 2.0.32.
- **Codex questions:** not triggered live, because plan mode can't be set by clients.
- **Claude Code questions:** live check pending you.
- **Images not rendered yet:** Cursor ACP image content blocks and OpenCode file parts.
- **Codex generated images:** saved outside the workspace, so they are named but not opened.
- **Large conversations:** not virtualized; long histories render incrementally as before.

## 11. Tests, commits, installer

| Suite | Result |
| --- | --- |
| Type check | clean |
| Unit | **236 passed, 0 failed** |
| Electron (full, final code) | **54 passed, 2 opt-in skips**. One regression was found and fixed: a one-line code block had lost its Copy button. `journeys.spec.ts` caught it, and it passed after the fix. |
| Packaged | **31 passed, 4 opt-in live skips**, in two consecutive full runs. An earlier run had one "Unexpected end of JSON input" that did not recur. |
| Live | OpenCode 2/2; Codex Markdown confirmed (structured questions not triggered, see section 8); Cursor blocked by its service; Claude Code pending you |

**Commits (all pushed with ordinary fast-forward pushes; `HEAD` was compared with `origin/main` after each):**

| Commit | Change |
| --- | --- |
| `91e383e` | Connect OpenCode providers from the model picker with a key or browser sign-in |
| `4fb72a0` | Answer native agent questions and render agent activity richly |
| `202f9a2` | Carry agent decisions and evidence through handoffs; keep Claude tool kinds |
| `7717577` | Document native runtime capabilities and Auto Mode readiness |
| `5450b4c` | Keep a copy button on small code snippets; test OpenCode connect and packaged rich replies |
| (release commit) | Version 0.10.2 and this report |

**Installer:**
- `release\Milo-Setup-0.10.2-x64.exe`, 178,579,888 bytes (larger because Mermaid and KaTeX are bundled).
- SHA-256 `4794d1e7110f6ec123b3ccc37525786d861be2803ed1b286fbe177619b839be1`.
- Not code-signed. The data format is unchanged from 0.10.0.

Visual evidence (local, not in Git): `artifacts/native-agent-experience/` holds fixture screenshots under `desktop/` and live results under `live/`.
