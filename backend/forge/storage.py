import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from .models import AgentReport, State, TRANSITIONS


def now():
    return datetime.now(timezone.utc).isoformat()


class Conflict(ValueError):
    pass


class Store:
    def __init__(self, path: Path):
        self.path = path
        with self.connect() as db:
            db.executescript('''
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS projects (
                    id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS tasks (
                    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
                    request TEXT NOT NULL, agent_id TEXT NOT NULL, status TEXT NOT NULL,
                    plan TEXT, report TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
                CREATE UNIQUE INDEX IF NOT EXISTS one_active_execution ON tasks((1))
                    WHERE status IN ('RUNNING', 'VERIFYING');
                CREATE TABLE IF NOT EXISTS events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    task_id TEXT NOT NULL REFERENCES tasks(id), at TEXT NOT NULL,
                    level TEXT NOT NULL, message TEXT NOT NULL);
                CREATE INDEX IF NOT EXISTS events_task ON events(task_id, id);
                CREATE TABLE IF NOT EXISTS transitions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    task_id TEXT NOT NULL REFERENCES tasks(id),
                    from_state TEXT, to_state TEXT NOT NULL, at TEXT NOT NULL);
                PRAGMA user_version=1;
            ''')

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA foreign_keys=ON')
        try:
            with db:
                yield db
        finally:
            db.close()

    def create_project(self, name):
        project = dict(id=uuid4().hex, name=name, created_at=now())
        with self.connect() as db:
            db.execute('INSERT INTO projects VALUES (:id,:name,:created_at)', project)
        return project

    def projects(self):
        with self.connect() as db:
            return [dict(r) for r in db.execute('SELECT * FROM projects ORDER BY created_at DESC')]

    def project(self, project_id):
        with self.connect() as db:
            row = db.execute('SELECT * FROM projects WHERE id=?', (project_id,)).fetchone()
        if row is None:
            raise KeyError('Project not found.')
        return dict(row)

    def create_task(self, project_id, request, agent_id):
        self.project(project_id)
        task_id, at = uuid4().hex, now()
        with self.connect() as db:
            db.execute('INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?)',
                       (task_id, project_id, request, agent_id, 'PENDING', None, None, at, at))
            db.execute('INSERT INTO transitions(task_id,to_state,at) VALUES (?,?,?)',
                       (task_id, 'PENDING', at))
        return self.task(task_id)

    @staticmethod
    def decode(row):
        task = dict(row)
        for field in ('plan', 'report'):
            task[field] = json.loads(task[field]) if task[field] else None
        return task

    def tasks(self, project_id=None):
        with self.connect() as db:
            query = 'SELECT * FROM tasks'
            args = ()
            if project_id:
                query += ' WHERE project_id=?'
                args = (project_id,)
            rows = db.execute(query + ' ORDER BY created_at DESC', args).fetchall()
        return [self.decode(row) for row in rows]

    def task(self, task_id):
        with self.connect() as db:
            row = db.execute('SELECT * FROM tasks WHERE id=?', (task_id,)).fetchone()
            if row is None:
                raise KeyError('Task not found.')
            task = self.decode(row)
            task['events'] = [dict(r) for r in db.execute(
                'SELECT * FROM events WHERE task_id=? ORDER BY id', (task_id,))]
            task['history'] = [dict(r) for r in db.execute(
                'SELECT * FROM transitions WHERE task_id=? ORDER BY id', (task_id,))]
        return task

    def transition(self, task_id, target: State):
        try:
            with self.connect() as db:
                db.execute('BEGIN IMMEDIATE')
                row = db.execute('SELECT status FROM tasks WHERE id=?', (task_id,)).fetchone()
                if row is None:
                    raise KeyError('Task not found.')
                source = State(row['status'])
                if target not in TRANSITIONS.get(source, set()):
                    raise Conflict(f'Cannot transition from {source} to {target}.')
                at = now()
                db.execute('UPDATE tasks SET status=?, updated_at=? WHERE id=?', (target, at, task_id))
                db.execute('INSERT INTO transitions(task_id,from_state,to_state,at) VALUES (?,?,?,?)',
                           (task_id, source, target, at))
        except sqlite3.IntegrityError as exc:
            raise Conflict('Another execution is active. Wait or cancel it first.') from exc
        self.event(task_id, f'State: {source} → {target}')

    def save(self, task_id, field, value):
        if field not in {'plan', 'report'}:
            raise ValueError('Unsupported persisted field.')
        with self.connect() as db:
            db.execute(f'UPDATE tasks SET {field}=?, updated_at=? WHERE id=?',
                       (json.dumps(value), now(), task_id))

    def event(self, task_id, message, level='info'):
        with self.connect() as db:
            db.execute('INSERT INTO events(task_id,at,level,message) VALUES (?,?,?,?)',
                       (task_id, now(), level, str(message)[:2000]))
            db.execute('DELETE FROM events WHERE task_id=? AND id NOT IN '
                       '(SELECT id FROM events WHERE task_id=? ORDER BY id DESC LIMIT 200)',
                       (task_id, task_id))

    def recover(self):
        for task in self.tasks():
            if task['status'] in ('RUNNING', 'VERIFYING'):
                self.transition(task['id'], State.INTERRUPTED)
                report = AgentReport(**(task['report'] or dict(task_id=task['id'], agent_id=task['agent_id'])))
                report.completion_status = 'INTERRUPTED'
                report.recommended_next_action = 'Inspect retained files; submit a new task to retry.'
                report.warnings.append('Service restarted during execution. Work was not repeated.')
                self.save(task['id'], 'report', report.model_dump())
                self.event(task['id'], 'Service restarted during execution. Work was not repeated.', 'warning')
