"""Atajos de la VM (`scripts/erp-shell.sh` + `install-shell.sh`): se instalan sin duplicar y funcionan en un bash real."""

import subprocess
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

SCRIPTS = Path(settings.BASE_DIR).parent / "scripts"


def _home(tmp_path, env="prod"):
    home = tmp_path / "home"
    (home / "erp" / "scripts").mkdir(parents=True)
    for name in ("erp-shell.sh", "install-shell.sh"):
        (home / "erp" / "scripts" / name).write_text((SCRIPTS / name).read_text())
    (home / "erp" / ".env").write_text(f"ERP_ENV={env}\nERP_TAG=sha-abc1234\n")
    # docker simulado: deja constancia de los argumentos
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    docker = bin_dir / "docker"
    docker.write_text(f'#!/bin/sh\necho "docker $*" >> {tmp_path}/calls\n')
    docker.chmod(0o755)
    return home, bin_dir


def _bash(home, bin_dir, script, tty=True):
    env = {"HOME": str(home), "PATH": f"{bin_dir}:/usr/bin:/bin", "TERM": "dumb"}
    return subprocess.run(
        ["bash", "-i" if tty else "-c", *(["-c"] if tty else []), script],
        env=env, capture_output=True, text=True, timeout=30,
    )


def test_install_is_idempotent_and_removable(tmp_path):
    home, bin_dir = _home(tmp_path)
    for _ in range(2):
        r = subprocess.run(["bash", str(home / "erp/scripts/install-shell.sh")], env={"HOME": str(home), "PATH": "/usr/bin:/bin"}, capture_output=True, text=True)
        assert r.returncode == 0, r.stderr
    rc = (home / ".bashrc").read_text()
    assert rc.count(">>> erpgrafico shell >>>") == 1
    subprocess.run(["bash", str(home / "erp/scripts/install-shell.sh"), "--remove"], env={"HOME": str(home), "PATH": "/usr/bin:/bin"}, check=True, capture_output=True)
    assert "erpgrafico" not in (home / ".bashrc").read_text()


def test_login_hint_and_help_depend_on_environment(tmp_path):
    for env, present, absent in (("prod", "erp-rollback", "erp-timer"), ("stg", "erp-timer", "erp-rollback")):
        home, bin_dir = _home(tmp_path / env, env)
        subprocess.run(["bash", str(home / "erp/scripts/install-shell.sh")], env={"HOME": str(home), "PATH": "/usr/bin:/bin"}, check=True, capture_output=True)
        out = _bash(home, bin_dir, "erp").stdout
        assert "escribe" in out and "erp" in out  # pista al entrar
        assert "sha-abc1234" in out and present in out and absent not in out
        assert "PRODUCCIÓN" in out if env == "prod" else "PRUEBAS" in out


def test_shortcuts_call_compose_with_the_right_project(tmp_path):
    home, bin_dir = _home(tmp_path)
    subprocess.run(["bash", str(home / "erp/scripts/install-shell.sh")], env={"HOME": str(home), "PATH": "/usr/bin:/bin"}, check=True, capture_output=True)
    _bash(home, bin_dir, "erp-manage createsuperuser; erp-logs celery-worker; erp-restart nginx; erp-restart")
    calls = (tmp_path / "calls").read_text()
    assert "compose -f docker-compose.prod.yml -p erpgrafico-prod exec backend python manage.py createsuperuser" in calls
    assert "logs -f --tail=100 celery-worker" in calls
    assert "restart nginx" in calls


def test_sourcing_does_not_change_shell_options(tmp_path):
    home, bin_dir = _home(tmp_path)
    r = _bash(home, bin_dir, f'. {home}/erp/scripts/erp-shell.sh >/dev/null; case $- in *e*) echo ERREXIT;; esac; echo fin', tty=False)
    assert "ERREXIT" not in r.stdout and "fin" in r.stdout
