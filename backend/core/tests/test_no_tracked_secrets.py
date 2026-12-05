"""Ningún archivo con credenciales o datos puede estar versionado."""

import re
import subprocess
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

REPO_ROOT = Path(settings.BASE_DIR).parent
FORBIDDEN = re.compile(
    r"(^|/)\.env(\.(?!example$)[^/]+)?$|\.(sqlite3?|db|dump|pem|p12|pfx)(\.bak)?$"
)


def test_no_sensitive_files_are_tracked():
    tracked = subprocess.run(
        ["git", "-C", str(REPO_ROOT), "ls-files"], capture_output=True, text=True, check=True
    ).stdout.splitlines()
    assert [p for p in tracked if FORBIDDEN.search(p)] == []
