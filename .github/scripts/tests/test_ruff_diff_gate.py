from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from ruff_diff_gate import (
    escape_command_data,
    normalize_filename,
    parse_added_lines,
)


class ParseAddedLinesTest(unittest.TestCase):
    def test_single_line(self) -> None:
        patch = "@@ -10,2 +10,1 @@\n context\n+added\n context\n"
        self.assertEqual(parse_added_lines(patch), {10})

    def test_multiline(self) -> None:
        patch = "@@ -10,2 +10,3 @@\n context\n+one\n+two\n+three\n"
        self.assertEqual(parse_added_lines(patch), {10, 11, 12})

    def test_multiple_hunks(self) -> None:
        patch = "@@ -1,1 +1,2 @@\n context\n+added\n@@ -20,1 +21,2 @@\n context\n+added\n"
        self.assertEqual(parse_added_lines(patch), {1, 2, 21, 22})

    def test_deletion_only_hunk(self) -> None:
        patch = "@@ -1,3 +1,0 @@\n-removed\n-removed\n-removed\n"
        self.assertEqual(parse_added_lines(patch), set())

    def test_new_file(self) -> None:
        patch = "@@ -0,0 +1,4 @@\n+one\n+two\n+three\n+four\n"
        self.assertEqual(parse_added_lines(patch), {1, 2, 3, 4})

    def test_omitted_length_means_one_line(self) -> None:
        patch = "@@ -5 +5 @@\n context\n+added\n"
        self.assertEqual(parse_added_lines(patch), {5})

    def test_no_hunks(self) -> None:
        self.assertEqual(parse_added_lines("Binary files differ\n"), set())

    def test_header_like_line_inside_content_is_ignored(self) -> None:
        patch = "@@ -1,1 +1,1 @@\n+@@ -9,9 +9,9 @@\n"
        self.assertEqual(parse_added_lines(patch), {1})


class NormalizeFilenameTest(unittest.TestCase):
    def test_keeps_relative_path(self) -> None:
        self.assertEqual(
            normalize_filename("treasury/views.py", Path("/repo/backend")),
            "treasury/views.py",
        )

    def test_strips_cwd_from_absolute_path(self) -> None:
        self.assertEqual(
            normalize_filename("/repo/backend/treasury/views.py", Path("/repo/backend")),
            "treasury/views.py",
        )


class EscapeCommandDataTest(unittest.TestCase):
    def test_escapes_workflow_command_characters(self) -> None:
        self.assertEqual(
            escape_command_data("100%\nline\r\n"),
            "100%25%0Aline%0D%0A",
        )


if __name__ == "__main__":
    unittest.main()
