# M1 architecture

Next.js 16 + React + TypeScript provides the dashboard. Tailwind CSS 4 and local CSS define the dark studio interface. Next rewrites `/api/*` to FastAPI at `127.0.0.1:8000`, so browser requests use the same origin in development and production. The frontend is pre-renderable and does not need the backend during its production build.

FastAPI owns persistence and execution. A SQLite store uses parameterized queries, foreign keys, WAL, explicit state transitions, and a partial unique index that permits exactly one `RUNNING`/`VERIFYING` record. Each operation opens a short-lived connection. An OS lifetime lock prevents multiple backend instances from recovering one another's live work.

## Modules

| Module | Responsibility |
| --- | --- |
| `backend/forge/main.py` | API, request validation, origin/host restrictions, lifecycle ownership |
| `storage.py` | Projects, requests, plans, reports, bounded events, durable transition history |
| `models.py` | Input schemas, state graph, versioned reusable agent report schema |
| `orchestrator.py` | Recipe planning, explicit start, agent dispatch, verification, cancellation, final reports |
| `agents.py` | `AgentAdapter` contract, built-in `DemoAgentAdapter`, deterministic recipe |
| `safety.py` | Server-issued workspace IDs, path containment, link checks, instance lock |
| `verifier.py` | Allowlisted subprocess launch, filtered environment, bounded output, timeout, kill/drain/reap |
| `acceptance.py` | Trusted independent test runner, individual case outcomes and exit codes |

## Execution lifecycle

`PENDING → PLANNED → RUNNING → VERIFYING → SUCCEEDED | FAILED`

Pending/planned tasks may be canceled. Running/verifying tasks may fail, cancel, or become interrupted. Terminal states have no outgoing transitions. Unsupported tasks persist in `PLANNED`, carry an explanatory plan, and cannot start. Plans are persisted before becoming `PLANNED`. The user explicitly starts only after reviewing the plan.

The orchestrator creates one asyncio task per execution. The demo writes three predefined files using exclusive creation into a fresh task directory. The agent's return value describes work, not an authoritative success decision. The verifier separately runs generated tests and trusted acceptance tests. It requires nonempty, correctly structured evidence, the expected case count, all passing outcomes, and exit code zero. Even if generated tests fail, independent acceptance tests still run. Failure, missing evidence, invalid output, output overflow, and timeout cannot produce success.

Verifier commands that actually start are persisted before awaiting completion, so canceled/timed-out runs retain their command record. Final manifests include real file sizes and SHA-256 hashes, including safe partial files. Reports retain version, task and adapter identity, work performed, files, command arrays, test evidence, errors/warnings, completion status, and next action. Commands with no completed test result are not represented as passed tests.

Cancellation sets an asyncio event, reaches adapter checkpoints, kills a live verifier process, drains its pipe, and waits for cleanup before returning `CANCELED`. Graceful backend shutdown requests cancellation. Abrupt termination leaves an active SQLite state; the next exclusive backend owner marks it `INTERRUPTED`, preserves prior evidence/files, and never automatically repeats it. The SQLite transition history is separate from the rolling event log.

The dashboard polls selected-task evidence every second and the global task list every 1.5 seconds. It keeps the global active state current when another task is selected. No WebSocket server, queue, distributed scheduler, or external model is required.

## Extension boundary

`AgentAdapter.execute(task, workspace, paths, log, canceled) -> AgentReport` is the runtime contract. A registry currently exposes only `demo`. Future OpenCode/Antigravity adapters can implement this contract after a separate isolation milestone. The request schema currently rejects other IDs. No runtime Codex integration is installed. Plans include a planner identifier, tasks retain original requests and selected adapter IDs, and reports carry a schema version. A schema migration strategy should accompany future database changes; M1 marks SQLite `user_version=1` and assumes its own new database.

Future model/account switching can build on persisted original requests, plan records, adapter identities, reports, events, and transition history. M1 deliberately includes no RAG, vector database, autonomous repair loop, or provider credentials.
