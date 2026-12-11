"""
`scripts/dev-up.sh`: no debe decir «Dev server encendido» si el backend no arrancó.

Con `docker` y `curl` simulados: API sana → sale 0; API caída → sale 1 e imprime el registro del backend.
"""

import subprocess
import textwrap
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

SCRIPT = Path(settings.BASE_DIR).parent / "scripts" / "dev-up.sh"


def _run(tmp_path, api_code, access_code="302"):
    tmp_path.mkdir(parents=True, exist_ok=True)
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    calls = tmp_path / "calls.log"
    stubs = {
        "docker": f"""\
            #!/bin/sh
            echo "docker $*" >> {calls}
            case "$*" in
              *"logs --tail=40 backend"*) echo "LINEA-DEL-BACKEND: boom" ;;
              inspect*) echo 0 ;;
            esac
            """,
        "curl": f"""\
            #!/bin/sh
            case "$*" in
              *"https://"*) printf '%s' {access_code} ;;
              *) printf '%s' {api_code} ;;
            esac
            """,
    }
    for name, body in stubs.items():
        f = bin_dir / name
        f.write_text(textwrap.dedent(body))
        f.chmod(0o755)
    proj = tmp_path / "proj"
    (proj / "deploy" / "oracle-dev").mkdir(parents=True)
    template = Path(settings.BASE_DIR).parent / "deploy" / "oracle-dev" / "env.dev.example"
    (proj / "deploy" / "oracle-dev" / "env.dev.example").write_text(template.read_text())
    result = subprocess.run(
        ["bash", str(SCRIPT)],
        env={"PATH": f"{bin_dir}:/usr/bin:/bin", "DIR": str(proj), "WAIT_SECONDS": "2", "POLL_SECONDS": "1"},
        capture_output=True,
        text=True,
        timeout=60,
    )
    return result, calls.read_text()


def test_healthy_api_finishes_ok_and_uses_env_file(tmp_path):
    result, calls = _run(tmp_path, "400")
    assert result.returncode == 0, result.stderr
    assert "API respondiendo (HTTP 400)" in result.stdout
    assert "--env-file" in calls and "up -d --build" in calls


def test_dead_api_fails_and_shows_backend_log(tmp_path):
    result, _ = _run(tmp_path, "502")
    assert result.returncode == 1
    assert "la API no responde" in result.stderr
    assert "LINEA-DEL-BACKEND: boom" in result.stderr
    assert "Dev server encendido" not in result.stdout


def test_warns_loudly_when_the_public_domain_is_not_behind_access(tmp_path):
    result, _ = _run(tmp_path, "400", access_code="200")
    assert result.returncode == 0
    assert "SIN Cloudflare Access" in result.stderr and "dev-down.sh" in result.stderr


def test_reports_protected_and_unpublished_domains_without_alarm(tmp_path):
    protected, _ = _run(tmp_path / "a", "400", access_code="302")
    assert "protegido por Cloudflare Access" in protected.stdout and "SIN Cloudflare Access" not in protected.stderr
    unpublished, _ = _run(tmp_path / "b", "400", access_code="530")
    assert "aún sin publicar" in unpublished.stdout and "SIN Cloudflare Access" not in unpublished.stderr
