from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from complexity_ratchet import compare, qualified_names

LIMIT = 15


class CompareTest(unittest.TestCase):
    def test_unchanged_baseline_passes(self) -> None:
        result = compare({"a.py::f": [20]}, {"a.py::f": [20]}, LIMIT)
        self.assertEqual((result.errors, result.lowered), ([], []))

    def test_new_function_above_the_limit_fails_and_update_does_not_add_it(self) -> None:
        result = compare({"a.py::f": [16]}, {}, LIMIT)
        self.assertEqual(len(result.errors), 1)
        self.assertEqual(result.baseline, {})

    def test_worse_exception_fails_and_update_does_not_raise_it(self) -> None:
        result = compare({"a.py::f": [21]}, {"a.py::f": [20]}, LIMIT)
        self.assertEqual(len(result.errors), 1)
        self.assertEqual(result.baseline, {"a.py::f": [20]})

    def test_improved_exception_passes_and_update_lowers_it(self) -> None:
        result = compare({"a.py::f": [18]}, {"a.py::f": [20]}, LIMIT)
        self.assertEqual(result.errors, [])
        self.assertEqual(len(result.lowered), 1)
        self.assertEqual(result.baseline, {"a.py::f": [18]})

    def test_function_back_within_the_limit_must_leave_the_list(self) -> None:
        result = compare({}, {"a.py::f": [20]}, LIMIT)
        self.assertEqual(len(result.errors), 1)
        self.assertEqual(result.baseline, {})

    def test_update_follows_a_moved_function(self) -> None:
        result = compare({"b.py::f": [20]}, {"a.py::f": [20]}, LIMIT)
        self.assertEqual(len(result.errors), 1)
        self.assertEqual(result.baseline, {"b.py::f": [20]})
        self.assertEqual(compare({"b.py::f": [20]}, result.baseline, LIMIT).errors, [])

    def test_moving_does_not_allow_growing(self) -> None:
        result = compare({"b.py::f": [21]}, {"a.py::f": [20]}, LIMIT)
        self.assertEqual(result.baseline, {})

    def test_homonyms_are_compared_one_by_one(self) -> None:
        baseline = {"a.tsx::C": [40, 30]}
        self.assertEqual(compare({"a.tsx::C": [30, 40]}, baseline, LIMIT).errors, [])
        self.assertEqual(compare({"a.tsx::C": [30]}, baseline, LIMIT).errors, [])
        self.assertEqual(len(compare({"a.tsx::C": [40, 31]}, baseline, LIMIT).errors), 1)
        self.assertEqual(len(compare({"a.tsx::C": [30, 30, 30]}, baseline, LIMIT).errors), 1)


class QualifiedNamesTest(unittest.TestCase):
    def test_methods_nested_and_decorated_functions(self) -> None:
        source = (
            "class A:\n    @property\n    def b(self):\n        if 1:\n"
            "            def c(): pass\n\ndef d(): pass\n"
        )
        self.assertEqual(qualified_names(source), {1: "A", 3: "A.b", 5: "A.b.c", 7: "d"})


if __name__ == "__main__":
    unittest.main()
