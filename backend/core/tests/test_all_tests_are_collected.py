"""pytest solo recoge `test_*.py`: un archivo con otro nombre nunca se ejecuta, y no avisa.

Ocho archivos `tests.py` y `tests_*.py` quedaron así durante meses (#970).
"""

import re
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
SKIPPED = {"venv", ".venv", "node_modules", "rust_ext"}
LOOKS_LIKE_TESTS = re.compile(r"^(tests(_.*)?|.*_tests?)\.py$")


def test_no_test_file_has_a_name_pytest_ignores():
    orphans = [
        str(path.relative_to(BACKEND))
        for path in BACKEND.rglob("*.py")
        if LOOKS_LIKE_TESTS.match(path.name) and not SKIPPED & set(path.relative_to(BACKEND).parts)
    ]
    assert not orphans, f"pytest no recoge estos archivos; renómbralos a test_*.py: {orphans}"
