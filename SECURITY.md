# Local execution boundary

M1 executes only a built-in, predefined calculator recipe. Natural-language requests are stored as text and compared with that recipe; they never become code, shell commands, paths, or prompts to a third-party runtime agent.

## Controls implemented

- Backend and frontend launch on `127.0.0.1`; backend rejects unexpected host headers and cross-site browser writes. No permissive CORS configuration is enabled.
- Server-generated hexadecimal project/task IDs determine workspace paths. Clients cannot choose roots, paths, commands, or executables.
- Canonicalized paths must remain within the dedicated task workspace. Absolute paths, traversal, Windows alternate data streams, symlinks, and junctions are rejected. Ancestors are checked, and verifier inputs, downloads, database files, and the instance lock reject hard links where applicable. Demo files use exclusive creation.
- File inspection is limited to the task's persisted manifest and 64 KiB per file; it cannot browse unrelated files. Workspace traversal, junctions, symlinks, and hard links are covered by automated tests.
- Tests run using the backend's exact current Python interpreter, `-I -B`, an absolute trusted runner, and one of two fixed suite names. `shell=True` and shell interpolation are never used for agent execution. The runner imports only the known generated calculator/developer-test files. No dependency installation occurs inside generated workspaces.
- Test subprocesses inherit only the Windows system/temp variables needed for launch; user environment credentials and `PYTHONPATH` are excluded. A sentinel-secret test verifies filtering.
- Each verifier process has a 15-second timeout and a 32 KiB output limit. Cancellation/overflow/timeout terminate and reap it. No third-party agents or child process trees are supported inside the demo. The launcher stops its own service process trees on exit.
- Task logs retain the most recent 200 events with at most 2,000 characters each. Subprocess output is bounded before parsing or storage. State transitions are stored separately. Historical tasks/files remain until the user removes the dedicated data directory while services are stopped.
- A lifetime OS lock and SQLite partial unique index enforce one backend owner and one active execution. Crash recovery never automatically reruns uncertain actions.
- API inputs reject unknown fields and bound project names and request lengths. The UI renders request/file content as text. There are no API keys, credentials, external integrations, analytics SDKs, or cloud dependencies in application logic.
- `.env` files, SQLite/WAL data, generated artifacts, dependencies, and logs are ignored by Git. `.env.example` contains no secrets.

## Limits

**Path checks and Git worktrees are not full security sandboxes.** M1 does not use worktrees. These controls do not isolate a process from the logged-in user's OS permissions, network, filesystem, or resources. A trusted local user could edit the generated Python between checks; a malicious process could race filesystem checks. Hard-link and reparse-point checks reduce accidental escape but do not eliminate time-of-check/time-of-use races. The verifier is an independent correctness check, not an adversarial code-security boundary.

Do not edit generated code into untrusted programs and then execute it through the verifier. Do not expose either service to a network, add public tunnels, or use this as a multi-user server. Local HTTP clients without an Origin header are permitted; there is no authentication against other local processes. The data directory and Python installation must be trusted and user-owned. The configurable data root is a trusted operator setting, not a task input.

Task logs and reports can contain original requests and local filesystem paths. They are not encrypted. The application does not read unrelated user files or inspect environment secrets; do not paste credentials into task requests. Next.js development tooling may have its own telemetry behavior; the launcher disables Next telemetry for its child processes.

Before enabling unrestricted OpenCode, Antigravity, or other external coding agents, implement and separately test OS-level isolation, process-tree/resource limits, network policy, and credential handling. M1 does not claim to provide that isolation.
