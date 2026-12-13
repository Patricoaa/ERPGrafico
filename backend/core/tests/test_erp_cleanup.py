"""`scripts/erp-cleanup.sh`: qué imágenes borra antes de un despliegue (con un docker simulado)."""

import subprocess
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

ROOT = Path(settings.BASE_DIR).parent
REPO = "ghcr.io/patricoaa/erpgrafico"
IMAGES = [
    f"{REPO}/erp-backend:sha-new0000",
    f"{REPO}/erp-backend:sha-run1111",
    f"{REPO}/erp-frontend:sha-run1111-stg",
    f"{REPO}/erp-backend:sha-old2222",
    f"{REPO}/erp-frontend:sha-old2222-stg",
    f"{REPO}/erp-backend:sha-use3333",
    "postgres:16",
]


def _run(tmp_path, *keep, prune_fails=False):
    (tmp_path / ".env").write_text("ERP_TAG=sha-run1111\n")
    (tmp_path / "images").write_text("\n".join(IMAGES) + "\n")
    docker = tmp_path / "docker"
    docker.write_text(f"""#!/bin/sh
echo "$*" >> {tmp_path}/calls
case "$1 $2" in
  "ps -a") echo {REPO}/erp-backend:sha-use3333 ;;
  "images --format") cat {tmp_path}/images ;;
  "builder prune") exit {1 if prune_fails else 0} ;;
esac
""")
    docker.chmod(0o755)
    result = subprocess.run(
        ["bash", str(ROOT / "scripts/erp-cleanup.sh"), *keep],
        env={"ERP_DIR": str(tmp_path), "PATH": f"{tmp_path}:/usr/bin:/bin"},
        capture_output=True,
        text=True,
        timeout=30,
    )
    return result, (tmp_path / "calls").read_text().splitlines()


def test_removes_only_old_erp_images_and_the_build_cache(tmp_path):
    result, calls = _run(tmp_path, "sha-new0000")

    assert result.returncode == 0, result.stderr
    assert [c for c in calls if c.startswith("rmi ")] == [
        f"rmi {REPO}/erp-backend:sha-old2222",
        f"rmi {REPO}/erp-frontend:sha-old2222-stg",
    ]
    assert "builder prune -af" in calls
    assert not any("volume" in c or "system prune" in c for c in calls)


def test_a_concurrent_prune_is_not_an_error(tmp_path):
    result, _ = _run(tmp_path, prune_fails=True)

    assert result.returncode == 0, result.stderr
    assert "no se pudo vaciar" in result.stdout


def test_deploy_cleans_before_pulling_and_the_vm_receives_the_script():
    deploy = (ROOT / "scripts/deploy-staging.sh").read_text()
    assert deploy.index("scripts/erp-cleanup.sh") < deploy.index('"${COMPOSE[@]}" pull')
    for name in ("staging-autodeploy.sh", "bootstrap-vm.sh"):
        assert "scripts/erp-cleanup.sh" in (ROOT / "scripts" / name).read_text()
