# Context integrity results

| Property | Verified behavior | Evidence |
| --- | --- | --- |
| Maximum | Carries available conversation turns and flags an insufficient destination budget | Handoff fixtures |
| Smart | Selects bounded conversation context, including the relevant correction in the matrix fixture | Handoff fixtures |
| Incremental | Uses the destination's native sync marker where present and checks the subsequent change on return | Handoff fixtures and stub CLI journey |
| Custom | Queues the selected message IDs and the reviewed text | Handoff matrix |
| Profile and sync | On approval, a previously unseen profile can be queued. Only eligible delivered context advances it. Native identity, authorization route or directory changes invalidate previous sync | Handoff and database fixture assertions |
| Stale preview | Changed project scope or destination conditions invalidate the earlier review | Handoff fixture regression |
| No Project | An active folder in the Work tools contributes no Git data | Production handoff regression and separate Electron project/Hub journey |
| Different explicit project | The currently active tools folder is excluded when its canonical root differs from the conversation's saved project | Production handoff regression |
| Project rebinding | Clears pending context and sync markers, detaches recorded CLI session IDs and invalidates frozen Side Chat context tied to the previous binding | Handoff and project fixture assertions |
| Same-runtime native continuity | OpenCode retained its native session ID and recalled the study code plus the correction after Milo reopened SQLite and resumed | Three real requests to the approved NVIDIA model |
| Multi-runtime delivery and return | Codex → Claude Code → Codex received the inspected generated payloads and reused the first native ID | Standalone Electron with stub CLIs |
| Unconfirmed Stop | A stopped CLI turn without completion preserves reviewed context for recovery and keeps its occupied Work lease. The tested Claude Code process-exit event releases it | Lifecycle regression with real SQLite and stub process |

The live study uses synthetic text and one model. It establishes correction and recall in that session. Live long-context acceptance at model boundaries, retention after compression, actual cross-model token accounting, attachment recall across providers and simultaneous live runs remain unverified. The repository's attachment and Side Chat fixtures establish application handling and isolation for their test inputs. Attachment compatibility and actual visual interpretation depend on the route and model.

Use [the switching matrix](RUNTIME_SWITCHING_MATRIX.md) for the per-strategy queue results and the [readiness report](../reports/MILO_RUNTIME_RELIABILITY_AND_AUTO_MODE_READINESS_REPORT.md) for the exact live rerun commands.
