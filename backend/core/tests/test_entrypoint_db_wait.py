"""
`entrypoint.sh` espera a la base y muestra el error real si no llega (issue #620).

Antes repetía «Cloud Database not ready» para siempre, escondía el error de conexión
(`> /dev/null 2>&1`) y daba el mismo mensaje aunque la base fuese local. Se ejecuta el script real
con `python` y `pg_isready` simulados.
"""

import os
import subprocess
import textwrap
import uuid
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

ENTRYPOINT = Path(settings.BASE_DIR) / "entrypoint.sh"
# Generada en cada ejecución: un literal con aspecto de clave dispararía gitleaks.
SECRET = f"pw-{uuid.uuid4().hex}"


@pytest.fixture
def fake_bin(tmp_path):
    """Directorio con `python` y `pg_isready` falsos que fallan las primeras $FAILS veces."""
    (tmp_path / "python").write_text(
        textwrap.dedent(
            """\
            #!/bin/sh
            if [ "$1" = "manage.py" ]; then echo "MIGRATE $2"; exit 0; fi
            n=$(cat "$COUNT_FILE" 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > "$COUNT_FILE"
            if [ "$n" -le "$FAILS" ]; then
              echo "Traceback (most recent call last):"
              echo 'psycopg2.OperationalError: FATAL:  password authentication failed for user "postgres"'
              exit 1
            fi
            exit 0
            """
        )
    )
    (tmp_path / "pg_isready").write_text(
        textwrap.dedent(
            """\
            #!/bin/sh
            n=$(cat "$COUNT_FILE" 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > "$COUNT_FILE"
            if [ "$n" -le "$FAILS" ]; then echo "db:5432 - no response"; exit 2; fi
            echo "db:5432 - accepting connections"
            """
        )
    )
    for name in ("python", "pg_isready"):
        (tmp_path / name).chmod(0o755)
    return tmp_path


def _run(fake_bin, tmp_path, **env):
    full_env = {
        "PATH": f"{fake_bin}:/usr/bin:/bin",
        "COUNT_FILE": str(tmp_path / "count"),
        "DB_WAIT_INTERVAL": "0",
        **env,
    }
    return subprocess.run(
        ["sh", str(ENTRYPOINT), "echo", "SERVER-STARTED"],
        env=full_env,
        capture_output=True,
        text=True,
        timeout=30,
    )


def test_gives_up_with_the_real_error_and_without_leaking_the_url(fake_bin, tmp_path):
    result = _run(
        fake_bin,
        tmp_path,
        DATABASE_URL=f"postgres://postgres:{SECRET}@db:5432/erpgrafico",
        FAILS="99",
        DB_WAIT_ATTEMPTS="3",
    )
    assert result.returncode == 1
    assert "after 3 attempts" in result.stderr
    assert "password authentication failed" in result.stderr  # el motivo real, no un genérico
    assert "SERVER-STARTED" not in result.stdout
    assert SECRET not in result.stdout + result.stderr


def test_continues_when_the_database_comes_up(fake_bin, tmp_path):
    result = _run(
        fake_bin,
        tmp_path,
        DATABASE_URL="postgres://postgres:x@db:5432/erpgrafico",
        FAILS="2",
        DB_WAIT_ATTEMPTS="5",
    )
    assert result.returncode == 0, result.stderr
    assert "attempt 1/5" in result.stdout and "attempt 2/5" in result.stdout
    assert "MIGRATE migrate" in result.stdout
    assert result.stdout.strip().endswith("SERVER-STARTED")


def test_local_database_uses_pg_isready_and_reports_it(fake_bin, tmp_path):
    result = _run(fake_bin, tmp_path, FAILS="99", DB_WAIT_ATTEMPTS="2", DB_HOST="db")
    assert result.returncode == 1
    assert "no response" in result.stderr
    assert "Cloud Database" not in result.stdout + result.stderr


def test_skip_migrations_does_not_wait(fake_bin, tmp_path):
    result = _run(fake_bin, tmp_path, SKIP_MIGRATIONS="true", FAILS="99", DB_WAIT_ATTEMPTS="1")
    assert result.returncode == 0
    assert "Waiting for database" not in result.stdout
    assert result.stdout.strip().endswith("SERVER-STARTED")
