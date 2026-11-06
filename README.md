# Jev Forge v0.1

A local development studio with a complete plan → execute → verify → report workflow. M1 runs one **predefined Python calculator recipe**, without an AI model, credentials, or cloud services. Other requests are retained with a clear unsupported-task explanation.

## First-time setup (Windows 11)

Requirements: Python 3.12+, Node.js 20.9+, Git, and pnpm. This checkout was verified with Python 3.14.7, Node 24.19.0, and pnpm 10.32.1. The packageManager field pins pnpm; an existing Corepack shim can download that version on first use. No global software installation is performed by the project.

From this repository in PowerShell:

```powershell
cd C:\Users\gvnag\Documents\ChatGPT\Milo
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.lock
pnpm.cmd install --frozen-lockfile
.\scripts\dev.ps1
```

If Windows blocks the script, use a policy override for that process only:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\dev.ps1
```

Open [the dashboard](http://127.0.0.1:3000). Backend API documentation: [FastAPI docs](http://127.0.0.1:8000/docs). Both services bind to loopback. Leave the launcher terminal open; **Ctrl+C stops both child process trees**. Logs are under `.jev-forge/logs/`; the launcher replaces service logs each run and disables backend access logging. It checks dependencies, port conflicts, and service readiness, and cleans up if startup fails.

Dependencies need internet for initial installation. The installed application and calculator workflow run offline; there are no remotely hosted fonts or assets.

## Try M1

1. Create a project, such as “Calculator lab”.
2. Click **Use this task** on the Python calculator recipe card.
3. Submit using the arrow button (**Generate plan**).
4. Review the explicitly deterministic implementation plan; click **Start execution**.
5. Inspect **Activity**, **Files**, **Tests**, and **Report**. Click a filename to inspect its real contents. Download the full JSON report from the report panel.
6. Restart the services. Projects, requests, plans, logs, results, and manifests remain available. An execution interrupted by a hard stop becomes `INTERRUPTED`; it is never automatically repeated.

The supported request is:

> Build a Python calculator with addition, subtraction, multiplication, division, error handling, and unit tests.

Matching ignores casing, repeated whitespace, and trailing periods/exclamation marks. Extra requirements are unsupported rather than silently discarded. Use the recipe button for reliable selection. The resulting calculator exposes `add`, `subtract`, `multiply`, and `divide`; it rejects invalid types, booleans, nonfinite values, oversized numeric inputs/results, and zero divisors. Six developer tests and fourteen independent acceptance tests run in separate Python processes.

**Stop execution** terminates a running verifier and retains partial files. This small demo can complete in less than a second; automated tests also exercise cancellation against a genuinely slow child process. Completed, failed, canceled, and interrupted tasks are immutable executions. Create a new task to retry.

## Tests and production build

```powershell
.\.venv\Scripts\python.exe -m pytest -q --junitxml=evidence/backend-tests.xml
pnpm.cmd typecheck
pnpm.cmd build
.\scripts\dev.ps1 -Production
```

The first command tests real SQLite, filesystem writes, and subprocesses. No API keys or external agents are used. The recorded JUnit results are in `evidence/backend-tests.xml`. The backend suite requires permission to create local sockets for Windows asyncio; a restricted agent sandbox may block that even before the application starts. Normal local PowerShell does not have that agent restriction.

To run services separately, in two terminals from the repository root:

```powershell
.\.venv\Scripts\python.exe -m uvicorn forge.main:app --app-dir backend --host 127.0.0.1 --port 8000 --no-access-log
```

```powershell
pnpm.cmd dev
```

Use one backend process, without `--reload` or multiple workers. The instance lock refuses a second owner of the same data directory. Restart the backend after backend code changes. Frontend development changes reload normally.

## Local data and configuration

- Database: `.jev-forge/forge.sqlite3`, with SQLite WAL files.
- Disposable artifacts: `.jev-forge/workspaces/<project-id>/<task-id>/`.
- Service logs: `.jev-forge/logs/`.
- Optional `JEV_DATA_DIR` environment variable selects a dedicated data directory; relative values resolve from the launch working directory. The UI displays the default path hint; API evidence uses workspace-relative names. `.env.example` is a reference; the Python backend does not automatically load `.env` files.

To set the data directory for a launch:

```powershell
$env:JEV_DATA_DIR = 'C:\dev\jev-forge-data'
.\scripts\dev.ps1
```

Data, workspaces, dependencies, caches, real `.env` files, and logs are ignored by Git. Back up the data directory while services are stopped. M1 does not delete projects, tasks, or workspaces automatically.

See [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY.md](SECURITY.md), and [MILESTONE_1_REPORT.md](MILESTONE_1_REPORT.md) for architecture, limits, validation evidence, and Git delivery status.
