"""
Las plantillas de entorno deben **arrancar Django**, no solo existir.

El dev server de Oracle falló dos veces seguidas con plantillas «completas» (DATABASE_URL vacío;
clave de la base distinta a la del backend). Aquí se genera cada .env como lo hace su script y se carga
`config.settings` con exactamente esas variables.
"""

import re
import subprocess
import sys
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

ROOT = Path(settings.BASE_DIR).parent
BOOTSTRAP = ROOT / "scripts" / "bootstrap-vm.sh"
DEV_UP = ROOT / "scripts" / "dev-up.sh"
DEV_DOWN = ROOT / "scripts" / "dev-down.sh"
TEMPLATE = ROOT / "deploy" / "oracle-dev" / "env.dev.example"
PROBE = (
    "from django.conf import settings as s; d = s.DATABASES['default']; "
    "print(d['ENGINE'], d['HOST'], d['PASSWORD'], sep='|')"
)


def _parse(path: Path) -> dict[str, str]:
    return dict(
        line.split("=", 1) for line in path.read_text().splitlines() if "=" in line and not line.startswith("#")
    )


def _boot(env_file: Path, **compose_provided) -> list[str]:
    """Carga settings solo con las variables del archivo (+ las que Compose añade por su cuenta)."""
    env = {"PATH": "/usr/bin:/bin", "DJANGO_SETTINGS_MODULE": "config.settings", **_parse(env_file), **compose_provided}
    env.update(CACHE_BACKEND="locmem", CHANNEL_BACKEND="locmem")
    out = subprocess.run(
        [sys.executable, "-c", PROBE], cwd=settings.BASE_DIR, env=env, capture_output=True, text=True, timeout=60
    )
    assert out.returncode == 0, out.stderr[-1200:]
    return out.stdout.strip().split("|")


def test_dev_template_boots_django_with_the_generated_password(tmp_path):
    (tmp_path / "deploy" / "oracle-dev").mkdir(parents=True)
    (tmp_path / "deploy" / "oracle-dev" / "env.dev.example").write_text(TEMPLATE.read_text())
    done = subprocess.run(
        ["bash", str(DEV_UP), "--init-only"],
        env={"PATH": "/usr/bin:/bin", "DIR": str(tmp_path), "DEV_DOMAIN": "dev.ejemplo.cl"},
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert done.returncode == 0, done.stderr
    env_file = tmp_path / ".env.dev"
    engine, host, password = _boot(env_file, DB_HOST="db")  # DB_HOST lo pone docker-compose.yml
    assert "postgresql" in engine and host == "db"
    assert password == _parse(env_file)["POSTGRES_PASSWORD"]


def test_staging_env_prod_boots_django_with_the_generated_password(tmp_path):
    done = subprocess.run(
        ["bash", str(BOOTSTRAP), "--env", "stg", "--domain", "stg.ejemplo.cl", "--dir", str(tmp_path / "erp"),
         "--skip", "base,docker,swap,tailscale,firewall,files,deploy,demo,tunnel,timer"],
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert done.returncode == 0, done.stderr
    env_file = tmp_path / "erp" / ".env.prod"
    engine, host, password = _boot(env_file)
    assert "postgresql" in engine and host == "db"
    assert password == _parse(env_file)["POSTGRES_PASSWORD"]


@pytest.mark.parametrize("script", [DEV_UP, DEV_DOWN])
def test_dev_scripts_pass_env_file_to_compose(script):
    """Compose no lee env_file al sustituir ${POSTGRES_PASSWORD}: sin --env-file la base nace con otra clave."""
    text = script.read_text()
    assert re.search(r"docker compose -p erpgrafico-dev --env-file", text)
    assert not re.search(r"docker compose -p erpgrafico-dev -f", text)


def test_production_env_prod_boots_django_with_its_own_encryption_key(tmp_path):
    done = subprocess.run(
        ["bash", str(BOOTSTRAP), "--env", "prod", "--domain", "erp.ejemplo.cl", "--dir", str(tmp_path / "erp"),
         "--skip", "base,docker,swap,tailscale,firewall,files,deploy,demo,tunnel,timer"],
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert done.returncode == 0, done.stderr
    env_file = tmp_path / "erp" / ".env.prod"
    engine, host, password = _boot(env_file)
    assert "postgresql" in engine and host == "db" and password == _parse(env_file)["POSTGRES_PASSWORD"]
    # core/crypto.py lee settings.TUU_ENCRYPTION_KEY: debe llegar desde el entorno.
    env = {"PATH": "/usr/bin:/bin", "DJANGO_SETTINGS_MODULE": "config.settings", **_parse(env_file)}
    env.update(CACHE_BACKEND="locmem", CHANNEL_BACKEND="locmem")
    out = subprocess.run(
        [sys.executable, "-c", "from django.conf import settings as s; print(s.TUU_ENCRYPTION_KEY)"],
        cwd=settings.BASE_DIR, env=env, capture_output=True, text=True, timeout=60,
    )
    assert out.returncode == 0, out.stderr[-800:]
    assert out.stdout.strip() == _parse(env_file)["TUU_ENCRYPTION_KEY"]
