"""
Producción en Oracle: `bootstrap-vm.sh --env prod` y `scripts/deploy-prod.sh`.

El .env.prod de producción usa R2 y una clave de cifrado propia; el despliegue es manual y se niega a
avanzar si falta algo (claves de R2, imágenes, confirmación).
"""

import base64
import re
import subprocess
import uuid
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

ROOT = Path(settings.BASE_DIR).parent
BOOTSTRAP = ROOT / "scripts" / "bootstrap-vm.sh"
DEPLOY_PROD = ROOT / "scripts" / "deploy-prod.sh"
ENV_EXAMPLE = ROOT / ".env.example"
IMAGES = ROOT / ".github" / "workflows" / "images.yml"
DOMAIN = "erp.ejemplo.cl"
ALL_BUT_ENV = "base,docker,swap,tailscale,firewall,files,deploy,demo,tunnel,timer"
FAKE_SHA = "a" * 40


def _bootstrap(tmp_path, *args, env="prod"):
    return subprocess.run(
        ["bash", str(BOOTSTRAP), "--env", env, "--domain", DOMAIN, "--dir", str(tmp_path / "erp"), *args],
        capture_output=True,
        text=True,
        timeout=60,
    )


def _parse(path: Path) -> dict[str, str]:
    return dict(
        line.split("=", 1) for line in path.read_text().splitlines() if "=" in line and not line.startswith("#")
    )


def test_prod_env_uses_r2_and_a_separate_encryption_key(tmp_path):
    result = _bootstrap(tmp_path, "--skip", ALL_BUT_ENV)
    assert result.returncode == 0, result.stderr
    env = _parse(tmp_path / "erp" / ".env.prod")

    assert env["DEBUG"] == "0" and env["USE_S3"] == "True"
    assert env["AWS_ACCESS_KEY_ID"] == "" and env["AWS_SECRET_ACCESS_KEY"] == ""  # se completan a mano
    assert env["AWS_STORAGE_PUBLIC_BUCKET_NAME"].endswith("-prod")
    assert env["AWS_STORAGE_PRIVATE_BUCKET_NAME"].endswith("-prod")
    assert DOMAIN in env["ALLOWED_HOSTS"].split(",")
    # Clave Fernet válida (32 bytes en base64 url-safe) y distinta de SECRET_KEY.
    raw = base64.urlsafe_b64decode(env["TUU_ENCRYPTION_KEY"])
    assert len(raw) == 32 and env["TUU_ENCRYPTION_KEY"] != env["SECRET_KEY"]
    assert env["DATABASE_URL"] == f"postgres://postgres:{env['POSTGRES_PASSWORD']}@db:5432/erpgrafico"
    documented = set(re.findall(r"^#?\s*([A-Z][A-Z0-9_]*)=", ENV_EXAMPLE.read_text(), re.MULTILINE))
    assert set(env) <= documented, f"sin documentar en .env.example: {sorted(set(env) - documented)}"


def test_staging_env_is_unchanged_by_prod_support(tmp_path):
    assert _bootstrap(tmp_path, "--skip", ALL_BUT_ENV, env="stg").returncode == 0
    env = _parse(tmp_path / "erp" / ".env.prod")
    assert env["USE_S3"] == "False" and "TUU_ENCRYPTION_KEY" not in env and "AWS_ACCESS_KEY_ID" not in env


def test_prod_refuses_demo_and_unknown_env(tmp_path):
    demo = _bootstrap(tmp_path, "--demo", "--dry-run")
    assert demo.returncode != 0 and "--demo no se permite con --env prod" in demo.stderr
    other = _bootstrap(tmp_path, "--dry-run", env="qa")
    assert other.returncode != 0 and "--env debe ser stg o prod" in other.stderr


def test_prod_has_no_autodeploy_timer_and_sets_erp_env(tmp_path):
    result = _bootstrap(tmp_path, "--dry-run", "--ref", FAKE_SHA, "--skip", "base,docker,swap,tailscale,firewall,files,env,tunnel")
    assert result.returncode == 0, result.stderr
    assert "ERP_ENV=prod" in result.stdout
    assert "Timer de despliegue omitido" in result.stdout and "enable --now erp-autodeploy.timer" not in result.stdout
    # En su lugar, producción instala el latido hacia Healthchecks.io
    assert "instalar el timer erp-heartbeat" in result.stdout


def test_images_workflow_builds_prod_frontend_only_with_its_variable():
    text = IMAGES.read_text()
    assert "PROD_API_URL" in text and '"-prod"' in text
    assert re.search(r"if prod:\s*\n\s*variants\.append\(\(\"frontend\", \"-prod\", prod\)\)", text)


# ── deploy-prod.sh ────────────────────────────────────────────────────────────────

def _project(tmp_path, *, erp_env="prod", env_prod=None, manifest_ok=True):
    (tmp_path / "scripts").mkdir()
    (tmp_path / "scripts" / "deploy-staging.sh").write_text(
        '#!/bin/sh\necho "DESPLEGADO $1" > "$MARKER"\n'
    )
    (tmp_path / ".env").write_text(f"ERP_TAG=sha-1111111\nERP_ENV={erp_env}\n")
    # Valores generados en cada ejecución: ningún literal con forma de credencial en el código (gitleaks).
    fake = uuid.uuid4().hex
    (tmp_path / ".env.prod").write_text(
        env_prod
        or "\n".join(
            [
                "USE_S3=True",
                f"AWS_ACCESS_KEY_ID=id-{fake[:16]}",
                f"AWS_SECRET_ACCESS_KEY=sk-{fake}",
                "AWS_S3_ENDPOINT_URL=https://abcdef1234567890abcdef.r2.cloudflarestorage.com",
                f"TUU_ENCRYPTION_KEY=k-{fake[:20]}",
                "",
            ]
        )
    )
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    docker = bin_dir / "docker"
    docker.write_text(f"#!/bin/sh\nexit {0 if manifest_ok else 1}\n")
    docker.chmod(0o755)
    # `curl` simulado: la comparación de GitHub sale de compare.json (si falta, curl falla como sin red).
    curl = bin_dir / "curl"
    curl.write_text(f'#!/bin/sh\n[ -f {tmp_path}/compare.json ] && cat {tmp_path}/compare.json || exit 22\n')
    curl.chmod(0o755)
    return bin_dir


def _deploy(tmp_path, bin_dir, *args, stdin=""):
    return subprocess.run(
        ["bash", str(DEPLOY_PROD), *args],
        cwd=tmp_path,
        env={"PATH": f"{bin_dir}:/usr/bin:/bin", "MARKER": str(tmp_path / "marker")},
        input=stdin,
        capture_output=True,
        text=True,
        timeout=30,
    )


def test_deploy_prod_deploys_only_after_typing_the_version(tmp_path):
    bin_dir = _project(tmp_path)
    wrong = _deploy(tmp_path, bin_dir, "sha-abcdef1", stdin="sha-0000000\n")
    assert wrong.returncode != 0 and "cancelado" in wrong.stderr
    assert not (tmp_path / "marker").exists()

    ok = _deploy(tmp_path, bin_dir, "sha-abcdef1", stdin="sha-abcdef1\n")
    assert ok.returncode == 0, ok.stderr
    assert "sha-1111111  →  nueva sha-abcdef1" in ok.stdout  # muestra la versión a la que volver
    assert (tmp_path / "marker").read_text().strip() == "DESPLEGADO sha-abcdef1"


def test_deploy_prod_yes_flag_skips_the_question(tmp_path):
    bin_dir = _project(tmp_path)
    assert _deploy(tmp_path, bin_dir, "sha-abcdef1", "--yes").returncode == 0
    assert (tmp_path / "marker").exists()


@pytest.mark.parametrize(
    "kwargs, expected",
    [
        ({"erp_env": "stg"}, "no es de producción"),
        ({"env_prod": "USE_S3=True\nAWS_ACCESS_KEY_ID=\nAWS_SECRET_ACCESS_KEY=\nTUU_ENCRYPTION_KEY=abc\n"}, "AWS_ACCESS_KEY_ID está vacío"),
        ({"env_prod": "USE_S3=False\n"}, "Falta TUU_ENCRYPTION_KEY"),
        ({"manifest_ok": False}, "PROD_API_URL"),
    ],
)
def test_deploy_prod_refuses_when_something_is_missing(tmp_path, kwargs, expected):
    bin_dir = _project(tmp_path, **kwargs)
    result = _deploy(tmp_path, bin_dir, "sha-abcdef1", "--yes")
    assert result.returncode != 0 and expected in result.stderr, result.stderr
    assert not (tmp_path / "marker").exists()


def test_deploy_prod_rejects_a_malformed_version(tmp_path):
    bin_dir = _project(tmp_path)
    result = _deploy(tmp_path, bin_dir, "latest", "--yes")
    assert result.returncode != 0 and "sha-<7 hex>" in result.stderr


def _compare(tmp_path, *, status="ahead", migrations=False, commits=("feat: nueva pantalla", "fix: redondeo")):
    import json

    files = [{"filename": "frontend/app/page.tsx"}]
    if migrations:
        files.append({"filename": "backend/sales/migrations/0042_add_field.py"})
    (tmp_path / "compare.json").write_text(
        json.dumps(
            {
                "status": status,
                "total_commits": len(commits),
                "commits": [{"commit": {"message": f"{m}\n\ncuerpo"}} for m in commits],
                "files": files,
            }
        )
    )


def test_deploy_prod_shows_what_changes_before_asking(tmp_path):
    bin_dir = _project(tmp_path)
    _compare(tmp_path)
    out = _deploy(tmp_path, bin_dir, "sha-abcdef1", "--yes").stdout
    assert "Qué cambia (sha-1111111 → sha-abcdef1)" in out
    assert "2 commit(s), 2 archivo(s)" not in out and "2 commit(s), 1 archivo(s)" in out
    assert "- feat: nueva pantalla" in out and "- fix: redondeo" in out
    assert "MIGRACIÓN" not in out


def test_deploy_prod_warns_loudly_about_migrations_and_rollbacks(tmp_path):
    bin_dir = _project(tmp_path)
    _compare(tmp_path, migrations=True)
    out = _deploy(tmp_path, bin_dir, "sha-abcdef1", "--yes").stdout
    assert "INCLUYE 1 MIGRACIÓN" in out and "backend/sales/migrations/0042_add_field.py" in out

    _compare(tmp_path, status="behind")
    assert "ES UNA VERSIÓN ANTERIOR" in _deploy(tmp_path, bin_dir, "sha-abcdef1", "--yes").stdout


def test_deploy_prod_still_deploys_when_github_is_unreachable(tmp_path):
    bin_dir = _project(tmp_path)  # sin compare.json: el curl simulado falla como sin red
    result = _deploy(tmp_path, bin_dir, "sha-abcdef1", "--yes")
    assert result.returncode == 0, result.stderr
    assert "no pude consultar GitHub" in result.stdout
    assert (tmp_path / "marker").exists()
