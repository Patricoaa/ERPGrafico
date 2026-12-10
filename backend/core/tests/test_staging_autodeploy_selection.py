"""
`scripts/staging-autodeploy.sh`: qué versión elige para desplegar.

Caso real (2026-12-10): el filtro `status=success` de la API de GitHub seguía devolviendo un run
viejo 30 min después de que uno nuevo terminara, y la VM se quedó «al día» con una versión vieja.
El script debe listar sin ese filtro y elegir el primer run con conclusion=success.
"""

import json
import subprocess
import textwrap
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

SCRIPT = Path(settings.BASE_DIR).parent / "scripts" / "staging-autodeploy.sh"
NEW, OLD = "a" * 40, "b" * 40


def _run(tmp_path, runs, current="sha-bbbbbbb"):
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    (tmp_path / "runs.json").write_text(json.dumps({"workflow_runs": runs}))
    curl = bin_dir / "curl"
    curl.write_text(
        textwrap.dedent(
            f"""\
            #!/bin/sh
            case "$*" in
              *status=success*) echo '{{"workflow_runs":[{{"head_sha":"{OLD}","conclusion":"success"}}]}}' ;;
              *api.github.com*) cat {tmp_path}/runs.json ;;
              *) exit 1 ;;
            esac
            """
        )
    )
    curl.chmod(0o755)
    proj = tmp_path / "erp"
    proj.mkdir()
    (proj / ".env").write_text(f"ERP_TAG={current}\n")
    env = {
        "PATH": f"{bin_dir}:/usr/bin:/bin",
        "HOME": str(tmp_path),
        "PROJECT_DIR": str(proj),
        "STATE_DIR": str(tmp_path / "state"),
        "DRY_RUN": "1",
    }
    return subprocess.run(["bash", str(SCRIPT)], env=env, capture_output=True, text=True, timeout=60)


def test_picks_newest_success_even_if_status_filter_is_stale(tmp_path):
    runs = [
        {"head_sha": NEW, "conclusion": "success"},
        {"head_sha": OLD, "conclusion": "success"},
    ]
    result = _run(tmp_path, runs)
    assert "DRY_RUN: desplegaría sha-aaaaaaa" in result.stdout, result.stdout + result.stderr


def test_skips_newer_run_that_is_not_successful(tmp_path):
    runs = [
        {"head_sha": NEW, "conclusion": None},
        {"head_sha": "c" * 40, "conclusion": "failure"},
        {"head_sha": OLD, "conclusion": "success"},
    ]
    result = _run(tmp_path, runs)
    assert "al día (sha-bbbbbbb)" in result.stdout, result.stdout + result.stderr
