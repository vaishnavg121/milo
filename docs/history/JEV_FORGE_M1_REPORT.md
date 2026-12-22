# Jev Forge M1 delivery report

Date: 6 November 2026. Version: **0.1.0**. Status: **implemented and verified locally; ready for the user's manual review**.

## Implemented

- Next.js 16 / TypeScript / Tailwind dark dashboard, project creation and selection, recent tasks, task submission, reviewed deterministic plans, start/stop controls, and useful empty/error/loading states.
- FastAPI orchestration with SQLite persistence for projects, original requests, selected adapters, plans, status, timestamped events, transition history, file manifests, and versioned structured reports.
- A working `DemoAgentAdapter` behind an `AgentAdapter` contract. It writes a real calculator, six developer unit tests, and usage notes into a fresh disposable workspace.
- A separate verification engine runs developer tests and fourteen trusted independent acceptance tests through the current Python interpreter. Actual exit codes, commands, per-case results, timing, and bounded output are recorded. An agent's own success assertion cannot override failed evidence.
- File inspection, sizes and SHA-256 hashes, test details, report inspection/download, real subprocess cancellation, timeout/error handling, one active execution, and startup reconciliation of uncertain work.
- A read-only settings/integrations dialog truthfully describes the implemented local demo and future disabled OpenCode/Antigravity integrations. No credentials, external models, runtime Codex integration, cloud services, Docker, or distributed queue.
- Windows development/production launcher, pinned package lockfiles, automated tests, architecture/security documentation, and recorded verification evidence.

## Architecture decisions

The existing empty repository at `C:\Users\<user>\Documents\ChatGPT\Milo` was reused. The preferred `C:\dev\jev-forge` directory did not contain an existing repository, so no duplicate project was created.

Next proxies same-origin API requests to the loopback FastAPI service. SQLite and local disposable files supply the complete persistent context. A partial SQLite unique index enforces one active task; an OS lifetime lock prevents competing backend owners. An asyncio task performs each execution, with cooperative adapter cancellation and process termination for verification. The frontend polls real persisted evidence. The supported recipe is deliberately deterministic and exact after simple normalization. Further requests are retained with an unsupported-task explanation.

See `ARCHITECTURE.md` for module boundaries and `SECURITY.md` for the explicit isolation limits.

## Startup commands

Dependencies are installed in this checkout. From PowerShell:

```powershell
cd C:\Users\<user>\Documents\ChatGPT\Milo
.\scripts\dev.ps1
```

First-time setup on another checkout:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.lock
pnpm.cmd install --frozen-lockfile
.\scripts\dev.ps1
```

For production mode:

```powershell
pnpm.cmd build
.\scripts\dev.ps1 -Production
```

If script execution is blocked, use `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\dev.ps1`. Dashboard: `http://127.0.0.1:3000`; backend documentation: `http://127.0.0.1:8000/docs`. Ctrl+C in the launcher terminal stops both services. Services used for verification were stopped after the shutdown check. Demo history remains in the ignored `.jev-forge` directory for manual review.

## Test commands and recorded results

```powershell
.\.venv\Scripts\python.exe -m pytest -q --junitxml=evidence/backend-tests.xml
pnpm.cmd typecheck
pnpm.cmd build
```

Verified environment: Windows, Python 3.14.7, Node.js 24.19.0, pnpm 10.32.1, Next.js 16.4.5, FastAPI 0.141.1, SQLite from the current Python distribution.

| Mandatory acceptance criterion | Evidence and result |
| --- | --- |
| Backend starts | Uvicorn startup completed on 127.0.0.1:8000; launcher readiness probe succeeded. |
| Frontend starts | Both `next start` and the Windows development/production launcher served the dashboard on port 3000. |
| Project creation | Browser-created “Calculator lab”; API workflow test also receives 201. |
| Task submission persists | Original request and task reload after database reopen; browser workflow retained its request. |
| Planning works | Persisted `deterministic-recipe-v1`, five steps, explicit user start; unsupported request retained with no execution control. |
| Agent creates files | Real calculator.py, test_calculator.py, README.md; byte counts/hashes persisted and actual source opened through the Files tab. |
| Independent tests pass | Browser run showed developer suite 6/6 and independent acceptance suite 14/14; both exit codes zero. |
| Failures produce FAILED | A broken arithmetic adapter with deliberately misleading passing developer tests and its own success claim still fails the independent acceptance suite and ends FAILED. |
| Cancellation works | A real 30-second Python child is canceled in under three seconds in the automated test; partial files retained; browser also canceled a planned unsupported task. |
| Unsafe paths rejected | Seven traversal/absolute/stream variants, Windows junction escape, symlink escape, and hard-linked verifier input tested successfully. No skips in this Windows run. |
| SQLite survives restart | Automated close/reopen comparison plus complete service stop/restart through the launcher; the same completed browser task and evidence reappeared. |
| Interrupted work reconciled | Tests seed persisted RUNNING and VERIFYING states, then start a new app owner. Both become INTERRUPTED; a sentinel file remains unchanged and execution is not repeated. |
| Type checking | `next typegen && tsc --noEmit` exits zero; see `evidence/typecheck.txt`. |
| Production build | Optimized Next build completes successfully; see `evidence/production-build.txt`. |
| Unrelated files untouched | New code/data stayed in the current repository, dependency caches, and test temporary directories. Escape/hard-link tests preserve external sentinels. Git audit includes only source, docs, lockfiles, and evidence; data/caches/workspaces are excluded. |

**Backend final result: 25 passed, 0 failed, 0 skipped.** JUnit evidence is `evidence/backend-tests.xml`. Additional checks cover bounded logs, malformed/oversized verifier output, filtered environment secrets, invalid transitions, cross-site writes, unexpected hosts, missing records, instance locking, and the database's independent active-task constraint.

One upstream `StarletteDeprecationWarning` reports that Starlette's test client intends to migrate from httpx to httpx2. It does not fail the suite. A Windows pipe cleanup warning discovered during development was fixed by draining terminated child stdout; the final run has no pipe warning. Restricted agent execution initially blocked asyncio's internal loopback sockets; the passing backend runs used local socket access. A sandboxed Corepack cache lookup also failed; the recorded type check/build used the installed host package-manager cache and passed.

## Browser verification

BrowserOS neo exercised project creation → recipe selection → submission → plan review → execution → logs → file inspection → tests → report. The completed task was `38bc3b43e8d5442c86b5302b48ec66a2`. The UI displayed 13 persisted execution events, three actual files, and 20/20 tests. Report download and settings open/Escape close were exercised. An unsupported “Build a Kanban app” request was saved with an explanation, had no Start control, and was canceled.

The completed task survived a full application restart. Desktop and 390-pixel mobile layouts were inspected. The mobile document width and viewport both measured 390 pixels, with recent-task navigation available. The Windows launcher was exercised in development and production, and an interactive Ctrl+C produced “Jev Forge services stopped.”

## Known limitations

- One predefined calculator recipe and one active task. Natural-language variations or additional requirements are not implemented. Use the recipe button.
- No real coding-agent integrations, provider accounts, chat models, Jev routing, code editor, arbitrary terminal, browser automation inside the product, Git automation, autonomous repair, or milestone progression. These remain future work.
- Path restrictions are not OS sandboxing. Only the trusted built-in recipe is suitable for execution. Do not expose the app beyond loopback or run untrusted edited Python through it.
- The demo is fast and can finish between UI polls. Backend tests verify cancellation using a genuinely slow process.
- No task deletion, automatic artifact retention policy, schema migration framework, authentication, multi-user support, or pagination. Data remains local until manually removed with services stopped.
- Backend code changes require a restart. M1 runs one backend worker; no reload supervisor is used. Terminal tasks are immutable and cannot be retried in place.
- The implementation was run on Windows with Python 3.14.7; the documented Python 3.12+ minimum was not independently tested on every supported interpreter.

## Git delivery

Implementation commit: **`958108190d2661399ab56798019594f97924b04f`** — `Build Jev Forge M1 local orchestration prototype`.

Branch: **master**, the inherited initial/default branch of this repository. The implementation is committed directly on it. This report is a follow-up documentation commit; `git log -2 --oneline` shows both delivery commits, and `git rev-parse HEAD` identifies the report commit.

Push status: **not pushed — no remote was configured**. No repository was created and no force push was attempted. After choosing or creating the intended private GitHub repository, run:

```powershell
git remote add origin <YOUR_PRIVATE_REPOSITORY_URL>
git push -u origin master
```

## Recommended next milestone

First perform the requested manual M1 walkthrough using the recipe button. Then make isolation and adapter conformance the next milestone: OS/process isolation tests, clear artifact-access rules, and one real adapter integration only after those controls pass. Keep model routing and autonomous repair out of that step until the single-adapter workflow is reliable.
