"""Ningún archivo con credenciales o datos puede estar versionado."""

import re
import subprocess
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

REPO_ROOT = Path(settings.BASE_DIR).parent
FORBIDDEN = re.compile(
    r"(^|/)\.env(?!\.(?:[^/]*\.)?example$)(?:\.[^/]+)?$"
    r"|(^|/)[^/]+\.env(?:\.bak)?$"
    r"|(^|/)id_(?:rsa|dsa|ecdsa|ed25519)$"
    r"|\.(?:sqlite3?(?:-(?:journal|wal|shm))?|db|dump|sql|key|crt|der|jks|keystore|pem|p12|pfx|pgpass|netrc)"
    r"(?:\.bak|\.gz)?$"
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


@pytest.mark.parametrize(
    "path",
    [
        ".env",
        ".env.dev",
        ".env.devcloud",
        ".env.bak",
        "backend/prod.env",
        "deploy/secrets.env.bak",
        "backend/db.sqlite3",
        "backend/db.sqlite3-journal",
        "backups/dump.sql",
        "backups/dump.sql.gz",
        "deploy/server.key",
        "deploy/cert.pem",
        "deploy/id_rsa",
        "certs/bundle.p12",
        "certs/keystore.jks",
        "home/.pgpass",
    ],
)
def test_forbidden_names_are_matched(path: str):
    assert FORBIDDEN.search(path)


@pytest.mark.parametrize(
    "path",
    [
        ".env.example",
        "docs/.env.example",
        ".env.local.example",
        "frontend/environment.ts",
        "docs/environment-variables.md",
        "src/database.ts",
        "package-lock.json",
    ],
)
def test_example_and_source_names_are_not_matched(path: str):
    assert not FORBIDDEN.search(path)
