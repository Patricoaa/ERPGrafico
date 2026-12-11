"""
`scripts/erp-heartbeat.sh`: latido de producción hacia Healthchecks.io (la VM de producción no tiene timer de despliegue).
Ejecuta el script real con `curl` y `docker` simulados que anotan cada llamada.
"""

import subprocess
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

REPO = Path(settings.BASE_DIR).parent
SCRIPT = REPO / "scripts" / "erp-heartbeat.sh"
ALL = "db\nredis\nbackend\ncelery-worker\ncelery-beat\nfrontend\nnginx\n"

FAKE_CURL = r"""#!/bin/sh
case "$*" in
  *"%{http_code}"*) echo "${FAKE_CODE:-400}" ;;
  *) echo "curl $*" >> "$LOG" ;;
esac
exit 0
"""
FAKE_DOCKER = r"""#!/bin/sh
printf '%s' "${FAKE_RUNNING}"
"""


def _run(tmp_path, *, running=ALL, code="400", url="https://hc.test/abc", args=()):
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(exist_ok=True)
    for name, body in (("curl", FAKE_CURL), ("docker", FAKE_DOCKER)):
        (bin_dir / name).write_text(body)
        (bin_dir / name).chmod(0o755)
    home = tmp_path / "home"
    home.mkdir(exist_ok=True)
    if url:
        (home / ".erp-deploy.env").write_text(f"HEALTHCHECK_URL={url}\n")
    (tmp_path / "log").write_text("")
    result = subprocess.run(
        ["bash", str(SCRIPT), *args],
        env={
            "PATH": f"{bin_dir}:/usr/bin:/bin",
            "HOME": str(home),
            "DIR": str(tmp_path),
            "LOG": str(tmp_path / "log"),
            "FAKE_CODE": code,
            "FAKE_RUNNING": running,
        },
        capture_output=True,
        text=True,
        timeout=30,
    )
    return result, (tmp_path / "log").read_text().splitlines()


def test_pings_success_when_the_api_answers_and_every_container_runs(tmp_path):
    result, log = _run(tmp_path)
    assert result.returncode == 0, result.stderr
    assert len(log) == 1 and log[0].endswith("https://hc.test/abc") and "/fail" not in log[0]


@pytest.mark.parametrize("code", ["502", "500", "000", "200"])
def test_reports_failure_with_the_reason_when_the_api_misbehaves(tmp_path, code):
    result, log = _run(tmp_path, code=code)
    assert result.returncode == 1
    assert len(log) == 1 and "https://hc.test/abc/fail" in log[0] and "la API no responde" in log[0]


def test_reports_which_container_is_down(tmp_path):
    result, log = _run(tmp_path, running=ALL.replace("celery-worker\n", ""))
    assert result.returncode == 1
    assert "https://hc.test/abc/fail" in log[0] and "contenedor detenido: celery-worker" in log[0]
    assert "contenedor detenido: db" not in log[0]


def test_without_a_url_it_checks_but_never_calls_out(tmp_path):
    ok, log = _run(tmp_path, url="")
    assert ok.returncode == 0 and log == []
    bad, log = _run(tmp_path, url="", code="502")
    assert bad.returncode == 1 and log == []  # sigue fallando localmente (sale 1 y escribe a stderr)


def test_install_writes_units_for_the_current_user_and_directory(tmp_path):
    units = tmp_path / "deploy" / "systemd"
    units.mkdir(parents=True)
    for name in ("erp-heartbeat.service", "erp-heartbeat.timer"):
        (units / name).write_text((REPO / "deploy" / "systemd" / name).read_text())
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    written = tmp_path / "written"
    (bin_dir / "sudo").write_text(f'#!/bin/sh\ncase "$1" in tee) cat >> {written}; ;; *) echo "sudo $*" >> {written}.cmds ;; esac\n')
    (bin_dir / "systemctl").write_text("#!/bin/sh\nexit 0\n")
    for f in bin_dir.iterdir():
        f.chmod(0o755)
    result = subprocess.run(
        ["bash", str(SCRIPT), "install"],
        env={"PATH": f"{bin_dir}:/usr/bin:/bin", "HOME": str(tmp_path), "DIR": str(tmp_path)},
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert result.returncode == 0, result.stderr
    text = written.read_text()
    assert f"WorkingDirectory={tmp_path}" in text and f"ExecStart={tmp_path}/scripts/erp-heartbeat.sh" in text
    assert "OnUnitActiveSec=5min" in text
    assert "Falta HEALTHCHECK_URL" in result.stderr


def test_wiring_into_bootstrap_and_units():
    bootstrap = (REPO / "scripts/bootstrap-vm.sh").read_text()
    for path in ("scripts/erp-heartbeat.sh", "deploy/systemd/erp-heartbeat.service", "deploy/systemd/erp-heartbeat.timer"):
        assert path in bootstrap
    assert "erp-heartbeat.sh\" install" in bootstrap
    assert "ExecStart=/home/ubuntu/erp/scripts/erp-heartbeat.sh" in (REPO / "deploy/systemd/erp-heartbeat.service").read_text()
