from contextlib import asynccontextmanager
import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .agents import DEMO_REQUEST
from .models import ProjectInput, TaskInput
from .orchestrator import Orchestrator
from .safety import InstanceLock, UnsafePath, Workspaces, reject_links
from .storage import Conflict, Store

ROOT = Path(__file__).resolve().parents[2]


def create_app(data_dir=None, agents=None, verifier=None):
    @asynccontextmanager
    async def lifespan(app):
        paths = Workspaces(Path(data_dir or os.environ.get('JEV_DATA_DIR', ROOT / '.jev-forge')))
        lock = InstanceLock(paths.data / 'instance.lock')
        try:
            reject_links(paths.data / 'forge.sqlite3')
            for name in ('forge.sqlite3', 'forge.sqlite3-wal', 'forge.sqlite3-shm'):
                path = paths.data / name
                reject_links(path)
                if path.exists() and path.stat().st_nlink > 1:
                    raise UnsafePath('Hard-linked database files are not permitted.')
            store = Store(paths.data / 'forge.sqlite3')
            store.recover()
            app.state.store, app.state.paths = store, paths
            app.state.orchestrator = Orchestrator(store, paths, agents, verifier)
            yield
        finally:
            if hasattr(app.state, 'orchestrator'):
                await app.state.orchestrator.shutdown()
            lock.close()

    app = FastAPI(title='Jev Forge', version='0.1.0', lifespan=lifespan)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=['127.0.0.1', 'localhost', 'testserver'])

    @app.middleware('http')
    async def local_requests(request: Request, call_next):
        # Browser writes must originate from our loopback dashboard, preventing cross-site form/fetch writes.
        if request.method not in ('GET', 'HEAD', 'OPTIONS'):
            origin = request.headers.get('origin')
            if origin and origin not in ('http://127.0.0.1:3000', 'http://localhost:3000',
                                          'http://127.0.0.1:8000', 'http://localhost:8000'):
                return JSONResponse({'detail': 'Cross-origin writes are not permitted.'}, status_code=403)
            if request.headers.get('sec-fetch-site') == 'cross-site':
                return JSONResponse({'detail': 'Cross-site writes are not permitted.'}, status_code=403)
        response = await call_next(request)
        response.headers['Cache-Control'] = 'no-store'
        response.headers['X-Content-Type-Options'] = 'nosniff'
        return response

    @app.exception_handler(KeyError)
    async def missing(request, exc):
        return JSONResponse({'detail': str(exc.args[0])}, status_code=404)

    @app.exception_handler(Conflict)
    async def conflict(request, exc):
        return JSONResponse({'detail': str(exc)}, status_code=409)

    @app.exception_handler(UnsafePath)
    async def unsafe(request, exc):
        return JSONResponse({'detail': str(exc)}, status_code=400)

    @app.get('/api/health')
    async def health():
        return dict(status='ok', version='0.1.0')

    @app.get('/api/settings')
    async def settings():
        return dict(planner='Deterministic recipe planner', agents=[dict(id='demo', name='Demo local agent')],
                    integrations=[dict(name='OpenCode', enabled=False), dict(name='Antigravity', enabled=False)],
                    supported_request=DEMO_REQUEST, offline=True, max_active_executions=1)

    @app.get('/api/projects')
    async def projects():
        return app.state.store.projects()

    @app.post('/api/projects', status_code=201)
    async def create_project(body: ProjectInput):
        return app.state.store.create_project(body.name)

    @app.get('/api/tasks')
    async def tasks(project_id: str | None = None):
        if project_id:
            app.state.store.project(project_id)
        return app.state.store.tasks(project_id)

    @app.post('/api/projects/{project_id}/tasks', status_code=201)
    async def create_task(project_id: str, body: TaskInput):
        return app.state.orchestrator.create_task(project_id, body.request, body.agent_id)

    @app.get('/api/tasks/{task_id}')
    async def task(task_id: str):
        return app.state.store.task(task_id)

    @app.post('/api/tasks/{task_id}/start')
    async def start(task_id: str):
        return await app.state.orchestrator.start(task_id)

    @app.post('/api/tasks/{task_id}/cancel')
    async def cancel(task_id: str):
        return await app.state.orchestrator.cancel(task_id)

    @app.get('/api/tasks/{task_id}/files/{name:path}')
    async def file(task_id: str, name: str):
        task = app.state.store.task(task_id)
        workspace = app.state.paths.task(task['project_id'], task_id)
        path = app.state.paths.file(workspace, name)
        manifest = (task['report'] or {}).get('files', [])
        if name not in [item['path'] for item in manifest]:
            raise KeyError('File is not in the task manifest.')
        if not path.is_file() or path.stat().st_size > 65536 or path.stat().st_nlink > 1:
            raise UnsafePath('File is unavailable, oversized, or linked.')
        return dict(path=name, content=path.read_text(encoding='utf-8'))

    return app


app = create_app()
