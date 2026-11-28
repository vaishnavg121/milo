# Native capability matrix (v0.10.3)

What each runtime exposes to a third-party client through its documented interface, and what Milo does with it. Sources, read 2026-11-27:

| Runtime | Source |
| --- | --- |
| Codex | Codex 0.172.0 `codex app-server generate-json-schema` (the protocol it ships) |
| Claude Code | Claude Code / Agent SDK documentation (user input, permissions, headless stream-json) |
| Cursor | Agent Client Protocol (ACP) as Cursor's `agent acp` implements it |
| OpenCode | the `@opencode/client` 2.0.32 protocol and types |
| Antigravity | ACP; coding is gated in Milo |

Legend:

| Code | Meaning |
| --- | --- |
| **N** | native support exists in the interface |
| **M** | implemented in Milo |
| **F** | fixture-tested (stand-in runtime, deterministic) |
| **L** | live-verified with the real runtime |
| **T** | available only through the runtime's own terminal (Milo's Work terminal tab) |
| **—** | not exposed to third-party clients by this interface |
| **B** | blocked (authorization or Milo restriction) |

| Capability | Codex | Claude Code | Cursor | OpenCode | Antigravity |
| --- | --- | --- | --- | --- | --- |
| Streaming text | N M F L | N M F | N M F (L in 0.10.0) | N M L | B |
| Markdown in replies (rendered by Milo: tables, task lists, code, math, Mermaid) | N M F L | N M F | N M F L (failed during the 0.10.2 live run; a live Chat turn rendered a table in 0.10.3) | N M | B |
| Reasoning summary | N M (`item/reasoning/summaryTextDelta`) | not confirmed in docs for the main session | N M (`agent_thought_chunk`) | N (reasoning parts) | B |
| Tool calls with status | N M F L (`commandExecution`, `mcpToolCall`, `webSearch`) | N M F (`tool_use` / `tool_result`) | N M F L (`tool_call`, kinds) | N M | B |
| Command output and exit code | N M F L | output N M; exit code not separate | output N M | N M | B |
| File changes and diffs | N M F L (`fileChange`, `turn/diff/updated`) | N M F (Edit / Write input) | N M F (`diff` content) | N M | B |
| Plan / progress | N M F (`turn/plan/updated`) | TodoWrite input, used only when it has the exact todo shape (docs do not confirm the schema; tasks are the default now) | N M (`plan`) | — | B |
| Images | N M F (`imageView` path, `imageGeneration` savedPath; shown only inside the workspace) | Read of a workspace image → M F | image content blocks N (not rendered yet) | file parts N (not rendered yet) | B |
| Structured questions | N M F (`item/tool/requestUserInput`, experimental API; single choice, "other", secret) | N M F (`AskUserQuestion` via the approval tool; 1–4 questions, 2–4 options, multi-select; live check pending you) | — (ACP has no question request) | schema present, but no event or reply endpoint in client 2.0.32 → — | B |
| Permission requests | N M F L (command / file approvals; Approve once, for session, Deny) | N M F (permission prompt tool; allow / deny) | N M F L (`session/request_permission`; Chat mode declines all) | N M L (`permission.list` / `reply`) | B |
| Cancellation | N M F L | N M F | N M F L | N M L | B |
| Usage / context window | N M L (`tokenUsage`, `modelContextWindow`) | N M (`modelUsage`) | — | N M | B |
| Provider sign-in from Milo | ChatGPT sign-in via app-server N M L | CLI's own login (terminal) T | CLI's own login N M L | API key `integration.connect.key` and OAuth `integration.oauth.*` N M F, inline in the model picker (v0.10.3); terminal fallback T | B |
| Local execution telemetry and outcome evidence (v0.10.3) | M F | M F | M F | not recorded yet | B |
| One work-mode writer per folder (v0.10.3 lease) | M F | M F | Chat only (no lease needed) | M (checked when a prompt starts) | B |
| Crash interruption reported after restart (v0.10.3) | M F | M F | Chat only | OpenCode keeps its own session state | B |

Notes:

- Questions are interactive only when they arrive through these documented requests. Assistant text that lists options is never turned into a question.
- Answers go back with each runtime's documented shape:
  - Codex: `{ answers: { <questionId>: { answers: [...] } } }`, keyed by question id.
  - Claude Code: `updatedInput` with the original `questions` and `answers` keyed by question text, several labels joined with ", ".
- Images are shown only from inside the open folder, as PNG, JPEG, GIF, WebP or BMP up to 12 MiB. Remote images are not fetched, and image paths outside the folder are refused (for example Codex's generated-images folder).
- Mermaid runs in strict mode (no HTML labels, no click handlers, sanitized SVG). Raw HTML in replies is shown as text.
- v0.10.3 parity check: the rich-response fixture coverage is unchanged and still passes. It covers Markdown tables, task lists, math, Mermaid, code blocks with Open in editor, failed commands with exit codes, diffs and workspace images. The evidence is `tests/unit/richEvents.test.ts`, `tests/desktop/native-experience.spec.ts` and the new `tests/desktop/workflow-0103.spec.ts` rich-reply journey. No new runtime interface was added, so the live columns are as verified in v0.10.2.
