"""El gancho que revisa los asientos al final de cada test (core/tests/ledger_guard.py)."""

import os
import re
import subprocess
import sys
from pathlib import Path

import pytest
from django.conf import settings

from core.tests import ledger_guard

SAMPLE = "core/tests/data/ledger_guard_sample.py"
STYLES = [
    "ClassStyle::test_case_class_style",
    "TransactionStyle::test_transaction_class_style",
    "test_function_style",
]


def run_sample(tmp_path: Path, select: str, mode: str = "", baseline: tuple[str, ...] = ()):
    listed = tmp_path / "baseline.txt"
    listed.write_text("".join(f"{SAMPLE}::{name}\n" for name in baseline), encoding="utf-8")
    env = {
        **os.environ,
        # Base propia: heredar la del proceso padre haría chocar las dos bases de prueba (CI, Postgres).
        "DATABASE_URL": "sqlite:///:memory:",
        "LEDGER_GUARD": mode,
        "LEDGER_GUARD_REPORT": str(tmp_path / "report.tsv"),
        "LEDGER_GUARD_BASELINE": str(listed),
    }
    command = [sys.executable, "-B", "-m", "pytest", SAMPLE, "-q", "-p", "no:cacheprovider", "-k", select]
    return subprocess.run(command, cwd=settings.BASE_DIR, env=env, capture_output=True, text=True)


def test_blocks_every_test_style(tmp_path):
    result = run_sample(tmp_path, "style or clean or without_database")
    assert result.returncode == 1, result.stdout + result.stderr
    assert re.search(r"\d+ failed|\d+ errors?", result.stdout)
    for name in STYLES:
        assert name.split("::")[-1] in result.stdout
    assert re.search(r"asiento \d+: R2 0 apunte\(s\)", result.stdout)
    assert "invalid_ledger" in result.stdout  # el mensaje dice cómo declararlo


def test_a_declared_test_passes(tmp_path):
    result = run_sample(tmp_path, "test_declared_invalid")
    assert result.returncode == 0, result.stdout + result.stderr


def test_declaring_requires_a_reason(tmp_path):
    result = run_sample(tmp_path, "test_declared_without_reason")
    assert result.returncode == 1
    assert "invalid_ledger exige un motivo" in result.stdout


def test_a_listed_test_passes(tmp_path):
    result = run_sample(tmp_path, "test_function_style", baseline=("test_function_style",))
    assert result.returncode == 0, result.stdout + result.stderr


def test_a_listed_test_that_is_clean_must_leave_the_list(tmp_path):
    result = run_sample(tmp_path, "test_clean", baseline=("test_clean",))
    assert result.returncode == 1
    assert "ya no deja asientos inválidos" in result.stdout


def test_report_mode_writes_without_failing(tmp_path):
    result = run_sample(tmp_path, "style or clean or without_database", mode="report")
    assert result.returncode == 0, result.stdout + result.stderr
    lines = (tmp_path / "report.tsv").read_text(encoding="utf-8").splitlines()
    assert sorted(line.split("\t")[0].split("::", 1)[1] for line in lines) == STYLES
    assert all(line.split("\t")[2] == "R2" for line in lines)


@pytest.mark.ci_gate
def test_the_list_only_names_existing_tests():
    missing = []
    for nodeid in sorted(ledger_guard.read_baseline(ledger_guard.BASELINE)):
        path, *_, name = nodeid.split("::")
        file = Path(settings.BASE_DIR) / path
        function = name.split("[", 1)[0]
        if not file.is_file() or f"def {function}(" not in file.read_text(encoding="utf-8"):
            missing.append(nodeid)
    assert not missing, f"Ya no existen: bórralos de {ledger_guard.BASELINE.name}:\n" + "\n".join(missing)
