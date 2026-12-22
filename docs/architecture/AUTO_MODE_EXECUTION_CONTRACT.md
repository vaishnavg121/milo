# Auto Mode execution contract

## Version 1 design and existing typed surfaces

Manual execution remains the authority. The future caller must use the same main-process services as the renderer, with the same runtime capability gates, working-directory checks, authorization route and user approvals. Stage A's Jev decision and Auto Mode Lab interfaces remain non-executing. This document describes the contract boundary and current coverage. A unified executable v1 dispatcher is still outstanding.

| Operation | Existing authority and evidence |
| --- | --- |
| Resolve runtime, model and effort | `CliRuntimeService` model projection, route/account validation and version-specific gates. OpenCode uses `AgentService` catalogue and session controls. Use an exact discovered model and supported variant or effort. |
| Resolve project and access | `ConversationProjects` and `WorkspaceService` resolve the bound canonical root in main. `ExecutionLeases` arbitrates Work ownership. An absent project does not authorize the active tools folder. |
| Prepare, approve and deliver context | `HandoffService` captures binding and runtime state, projects a budget, and validates reviewed changes at approval. The destination adapter includes queued context on an explicitly submitted turn. A separate acceptance boundary advances the destination sync marker. |
| Create or resume native session | The owning `AgentService` or `CliRuntimeService` adapter uses the repository's workspace, runtime, route and native-session identity. Preserve historical model attribution. Native identity replacement clears the previous sync boundary. |
| Start and observe execution | Runtime-native sends and updates projected by `AgentService` and `CliRuntimeService`. CLI turn state is defined by `TurnClock` and `TurnSignal`. `ExecutionEvent` supplies a typed, append-only evidence envelope. |
| Answer or approve | Route the current request to its owning conversation, adapter and native session through its existing answer or permission operation. Apply supported decisions and require the user to approve any action needing consent. |
| Stop | Ask the owning adapter once and distinguish confirmation from uncertainty. Matching late terminal evidence can release a held CLI Work lease. Late output cannot append a second terminal conversation message. |
| Read and verify evidence | Read saved messages, native activity, execution events and applicable file/test observations. Transport acceptance, reported completion and independently verified task outcome are three distinct facts. |
| Recover | Read interrupted execution evidence, revalidate project and runtime identity, and inspect possible effects before a fresh authorized turn. No automatic replay of an uncertain action. |

## State and failure semantics

CLI states are `idle → running → complete/error`, or `running → stopping → stopped`. Permissions and questions are separately represented with ownership and pending IDs. No-event notices are observational. A stopped clock can carry `unconfirmedStop` and a live workspace lease. OpenCode's adapter exposes its own phase, pending permissions and session state. A future normalized evidence surface must preserve those differences. Completion by the adapter alone does not establish verification.

| Failure | Safe treatment |
| --- | --- |
| Runtime unavailable, incompatible, or model unsupported | Unsent if validation refused before submission. Resolve an authorized supported route or pick a valid model before proceeding. |
| Authentication required or expired | Require the native sign-in or key path through existing controls. Revalidate the same route. Never reinterpret catalogue metadata as authentication. |
| Quota, rate limit, network or rejected native session | Preserve partial output and inspect acceptance and task-side effects before deciding whether to retry. No automatic provider or billing fallback. |
| Context capacity, delivery, or stale review | Preserve the approved queue where delivery is unproven. Rebuild and review any changed projection. Require verified native identity before Incremental transfer. |
| Permission, user clarification, or plugin authorization | Await the exact current request with the appropriate scope. Deny or expire stale requests. Plugin availability and allowed tools are destination-specific. |
| Workspace conflict or uncertain cancellation | Reject a competing writer while ownership is active. Retain evidence for reconciliation when the same native execution cannot be confirmed ended. |
| Tool error or verification failure | Inspect actual file changes, test results and permissions. Mark effects as uncertain until reconciled. |

The stub Electron switch-and-return journey verifies part of the controlled sequence. The deterministic Auto Mode Lab verifies policy replay without executing actions. Live multi-runtime scripted orchestration, provider-backed recovery and attachment transfers are acceptance gates for a future dispatcher.
