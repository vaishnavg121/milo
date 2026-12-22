import unittest
from calculator import add, subtract, multiply, divide


class TestCalculator(unittest.TestCase):
    def test_add(self):
        self.assertEqual(add(2, 3), 5)
        self.assertEqual(add(-1, 1), 0)
        self.assertEqual(add(0, 0), 0)

    def test_subtract(self):
        self.assertEqual(subtract(5, 3), 2)
        self.assertEqual(subtract(3, 5), -2)
        self.assertEqual(subtract(0, 0), 0)

    def test_multiply(self):
        self.assertEqual(multiply(2, 3), 6)
        self.assertEqual(multiply(-1, 3), -3)
        self.assertEqual(multiply(0, 5), 0)

    def test_divide(self):
        self.assertEqual(divide(6, 3), 2)
        self.assertEqual(divide(5, 2), 2.5)
        with self.assertRaises(ValueError):
            divide(1, 0)

    def test_multiply_fractional(self):
        # Multiplying a float by an integer should yield the expected fraction result
        self.assertEqual(multiply(0.5, 2), 1.0)
        self.assertEqual(multiply(1.5, 2), 3.0)

    def test_divide_negative(self):
        # Division yielding a negative result
        self.assertEqual(divide(-3, 2), -1.5)
        self.assertEqual(divide(3, -2), -1.5)
        # Division of two negatives should yield a positive result
        self.assertEqual(divide(-6, -2), 3.0)


if __name__ == "__main__":
    unittest.main()