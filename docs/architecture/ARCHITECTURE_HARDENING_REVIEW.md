# Architecture hardening review

## State owners and corrections

| State | Authority and correction |
| --- | --- |
| Conversation and mode | `Repository` holds persisted conversation state. `CliRuntimeService` now owns a preparation claim before any pending runtime, account or attachment check, then moves through the existing native dispatch and terminal lifecycle. A stale caller cannot commit the old mode after preparation. |
| Native choice and working directory | The CLI service uses the captured route, model and effort for validation, and compares them with current state before committing. `ConversationProjects` resolves the canonical project. `ExecutionLeases` arbitrates Work ownership after scope resolution. |
| Context review, route and history | `HandoffService` owns each pending preview through approval. It compares destination availability, mode and context-window evidence and commits the runtime route, queue and timeline in one SQLite transaction. Operational telemetry follows the commit. |
| Plugin eligibility and credentials | `PluginService` continues to own configuration, discovery and credential handoff. Conversation-scoped selection comes from the authoritative project resolver. Native configurations re-evaluate eligibility after asynchronous credential reads. Presentation diagnostics and structured tool results are sanitized in main. |
| Project, tabs and visual state | `ConversationProjects` owns per-conversation project selection. `WorkspaceService` and dock state own explicitly opened tools and buffers. The tools folder is an input for legacy default Work binding, with explicit project and No Project states taking precedence. |
| Approvals, questions and cancellation | The responsible runtime adapter and CLI service own pending requests, native identity and terminal events. User decisions remain the authority. CLI preflight Stop happens before a native task exists. Existing Work uncertainty keeps a lease until matching termination evidence is available. |

## Reuse and remaining debt

The picker, Side Chat and Main Chat now read conversation-scoped plugin eligibility from the same service that produces native configuration. Both CLI text and attachment sends use the same preparation boundary. Runtime-specific processes and wire contracts remain separate because their native session and cancellation semantics differ.

Plugin selection during preparation and immediate revocation inside an active native session are separate contracts. The latter needs additional verification. Direct plugin launch, discovery and authentication still have separate connection lifecycles. The current MCP dependency emitted an OAuth discovery-state callback binding warning in its fixture. This audit exercised the existing OAuth fixture and did not establish the newer callback verification contract.

The handoff approval transaction prevents partial local state after a history-write failure. Native acceptance, local acknowledgement and independently verified completion remain separate. A lost provider acknowledgement or restart after a write can still be ambiguous. No unified execution dispatcher or cross-runtime owner fencing was added.

An eventual supervised controller should use documented main-process service entry points, validate all proposed actions before mutation and expose the existing evidence states. The readiness assessment lists the capabilities that still lack evidence required for that boundary.
