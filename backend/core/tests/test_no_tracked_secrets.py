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


def tracked_files(root: Path) -> list[str]:
    # El servidor de desarrollo es un espejo sin `.git` (ni git en el contenedor): ahí no hay
    # nada que comprobar. En CI y en los checkouts `.git` existe y cualquier fallo de git es error.
    if not (root / ".git").exists():
        pytest.skip("sin repositorio git: nada que comprobar")
    return subprocess.run(
        ["git", "-C", str(root), "ls-files"], capture_output=True, text=True, check=True
    ).stdout.splitlines()


def test_no_sensitive_files_are_tracked():
    assert [p for p in tracked_files(REPO_ROOT) if FORBIDDEN.search(p)] == []


def test_mirror_without_git_is_skipped_not_failed(tmp_path):
    with pytest.raises(pytest.skip.Exception):
        tracked_files(tmp_path)
