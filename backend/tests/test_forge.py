import asyncio
import os
from pathlib import Path
import sqlite3
import time

from fastapi.testclient import TestClient
import pytest

from forge.agents import DEMO_REQUEST, DemoAgentAdapter, plan_for
from forge.main import create_app
from forge.models import State
from forge.safety import InstanceLock, UnsafePath, Workspaces
from forge.storage import Conflict, Store
from forge.verifier import VerificationEngine


def new_task(client, request=DEMO_REQUEST):
    project = client.post('/api/projects', json={'name': 'Calculator lab'}).json()
    response = client.post(f'/api/projects/{project["id"]}/tasks', json={'request': request})
    assert response.status_code == 201, response.text
    return response.json()


def wait_task(client, task_id, statuses=('SUCCEEDED', 'FAILED', 'CANCELED'), timeout=10):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        task = client.get(f'/api/tasks/{task_id}').json()
        if task['status'] in statuses:
            return task
        time.sleep(0.01)
    raise AssertionError(f'Task never reached {statuses}: {task}')


def test_complete_workflow_and_restart(tmp_path):
    with TestClient(create_app(tmp_path)) as client:
        assert client.get('/api/health').json()['status'] == 'ok'
        task = new_task(client)
        task_id = task['id']
        assert task['status'] == 'PLANNED'
        assert task['plan']['planner'] == 'deterministic-recipe-v1'
        assert task['request'] == DEMO_REQUEST
        assert client.post(f'/api/tasks/{task_id}/start').status_code == 200
        task = wait_task(client, task_id)
        assert task['status'] == 'SUCCEEDED', task
        assert [v['tests_run'] for v in task['report']['test_outcomes']] == [6, 14]
        assert all(v['passed'] and v['exit_code'] == 0 for v in task['report']['test_outcomes'])
        assert all(command[1:3] == ['-I', '-B'] for command in task['report']['commands_executed'])
        assert len(task['report']['files']) == 3
        assert [h['to_state'] for h in task['history']] == [
            'PENDING', 'PLANNED', 'RUNNING', 'VERIFYING', 'SUCCEEDED']
        source = client.get(f'/api/tasks/{task_id}/files/calculator.py')
        assert source.status_code == 200
        assert 'def divide' in source.json()['content']
        assert client.post(f'/api/tasks/{task_id}/start').status_code == 409
        assert client.post(f'/api/tasks/{task_id}/cancel').status_code == 409
    with TestClient(create_app(tmp_path)) as client:
        recovered = client.get(f'/api/tasks/{task_id}').json()
        assert recovered == task
        assert len(client.get('/api/projects').json()) == 1


class BrokenAdapter(DemoAgentAdapter):
    async def execute(self, task, workspace, paths, log, canceled):
        report = await super().execute(task, workspace, paths, log, canceled)
        path = paths.file(workspace, 'calculator.py')
        path.write_text(path.read_text().replace('_number(a) + _number(b)', '_number(a) - _number(b)'))
        tests = paths.file(workspace, 'test_calculator.py')
        tests.write_text(tests.read_text().replace('add(2, 3), 5', 'add(2, 3), -1'))
        report.completion_status = 'SUCCEEDED'  # An agent's claim is not authoritative.
        return report


def test_independent_verification_detects_broken_agent(tmp_path):
    with TestClient(create_app(tmp_path, agents={'demo': BrokenAdapter()})) as client:
        task = new_task(client)
        client.post(f'/api/tasks/{task["id"]}/start')
        task = wait_task(client, task['id'])
        assert task['status'] == 'FAILED'
        assert task['report']['test_outcomes'][0]['passed']
        acceptance = task['report']['test_outcomes'][1]
        assert acceptance['exit_code'] == 1
        assert not acceptance['passed']
        assert any(case['status'] == 'failed' for case in acceptance['cases'])


class SlowAdapter(DemoAgentAdapter):
    async def execute(self, task, workspace, paths, log, canceled):
        report = await super().execute(task, workspace, paths, log, canceled)
        path = paths.file(workspace, 'calculator.py')
        path.write_text('import time\ntime.sleep(30)\n' + path.read_text())
        return report


def test_cancel_real_subprocess_and_one_active_execution(tmp_path):
    with TestClient(create_app(tmp_path, agents={'demo': SlowAdapter()})) as client:
        first, second = new_task(client), new_task(client)
        assert client.post(f'/api/tasks/{first["id"]}/start').status_code == 200
        wait_task(client, first['id'], ('VERIFYING',))
        assert client.post(f'/api/tasks/{second["id"]}/start').status_code == 409
        started = time.monotonic()
        response = client.post(f'/api/tasks/{first["id"]}/cancel')
        assert response.status_code == 200
        assert response.json()['status'] == 'CANCELED'
        assert time.monotonic() - started < 3
        assert len(response.json()['report']['files']) == 3
        assert client.post(f'/api/tasks/{second["id"]}/start').status_code == 200
        assert client.post(f'/api/tasks/{second["id"]}/cancel').json()['status'] == 'CANCELED'


def test_timeout_produces_failed(tmp_path):
    paths = Workspaces(tmp_path)
    with TestClient(create_app(tmp_path, agents={'demo': SlowAdapter()},
                               verifier=VerificationEngine(paths, timeout=0.2))) as client:
        task = new_task(client)
        client.post(f'/api/tasks/{task["id"]}/start')
        finished = wait_task(client, task['id'])
        assert finished['status'] == 'FAILED'
        assert 'timeout' in finished['report']['errors'][0]


def test_unsupported_request_is_retained_and_not_executed(tmp_path):
    with TestClient(create_app(tmp_path)) as client:
        task = new_task(client, 'Build an ecommerce store')
        assert task['status'] == 'PLANNED'
        assert not task['plan']['supported']
        assert 'not yet enabled' in task['plan']['summary']
        assert client.post(f'/api/tasks/{task["id"]}/start').status_code == 409
        assert client.post(f'/api/tasks/{task["id"]}/cancel').json()['status'] == 'CANCELED'
    assert not plan_for(DEMO_REQUEST + ' Also delete my files.')['supported']


@pytest.mark.parametrize('status', [State.RUNNING, State.VERIFYING])
def test_restart_reconciles_uncertain_work_without_repeating(tmp_path, status):
    paths = Workspaces(tmp_path)
    store = Store(paths.data / 'forge.sqlite3')
    project = store.create_project('Crash recovery')
    task = store.create_task(project['id'], DEMO_REQUEST, 'demo')
    store.save(task['id'], 'plan', plan_for(DEMO_REQUEST))
    store.transition(task['id'], State.PLANNED)
    store.transition(task['id'], State.RUNNING)
    if status == State.VERIFYING:
        store.transition(task['id'], State.VERIFYING)
    workspace = paths.task(project['id'], task['id'], create=True)
    sentinel = workspace / 'sentinel.txt'
    sentinel.write_text('preserve')
    with TestClient(create_app(tmp_path)) as client:
        task = client.get(f'/api/tasks/{task["id"]}').json()
        assert task['status'] == 'INTERRUPTED'
        assert task['report']['completion_status'] == 'INTERRUPTED'
        assert client.post(f'/api/tasks/{task["id"]}/start').status_code == 409
    assert sentinel.read_text() == 'preserve'
    assert list(workspace.iterdir()) == [sentinel]


@pytest.mark.parametrize('name', ['../outside.py', '/outside.py', 'C:/outside.py',
                                  'sub/../../outside.py', '..\\outside.py', 'file.py:stream', './file.py'])
def test_path_traversal_rejected(tmp_path, name):
    paths = Workspaces(tmp_path / 'data')
    workspace = paths.task('a' * 32, 'b' * 32, create=True)
    with pytest.raises(UnsafePath):
        paths.file(workspace, name)
    with pytest.raises(UnsafePath):
        paths.task('../escape', 'b' * 32)


def test_junction_escape_rejected(tmp_path):
    if os.name != 'nt':
        pytest.skip('Windows junction-specific test')
    import subprocess
    paths = Workspaces(tmp_path / 'data')
    workspace = paths.task('a' * 32, 'b' * 32, create=True)
    outside = tmp_path / 'outside'
    outside.mkdir()
    link = workspace / 'escape'
    # Fixed test command, no user input. Junction creation does not require Developer Mode.
    result = subprocess.run(['cmd', '/c', 'mklink', '/J', str(link), str(outside)], capture_output=True)
    assert result.returncode == 0, result.stderr
    try:
        with pytest.raises(UnsafePath):
            paths.file(workspace, 'escape/file.py')
    finally:
        os.rmdir(link)
    assert list(outside.iterdir()) == []


def test_symlink_escape_rejected(tmp_path):
    paths = Workspaces(tmp_path / 'data')
    workspace = paths.task('a' * 32, 'b' * 32, create=True)
    outside = tmp_path / 'outside'
    outside.mkdir()
    link = workspace / 'escape'
    try:
        link.symlink_to(outside, target_is_directory=True)
    except OSError:
        pytest.skip('OS does not grant symlink creation; Windows junction test covers reparse-point escape')
    with pytest.raises(UnsafePath):
        paths.file(workspace, 'escape/file.py')


def test_invalid_requests_and_cross_site_writes(tmp_path):
    with TestClient(create_app(tmp_path)) as client:
        assert client.post('/api/projects', json={'name': '   '}).status_code == 422
        assert client.post('/api/projects', json={'name': 'x', 'path': '../escape'}).status_code == 422
        assert client.post('/api/projects', json={'name': 'x'}, headers={'Origin': 'https://evil.example'}).status_code == 403
        assert client.get('/api/tasks/missing').status_code == 404
        assert client.get('/api/projects', headers={'Host': 'evil.example'}).status_code == 400
        task = new_task(client)
        assert client.get(f'/api/tasks/{task["id"]}/files/..%2Foutside').status_code == 400
        assert client.get(f'/api/tasks/{task["id"]}/files/secret.env').status_code == 404


def test_state_machine_and_bounded_logs(tmp_path):
    store = Store(tmp_path / 'test.sqlite3')
    project = store.create_project('Test')
    task = store.create_task(project['id'], 'request', 'demo')
    with pytest.raises(Conflict):
        store.transition(task['id'], State.SUCCEEDED)
    for _ in range(205):
        store.event(task['id'], 'x' * 3000)
    events = store.task(task['id'])['events']
    assert len(events) == 200
    assert all(len(event['message']) == 2000 for event in events)


def test_instance_lock_prevents_second_backend(tmp_path):
    with TestClient(create_app(tmp_path)):
        with pytest.raises(RuntimeError, match='Another Jev Forge'):
            with TestClient(create_app(tmp_path)):
                pass


def test_disallowed_suite_never_executes(tmp_path):
    paths = Workspaces(tmp_path)
    with pytest.raises(ValueError, match='allowlisted'):
        asyncio.run(VerificationEngine(paths).run(tmp_path, 'user-command', asyncio.Event()))


@pytest.mark.parametrize('source, expected', [
    ('print("not-json")\n', 'valid test evidence'),
    ('print("x" * 40000)\n', '32 KiB'),
])
def test_verifier_rejects_invalid_or_excessive_output(tmp_path, source, expected):
    paths = Workspaces(tmp_path)
    workspace = paths.task('a' * 32, 'b' * 32, create=True)
    (workspace / 'calculator.py').write_text(source)
    (workspace / 'test_calculator.py').write_text('')
    if '32 KiB' in expected:
        with pytest.raises(ValueError, match=expected):
            asyncio.run(VerificationEngine(paths).run(workspace, 'acceptance', asyncio.Event()))
    else:
        result = asyncio.run(VerificationEngine(paths).run(workspace, 'acceptance', asyncio.Event()))
        assert not result['passed']
        assert expected in result['error']


def test_verifier_does_not_inherit_secrets(tmp_path, monkeypatch):
    paths = Workspaces(tmp_path)
    workspace = paths.task('a' * 32, 'b' * 32, create=True)
    monkeypatch.setenv('JEV_TEST_SECRET', 'sentinel-must-not-be-inherited')
    (workspace / 'calculator.py').write_text(
        'import os\nassert "JEV_TEST_SECRET" not in os.environ\n'
        'raise RuntimeError("environment filtered")\n')
    (workspace / 'test_calculator.py').write_text('')
    result = asyncio.run(VerificationEngine(paths).run(workspace, 'acceptance', asyncio.Event()))
    assert 'environment filtered' in result['output']
    assert 'sentinel-must-not-be-inherited' not in result['output']


def test_hardlinked_input_is_rejected(tmp_path):
    paths = Workspaces(tmp_path / 'data')
    workspace = paths.task('a' * 32, 'b' * 32, create=True)
    outside = tmp_path / 'unrelated.py'
    outside.write_text('untouched')
    os.link(outside, workspace / 'calculator.py')
    (workspace / 'test_calculator.py').write_text('')
    with pytest.raises(ValueError, match='unlinked'):
        asyncio.run(VerificationEngine(paths).run(workspace, 'acceptance', asyncio.Event()))
    assert outside.read_text() == 'untouched'


def test_database_independently_enforces_one_active_task(tmp_path):
    store = Store(tmp_path / 'forge.sqlite3')
    project = store.create_project('Concurrency')
    first = store.create_task(project['id'], DEMO_REQUEST, 'demo')
    second = store.create_task(project['id'], DEMO_REQUEST, 'demo')
    store.transition(first['id'], State.PLANNED)
    store.transition(second['id'], State.PLANNED)
    store.transition(first['id'], State.RUNNING)
    with pytest.raises(Conflict, match='Another execution'):
        Store(store.path).transition(second['id'], State.RUNNING)
    assert store.task(second['id'])['status'] == 'PLANNED'
