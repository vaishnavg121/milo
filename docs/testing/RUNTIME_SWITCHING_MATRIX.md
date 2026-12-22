# Runtime switching matrix

The reliability fixture calls the production `HandoffService` against temporary SQLite databases. Stub capabilities represent the five runtimes. Each cell starts with a synthetic conversation and correction, runs preview and approval, and checks the context queued for the exact destination or the reason approval is blocked. Each ordered pair is evaluated independently.

`Q` means the reviewed context was queued and checked. `G` means the destination gate refused the switch and nothing was queued. A queued handoff still requires a user send and runtime acceptance. The table contains **64 queued and 16 gated cases**. There were **zero live cross-runtime handoffs**.

| Source | Destination | Maximum | Smart | Incremental | Custom |
| --- | --- | --- | --- | --- | --- |
| Codex | Claude Code | Q | Q | Q | Q |
| Codex | OpenCode | Q | Q | Q | Q |
| Codex | Antigravity | G | G | G | G |
| Codex | Cursor | Q | Q | Q | Q |
| Claude Code | Codex | Q | Q | Q | Q |
| Claude Code | OpenCode | Q | Q | Q | Q |
| Claude Code | Antigravity | G | G | G | G |
| Claude Code | Cursor | Q | Q | Q | Q |
| OpenCode | Codex | Q | Q | Q | Q |
| OpenCode | Claude Code | Q | Q | Q | Q |
| OpenCode | Antigravity | G | G | G | G |
| OpenCode | Cursor | Q | Q | Q | Q |
| Antigravity | Codex | Q | Q | Q | Q |
| Antigravity | Claude Code | Q | Q | Q | Q |
| Antigravity | OpenCode | Q | Q | Q | Q |
| Antigravity | Cursor | Q | Q | Q | Q |
| Cursor | Codex | Q | Q | Q | Q |
| Cursor | Claude Code | Q | Q | Q | Q |
| Cursor | OpenCode | Q | Q | Q | Q |
| Cursor | Antigravity | G | G | G | G |

The standalone Electron handoff journey exercises a narrower but deeper path with stub CLIs. It sends Codex → Claude Code → Codex through the renderer, checks the text received by each fake process, and verifies the original Codex thread is reused. The return carries newly eligible context. The matrix by itself provides no evidence about a backend accepting or using those payloads. Antigravity as a source is synthetic history in every row. Cursor fixture entries do not grant real Cursor Work permissions.

```powershell
$env:MILO_RELIABILITY_ARTIFACTS = '1'
node --import tsx --test tests/unit/handoff.test.ts
& node_modules/.bin/playwright.CMD test handoff.spec.ts --workers=1
```

The first command sequence writes per-cell verdicts to the ignored `artifacts/runtime-reliability-verification/fixture-switching-matrix.json`.
