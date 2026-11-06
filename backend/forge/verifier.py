import asyncio
import json
import os
from pathlib import Path
import subprocess
import sys
import time

from .safety import Workspaces

OUTPUT_LIMIT = 32768


class VerificationEngine:
    def __init__(self, paths: Workspaces, timeout=15):
        self.paths = paths
        self.timeout = timeout

    @staticmethod
    def command(workspace, suite):
        if suite not in {'generated', 'acceptance'}:
            raise ValueError('Test suite is not allowlisted.')
        return [sys.executable, '-I', '-B', str(Path(__file__).with_name('acceptance.py').resolve()),
                str(workspace), suite]

    async def run(self, workspace: Path, suite: str, canceled: asyncio.Event, on_started=None):
        if suite not in {'generated', 'acceptance'}:
            raise ValueError('Test suite is not allowlisted.')
        self.paths.validate(workspace)
        for name in ('calculator.py', 'test_calculator.py'):
            path = self.paths.file(workspace, name)
            if not path.is_file() or path.stat().st_nlink > 1:
                raise ValueError('Verifier input must be a regular, unlinked workspace file.')
        if canceled.is_set():
            raise asyncio.CancelledError
        command = self.command(workspace, suite)
        # Do not inherit API keys, PYTHONPATH, or other user environment secrets.
        environment = {k: os.environ[k] for k in ('SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP') if k in os.environ}
        options = {'creationflags': subprocess.CREATE_NO_WINDOW} if os.name == 'nt' else {}
        started = time.monotonic()
        process = await asyncio.create_subprocess_exec(
            *command, cwd=workspace, env=environment,
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT, **options)

        async def collect():
            output = bytearray()
            while True:
                chunk = await process.stdout.read(4096)
                if not chunk:
                    break
                if len(output) + len(chunk) > OUTPUT_LIMIT:
                    raise ValueError('Verifier output exceeded 32 KiB limit.')
                output.extend(chunk)
            await process.wait()
            return bytes(output)

        reader = asyncio.create_task(collect())
        cancellation = asyncio.create_task(canceled.wait())
        try:
            if on_started:
                on_started(command)
            done, _ = await asyncio.wait((reader, cancellation), timeout=self.timeout,
                                         return_when=asyncio.FIRST_COMPLETED)
            if canceled.is_set():
                raise asyncio.CancelledError
            if reader not in done:
                raise TimeoutError(f'Verification exceeded {self.timeout}s timeout.')
            output = (await reader).decode('utf-8', errors='replace')
            try:
                evidence = json.loads(output)
                if not isinstance(evidence, dict):
                    raise ValueError
                cases = evidence['cases']
                expected_count = 6 if suite == 'generated' else 14
                valid = (isinstance(cases, list) and len(cases) == expected_count
                         and evidence.get('tests_run') == expected_count
                         and all(c.get('status') == 'passed' for c in cases))
                evidence['passed'] = process.returncode == 0 and evidence.get('passed') is True and valid
            except (ValueError, KeyError, TypeError, AttributeError):
                evidence = dict(suite=suite, passed=False, tests_run=0, cases=[],
                                error='Verifier did not return valid test evidence.')
            evidence.update(command=command, exit_code=process.returncode,
                            duration_ms=round((time.monotonic() - started) * 1000), output=output)
            return evidence
        finally:
            cancellation.cancel()
            if process.returncode is None:
                try:
                    process.kill()
                except ProcessLookupError:
                    pass  # Process exited between the return-code check and termination.
            if not reader.done():
                reader.cancel()
            await asyncio.gather(reader, cancellation, return_exceptions=True)
            # Drain after termination so Windows closes pipe transports even on output overflow.
            while await process.stdout.read(4096):
                pass
            await process.wait()
