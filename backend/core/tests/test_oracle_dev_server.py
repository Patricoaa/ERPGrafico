"""
Servidor de desarrollo en la VM de Oracle (docker-compose.oracle-dev.yml, mutagen-oracle.yml,
scripts/dev-up.sh). Convive con el entorno de pruebas en una VM de 2 núcleos y 12 GB, así que se
protege lo que no debe romperse: qué puertos se publican, el techo de memoria, que los .env no
viajen por Mutagen y que dev-up.sh genere un .env.dev completo y con claves propias.
"""

import re
import stat
import subprocess
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

ROOT = Path(settings.BASE_DIR).parent
BASE = ROOT / "docker-compose.yml"
OVERRIDE = ROOT / "docker-compose.oracle-dev.yml"
MUTAGEN = ROOT / "mutagen-oracle.yml"
UP = ROOT / "scripts" / "dev-up.sh"
TEMPLATE = ROOT / "deploy" / "oracle-dev" / "env.dev.example"
MEMORY_BUDGET_MB = 8 * 1024  # de 12 GB: el resto es para pruebas (~2 GB) y el sistema


def _code(path):
    """Contenido sin comentarios (los archivos se leen como texto: PyYAML no está en el CI)."""
    return "\n".join(line for line in path.read_text().splitlines() if not line.lstrip().startswith("#"))


def _mb(value):
    number, unit = re.fullmatch(r"(\d+(?:\.\d+)?)([MG])", value).groups()
    return float(number) * (1024 if unit == "G" else 1)


def _limits(text):
    return [_mb(m) for m in re.findall(r"memory:\s*'?(\d+(?:\.\d+)?[MG])'?", text)]


def test_only_nginx_is_published_beyond_localhost():
    code = _code(OVERRIDE)
    assert len(re.findall(r"ports:\s*!reset\s*\[\]", code)) == 2  # db y redis
    published = re.findall(r'^\s*-\s*"([^"]+)"', code, re.M)
    assert "8081:80" in published  # 8080 es el nginx de pruebas
    assert all(p.startswith("127.0.0.1:") for p in published if p != "8081:80"), published
    assert len(published) == 3  # backend, frontend y nginx: nada más


def test_memory_stays_within_budget():
    base, override = _limits(_code(BASE)), _limits(_code(OVERRIDE))
    # El override solo redefine el frontend (6 GB): la suma real es la base con ese valor.
    assert override == [6 * 1024], override
    assert sum(base) <= MEMORY_BUDGET_MB, f"{sum(base):.0f} MB de límites supera {MEMORY_BUDGET_MB} MB"


def test_mutagen_never_syncs_env_files():
    text = _code(MUTAGEN)
    for env in (".env.dev", ".env.devcloud", "frontend/.env.local"):
        assert f'- "{env}"' in text
    assert not re.search(r'-\s*"!', text), "no se debe reincluir ningún .env"
    assert re.search(r'beta:\s*"ubuntu@oracle-stg:', text)


def test_template_covers_the_variables_the_backend_needs():
    keys = {line.split("=", 1)[0] for line in TEMPLATE.read_text().splitlines() if "=" in line and not line.startswith("#")}
    assert {"DEBUG", "SECRET_KEY", "POSTGRES_PASSWORD", "ALLOWED_HOSTS", "CSRF_TRUSTED_ORIGINS",
            "CORS_ALLOWED_ORIGINS", "NEXT_PUBLIC_API_URL", "ALLOWED_DEV_ORIGINS", "REDIS_URL"} <= keys


def test_dev_up_init_generates_env_once(tmp_path):
    (tmp_path / "deploy" / "oracle-dev").mkdir(parents=True)
    (tmp_path / "deploy" / "oracle-dev" / "env.dev.example").write_text(TEMPLATE.read_text())
    env = {"PATH": "/usr/bin:/bin", "DIR": str(tmp_path), "DEV_DOMAIN": "dev.ejemplo.cl"}

    def run():
        return subprocess.run(["bash", str(UP), "--init-only"], env=env, capture_output=True, text=True, timeout=30)

    first = run()
    assert first.returncode == 0, first.stderr
    env_file = tmp_path / ".env.dev"
    text = env_file.read_text()
    for marker in ("__SECRET_KEY__", "__POSTGRES_PASSWORD__", "__DOMAIN__"):
        assert marker not in text, f"quedó sin reemplazar {marker}"
    assert "https://dev.ejemplo.cl/api" in text and "ALLOWED_DEV_ORIGINS=dev.ejemplo.cl" in text
    assert stat.S_IMODE(env_file.stat().st_mode) == 0o600
    secret = re.search(r"^SECRET_KEY=(.+)$", text, re.M).group(1)
    password = re.search(r"^POSTGRES_PASSWORD=(.+)$", text, re.M).group(1)
    assert len(secret) >= 40 and len(password) >= 20 and secret != password

    second = run()
    assert second.returncode == 0 and "existente" in second.stdout
    assert env_file.read_text() == text, "no debe regenerar las claves"


def test_dev_nginx_upgrades_both_hmr_websockets():
    """Webpack usa /_next/webpack-hmr y Turbopack (Next 16) /_next/hmr: ambos necesitan Upgrade o Next responde 404."""
    conf = (ROOT / "nginx" / "nginx.dev.conf").read_text()
    for path in ("/_next/webpack-hmr", "/_next/hmr"):
        block = re.search(r"location " + re.escape(path) + r" \{(.*?)\n    \}", conf, re.S)
        assert block, f"falta location {path}"
        assert "proxy_set_header   Upgrade $http_upgrade;" in block.group(1)
        assert "proxy_http_version 1.1;" in block.group(1)
