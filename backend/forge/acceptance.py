"""Trusted verifier entrypoint. Runs separately from the agent; never copied into its workspace."""
import importlib.util
import json
import math
from pathlib import Path
import sys
import unittest


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


class Evidence(unittest.TestResult):
    def __init__(self):
        super().__init__()
        self.cases = []

    def addSuccess(self, test):
        super().addSuccess(test)
        self.cases.append(dict(name=test.id(), status='passed'))

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.cases.append(dict(name=test.id(), status='failed', detail=self._exc_info_to_string(err, test)[-3000:]))

    def addError(self, test, err):
        super().addError(test, err)
        self.cases.append(dict(name=test.id(), status='error', detail=self._exc_info_to_string(err, test)[-3000:]))


def acceptance(calculator):
    class AcceptanceTests(unittest.TestCase):
        def test_addition(self):
            self.assertEqual(calculator.add(2, 3), 5)

        def test_subtraction(self):
            self.assertEqual(calculator.subtract(2, 7), -5)

        def test_multiplication(self):
            self.assertEqual(calculator.multiply(-6, -7), 42)

        def test_division(self):
            self.assertAlmostEqual(calculator.divide(1, 3), 1 / 3)

        def test_zero_divisor(self):
            with self.assertRaises(ZeroDivisionError):
                calculator.divide(42, 0)

        def test_negative_zero_divisor(self):
            with self.assertRaises(ZeroDivisionError):
                calculator.divide(42, -0.0)

        def test_negative_and_zero_operands(self):
            self.assertEqual(calculator.add(-3, 0), -3)
            self.assertEqual(calculator.multiply(0, 3), 0)
            self.assertEqual(calculator.divide(0, -2), 0)

        def test_fractional_operands(self):
            self.assertAlmostEqual(calculator.add(0.1, 0.2), 0.3)
            self.assertAlmostEqual(calculator.subtract(1.5, 0.25), 1.25)

        def test_invalid_left_operand(self):
            for operation in (calculator.add, calculator.subtract, calculator.multiply, calculator.divide):
                for value in ('2', None, [], complex(1, 2)):
                    with self.assertRaises(TypeError):
                        operation(value, 2)

        def test_invalid_right_operand(self):
            for operation in (calculator.add, calculator.subtract, calculator.multiply, calculator.divide):
                with self.assertRaises(TypeError):
                    operation(2, '3')

        def test_boolean_rejected(self):
            for operation in (calculator.add, calculator.subtract, calculator.multiply, calculator.divide):
                with self.assertRaises(TypeError):
                    operation(True, 2)

        def test_nonfinite_rejected(self):
            for operation in (calculator.add, calculator.subtract, calculator.multiply, calculator.divide):
                for value in (math.inf, -math.inf, math.nan):
                    with self.assertRaises(ValueError):
                        operation(value, 1)
                    with self.assertRaises(ValueError):
                        operation(1, value)

        def test_overflow_rejected(self):
            with self.assertRaises(ValueError):
                calculator.multiply(1e308, 1e308)

        def test_large_integer_rejected(self):
            with self.assertRaises(ValueError):
                calculator.add(10 ** 1000, 1)

    return unittest.defaultTestLoader.loadTestsFromTestCase(AcceptanceTests)


def main():
    if len(sys.argv) != 3 or sys.argv[2] not in ('generated', 'acceptance'):
        raise SystemExit('Expected workspace and an allowlisted test suite.')
    workspace = Path(sys.argv[1]).resolve(strict=True)
    try:
        calculator = load_module('calculator', workspace / 'calculator.py')
        if sys.argv[2] == 'generated':
            suite = unittest.defaultTestLoader.loadTestsFromModule(
                load_module('test_calculator', workspace / 'test_calculator.py'))
        else:
            suite = acceptance(calculator)
        result = Evidence()
        suite.run(result)
        payload = dict(suite=sys.argv[2], tests_run=result.testsRun,
                       passed=result.wasSuccessful() and result.testsRun > 0,
                       cases=result.cases)
    except Exception as exc:
        payload = dict(suite=sys.argv[2], tests_run=0, passed=False, cases=[],
                       error=f'{type(exc).__name__}: {str(exc)[:2000]}')
    print(json.dumps(payload))
    raise SystemExit(0 if payload['passed'] else 1)


if __name__ == '__main__':
    main()
