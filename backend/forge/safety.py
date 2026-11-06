import os
import re
from pathlib import Path, PureWindowsPath


class UnsafePath(ValueError):
    pass


def reject_links(path: Path):
    for part in (path, *path.parents):
        if part.is_symlink() or (hasattr(part, 'is_junction') and part.is_junction()):
            raise UnsafePath('Symlinks and junctions are not allowed in workspace paths.')


class Workspaces:
    def __init__(self, data_dir: Path):
        absolute = Path(os.path.abspath(data_dir))
        reject_links(absolute)
        absolute.mkdir(parents=True, exist_ok=True)
        self.data = absolute.resolve()
        self.root = self.data / 'workspaces'
        reject_links(self.root)
        self.root.mkdir(exist_ok=True)

    def task(self, project_id: str, task_id: str, create=False):
        if not all(re.fullmatch(r'[0-9a-f]{32}', value) for value in (project_id, task_id)):
            raise UnsafePath('Workspace IDs must be server-generated identifiers.')
        path = self.root / project_id / task_id
        self.validate(path)
        if create:
            # Each task gets a fresh directory; an uncertain execution is never replayed.
            path.parent.mkdir(exist_ok=True)
            path.mkdir(exist_ok=False)
        return path

    def validate(self, path: Path):
        reject_links(path)
        resolved = path.resolve()
        if not resolved.is_relative_to(self.root.resolve()) or resolved == self.root.resolve():
            raise UnsafePath('Path must stay inside a disposable task workspace.')
        return resolved

    def file(self, workspace: Path, name: str):
        windows = PureWindowsPath(name)
        if (not name or '\\' in name or ':' in name or windows.is_absolute()
                or any(p in ('..', '.') for p in name.split('/')) or name.startswith('/')):
            raise UnsafePath('Unsafe relative file path.')
        target = self.validate(workspace / name)
        if not target.is_relative_to(workspace.resolve()):
            raise UnsafePath('File escaped its task workspace.')
        return target


class InstanceLock:
    """OS-released lifetime lock prevents a second backend from recovering live work."""
    def __init__(self, path):
        reject_links(path)
        if path.exists() and path.stat().st_nlink > 1:
            raise UnsafePath('Hard-linked instance locks are not permitted.')
        self.file = open(path, 'a+b')
        if os.fstat(self.file.fileno()).st_size == 0:
            self.file.write(b'0')
            self.file.flush()
        self.file.seek(0)
        try:
            if os.name == 'nt':
                import msvcrt
                msvcrt.locking(self.file.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(self.file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            self.file.close()
            raise RuntimeError('Another Jev Forge backend owns this data directory.') from exc

    def close(self):
        self.file.close()
