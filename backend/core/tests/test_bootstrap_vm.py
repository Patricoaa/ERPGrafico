"""
`scripts/bootstrap-vm.sh`: el paso que escribe `.env.prod` (el único que se puede probar sin una VM).

Ejecuta el script real con todos los demás pasos omitidos. Cubre lo que ya falló a mano al montar
el entorno de pruebas: nombres de variables (#620), claves coherentes entre la base y DATABASE_URL,
permisos, y que repetirlo no cambie nada.
"""

import re
import subprocess
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

REPO_ROOT = Path(settings.BASE_DIR).parent
SCRIPT = REPO_ROOT / "scripts" / "bootstrap-vm.sh"
ENV_EXAMPLE = REPO_ROOT / ".env.example"
DOMAIN = "stg.ejemplo.cl"
ALL_BUT_ENV = "base,docker,swap,tailscale,firewall,files,deploy,demo,tunnel,timer"
REQUIRED = (
    "SECRET_KEY",
    "POSTGRES_PASSWORD",
    "DATABASE_URL",
    "REDIS_URL",
    "ALLOWED_HOSTS",
    "CSRF_TRUSTED_ORIGINS",
    "CORS_ALLOWED_ORIGINS",
)


def _run(tmp_path, *extra, domain=DOMAIN, env="stg"):
    return subprocess.run(
        ["bash", str(SCRIPT), "--env", env, "--domain", domain, "--dir", str(tmp_path / "erp"), *extra],
        capture_output=True,
        text=True,
        timeout=60,
    )


def _parse(path: Path) -> dict[str, str]:
    return dict(
        line.split("=", 1) for line in path.read_text().splitlines() if "=" in line and not line.startswith("#")
    )


def test_generates_a_coherent_env_prod(tmp_path):
    result = _run(tmp_path, "--skip", ALL_BUT_ENV)
    assert result.returncode == 0, result.stderr
    f = tmp_path / "erp" / ".env.prod"
    env = _parse(f)

    assert f.stat().st_mode & 0o777 == 0o600
    assert env["DEBUG"] == "0"
    assert all(env.get(k) for k in REQUIRED), f"faltan: {[k for k in REQUIRED if not env.get(k)]}"
    assert len(env["SECRET_KEY"]) == 100
    # La base y el backend usan la misma clave (la causa del bucle «Database not ready»).
    assert env["DATABASE_URL"] == f"postgres://postgres:{env['POSTGRES_PASSWORD']}@db:5432/erpgrafico"
    assert DOMAIN in env["ALLOWED_HOSTS"].split(",")
    assert f"https://{DOMAIN}" in env["CSRF_TRUSTED_ORIGINS"].split(",")
    assert f"https://{DOMAIN}" in env["CORS_ALLOWED_ORIGINS"].split(",")
    assert "DJANGO_SECRET_KEY" not in env
    # Todo lo que genera está documentado en .env.example.
    documented = set(re.findall(r"^#?\s*([A-Z][A-Z0-9_]*)=", ENV_EXAMPLE.read_text(), re.MULTILINE))
    assert set(env) <= documented, f"sin documentar en .env.example: {sorted(set(env) - documented)}"


def test_two_runs_generate_different_secrets_but_never_overwrite(tmp_path):
    assert _run(tmp_path, "--skip", ALL_BUT_ENV).returncode == 0
    f = tmp_path / "erp" / ".env.prod"
    first = f.read_text()

    again = _run(tmp_path, "--skip", ALL_BUT_ENV)
    assert again.returncode == 0
    assert f.read_text() == first
    assert "no se modifica" in again.stdout

    other = tmp_path / "otra"
    other.mkdir()
    assert _run(other, "--skip", ALL_BUT_ENV).returncode == 0
    assert _parse(other / "erp" / ".env.prod")["SECRET_KEY"] != _parse(f)["SECRET_KEY"]


def test_warns_when_existing_env_prod_lacks_the_domain(tmp_path):
    (tmp_path / "erp").mkdir()
    (tmp_path / "erp" / ".env.prod").write_text("SECRET_KEY=x\nALLOWED_HOSTS=localhost\n")
    result = _run(tmp_path, "--skip", ALL_BUT_ENV)
    assert result.returncode == 0
    assert DOMAIN in result.stderr and "ALLOWED_HOSTS" in result.stderr
    assert (tmp_path / "erp" / ".env.prod").read_text() == "SECRET_KEY=x\nALLOWED_HOSTS=localhost\n"


@pytest.mark.parametrize(
    "kwargs, message",
    [
        ({"env": "qa"}, "--env debe ser stg o prod"),
        ({"domain": "Dominio_Malo"}, "no parece un nombre de dominio"),
    ],
)
def test_rejects_bad_arguments(tmp_path, kwargs, message):
    result = _run(tmp_path, "--skip", ALL_BUT_ENV, **kwargs)
    assert result.returncode != 0
    assert message in result.stderr


def test_rejects_unknown_step_in_skip(tmp_path):
    result = _run(tmp_path, "--skip", "inventado")
    assert result.returncode != 0
    assert "Paso desconocido" in result.stderr
