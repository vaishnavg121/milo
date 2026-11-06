import asyncio
import hashlib

from .agents import AGENTS, plan_for
from .models import ACTIVE, AgentReport, State
from .storage import Conflict, Store
from .safety import Workspaces
from .verifier import VerificationEngine


class Orchestrator:
    def __init__(self, store: Store, paths: Workspaces, agents=None, verifier=None):
        self.store, self.paths = store, paths
        self.agents = agents if agents is not None else AGENTS
        self.verifier = verifier or VerificationEngine(paths)
        self.worker = None
        self.current_id = None
        self.canceled = asyncio.Event()

    def create_task(self, project_id, request, agent_id):
        task = self.store.create_task(project_id, request, agent_id)
        self.store.event(task['id'], 'Request persisted. Generating deterministic recipe plan.')
        self.store.save(task['id'], 'plan', plan_for(request))
        self.store.transition(task['id'], State.PLANNED)
        return self.store.task(task['id'])

    async def start(self, task_id):
        task = self.store.task(task_id)
        if not task['plan'] or not task['plan']['supported']:
            raise Conflict('This request is saved but unsupported. Use the calculator recipe.')
        if self.worker is not None and not self.worker.done():
            raise Conflict('Another execution is active. Wait or cancel it first.')
        # SQLite also enforces the single active execution across connections.
        self.store.transition(task_id, State.RUNNING)
        self.current_id = task_id
        self.canceled = asyncio.Event()
        self.worker = asyncio.create_task(self.execute(task, self.canceled))
        return self.store.task(task_id)

    async def cancel(self, task_id):
        task = self.store.task(task_id)
        if task['status'] in ACTIVE:
            if task_id != self.current_id or self.worker is None:
                raise Conflict('Execution ownership is uncertain; restart to reconcile safely.')
            self.canceled.set()
            # Wait for subprocess cleanup before publishing a terminal state.
            await self.worker
        else:
            self.store.transition(task_id, State.CANCELED)
            report = AgentReport(task_id=task_id, agent_id=task['agent_id'], completion_status='CANCELED',
                                 warnings=['Task canceled before execution; no agent was dispatched.'],
                                 recommended_next_action='Submit a new task when ready.')
            self.store.save(task_id, 'report', report.model_dump())
        return self.store.task(task_id)

    async def execute(self, task, canceled):
        task_id = task['id']
        report = AgentReport(task_id=task_id, agent_id=task['agent_id'])
        log = lambda message: self.store.event(task_id, message)
        workspace = None
        try:
            if canceled.is_set():
                raise asyncio.CancelledError
            workspace = self.paths.task(task['project_id'], task_id, create=True)
            log(f'Disposable workspace: workspaces/{task["project_id"]}/{task_id}')
            report = await self.agents[task['agent_id']].execute(task, workspace, self.paths, log, canceled)
            self.store.save(task_id, 'report', report.model_dump())
            if canceled.is_set():
                raise asyncio.CancelledError
            self.store.transition(task_id, State.VERIFYING)
            for suite in ('generated', 'acceptance'):
                log(f'Running {suite} tests with isolated Python process.')
                def started(command):
                    # Retain commands that actually started, even when canceled or timed out.
                    report.commands_executed.append(command)
                    self.store.save(task_id, 'report', report.model_dump())
                evidence = await self.verifier.run(workspace, suite, canceled, on_started=started)
                report.test_outcomes.append(evidence)
                self.store.save(task_id, 'report', report.model_dump())
                log(f'{suite}: {evidence["tests_run"]} tests; '
                    f'{"PASS" if evidence["passed"] else "FAIL"}; exit {evidence["exit_code"]}')
                # Run independent tests even when developer tests fail; preserve both sources of evidence.
            if canceled.is_set():
                raise asyncio.CancelledError
            passed = all(result['passed'] for result in report.test_outcomes)
            report.completion_status = 'SUCCEEDED' if passed else 'FAILED'
            report.recommended_next_action = ('Review the generated files and completion report.' if passed
                                               else 'Inspect failing test evidence; submit a new task after repair.')
            if not passed:
                report.errors.append('Verification failed. See individual test outcomes.')
        except asyncio.CancelledError:
            report.completion_status = 'CANCELED'
            report.warnings.append('Execution canceled; partial files were retained for inspection.')
            report.recommended_next_action = 'Review retained files. Submit a new task to retry.'
        except Exception as exc:
            report.completion_status = 'FAILED'
            report.errors.append(f'{type(exc).__name__}: {str(exc)[:2000]}')
            report.recommended_next_action = 'Inspect the error and retained workspace before retrying.'
            self.store.event(task_id, report.errors[-1], 'error')
        finally:
            # Capture partial writes too; never walk untrusted directories or follow links.
            if workspace is not None:
                from .models import FileRecord
                for name in ('calculator.py', 'test_calculator.py', 'README.md'):
                    try:
                        path = self.paths.file(workspace, name)
                        if path.is_file() and path.stat().st_size <= 65536 and path.stat().st_nlink == 1:
                            payload = path.read_bytes()
                            record = FileRecord(path=name, bytes=len(payload), sha256=hashlib.sha256(payload).hexdigest())
                            report.files = [r for r in report.files if r.path != name] + [record]
                    except (ValueError, OSError):
                        report.warnings.append(f'Unsafe file excluded from manifest: {name}')
            self.store.save(task_id, 'report', report.model_dump())
            self.store.transition(task_id, State(report.completion_status))

    async def shutdown(self):
        if self.worker is not None and not self.worker.done():
            # Graceful shutdown is a known cancellation; hard crashes recover as INTERRUPTED.
            self.canceled.set()
            await self.worker
