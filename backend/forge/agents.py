import asyncio
import hashlib
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Callable

from .models import AgentReport, FileRecord
from .safety import Workspaces

DEMO_REQUEST = 'Build a Python calculator with addition, subtraction, multiplication, division, error handling, and unit tests.'

CALCULATOR = '''"""A small calculator for finite real numbers."""
import math


def _number(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError("Operands must be real numbers, excluding booleans.")
    try:
        finite = math.isfinite(value)
    except OverflowError as exc:
        raise ValueError("Operand is too large.") from exc
    if not finite:
        raise ValueError("Operands must be finite.")
    return value


def _result(value):
    return _number(value)


def add(a, b):
    return _result(_number(a) + _number(b))


def subtract(a, b):
    return _result(_number(a) - _number(b))


def multiply(a, b):
    return _result(_number(a) * _number(b))


def divide(a, b):
    a, b = _number(a), _number(b)
    if b == 0:
        raise ZeroDivisionError("Cannot divide by zero.")
    return _result(a / b)
'''

GENERATED_TESTS = '''import unittest
from calculator import add, subtract, multiply, divide


class CalculatorTests(unittest.TestCase):
    def test_add(self):
        self.assertEqual(add(2, 3), 5)

    def test_subtract(self):
        self.assertEqual(subtract(9, 4), 5)

    def test_multiply(self):
        self.assertEqual(multiply(-3, 4), -12)

    def test_divide(self):
        self.assertEqual(divide(7, 2), 3.5)

    def test_zero(self):
        with self.assertRaises(ZeroDivisionError):
            divide(1, 0)

    def test_invalid(self):
        with self.assertRaises(TypeError):
            add("2", 3)


if __name__ == "__main__":
    unittest.main()
'''


class AgentAdapter(ABC):
    id: str

    @abstractmethod
    async def execute(self, task: dict, workspace: Path, paths: Workspaces,
                      log: Callable, canceled: asyncio.Event) -> AgentReport:
        """Write only inside the assigned workspace; return evidence, not a success claim."""


class DemoAgentAdapter(AgentAdapter):
    id = 'demo'

    async def execute(self, task, workspace, paths, log, canceled):
        report = AgentReport(task_id=task['id'], agent_id=self.id)
        files = {
            'calculator.py': CALCULATOR,
            'test_calculator.py': GENERATED_TESTS,
            'README.md': '# Python calculator\n\nFour arithmetic functions. Invalid types raise TypeError; '
                         'nonfinite values and overflow raise ValueError; division by zero raises '
                         'ZeroDivisionError.\n\nRun: `python -m unittest -v`\n',
        }
        for name, content in files.items():
            if canceled.is_set():
                raise asyncio.CancelledError
            path = paths.file(workspace, name)
            # Exclusive creation also rejects existing hard links and avoids overwriting files.
            with path.open('x', encoding='utf-8', newline='\n') as stream:
                stream.write(content)
            payload = path.read_bytes()
            report.files.append(FileRecord(path=name, bytes=len(payload),
                                           sha256=hashlib.sha256(payload).hexdigest()))
            report.work_performed.append(f'Created {name}')
            log(f'Created {name} ({len(payload)} bytes)')
            await asyncio.sleep(0)
        return report


# Extension registry deliberately contains only the implemented adapter.
# Future OpenCode/Antigravity adapters must implement AgentAdapter after isolation testing.
AGENTS = {'demo': DemoAgentAdapter()}


def plan_for(request):
    # Exact normalized recipe matching prevents silently accepting extra requirements.
    normalized = ' '.join(request.lower().rstrip('.!').split())
    supported = normalized == ' '.join(DEMO_REQUEST.lower().rstrip('.').split())
    return {
        'planner': 'deterministic-recipe-v1',
        'supported': supported,
        'summary': 'Build and independently verify the Python calculator.' if supported else
                   'Request saved. Real coding-agent integration is not yet enabled. '
                   'Use the supported calculator recipe to try local execution.',
        'steps': [
            'Create a new disposable workspace for this task.',
            'Write calculator.py, developer unit tests, and usage notes.',
            'Run the generated unit tests with the current Python interpreter.',
            'Run independent acceptance tests, including invalid inputs and division by zero.',
            'Persist file hashes, test evidence, and the completion report.',
        ] if supported else [],
        'supported_request': DEMO_REQUEST,
        'requires_review': True,
    }
