"""
`scripts/staging-status.sh`: resumen de estado del entorno de pruebas.

Se ejecuta el script real con `curl`, `docker`, `systemctl` y `journalctl` simulados, y se comprueba
el código de salida (0 = todo en orden, 1 = algún problema) y los mensajes que guían al operador.
"""

import subprocess
import textwrap
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

SCRIPT = Path(settings.BASE_DIR).parent / "scripts" / "staging-status.sh"
LATEST_SHA = "abcdef1234567890abcdef1234567890abcdef12"
STUBS = {
    "curl": """\
        #!/bin/sh
        case "$*" in
          *api.github.com*)
            [ "$GITHUB_DOWN" = "1" ] && exit 22
            echo '{"workflow_runs":[{"head_sha":"'"$LATEST_SHA"'","conclusion":"success"}]}' ;;
          *) printf '%s' "$API_CODE" ;;
        esac
        """,
    "docker": """\
        #!/bin/sh
        case "$1" in
          info) [ "$DOCKER_DOWN" = "1" ] && exit 1; exit 0 ;;
          inspect) echo "${TUNNEL_STATE:-running}" ;;
          logs) echo "INF Registered tunnel connection connIndex=0" ;;
          compose)
            for s in db redis backend celery-worker celery-beat frontend nginx; do
              case " $MISSING " in *" $s "*) continue ;; esac
              case "$s" in db|redis) echo "$s running healthy" ;; *) echo "$s running " ;; esac
            done ;;
        esac
        """,
    "systemctl": """\
        #!/bin/sh
        case "$1" in
          is-active) echo "${TIMER_STATE:-active}" ;;
          list-timers) echo "Thu 2026-12-10 06:00:00 UTC 3min 20s Thu 2026-12-10 05:55:00 UTC 1min ago erp-autodeploy.timer erp-autodeploy.service" ;;
        esac
        """,
    "journalctl": """\
        #!/bin/sh
        echo "2026-12-10T05:55:00+00:00 al día (sha-abcdef1)"
        """,
}


@pytest.fixture
def env(tmp_path):
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    for name, body in STUBS.items():
        f = bin_dir / name
        f.write_text(textwrap.dedent(body))
        f.chmod(0o755)
    (tmp_path / "erp").mkdir()
    (tmp_path / "erp" / ".env").write_text("ERP_TAG=sha-abcdef1\n")
    return {
        "PATH": f"{bin_dir}:/usr/bin:/bin",
        "HOME": str(tmp_path),
        "DIR": str(tmp_path / "erp"),
        "STATE_DIR": str(tmp_path / "state"),
        "LATEST_SHA": LATEST_SHA,
        "API_CODE": "400",
    }


def _run(env, **extra):
    return subprocess.run(["bash", str(SCRIPT)], env={**env, **extra}, capture_output=True, text=True, timeout=60)


def test_all_good_exits_zero(env):
    result = _run(env)
    assert result.returncode == 0, result.stdout
    assert "al día" in result.stdout
    assert "todo en orden" in result.stdout
    assert "sin aviso externo" in result.stdout  # es un aviso, no un problema


def test_newer_version_is_only_a_warning(env, tmp_path):
    (tmp_path / "erp" / ".env").write_text("ERP_TAG=sha-1111111\n")
    result = _run(env)
    assert result.returncode == 0
    assert "hay una versión más nueva (sha-abcdef1)" in result.stdout


def test_failed_latest_version_is_a_problem(env, tmp_path):
    (tmp_path / "erp" / ".env").write_text("ERP_TAG=sha-1111111\n")
    (tmp_path / "state").mkdir()
    (tmp_path / "state" / "failed").write_text("sha-abcdef1\n")
    result = _run(env)
    assert result.returncode == 1
    assert "falló al desplegarse" in result.stdout


def test_api_bad_gateway_is_a_problem(env):
    result = _run(env, API_CODE="502")
    assert result.returncode == 1
    assert "nginx no alcanza al backend" in result.stdout


def test_missing_service_and_stopped_tunnel_and_timer(env):
    result = _run(env, MISSING="celery-beat", TUNNEL_STATE="exited", TIMER_STATE="inactive")
    assert result.returncode == 1
    assert "celery-beat no existe" in result.stdout
    assert "cloudflared está 'exited'" in result.stdout
    assert "el timer erp-autodeploy no está activo" in result.stdout


def test_github_unreachable_does_not_fail(env):
    result = _run(env, GITHUB_DOWN="1")
    assert result.returncode == 0
    assert "no pude consultar GitHub" in result.stdout


def test_pause_is_reported_and_configured_alerts_are_detected(env, tmp_path):
    (tmp_path / "state").mkdir()
    (tmp_path / "state" / "pause").write_text("")
    (tmp_path / ".erp-deploy.env").write_text("HEALTHCHECK_URL=https://hc-ping.com/ejemplo\n")
    result = _run(env)
    assert result.returncode == 0
    assert "pausado" in result.stdout
    assert "Healthchecks.io configurado" in result.stdout


def test_production_has_no_timer_and_is_not_a_problem(env, tmp_path):
    (tmp_path / "erp" / ".env").write_text("ERP_TAG=sha-abcdef1\nERP_ENV=prod\n")
    result = _run(env, TIMER_STATE="inactive")
    assert result.returncode == 0, result.stdout
    assert "despliegue manual" in result.stdout and "no está activo" not in result.stdout


def test_production_newer_version_points_to_deploy_prod(env, tmp_path):
    (tmp_path / "erp" / ".env").write_text("ERP_TAG=sha-1111111\nERP_ENV=prod\n")
    result = _run(env)
    assert "deploy-prod.sh sha-abcdef1" in result.stdout and "el timer la tomará" not in result.stdout
