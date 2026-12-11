"""
`scripts/erp-backup.sh`: respaldo cifrado (pg_dump + restic), estado, restauración y prueba de restauración.

Se ejecuta el script real con `docker`, `restic` y `curl` simulados que anotan cada llamada. Lo que aquí se fija es la
lógica y el ORDEN de las operaciones peligrosas (volcado de seguridad antes de detener y borrar, confirmación escrita,
no sobrescribir secretos). Con un Postgres y un restic reales el flujo completo se probó a mano; el playbook lo repite
cada mes con `erp-restore-drill`.
"""

import json
import os
import subprocess
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

REPO = Path(settings.BASE_DIR).parent
SCRIPT = REPO / "scripts" / "erp-backup.sh"

FAKE_DOCKER = r"""#!/bin/sh
echo "docker $*" >> "$LOG"
case "$*" in
  *pg_dump*) head -c "${FAKE_DUMP_SIZE:-4000}" /dev/zero ;;
  *"pg_restore --list"*) cat >/dev/null; exit "${FAKE_LIST_RC:-0}" ;;
  *"pg_restore -U postgres"*) cat >/dev/null ;;
  *pg_restore*) cat >/dev/null ;;
  *"count(*) FROM information_schema"*) echo "${FAKE_TABLES:-14}" ;;
  *"count(*) FROM django_migrations"*) echo "${FAKE_MIGRATIONS:-25}" ;;
  *"count(*) FROM sales_saleorder"*) echo "120" ;;
esac
exit 0
"""

FAKE_RESTIC = r"""#!/bin/sh
echo "restic $*" >> "$LOG"
[ "${FAKE_RESTIC_FAIL:-}" = "$1" ] && { echo "restic: fallo simulado" >&2; exit 1; }
case "$1" in
  snapshots) case "$*" in *--json*) cat "${SNAP_JSON:-/dev/null}" 2>/dev/null || echo "[]" ;; *) echo "(tabla)" ;; esac ;;
  restore)
    target=""; prev=""
    for a in "$@"; do [ "$prev" = "--target" ] && target="$a"; prev="$a"; done
    case "$*" in
      *--include*) printf 'SECRET_KEY=recuperada\n' > "$target/.env.prod"; printf 'ERP_ENV=prod\n' > "$target/.env" ;;
      *) head -c 4000 /dev/zero > "$target/erpgrafico-20260101T000000Z.dump" ;;
    esac ;;
  cat) exit "${FAKE_REPO_MISSING:-0}" ;;
esac
exit 0
"""

FAKE_CURL = r"""#!/bin/sh
case "$*" in
  *"%{http_code}"*) echo 400 ;;
  *) echo "curl $*" >> "$LOG" ;;
esac
exit 0
"""


@pytest.fixture
def box(tmp_path):
    erp = tmp_path / "erp"
    erp.mkdir()
    (erp / ".env").write_text("ERP_ENV=prod\nERP_TAG=sha-abc1234\n")
    (erp / ".env.prod").write_text("SECRET_KEY=x\n")
    (erp / ".env.backup").write_text(
        "RESTIC_REPOSITORY=/repo\nRESTIC_PASSWORD=pw\n"
        "HEALTHCHECKS_BACKUP_PING_URL=https://hc.test/backup\nHEALTHCHECKS_DRILL_PING_URL=https://hc.test/drill\n"
    )
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    for name, body in (("docker", FAKE_DOCKER), ("restic", FAKE_RESTIC), ("curl", FAKE_CURL)):
        (bin_dir / name).write_text(body)
        (bin_dir / name).chmod(0o755)
    log = tmp_path / "log"
    log.write_text("")
    return {"erp": erp, "bin": bin_dir, "log": log, "tmp": tmp_path}


def _run(box, *args, stdin="", **extra_env):
    env = {
        "PATH": f"{box['bin']}:/usr/bin:/bin",
        "HOME": str(box["tmp"]),
        "LOG": str(box["log"]),
        "ERP_DIR": str(box["erp"]),
        "WAIT_SLEEP": "0",
        **extra_env,
    }
    return subprocess.run(
        ["bash", str(SCRIPT), *args], env=env, input=stdin, capture_output=True, text=True, timeout=60
    )


def _log(box):
    return box["log"].read_text().splitlines()


def _snapshots(box, hours_ago):
    when = datetime.now(timezone.utc) - timedelta(hours=hours_ago)
    path = box["tmp"] / "snaps.json"
    path.write_text(json.dumps([{"short_id": "abc12345", "time": when.isoformat()}]))
    return str(path)


def test_run_backs_up_dump_and_configs_applies_retention_and_pings(box):
    backups = box["erp"] / "backups"
    backups.mkdir()
    for i in range(5):  # volcados viejos: deben quedar solo los 3 más recientes
        f = backups / f"erpgrafico-2026010{i}T000000Z.dump"
        f.write_bytes(b"x" * 2000)
        os.utime(f, (time.time() - (10 - i) * 3600,) * 2)

    result = _run(box, "run")
    assert result.returncode == 0, result.stderr + result.stdout
    log = "\n".join(_log(box))

    backup_line = next(line for line in _log(box) if line.startswith("restic backup"))
    assert "--tag erp-prod" in backup_line and "--host erp-prod" in backup_line
    assert str(box["erp"] / ".env.prod") in backup_line and str(box["erp"] / ".env ") in backup_line + " "
    assert ".env.backup" not in backup_line, "la contraseña del repositorio no se respalda dentro del repositorio"
    assert "--keep-daily 7 --keep-weekly 4 --keep-monthly 12 --prune" in log
    assert "restic check --read-data-subset=2%" in log
    assert len(list(backups.glob("erpgrafico-*.dump"))) == 3
    pings = [line for line in _log(box) if line.startswith("curl")]
    assert pings[0].endswith("https://hc.test/backup/start") and pings[-1].endswith("https://hc.test/backup")
    assert not any("/fail" in p for p in pings)


def test_run_discards_a_suspiciously_small_dump_and_reports_failure(box):
    result = _run(box, "run", FAKE_DUMP_SIZE="100")
    assert result.returncode != 0 and "sospechosamente pequeño" in result.stderr
    log = "\n".join(_log(box))
    assert "restic backup" not in log, "no se sube un volcado dudoso"
    assert any(line.endswith("https://hc.test/backup/fail") for line in _log(box))
    assert not list((box["erp"] / "backups").glob("erpgrafico-*.dump*"))


def test_run_reports_failure_when_the_repository_rejects_the_backup(box):
    result = _run(box, "run", FAKE_RESTIC_FAIL="backup")
    assert result.returncode != 0
    assert any(line.endswith("https://hc.test/backup/fail") for line in _log(box))
    assert not any(line.endswith("https://hc.test/backup") for line in _log(box))


def test_status_flags_stale_missing_and_fresh_backups(box):
    fresh = _run(box, "status", "--brief", SNAP_JSON=_snapshots(box, 3))
    assert fresh.returncode == 0 and "hace 3.0 h" in fresh.stdout

    stale = _run(box, "status", "--brief", SNAP_JSON=_snapshots(box, 72))
    assert stale.returncode == 1 and "supera el límite" in stale.stdout

    missing = _run(box, "status", "--brief")  # repositorio sin instantáneas
    assert missing.returncode == 1 and "sin respaldos" in missing.stdout


def test_restore_without_the_typed_word_changes_nothing(box):
    result = _run(box, "restore", stdin="no\n")
    assert result.returncode == 1 and "Cancelado" in result.stdout
    log = "\n".join(_log(box))
    assert " stop " not in log and "DROP DATABASE" not in log and "pg_dump" not in log
    assert not list((box["erp"] / "backups").glob("pre-restore-*"))


def test_restore_takes_a_safety_dump_before_stopping_and_dropping(box):
    result = _run(box, "restore", stdin="RESTAURAR\n")
    assert result.returncode == 0, result.stderr + result.stdout
    log = _log(box)

    def at(needle, start=0):
        return next(i for i, line in enumerate(log) if needle in line and i >= start)

    safety, stop = at("pg_dump"), at(" stop backend")
    drop = at("DROP DATABASE")
    restore = at("pg_restore -U", drop)
    up, migrate, nginx = at(" up -d backend", restore), at("manage.py migrate"), at(" restart nginx")
    assert safety < stop < drop < restore < up < migrate < nginx
    assert list((box["erp"] / "backups").glob("pre-restore-*.dump")), "falta el volcado de seguridad"
    assert "la API responde" in result.stdout


def test_restore_aborts_before_touching_anything_if_the_dump_is_unreadable(box):
    result = _run(box, "restore", stdin="RESTAURAR\n", FAKE_LIST_RC="1")
    assert result.returncode != 0 and "no es legible" in result.stderr
    log = "\n".join(_log(box))
    assert " stop " not in log and "DROP DATABASE" not in log


def test_restore_secrets_recovers_missing_files_and_never_overwrites(box):
    (box["erp"] / ".env.prod").unlink()
    result = _run(box, "restore-secrets")
    assert result.returncode == 0, result.stderr
    recovered = box["erp"] / ".env.prod"
    assert recovered.read_text() == "SECRET_KEY=recuperada\n"
    assert oct(recovered.stat().st_mode & 0o777) == "0o600"
    assert (box["erp"] / ".env").read_text() == "ERP_ENV=prod\nERP_TAG=sha-abc1234\n", "el .env existente no se toca"
    assert "ya existe" in result.stderr


def test_drill_passes_on_a_healthy_dump_and_cleans_up(box):
    result = _run(box, "drill", SNAP_JSON=_snapshots(box, 2))
    assert result.returncode == 0, result.stderr + result.stdout
    assert "PRUEBA OK" in result.stdout and "120 filas" in result.stdout
    log = _log(box)
    assert any(line.endswith("https://hc.test/drill") for line in log if line.startswith("curl"))
    assert any("docker rm -f erp-drill-" in line for line in log), "el contenedor temporal se borra"
    assert not any("DROP DATABASE" in line or "compose" in line for line in log), "la prueba no toca la base real"


def test_drill_fails_when_the_restored_database_is_empty(box):
    result = _run(box, "drill", FAKE_MIGRATIONS="0")
    assert result.returncode != 0 and "NO es confiable" in result.stderr
    assert any(line.endswith("https://hc.test/drill/fail") for line in _log(box) if line.startswith("curl"))


def test_drill_from_another_machine_reads_the_other_environments_snapshots(box):
    (box["erp"] / ".env").write_text("ERP_ENV=stg\n")  # la VM de pruebas
    with (box["erp"] / ".env.backup").open("a") as f:
        f.write("BACKUP_TAG=erp-prod\nSOURCE_BACKUP_DIR=/home/ubuntu/erp/backups\n")
    result = _run(box, "drill", SNAP_JSON=_snapshots(box, 2))
    assert result.returncode == 0, result.stderr + result.stdout
    restore = next(line for line in _log(box) if line.startswith("restic restore"))
    assert "latest:/home/ubuntu/erp/backups" in restore and "--tag erp-prod" in restore and "--host erp-prod" in restore


def test_missing_configuration_explains_how_to_fix_it(box):
    (box["erp"] / ".env.backup").unlink()
    result = _run(box, "run")
    assert result.returncode != 0 and "install" in result.stderr


def test_templates_and_wiring_are_consistent():
    template = (REPO / "deploy/backup/env.backup.example").read_text()
    for key in ("RESTIC_REPOSITORY", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "RESTIC_PASSWORD"):
        assert f"\n{key}=\n" in "\n" + template, f"{key} debe ir vacío en la plantilla"
    timer = (REPO / "deploy/systemd/erp-backup.timer").read_text()
    assert "OnCalendar=*-*-* 03:30:00 America/Santiago" in timer and "Persistent=true" in timer
    service = (REPO / "deploy/systemd/erp-backup.service").read_text()
    assert "scripts/erp-backup.sh run" in service
    backrest = (REPO / "deploy/backrest/docker-compose.yml").read_text()
    assert '"127.0.0.1:9898:9898"' in backrest, "la interfaz no se publica fuera de la VM"
    bootstrap = (REPO / "scripts/bootstrap-vm.sh").read_text()
    for path in ("scripts/erp-backup.sh", "deploy/backup/env.backup.example", "deploy/systemd/erp-backup.timer"):
        assert path in bootstrap
    shell = (REPO / "scripts/erp-shell.sh").read_text()
    for name in ("erp-backup", "erp-backups", "erp-backup-status", "erp-restore", "erp-restore-drill", "erp-backup-ui"):
        assert f"\n{name}()" in shell
